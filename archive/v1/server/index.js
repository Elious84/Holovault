import http from 'node:http';
import { readFile, writeFile, mkdir, stat } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  listByRarity, getCardRaw, getSetRaw, normalizeCard, searchByName,
  getUsdEur, ebayLookup, ebayEnabled, marketLinks, pool,
} from './sources.js';
import { scoreCard, WEIGHTS } from './scoring.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DATA = path.join(ROOT, 'data');
const PUBLIC = path.join(ROOT, 'public');
const PORT = Number(process.env.PORT || 5173);
const REFRESH_HOURS = Number(process.env.REFRESH_HOURS || 12);
const RARITIES = (process.env.RARITIES || [
  'Special illustration rare', 'Mega Hyper Rare', 'Hyper rare', 'Illustration rare', 'Shiny Ultra Rare',
  'Secret Rare', 'Amazing Rare', 'Rare Holo', 'Holo Rare VMAX', 'Shiny rare',
].join('|')).split('|');
const MIN_PRICE = Number(process.env.MIN_PRICE || 2);

// ---------- persistent state ----------
const state = {
  cards: new Map(),       // id -> normalized card
  history: {},            // id -> [[YYYY-MM-DD, cmTrendEur, tcpEur]]
  sets: {},               // id -> set meta
  fx: { rate: 0.93 },
  updatedAt: null,
  refreshing: false,
  progress: null,
  scored: [],
};

const file = (n) => path.join(DATA, n);
async function load(n, fallback) {
  try { return JSON.parse(await readFile(file(n), 'utf8')); } catch { return fallback; }
}
async function save(n, v) { await writeFile(file(n), JSON.stringify(v)); }

function rescore() {
  state.scored = [...state.cards.values()].map((c) => ({ ...c, ...scoreCard(c, state.fx, state.history[c.id]) }));
}

async function getSetMeta(id) {
  if (!id) return null;
  if (state.sets[id]) return state.sets[id];
  try {
    const s = await getSetRaw(id);
    state.sets[id] = { id: s.id, name: s.name, releaseDate: s.releaseDate, serie: s.serie, logo: s.logo, symbol: s.symbol, total: s.cardCount?.official };
  } catch { state.sets[id] = { id }; }
  return state.sets[id];
}

async function fetchCard(id) {
  const raw = await getCardRaw(id);
  const meta = await getSetMeta(raw.set?.id);
  return normalizeCard(raw, meta);
}

function snapshot(card, day) {
  const eur = card.cm?.trend || null;
  const us = card.tcp?.market ? +(card.tcp.market * state.fx.rate).toFixed(2) : null;
  if (!eur && !us) return;
  const h = (state.history[card.id] ||= []);
  const last = h[h.length - 1];
  if (last && last[0] === day) { last[1] = eur; last[2] = us; } else h.push([day, eur, us]);
  if (h.length > 730) h.splice(0, h.length - 730);
}

async function refresh() {
  if (state.refreshing) return;
  state.refreshing = true;
  const t0 = Date.now();
  try {
    state.fx = await getUsdEur();
    state.progress = { step: 'Indexation des raretés', done: 0, total: RARITIES.length };
    const lists = await pool(RARITIES, 3, listByRarity, (d, t) => (state.progress = { step: 'Indexation des raretés', done: d, total: t }));
    const ids = [...new Set(lists.flat().filter(Boolean).map((c) => c.id))];
    console.log(`[refresh] ${ids.length} cartes à analyser`);
    const day = new Date().toISOString().slice(0, 10);
    let fresh = 0;
    await pool(ids, 12, async (id) => {
      const card = await fetchCard(id);
      const price = card.cm?.trend || card.tcp?.market || 0;
      if (price >= MIN_PRICE) {
        state.cards.set(id, card);
        snapshot(card, day);
        fresh++;
      }
    }, (d, t) => {
      state.progress = { step: 'Récupération des prix Cardmarket / TCGplayer', done: d, total: t };
      if (d % 300 === 0) rescore();
    });
    state.updatedAt = new Date().toISOString();
    rescore();
    await save('cards.json', { updatedAt: state.updatedAt, fx: state.fx, cards: [...state.cards.values()] });
    await save('history.json', state.history);
    await save('sets.json', state.sets);
    prewarmImages();
    console.log(`[refresh] ${fresh} cartes cotées en ${((Date.now() - t0) / 1000).toFixed(0)} s`);
  } catch (e) {
    console.error('[refresh] erreur', e);
  } finally {
    state.refreshing = false;
    state.progress = null;
  }
}

