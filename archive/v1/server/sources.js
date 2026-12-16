// Data sources: TCGdex (Cardmarket + TCGplayer prices), ECB FX rates (Frankfurter), eBay Browse API (optional)
const TCGDEX = 'https://api.tcgdex.net/v2/en';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export async function getJSON(url, opts = {}, tries = 3) {
  let lastErr;
  for (let i = 0; i < tries; i++) {
    try {
      const ctrl = new AbortController();
      const t = setTimeout(() => ctrl.abort(), 25000);
      const res = await fetch(url, { ...opts, signal: ctrl.signal, redirect: 'follow' });
      clearTimeout(t);
      if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`);
      return await res.json();
    } catch (e) {
      lastErr = e;
      await sleep(600 * (i + 1));
    }
  }
  throw lastErr;
}

export async function pool(items, size, fn, onProgress) {
  const out = new Array(items.length);
  let i = 0, done = 0;
  const workers = Array.from({ length: size }, async () => {
    while (i < items.length) {
      const idx = i++;
      try { out[idx] = await fn(items[idx], idx); } catch { out[idx] = null; }
      done++;
      onProgress?.(done, items.length);
    }
  });
  await Promise.all(workers);
  return out;
}

// ---------- TCGdex ----------
export const listByRarity = (rarity) =>
  getJSON(`${TCGDEX}/cards?rarity=eq:${encodeURIComponent(rarity)}`);

export const searchByName = (q) =>
  getJSON(`${TCGDEX}/cards?name=${encodeURIComponent(q)}&pagination:itemsPerPage=40`);

export const getCardRaw = (id) => getJSON(`${TCGDEX}/cards/${encodeURIComponent(id)}`);
export const getSetRaw = (id) => getJSON(`${TCGDEX}/sets/${encodeURIComponent(id)}`);

const num = (v) => (typeof v === 'number' && isFinite(v) && v > 0 ? v : null);

/** Normalise a raw TCGdex card into the HoloVault record */
export function normalizeCard(raw, setMeta) {
  const p = raw.pricing || {};
  const cmRaw = p.cardmarket || null;
  let cm = null;
  if (cmRaw) {
    const useHolo = !num(cmRaw.trend) && num(cmRaw['trend-holo']);
    const k = (f) => cmRaw[useHolo ? `${f}-holo` : f];
    cm = {
      trend: num(k('trend')),
      avg: num(k('avg')),
      low: num(k('low')),
      avg1: num(k('avg1')),
      avg7: num(k('avg7')),
      avg30: num(k('avg30')),
      variant: useHolo ? 'holo' : 'normal',
      idProduct: cmRaw.idProduct || null,
      updated: cmRaw.updated || null,
    };
    if (!cm.trend && !cm.avg) cm = null;
  }
  let tcp = null;
  const tRaw = p.tcgplayer;
  if (tRaw) {
    const order = ['holofoil', 'normal', '1st-edition-holofoil', 'unlimited-holofoil', '1st-edition', 'unlimited', 'reverse-holofoil'];
    const keys = [...order, ...Object.keys(tRaw)];
    for (const key of keys) {
      const v = tRaw[key];
      if (v && typeof v === 'object' && (num(v.marketPrice) || num(v.midPrice))) {
        tcp = {
          market: num(v.marketPrice) || num(v.midPrice),
          low: num(v.lowPrice),
          mid: num(v.midPrice),
          high: num(v.highPrice),
          variant: key,
          productId: v.productId || null,
          updated: tRaw.updated || null,
        };
        break;
      }
    }
  }
  const set = raw.set || {};
  return {
    id: raw.id,
    name: raw.name,
    localId: raw.localId,
    category: raw.category,
    rarity: raw.rarity || 'Unknown',
    illustrator: raw.illustrator || null,
    types: raw.types || [],
    dexId: raw.dexId || [],
    hp: raw.hp || null,
    image: raw.image ? `${raw.image}/high.webp` : null,
    imageLow: raw.image ? `${raw.image}/low.webp` : null,
    set: {
      id: set.id,
      name: set.name,
      logo: set.logo ? `${set.logo}.webp` : null,
      symbol: set.symbol ? `${set.symbol}.webp` : null,
      total: set.cardCount?.official || null,
      releaseDate: setMeta?.releaseDate || null,
      serie: setMeta?.serie?.name || null,
    },
    cm,
    tcp,
  };
}

// ---------- FX (ECB via Frankfurter) ----------
export async function getUsdEur() {
  try {
    const d = await getJSON('https://api.frankfurter.dev/v1/latest?base=USD&symbols=EUR');
    return { rate: d.rates.EUR, date: d.date, source: 'BCE (Frankfurter)' };
  } catch {
    return { rate: 0.93, date: null, source: 'défaut' };
  }
}

// ---------- eBay (optional, needs keys) ----------
let ebayToken = null;
const ebayCache = new Map();
export const ebayEnabled = () => Boolean(process.env.EBAY_CLIENT_ID && process.env.EBAY_CLIENT_SECRET);

async function getEbayToken() {
  if (ebayToken && ebayToken.exp > Date.now()) return ebayToken.value;
  const basic = Buffer.from(`${process.env.EBAY_CLIENT_ID}:${process.env.EBAY_CLIENT_SECRET}`).toString('base64');
  const res = await fetch('https://api.ebay.com/identity/v1/oauth2/token', {
    method: 'POST',
    headers: { Authorization: `Basic ${basic}`, 'Content-Type': 'application/x-www-form-urlencoded' },
    body: 'grant_type=client_credentials&scope=https%3A%2F%2Fapi.ebay.com%2Foauth%2Fapi_scope',
  });
  if (!res.ok) throw new Error(`eBay OAuth ${res.status}`);
  const d = await res.json();
  ebayToken = { value: d.access_token, exp: Date.now() + (d.expires_in - 120) * 1000 };
  return ebayToken.value;
}

const median = (a) => {
  if (!a.length) return null;
  const s = [...a].sort((x, y) => x - y);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};

/** Raw (ungraded) eBay listings for a card: median price, count, low. */
export async function ebayLookup(card) {
  if (!ebayEnabled()) return null;
  const cached = ebayCache.get(card.id);
  if (cached && cached.at > Date.now() - 6 * 3600e3) return cached.data;
  const token = await getEbayToken();
  const q = `${card.name} ${card.localId}/${card.set.total || ''} ${card.set.name}`.replace(/\s+/g, ' ').trim();
  const url = `https://api.ebay.com/buy/browse/v1/item_summary/search?q=${encodeURIComponent(q)}&category_ids=183454&limit=100&filter=buyingOptions:{FIXED_PRICE}`;
  const d = await getJSON(url, {
    headers: { Authorization: `Bearer ${token}`, 'X-EBAY-C-MARKETPLACE-ID': process.env.EBAY_MARKETPLACE || 'EBAY_FR' },
  }, 2);
  const graded = /\b(psa|bgs|cgc|beckett|pca|ace|graded|grad[ée]e?)\b/i;
  const noise = /\b(lot|proxy|custom|fake|repro|orica|booster|display|etb)\b/i;
  const items = (d.itemSummaries || []).filter((it) => it.price && !graded.test(it.title) && !noise.test(it.title));
  const prices = items.map((it) => Number(it.price.value)).filter((v) => v > 0);
  const data = prices.length
    ? {
        count: prices.length,
        total: d.total || prices.length,
        median: median(prices),
        low: Math.min(...prices),
        currency: items[0].price.currency,
        sample: items.slice(0, 5).map((it) => ({ title: it.title, price: Number(it.price.value), url: it.itemWebUrl })),
      }
    : { count: 0, total: 0, median: null };
  ebayCache.set(card.id, { at: Date.now(), data });
  return data;
}

export function marketLinks(card) {
  const q = `${card.name} ${card.localId} ${card.set.name}`;
  return {
    cardmarket: `https://www.cardmarket.com/fr/Pokemon/Products/Search?searchString=${encodeURIComponent(`${card.name} ${card.set.name}`)}`,
    tcgplayer: card.tcp?.productId ? `https://www.tcgplayer.com/product/${card.tcp.productId}` : `https://www.tcgplayer.com/search/pokemon/product?q=${encodeURIComponent(q)}`,
    ebaySold: `https://www.ebay.fr/sch/i.html?_nkw=${encodeURIComponent(q)}&_sacat=183454&LH_Sold=1&LH_Complete=1`,
    ebaySoldPSA10: `https://www.ebay.com/sch/i.html?_nkw=${encodeURIComponent(q + ' PSA 10')}&_sacat=183454&LH_Sold=1&LH_Complete=1`,
  };
}
