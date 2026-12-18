// Collection de l'utilisateur connecté : chaque requête est limitée à ses propres lignes (user_id de la session).
import { Router } from 'express';
import { z } from 'zod';
import type { AppContext } from '../context.ts';
import { requireAuth } from '../auth/sessions.ts';
import { SEGMENTS, type Segment } from '../db/schema.ts';
import { ApiError, notFound, parse } from '../http/errors.ts';
import { toPrice } from '../services/marketView.ts';

const cardId = z.string().regex(/^[A-Za-z0-9.\-_]{2,60}$/, 'Identifiant de carte invalide');
const money = z.number().min(0).max(1_000_000).nullable();
const patchSchema = z
  .object({
    segment: z.enum(SEGMENTS as [Segment, ...Segment[]]),
    buyPrice: money,
    quantity: z.number().int().min(1).max(10_000),
    alertBelow: money,
    note: z.string().max(500).nullable(),
  })
  .partial();

const toPatch = (b: z.infer<typeof patchSchema>) => ({
  ...(b.segment !== undefined && { segment: b.segment }),
  ...(b.buyPrice !== undefined && { buy_price: b.buyPrice }),
  ...(b.quantity !== undefined && { quantity: b.quantity }),
  ...(b.alertBelow !== undefined && { alert_below: b.alertBelow }),
  ...(b.note !== undefined && { note: b.note }),
});

export function watchlistRouter(ctx: AppContext) {
  const r = Router();
  const { repos, view, catalog } = ctx;
  r.use('/me/watchlist', requireAuth);

  r.get('/me/alerts', requireAuth, async (req, res) => {
    const result = await repos.alerts.list(req.user!.id, req.user!.email);
    res.json({ ...result, unread: result.items.filter((n) => !n.seen).length, smtp: !!ctx.mailer });
  });
  r.patch('/me/alerts', requireAuth, async (req, res) => {
    const q = parse(z.object({ read: z.literal(true).optional(), email: z.boolean().optional() }).strict(), req.body);
    if (q.email && !ctx.mailer) throw new ApiError(400, 'SMTP non configuré', 'smtp');
    if (q.email !== undefined) await repos.alerts.opt(req.user!.id, q.email ? req.user!.email : null);
    if (q.read) await repos.alerts.markRead(req.user!.id);
    res.json({ ok: true });
  });

  /** La carte doit exister dans le catalogue FR ; sinon on tente de l'importer depuis TCGdex. */
  async function ensureCard(id: string) {
    if (await repos.cards.get(id)) return;
    try {
      await catalog.importCard(id);
      view.invalidate();
    } catch {
      throw notFound('Carte (catalogue français)');
    }
  }

  r.get('/me/watchlist', async (req, res) => {
    const items = await repos.watchlist.list(req.user!.id);
    const rows = new Map((await view.rows()).map((x) => [x.id, x]));
    const cutoff = await repos.prices.separationDate();
    const out = await Promise.all(
      items.map(async (w) => {
        const latest = await repos.prices.latestFor(w.card_id);
        const seg = toPrice(latest.find((p) => p.segment === w.segment));
        const price_at_add = w.segment === 'raw' && w.added_at < cutoff ? null : w.price_at_add;
        return { ...w, price_at_add, card: rows.get(w.card_id) ?? null, segmentPrice: seg };
      }),
    );
    res.json({ items: out });
  });

  r.put('/me/watchlist/:cardId', async (req, res) => {
    const id = parse(cardId, req.params.cardId);
    const body = parse(patchSchema, req.body ?? {});
    await ensureCard(id);
    const latest = await repos.prices.latestFor(id);
    const seg = body.segment ?? 'raw';
    const price = toPrice(latest.find((p) => p.segment === seg))?.median ?? null;
    const existing = await repos.watchlist.get(req.user!.id, id);
    const item = existing ? await repos.watchlist.update(req.user!.id, id, toPatch(body)) : await repos.watchlist.add(req.user!.id, id, price, toPatch(body));
    res.status(existing ? 200 : 201).json({ item });
  });

  r.delete('/me/watchlist/:cardId', async (req, res) => {
    const id = parse(cardId, req.params.cardId);
    if (!(await repos.watchlist.remove(req.user!.id, id))) throw notFound('Carte suivie');
    res.json({ ok: true });
  });

  /** Reprise de la collection de la v1 (stockée dans le navigateur). */
  r.post('/me/watchlist/import', async (req, res) => {
    const body = parse(
      z.object({
        items: z
          .array(
            z.object({
              id: cardId,
              buy: z.number().min(0).max(1_000_000).nullable().optional(),
              qty: z.number().int().min(1).max(10_000).optional(),
              alert: z.number().min(0).max(1_000_000).nullable().optional(),
            }),
          )
          .max(500),
      }),
      req.body,
    );
    let imported = 0;
    const failed: string[] = [];
    for (const it of body.items) {
      try {
        await ensureCard(it.id);
        if (await repos.watchlist.get(req.user!.id, it.id)) continue;
        await repos.watchlist.add(req.user!.id, it.id, null, { buy_price: it.buy ?? null, quantity: it.qty ?? 1, alert_below: it.alert ?? null });
        imported++;
      } catch (e) {
        if (!(e instanceof ApiError)) throw e;
        failed.push(it.id);
      }
    }
    res.json({ imported, failed });
  });

  return r;
}