// ---------- API helpers ----------
const SIGNAL_ORDER = { strong: 0, buy: 1, watch: 2, hot: 3, avoid: 4 };
const slim = (c) => ({
  id: c.id, name: c.name, localId: c.localId, rarity: c.rarity, types: c.types, imageLow: c.imageLow, image: c.image,
  set: { id: c.set.id, name: c.set.name, symbol: c.set.symbol, releaseDate: c.set.releaseDate },
  price: c.metrics.price, tcpEur: c.metrics.tcpEur, m30: c.metrics.m30, m7: c.metrics.m7, gap: c.metrics.gap,
  score: c.score, signal: c.signal, spark: (state.history[c.id] || []).slice(-30).map((h) => h[1]),
  cm: c.cm ? { avg30: c.cm.avg30, avg7: c.cm.avg7, avg1: c.cm.avg1, trend: c.cm.trend } : null,
});

function queryCards(q) {
  let list = state.scored;
  const text = (q.get('q') || '').trim().toLowerCase();
  if (text) list = list.filter((c) => `${c.name} ${c.set.name} ${c.illustrator || ''} ${c.localId}`.toLowerCase().includes(text));
  const rarity = q.get('rarity'); if (rarity) list = list.filter((c) => c.rarity === rarity);
  const set = q.get('set'); if (set) list = list.filter((c) => c.set.id === set);
  const signal = q.get('signal'); if (signal) list = list.filter((c) => signal.split(',').includes(c.signal));
  const type = q.get('type'); if (type) list = list.filter((c) => c.types.includes(type));
  const min = Number(q.get('min')); if (min) list = list.filter((c) => c.metrics.price >= min);
  const max = Number(q.get('max')); if (max) list = list.filter((c) => c.metrics.price <= max);
  const ids = q.get('ids'); if (ids) { const s = new Set(ids.split(',')); list = list.filter((c) => s.has(c.id)); }
  const sort = q.get('sort') || 'score';
  const sorters = {
    score: (a, b) => b.score - a.score,
    price: (a, b) => b.metrics.price - a.metrics.price,
    priceAsc: (a, b) => a.metrics.price - b.metrics.price,
    gainers: (a, b) => (b.metrics.m30 ?? -9) - (a.metrics.m30 ?? -9),
    losers: (a, b) => (a.metrics.m30 ?? 9) - (b.metrics.m30 ?? 9),
    arbitrage: (a, b) => (b.metrics.gap ?? -9) - (a.metrics.gap ?? -9),
    newest: (a, b) => String(b.set.releaseDate).localeCompare(String(a.set.releaseDate)),
    signal: (a, b) => SIGNAL_ORDER[a.signal] - SIGNAL_ORDER[b.signal] || b.score - a.score,
  };
  list = [...list].sort(sorters[sort] || sorters.score);
  const offset = Number(q.get('offset') || 0);
  const limit = Math.min(Number(q.get('limit') || 48), 200);
  return { total: list.length, items: list.slice(offset, offset + limit).map(slim) };
}

