import type { DB } from '../db/index.ts';
import type { User } from '../db/schema.ts';

export type PublicUser = Pick<User, 'id' | 'email' | 'display_name' | 'created_at'>;
export const toPublic = (u: User): PublicUser => ({ id: u.id, email: u.email, display_name: u.display_name, created_at: u.created_at });

export function usersRepo(db: DB) {
  return {
    byEmail(email: string) {
      return db.selectFrom('users').selectAll().where('email', '=', email.toLowerCase()).executeTakeFirst();
    },
    byId(id: number) {
      return db.selectFrom('users').selectAll().where('id', '=', id).executeTakeFirst();
    },
    async create(email: string, displayName: string, passwordHash: string) {
      const now = new Date().toISOString();
      return db
        .insertInto('users')
        .values({ email: email.toLowerCase(), display_name: displayName, password_hash: passwordHash, created_at: now, updated_at: now })
        .returningAll()
        .executeTakeFirstOrThrow();
    },
    async update(id: number, patch: Partial<Pick<User, 'email' | 'display_name' | 'password_hash'>>) {
      const values = { ...patch, ...(patch.email ? { email: patch.email.toLowerCase() } : {}), updated_at: new Date().toISOString() };
      return db.updateTable('users').set(values).where('id', '=', id).returningAll().executeTakeFirstOrThrow();
    },
    async remove(id: number) {
      await db.deleteFrom('users').where('id', '=', id).execute();
    },

    // Sessions
    async createSession(idHash: string, userId: number, expiresAt: string, userAgent: string | null) {
      const now = new Date().toISOString();
      await db
        .insertInto('sessions')
        .values({ id_hash: idHash, user_id: userId, created_at: now, last_seen_at: now, expires_at: expiresAt, user_agent: userAgent?.slice(0, 300) ?? null })
        .execute();
    },
    sessionWithUser(idHash: string) {
      return db
        .selectFrom('sessions')
        .innerJoin('users', 'users.id', 'sessions.user_id')
        .select(['sessions.id_hash', 'sessions.expires_at', 'sessions.last_seen_at', 'users.id', 'users.email', 'users.display_name', 'users.created_at'])
        .where('sessions.id_hash', '=', idHash)
        .executeTakeFirst();
    },
    async touchSession(idHash: string, expiresAt: string) {
      await db.updateTable('sessions').set({ last_seen_at: new Date().toISOString(), expires_at: expiresAt }).where('id_hash', '=', idHash).execute();
    },
    async deleteSession(idHash: string) {
      await db.deleteFrom('sessions').where('id_hash', '=', idHash).execute();
    },
    async deleteOtherSessions(userId: number, keepIdHash: string) {
      await db.deleteFrom('sessions').where('user_id', '=', userId).where('id_hash', '!=', keepIdHash).execute();
    },
    async purgeExpiredSessions() {
      await db.deleteFrom('sessions').where('expires_at', '<', new Date().toISOString()).execute();
    },
  };
}
export type UsersRepo = ReturnType<typeof usersRepo>;
