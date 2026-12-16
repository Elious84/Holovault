// Comptes : inscription, connexion, déconnexion, profil, mot de passe, suppression.
import { Router } from 'express';
import { rateLimit } from 'express-rate-limit';
import { z } from 'zod';
import type { AppContext } from '../context.ts';
import { burnTime, hashPassword, verifyPassword } from '../auth/password.ts';
import { requireAuth } from '../auth/sessions.ts';
import { ApiError, parse } from '../http/errors.ts';
import { toPublic } from '../repos/usersRepo.ts';

export const email = z.string().trim().toLowerCase().email('Adresse email invalide').max(254);
export const password = z
  .string()
  .min(10, 'Au moins 10 caractères')
  .max(200, '200 caractères au plus')
  .refine((p) => /[a-zA-Z]/.test(p) && /[^a-zA-Z]/.test(p), 'Mélangez lettres et chiffres ou symboles');
const displayName = z.string().trim().min(2, 'Au moins 2 caractères').max(40, '40 caractères au plus').regex(/^[^<>]*$/, 'Caractères < et > interdits');

export function authRouter(ctx: AppContext) {
  const r = Router();
  const { users } = ctx.repos;
  const limiter = rateLimit({
    windowMs: 15 * 60e3,
    limit: ctx.config.NODE_ENV === 'test' ? 1000 : 10,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    message: { error: 'Trop de tentatives, réessayez dans 15 minutes', code: 'rate_limited' },
  });

  r.post('/auth/register', limiter, async (req, res) => {
    const body = parse(z.object({ email, password, displayName }), req.body);
    if (await users.byEmail(body.email)) throw new ApiError(409, 'Un compte existe déjà avec cette adresse', 'email_taken');
    const user = await users.create(body.email, body.displayName, await hashPassword(body.password));
    await ctx.sessions.open(res, user.id, req.get('user-agent'));
    res.status(201).json({ user: toPublic(user) });
  });

  r.post('/auth/login', limiter, async (req, res) => {
    const body = parse(z.object({ email, password: z.string().min(1).max(200) }), req.body);
    const user = await users.byEmail(body.email);
    if (!user) {
      await burnTime(body.password);
      throw new ApiError(401, 'Email ou mot de passe incorrect', 'bad_credentials');
    }
    if (!(await verifyPassword(body.password, user.password_hash))) throw new ApiError(401, 'Email ou mot de passe incorrect', 'bad_credentials');
    await ctx.sessions.open(res, user.id, req.get('user-agent'));
    res.json({ user: toPublic(user) });
  });

  r.post('/auth/logout', async (req, res) => {
    await ctx.sessions.close(req, res);
    res.json({ ok: true });
  });

  r.get('/auth/me', (req, res) => {
    if (!req.user) return res.json({ user: null });
    const { sessionHash: _s, ...user } = req.user;
    res.json({ user });
  });

  r.patch('/me', requireAuth, async (req, res) => {
    const body = parse(z.object({ displayName: displayName.optional(), email: email.optional(), currentPassword: z.string().max(200).optional() }), req.body);
    const me = await users.byId(req.user!.id);
    if (!me) throw new ApiError(401, 'Session invalide', 'auth_required');
    const patch: { display_name?: string; email?: string } = {};
    if (body.displayName) patch.display_name = body.displayName;
    if (body.email && body.email !== me.email) {
      if (!body.currentPassword || !(await verifyPassword(body.currentPassword, me.password_hash))) {
        throw new ApiError(403, 'Mot de passe actuel requis pour changer d’adresse email', 'password_required');
      }
      if (await users.byEmail(body.email)) throw new ApiError(409, 'Un compte existe déjà avec cette adresse', 'email_taken');
      patch.email = body.email;
    }
    const updated = Object.keys(patch).length ? await users.update(me.id, patch) : me;
    res.json({ user: toPublic(updated) });
  });

  r.post('/me/password', requireAuth, limiter, async (req, res) => {
    const body = parse(z.object({ currentPassword: z.string().min(1).max(200), newPassword: password }), req.body);
    const me = await users.byId(req.user!.id);
    if (!me || !(await verifyPassword(body.currentPassword, me.password_hash))) throw new ApiError(403, 'Mot de passe actuel incorrect', 'bad_credentials');
    await users.update(me.id, { password_hash: await hashPassword(body.newPassword) });
    await users.deleteOtherSessions(me.id, req.user!.sessionHash); // déconnecte les autres appareils
    res.json({ ok: true });
  });

  r.delete('/me', requireAuth, limiter, async (req, res) => {
    const body = parse(z.object({ password: z.string().min(1).max(200) }), req.body);
    const me = await users.byId(req.user!.id);
    if (!me || !(await verifyPassword(body.password, me.password_hash))) throw new ApiError(403, 'Mot de passe incorrect', 'bad_credentials');
    await users.remove(me.id); // sessions et collection supprimées en cascade
    await ctx.sessions.close(req, res);
    res.json({ ok: true });
  });

  return r;
}