function dashboard() {
  const all = state.scored.filter((c) => c.cm?.trend);
  const by = (f) => [...all].sort(f);
  const withM = all.filter((c) => c.metrics.m30 !== null && c.metrics.price >= 5);
  const marketCap = all.reduce((s, c) => s + c.metrics.price, 0);
  const prevCap = all.reduce((s, c) => s + (c.cm.avg30 || c.metrics.price), 0);
  const counts = Object.fromEntries(Object.keys(SIGNAL_ORDER).map((k) => [k, all.filter((c) => c.signal === k).length]));
  const raritySummary = {};
  for (const c of all) {
    const r = (raritySummary[c.rarity] ||= { rarity: c.rarity, n: 0, sum: 0, chg: 0 });
    r.n++; r.sum += c.metrics.price; r.chg += c.metrics.m30 || 0;
  }
  return {
    updatedAt: state.updatedAt,
    fx: state.fx,
    tracked: all.length,
    index: { value: marketCap, change30: prevCap ? marketCap / prevCap - 1 : 0 },
    counts,
    picks: by((a, b) => b.score - a.score).filter((c) => c.signal !== 'hot').slice(0, 12).map(slim),
    gainers: [...withM].sort((a, b) => b.metrics.m30 - a.metrics.m30).slice(0, 8).map(slim),
    losers: [...withM].sort((a, b) => a.metrics.m30 - b.metrics.m30).slice(0, 8).map(slim),
    arbitrage: by((a, b) => (b.metrics.gap ?? -9) - (a.metrics.gap ?? -9)).filter((c) => c.metrics.price >= 10).slice(0, 8).map(slim),
    grails: by((a, b) => b.metrics.price - a.metrics.price).slice(0, 10).map(slim),
    rarities: Object.values(raritySummary).map((r) => ({ rarity: r.rarity, n: r.n, avg: r.sum / r.n, change30: r.chg / r.n })).sort((a, b) => b.avg - a.avg),
  };
}

async function cardDetail(id) {
  let c = state.scored.find((x) => x.id === id);
  if (!c) {
    const card = await fetchCard(id);
    c = { ...card, ...scoreCard(card, state.fx, state.history[id]) };
  }
  let ebay = null, ebayError = null;
  try { ebay = await ebayLookup(c); } catch (e) { ebayError = e.message; }
  return { ...c, history: state.history[id] || [], links: marketLinks(c), ebay, ebayEnabled: ebayEnabled(), ebayError, fx: state.fx, weights: WEIGHTS };
}

// ---------- image proxy with disk cache (TCGdex CDN is slow) ----------
const IMG_DIR = path.join(DATA, 'img');
const inflight = new Map();
async function serveImage(u, res) {
  let target;
  try { target = new URL(u); } catch { return send(res, 400, 'bad url', 'text/plain'); }
  if (target.protocol !== 'https:' || target.hostname !== 'assets.tcgdex.net') return send(res, 403, 'host not allowed', 'text/plain');
  const ext = path.extname(target.pathname) || '.webp';
  const key = target.pathname.replace(/[^a-zA-Z0-9.-]/g, '_');
  const fp = path.join(IMG_DIR, key);
  const type = { '.webp': 'image/webp', '.png': 'image/png', '.jpg': 'image/jpeg' }[ext] || 'application/octet-stream';
  let buf;
  if (existsSync(fp)) buf = await readFile(fp);
  else {
    if (!inflight.has(key)) {
      inflight.set(key, (async () => {
        const r = await fetch(target);
        if (!r.ok) throw new Error(`upstream ${r.status}`);
        const b = Buffer.from(await r.arrayBuffer());
        await writeFile(fp, b);
        return b;
      })().finally(() => inflight.delete(key)));
    }
    try { buf = await inflight.get(key); } catch { return send(res, 502, 'image unavailable', 'text/plain'); }
  }
  res.writeHead(200, { 'Content-Type': type, 'Cache-Control': 'public, max-age=2592000, immutable' });
  res.end(buf);
}

// Warm the thumbnail cache in the background, best scores first
async function prewarmImages() {
  const urls = [...state.scored].sort((a, b) => b.score - a.score).map((c) => c.imageLow).filter(Boolean);
  const sink = { writeHead() {}, end() {} };
  await pool(urls, 6, (u) => serveImage(u, sink));
  console.log(`[images] ${urls.length} miniatures en cache`);
}

