// Sessions : jeton aléatoire de 256 bits dans un cookie HttpOnly ; seule son empreinte SHA-256 est stockée.
import { createHash, randomBytes } from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';
import type { UsersRepo } from '../repos/usersRepo.ts';

export const COOKIE = 'hv_session';
export const hashToken = (t: string) => createHash('sha256').update(t).digest('hex');

export interface AuthUser {
  id: number;
  email: string;
  display_name: string;
  created_at: string;
  sessionHash: string;
}

declare module 'express-serve-static-core' {
  interface Request {
    user?: AuthUser;
  }
}

export function createSessions(users: UsersRepo, opts: { days: number; secure: boolean }) {
  const ttl = opts.days * 864e5;
  const cookieOpts = { httpOnly: true, sameSite: 'lax' as const, secure: opts.secure, path: '/', maxAge: ttl };

  return {
    async open(res: Response, userId: number, userAgent: string | undefined) {
      const token = randomBytes(32).toString('base64url');
      await users.createSession(hashToken(token), userId, new Date(Date.now() + ttl).toISOString(), userAgent ?? null);
      res.cookie(COOKIE, token, cookieOpts);
      return hashToken(token);
    },

    async close(req: Request, res: Response) {
      const token = req.cookies?.[COOKIE] as string | undefined;
      if (token) await users.deleteSession(hashToken(token));
      res.clearCookie(COOKIE, { ...cookieOpts, maxAge: undefined });
    },

    /** Lit la session si elle existe (n'impose pas la connexion). Prolonge une session active une fois par heure. */
    load() {
      return async (req: Request, res: Response, next: NextFunction) => {
        const token = req.cookies?.[COOKIE] as string | undefined;
        if (!token || token.length > 100) return next();
        try {
          const h = hashToken(token);
          const s = await users.sessionWithUser(h);
          if (!s || s.expires_at < new Date().toISOString()) {
            if (s) await users.deleteSession(h);
            res.clearCookie(COOKIE, { ...cookieOpts, maxAge: undefined });
            return next();
          }
          req.user = { id: s.id, email: s.email, display_name: s.display_name, created_at: s.created_at, sessionHash: h };
          if (Date.now() - Date.parse(s.last_seen_at) > 3600e3) {
            await users.touchSession(h, new Date(Date.now() + ttl).toISOString());
            res.cookie(COOKIE, token, cookieOpts);
          }
          next();
        } catch (e) {
          next(e);
        }
      };
    },
  };
}
export type Sessions = ReturnType<typeof createSessions>;

export function requireAuth(req: Request, res: Response, next: NextFunction) {
  if (!req.user) return res.status(401).json({ error: 'Connexion requise', code: 'auth_required' });
  next();
}

/**
 * Protection CSRF : toute requête qui modifie des données doit porter l'en-tête X-HoloVault
 * (un site tiers ne peut pas l'ajouter sans autorisation CORS, que le serveur ne donne pas)
 * et, si le navigateur l'indique, venir de l'origine de l'application.
 */
export function csrfGuard(allowedOrigins: string[]) {
  return (req: Request, res: Response, next: NextFunction) => {
    if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) return next();
    const origin = req.get('origin');
    if (origin && !allowedOrigins.includes(origin)) return res.status(403).json({ error: 'Origine refusée', code: 'bad_origin' });
    if (req.get('x-holovault') !== '1') return res.status(403).json({ error: 'En-tête de sécurité manquant', code: 'csrf' });
    next();
  };
}
