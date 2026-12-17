// Suivi des fournisseurs de données : quota journalier, santé (coupe-circuit), métadonnées, exécutions des tâches.
import { sql } from 'kysely';
import type { DB } from '../db/index.ts';

const today = () => new Date().toISOString().slice(0, 10);

export function providersRepo(db: DB) {
  return {
    async countCall(provider: string, error = false, limit = Number.MAX_SAFE_INTEGER) {
      const saved = await db
        .insertInto('api_usage')
        .values({ provider, day: today(), calls: 1, errors: error ? 1 : 0 })
        .onConflict((oc) =>
          oc
            .columns(['provider', 'day'])
            .doUpdateSet({
              calls: sql`api_usage.calls + 1`,
              errors: sql`api_usage.errors + ${error ? 1 : 0}`,
            })
            .where('api_usage.calls', '<', limit),
        )
        .returning('calls')
        .executeTakeFirst();
      if (!saved) throw new Error('Quota eBay épuisé');
    },

    async usageToday(provider: string) {
      const r = await db.selectFrom('api_usage').selectAll().where('provider', '=', provider).where('day', '=', today()).executeTakeFirst();
      return { calls: r?.calls ?? 0, errors: r?.errors ?? 0 };
    },

    status(provider: string) {
      return db.selectFrom('provider_status').selectAll().where('provider', '=', provider).executeTakeFirst();
    },

    allStatus() {
      return db.selectFrom('provider_status').selectAll().execute();
    },

    async success(provider: string) {
      const now = new Date().toISOString();
      await db
        .insertInto('provider_status')
        .values({ provider, last_success_at: now, consecutive_failures: 0, paused_until: null, last_error: null, last_error_at: null })
        .onConflict((oc) => oc.column('provider').doUpdateSet({ last_success_at: now, consecutive_failures: 0, paused_until: null }))
        .execute();
    },

    /** Enregistre un échec ; renvoie le nombre d'échecs consécutifs. */
    async failure(provider: string, message: string, pauseUntil: string | null) {
      const now = new Date().toISOString();
      await db
        .insertInto('provider_status')
        .values({ provider, last_error_at: now, last_error: message.slice(0, 500), consecutive_failures: 1, paused_until: pauseUntil })
        .onConflict((oc) =>
          oc.column('provider').doUpdateSet({
            last_error_at: now,
            last_error: message.slice(0, 500),
            consecutive_failures: sql`provider_status.consecutive_failures + 1`,
            paused_until: pauseUntil,
          }),
        )
        .execute();
      return (await this.status(provider))?.consecutive_failures ?? 1;
    },

    async pause(provider: string, untilIso: string) {
      await db.updateTable('provider_status').set({ paused_until: untilIso }).where('provider', '=', provider).execute();
    },

    async getMeta(provider: string, key: string) {
      const r = await db.selectFrom('provider_meta').select('value').where('provider', '=', provider).where('key', '=', key).executeTakeFirst();
      return r?.value ?? null;
    },

    async setMeta(provider: string, key: string, value: string) {
      const updated_at = new Date().toISOString();
      await db
        .insertInto('provider_meta')
        .values({ provider, key, value, updated_at })
        .onConflict((oc) => oc.columns(['provider', 'key']).doUpdateSet({ value, updated_at }))
        .execute();
    },

    async claimMarket(now: number, minutes: number) {
      const at = new Date(now).toISOString();
      const row = { provider: 'internal', key: 'market_slot', value: at, updated_at: at };
      return !!(await db
        .insertInto('provider_meta')
        .values(row)
        .onConflict((o) =>
          o
            .columns(['provider', 'key'])
            .doUpdateSet(row)
            .where('provider_meta.updated_at', '<=', new Date(now - minutes * 60000).toISOString()),
        )
        .returning('key')
        .executeTakeFirst());
    },
    recentJobs: (since: string) =>
      db.selectFrom('job_runs').selectAll().where('job', '=', 'market').where('started_at', '>=', since).orderBy('started_at', 'desc').execute(),
    async startJob(job: string) {
      const r = await db
        .insertInto('job_runs')
        .values({ job, started_at: new Date().toISOString(), status: 'running', details: null })
        .returning('id')
        .executeTakeFirstOrThrow();
      return r.id;
    },

    async finishJob(id: number, status: 'ok' | 'partial' | 'error' | 'skipped', details: unknown) {
      await db
        .updateTable('job_runs')
        .set({ status, finished_at: new Date().toISOString(), details: JSON.stringify(details) })
        .where('id', '=', id)
        .execute();
    },

    lastJob(job: string, status?: string) {
      let q = db.selectFrom('job_runs').selectAll().where('job', '=', job);
      if (status) q = q.where('status', '=', status);
      return q.orderBy('started_at', 'desc').limit(1).executeTakeFirst();
    },

    /** Au démarrage : les tâches restées « running » (arrêt brutal) sont closes en erreur. */
    async closeStaleJobs() {
      await db
        .updateTable('job_runs')
        .set({ status: 'error', finished_at: new Date().toISOString(), details: JSON.stringify({ error: 'interrompue (redémarrage)' }) })
        .where('status', '=', 'running')
        .where('started_at', '<', new Date(Date.now() - 3600000).toISOString())
        .execute();
    },
  };
}
export type ProvidersRepo = ReturnType<typeof providersRepo>;
