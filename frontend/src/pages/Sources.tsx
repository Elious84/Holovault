// État des sources de données : configuration eBay, quota, santé des API, derniers relevés.
import { useStatus, useQuality } from '../api/queries';
import { ErrorState, Panel, SectionHeader, Skeleton } from '../components/ui/primitives';
import { cx } from '../components/ui/cx';
import { ago, dateTime, num } from '../lib/format';

const REASONS: Record<string, string> = {
  ebay_non_configure: 'eBay non configuré',
  pause: 'source en pause après des erreurs',
  quota: 'quota du jour atteint',
  rien_a_faire: 'aucune carte à relever',
};

export default function Sources() {
  const st = useStatus();
  const quality = useQuality();
  if (st.isError) return <ErrorState error={st.error} retry={() => st.refetch()} />;
  if (!st.data) return <Skeleton className="h-96" />;
  const s = st.data;
  const ebay = s.providers.find((p) => p.provider === 'ebay_fr');
  const tcg = s.providers.find((p) => p.provider === 'tcgdex');
  const paused = ebay?.paused_until && ebay.paused_until > s.serverTime;
  const usagePct = Math.min(100, (s.ebay.usageToday.calls / s.ebay.dailyBudget) * 100);

  return (
    <div className="mx-auto max-w-5xl animate-rise">
      <SectionHeader icon="🛰️" title="État des sources" sub={`Objectif de collecte toutes les ${s.refreshMinutes} minutes · mis à jour ${ago(s.serverTime)}`} />

      <Panel className="mb-5">
        <h2 className="font-bold text-lg">Qualité de la collecte · 6 dernières heures</h2>
        {quality.isError ? (
          <ErrorState error={quality.error} retry={() => quality.refetch()} />
        ) : !quality.data ? (
          <Skeleton className="h-20" />
        ) : !quality.data.cards ? (
          <p className="text-muted">Aucun relevé récent à contrôler.</p>
        ) : (
          <>
            <dl className="grid grid-cols-2 sm:grid-cols-4 gap-3 mt-3">
              {Object.entries({
                Cartes: quality.data.cards,
                'Résultats reçus': quality.data.received,
                'Annonces retenues': quality.data.accepted,
                'Recherches incomplètes': quality.data.incomplete,
              }).map(([label, n]) => (
                <div key={label}>
                  <dt className="text-sm text-muted">{label}</dt>
                  <dd className="text-xl font-mono">{num(n)}</dd>
                </div>
              ))}
            </dl>
            <p className="text-sm text-muted mt-2">Dernière recherche par carte. Une recherche incomplète ne produit ni nouvelle cote ni alerte.</p>
          </>
        )}
      </Panel>
      <div className="grid gap-5 md:grid-cols-2">
        <Panel>
          <h2 className="flex items-center justify-between text-lg font-bold">
            eBay.fr — prix du marché
            <Dot tone={!s.ebay.configured ? 'warn' : paused ? 'down' : ebay?.consecutive_failures ? 'warn' : 'up'} />
          </h2>
          {!s.ebay.configured ? (
            <div className="mt-3 text-sm leading-relaxed text-muted">
              <p className="mb-2 font-semibold text-ember">Non configuré : aucun prix n'est relevé.</p>
              <ol className="ml-4 list-decimal space-y-1">
                <li>
                  Crée un compte développeur gratuit sur <b className="text-ink">developer.ebay.com</b>.
                </li>
                <li>
                  Crée un jeu de clés <b className="text-ink">Production</b> (App ID / Cert ID).
                </li>
                <li>
                  Copie <code className="text-ink">backend/.env.example</code> en <code className="text-ink">backend/.env</code> et renseigne{' '}
                  <code className="text-ink">EBAY_CLIENT_ID</code> et <code className="text-ink">EBAY_CLIENT_SECRET</code>.
                </li>
                <li>
                  Vérifie les clés avec <code className="text-ink">npm run check:ebay</code>, puis relance le serveur : le premier relevé démarre dans les 5 minutes.
                </li>
              </ol>
            </div>
          ) : (
            <dl className="mt-3 grid grid-cols-1 sm:grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 text-sm">
              <dt className="text-muted">Place de marché</dt>
              <dd>{s.ebay.marketplace} · articles en France · €</dd>
              <dt className="text-muted">Filtre de langue</dt>
              <dd>
                {s.ebay.languageFilter.method === 'aspect'
                  ? `eBay : ${s.ebay.languageFilter.name} = ${s.ebay.languageFilter.value}`
                  : 'détection dans le titre (le filtre eBay sera détecté au premier relevé)'}
              </dd>
              <dt className="text-muted">Dernier succès</dt>
              <dd>{ebay?.last_success_at ? `${dateTime(ebay.last_success_at)} (${ago(ebay.last_success_at)})` : '—'}</dd>
              {ebay?.last_error && (
                <>
                  <dt className="text-muted">Dernière erreur</dt>
                  <dd className="text-down">
                    {ebay.last_error} · {ago(ebay.last_error_at)}
                  </dd>
                </>
              )}
              {paused && (
                <>
                  <dt className="text-muted">En pause jusqu'à</dt>
                  <dd className="text-ember">{dateTime(ebay?.paused_until)}</dd>
                </>
              )}
            </dl>
          )}
          <div className="mt-4">
            <div className="mb-1 flex justify-between text-xs text-muted">
              <span>Quota du jour</span>
              <span className="tnum font-mono">
                {num(s.ebay.usageToday.calls)} / {num(s.ebay.dailyBudget)} appels
              </span>
            </div>
            <div className="h-2 overflow-hidden rounded-full bg-white/5">
              <i className={cx('block h-full rounded-full', usagePct > 90 ? 'bg-ember' : 'bg-volt')} style={{ width: `${usagePct}%` }} />
            </div>
          </div>
        </Panel>

        <Panel>
          <h2 className="flex items-center justify-between text-lg font-bold">
            TCGdex — catalogue français
            <Dot tone={tcg?.consecutive_failures ? 'warn' : 'up'} />
          </h2>
          <dl className="mt-3 grid grid-cols-1 sm:grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 text-sm">
            <dt className="text-muted">Cartes</dt>
            <dd>
              {num(s.data.cards)} ({num(s.data.universe)} suivies automatiquement)
            </dd>
            <dt className="text-muted">Dernière synchro</dt>
            <dd>
              {dateTime(s.jobs.catalog?.finished_at ?? s.jobs.catalog?.started_at)} · {s.jobs.catalog?.status ?? '—'}
            </dd>
            {tcg?.last_error && (
              <>
                <dt className="text-muted">Dernière erreur</dt>
                <dd className="text-down">{tcg.last_error}</dd>
              </>
            )}
          </dl>
        </Panel>
      </div>

      <Panel className="mt-5">
        <h2 className="mb-3 text-lg font-bold">Relevés de prix</h2>
        <dl className="grid grid-cols-1 sm:grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 text-sm">
          <dt className="text-muted">Cartes cotées</dt>
          <dd>{num(s.data.priced)}</dd>
          <dt className="text-muted">Relevés enregistrés</dt>
          <dd>{num(s.data.snapshots)}</dd>
          <dt className="text-muted">Premier relevé</dt>
          <dd>{dateTime(s.data.firstSnapshotAt)}</dd>
          <dt className="text-muted">Dernier relevé</dt>
          <dd>
            {dateTime(s.data.lastSnapshotAt)} {s.data.lastSnapshotAt && `(${ago(s.data.lastSnapshotAt)})`}
          </dd>
          <dt className="text-muted">Dernier cycle</dt>
          <dd>
            {s.lastCycle
              ? s.lastCycle.status === 'skipped'
                ? `ignoré (${REASONS[s.lastCycle.reason ?? ''] ?? s.lastCycle.reason}) · ${ago(s.lastCycle.at)}`
                : `${s.lastCycle.refreshed} cartes, ${s.lastCycle.failed} échecs, ${s.lastCycle.calls} appels · ${ago(s.lastCycle.at)}`
              : 'pas encore exécuté depuis le démarrage'}
          </dd>
          {s.cadence && !s.demo && (
            <>
              <dt className="text-muted">Créneaux couverts sur 24 h</dt>
              <dd className={s.cadence.late ? 'text-ember' : ''}>
                {s.cadence.covered} / {s.cadence.expected} {s.cadence.late ? '· collecte en retard' : ''}
              </dd>
            </>
          )}
          {s.rotation && !s.demo && (
            <>
              <dt>Rotation sur 24 h</dt>
              <dd>
                {s.rotation.fresh} / {s.rotation.total} contrôles réussis · {s.rotation.overdue} en retard · {s.rotation.failed} échecs · {s.rotation.unseen} à
                initialiser
              </dd>
            </>
          )}
          {s.cadence?.gaps && !s.demo && (
            <>
              <dt>Fréquence observée</dt>
              <dd>
                {s.cadence.cycles} cycles réussis ou partiels · {s.cadence.meanMinutes == null ? 'intervalle inconnu' : s.cadence.meanMinutes + ' min en moyenne'}
                <details>
                  <summary className="text-volt cursor-pointer">{s.cadence.expected - s.cadence.covered} créneaux sans collecte sur 24 h</summary>
                  {s.cadence.gaps.map((g) => (
                    <p key={g.from}>
                      {dateTime(g.from)} → {dateTime(g.to)}
                    </p>
                  ))}
                </details>
              </dd>
            </>
          )}
          <dt className="text-muted">Prochaine tentative prévue</dt>
          <dd>{s.nextMarketAt ? dateTime(s.nextMarketAt) : '—'}</dd>
        </dl>
      </Panel>
    </div>
  );
}

function Dot({ tone }: { tone: 'up' | 'warn' | 'down' }) {
  return (
    <span
      className={cx('size-3 rounded-full', tone === 'up' && 'bg-up shadow-[0_0_10px_var(--color-up)]', tone === 'warn' && 'bg-ember', tone === 'down' && 'bg-down')}
    />
  );
}