// ---------- HTTP ----------
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.json': 'application/json', '.png': 'image/png', '.ico': 'image/x-icon', '.webmanifest': 'application/manifest+json' };

const send = (res, code, body, type = 'application/json; charset=utf-8') => {
  res.writeHead(code, { 'Content-Type': type, 'Cache-Control': 'no-store' });
  res.end(typeof body === 'string' || Buffer.isBuffer(body) ? body : JSON.stringify(body));
};

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://${req.headers.host}`);
  const p = url.pathname;
  try {
    if (p === '/api/status') {
      return send(res, 200, { cards: state.cards.size, updatedAt: state.updatedAt, refreshing: state.refreshing, progress: state.progress, fx: state.fx, ebayEnabled: ebayEnabled(), refreshHours: REFRESH_HOURS });
    }
    if (p === '/api/dashboard') return send(res, 200, dashboard());
    if (p === '/api/cards') return send(res, 200, queryCards(url.searchParams));
    if (p === '/api/meta') {
      const sets = {};
      for (const c of state.scored) (sets[c.set.id] ||= { id: c.set.id, name: c.set.name, releaseDate: c.set.releaseDate, n: 0 }).n++;
      const types = [...new Set(state.scored.flatMap((c) => c.types))].sort();
      return send(res, 200, {
        rarities: [...new Set(state.scored.map((c) => c.rarity))].sort(),
        sets: Object.values(sets).sort((a, b) => String(b.releaseDate).localeCompare(String(a.releaseDate))),
        types,
      });
    }
    if (p.startsWith('/api/card/')) return send(res, 200, await cardDetail(decodeURIComponent(p.slice(10))));
    if (p === '/api/search') {
      const q = url.searchParams.get('q') || '';
      if (q.length < 2) return send(res, 200, []);
      const r = await searchByName(q);
      return send(res, 200, (r || []).filter((c) => c.image).map((c) => ({ ...c, tracked: state.cards.has(c.id) })));
    }
    if (p === '/api/refresh' && req.method === 'POST') { refresh(); return send(res, 202, { ok: true }); }
    if (p === '/img') return serveImage(url.searchParams.get('u'), res);

    // static
    let fp = path.normalize(path.join(PUBLIC, p === '/' ? 'index.html' : p));
    if (!fp.startsWith(PUBLIC)) return send(res, 403, 'Forbidden', 'text/plain');
    if (!existsSync(fp) || (await stat(fp)).isDirectory()) fp = path.join(PUBLIC, 'index.html');
    const body = await readFile(fp);
    res.writeHead(200, { 'Content-Type': MIME[path.extname(fp)] || 'application/octet-stream' });
    res.end(body);
  } catch (e) {
    console.error(e);
    send(res, 500, { error: e.message });
  }
});

// ---------- boot ----------
await mkdir(IMG_DIR, { recursive: true });
const cached = await load('cards.json', null);
state.history = await load('history.json', {});
state.sets = await load('sets.json', {});
if (cached?.cards) {
  for (const c of cached.cards) state.cards.set(c.id, c);
  state.updatedAt = cached.updatedAt;
  state.fx = cached.fx || state.fx;
  rescore();
}
const age = state.updatedAt ? (Date.now() - new Date(state.updatedAt).getTime()) / 3600e3 : Infinity;
if (age > REFRESH_HOURS) refresh(); else prewarmImages();
setInterval(refresh, REFRESH_HOURS * 3600e3);

server.listen(PORT, () => {
  console.log(`\n  ⚡ HoloVault prêt sur http://localhost:${PORT}`);
  console.log(`  eBay : ${ebayEnabled() ? 'activé' : 'désactivé (définir EBAY_CLIENT_ID / EBAY_CLIENT_SECRET)'}\n`);
});
