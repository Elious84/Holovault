// HoloVault front-end — vanilla ES modules, no build step
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const app = $('#app');
const px = (u) => (u && u.startsWith('https://assets.tcgdex.net/') ? `/img?u=${encodeURIComponent(u)}` : u || '');

const api = async (path, opts) => {
  const r = await fetch(path, opts);
  if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error || r.statusText);
  return r.json();
};

// ---------- formatting ----------
const eur = (v, d) => (v == null ? '—' : new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'EUR', maximumFractionDigits: d ?? (v >= 100 ? 0 : 2) }).format(v));
const usd = (v) => (v == null ? '—' : new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'USD', maximumFractionDigits: v >= 100 ? 0 : 2 }).format(v));
const pct = (v, d = 1) => (v == null || !isFinite(v) ? '—' : `${v >= 0 ? '+' : ''}${(v * 100).toFixed(d)}%`);
const cls = (v) => (v == null ? 'muted' : v >= 0 ? 'up' : 'down');
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const ago = (iso) => {
  if (!iso) return 'jamais';
  const m = (Date.now() - new Date(iso)) / 6e4;
  if (m < 1) return "à l'instant";
  if (m < 60) return `il y a ${Math.round(m)} min`;
  if (m < 1440) return `il y a ${Math.round(m / 60)} h`;
  return `il y a ${Math.round(m / 1440)} j`;
};

const SIGNALS = {
  strong: { label: 'Achat fort', color: 'var(--s-strong)' },
  buy: { label: 'Achat', color: 'var(--s-buy)' },
  watch: { label: 'À surveiller', color: 'var(--s-watch)' },
  hot: { label: 'Surchauffe', color: 'var(--s-hot)' },
  avoid: { label: 'Éviter', color: 'var(--s-avoid)' },
};
const signalChip = (s) => `<span class="signal sig-${s}">${SIGNALS[s]?.label || s}</span>`;
const scoreBadge = (score, signal, lg = false) =>
  `<div class="score-badge ${lg ? 'lg' : ''}" style="--v:${score};--c:${SIGNALS[signal]?.color}"><b>${score}${lg ? '<small>/ 100</small>' : ''}</b></div>`;

const TYPE_ICON = { Fire: '🔥', Water: '💧', Grass: '🍃', Lightning: '⚡', Psychic: '🔮', Fighting: '👊', Darkness: '🌙', Metal: '⚙️', Dragon: '🐉', Fairy: '✨', Colorless: '⭐' };
const TYPE_GLOW = { Fire: '#ff7b3a', Water: '#3fa1ff', Grass: '#4fc66a', Lightning: '#ffd23f', Psychic: '#c46cff', Fighting: '#d1693c', Darkness: '#7b6cff', Metal: '#b6c2d4', Dragon: '#e0b52f', Fairy: '#ff8ad8', Colorless: '#e3e3ea' };
const typeDots = (types = []) => `<span class="types">${types.map((t) => `<span class="type t-${t}" title="${t}">${TYPE_ICON[t] || ''}</span>`).join('')}</span>`;
const RARITY_FR = {
  'Special illustration rare': 'Illustration spéciale rare', 'Illustration rare': 'Illustration rare', 'Hyper rare': 'Hyper rare',
  'Mega Hyper Rare': 'Méga hyper rare', 'Secret Rare': 'Rare secrète', 'Shiny Ultra Rare': 'Ultra rare chromatique',
  'Shiny rare': 'Rare chromatique', 'Amazing Rare': 'Rare magnifique', 'Rare Holo': 'Holo rare (vintage)', 'Holo Rare VMAX': 'Holo rare VMAX', 'Ultra Rare': 'Ultra rare',
};
const rarityFr = (r) => RARITY_FR[r] || r;

// ---------- watchlist (localStorage) ----------
const WL_KEY = 'holovault.watchlist.v1';
const wl = {
  data: JSON.parse(localStorage.getItem(WL_KEY) || '{}'),
  save() { localStorage.setItem(WL_KEY, JSON.stringify(this.data)); $('#wl-count').textContent = Object.keys(this.data).length; },
  has(id) { return Boolean(this.data[id]); },
  toggle(card) {
    if (this.data[card.id]) { delete this.data[card.id]; toast('Retiré de la collection', '💨'); }
    else { this.data[card.id] = { addedAt: Date.now(), priceAtAdd: card.price ?? card.metrics?.price ?? null, buy: null, qty: 1, alert: null, name: card.name }; toast(`${card.name} ajouté à ta collection`, '⭐'); }
    this.save();
    return this.has(card.id);
  },
  update(id, patch) { if (this.data[id]) { Object.assign(this.data[id], patch); this.save(); } },
};
wl.save();

function toast(msg, icon = '⚡') {
  const t = document.createElement('div');
  t.className = 'toast';
  t.innerHTML = `<span>${icon}</span><span>${esc(msg)}</span>`;
  $('#toasts').append(t);
  setTimeout(() => { t.classList.add('out'); setTimeout(() => t.remove(), 300); }, 2800);
}

// ---------- holo tilt ----------
function bindTilt(root = document) {
  $$('.tcg:not([data-tilt])', root).forEach((el) => {
    el.dataset.tilt = '1';
    const max = Number(el.dataset.max || 14);
    el.addEventListener('pointermove', (e) => {
      const r = el.getBoundingClientRect();
      const x = (e.clientX - r.left) / r.width, y = (e.clientY - r.top) / r.height;
      el.classList.add('tilting');
      el.style.setProperty('--rx', `${(0.5 - y) * max}deg`);
      el.style.setProperty('--ry', `${(x - 0.5) * max}deg`);
      el.style.setProperty('--mx', `${x * 100}%`);
      el.style.setProperty('--my', `${y * 100}%`);
      el.style.setProperty('--o', '1');
    });
    el.addEventListener('pointerleave', () => {
      el.classList.remove('tilting');
      ['--rx', '--ry'].forEach((p) => el.style.setProperty(p, '0deg'));
      el.style.setProperty('--o', '0');
    });
  });
}

const tcg = (c, { hi = false, max } = {}) => `
  <div class="tcg" ${max ? `data-max="${max}"` : ''} style="--glow:${TYPE_GLOW[c.types?.[0]] || '#ffd23f'}">
    <div class="tcg-inner"><div class="tcg-skel"></div>
      <img src="${esc(px(hi ? c.image : c.imageLow || c.image))}" alt="${esc(c.name)}" loading="lazy" decoding="async" onload="this.previousElementSibling?.remove()" onerror="this.style.opacity=0" />
    </div>
  </div>`;

const heartSvg = '<svg viewBox="0 0 24 24"><path fill="currentColor" d="M12 21s-7.5-4.6-9.6-9.2C.9 8.4 3 4.5 6.8 4.5c2.1 0 3.6 1.1 5.2 3 1.6-1.9 3.1-3 5.2-3 3.8 0 5.9 3.9 4.4 7.3C19.5 16.4 12 21 12 21z"/></svg>';

function sparkline(vals, w = 64, h = 22) {
  const v = (vals || []).filter((x) => x > 0);
  if (v.length < 2) return '';
  const min = Math.min(...v), max = Math.max(...v), rng = max - min || 1;
  const pts = v.map((y, i) => `${(i / (v.length - 1)) * w},${h - 2 - ((y - min) / rng) * (h - 4)}`).join(' ');
  const c = v[v.length - 1] >= v[0] ? 'var(--green)' : 'var(--red)';
  return `<svg class="spark" viewBox="0 0 ${w} ${h}"><polyline points="${pts}" fill="none" stroke="${c}" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round"/></svg>`;
}

const tile = (c, i = 0, rank) => `
  <article class="tile" data-id="${esc(c.id)}" style="--i:${i}" tabindex="0" role="button" aria-label="${esc(c.name)}, score ${c.score}">
    ${rank ? `<span class="rank">${rank}</span>` : ''}
    <button class="fav ${wl.has(c.id) ? 'on' : ''}" data-fav="${esc(c.id)}" aria-label="Ajouter à ma collection">${heartSvg}</button>
    <div class="tile-media">${tcg(c)}${scoreBadge(c.score, c.signal)}</div>
    <div class="tile-body">
      <div class="tile-row">${signalChip(c.signal)}${typeDots(c.types)}</div>
      <div class="tile-name" title="${esc(c.name)}">${esc(c.name)}</div>
      <div class="tile-set"><img src="${esc(px(c.set.symbol))}" alt="" onerror="this.remove()"/><span>${esc(c.set.name)} · #${esc(c.localId)}</span></div>
      <div class="tile-row"><span class="price">${eur(c.price)}</span>${sparkline(c.spark) || `<span class="chg ${cls(c.m30)}">${pct(c.m30)}</span>`}</div>
    </div>
  </article>`;

const row = (c, metric = 'm30') => `
  <div class="row" data-id="${esc(c.id)}" tabindex="0" role="button">
    <img src="${esc(px(c.imageLow))}" alt="" loading="lazy" />
    <div style="min-width:0"><div class="n">${esc(c.name)}</div><div class="s">${esc(c.set.name)} · ${rarityFr(c.rarity)}</div></div>
    <div class="r"><span class="price">${eur(c.price)}</span><span class="chg ${cls(c[metric])}">${pct(c[metric])}</span></div>
  </div>`;

// ---------- global delegation ----------
document.addEventListener('click', (e) => {
  const fav = e.target.closest('[data-fav]');
  if (fav) {
    e.stopPropagation();
    const id = fav.dataset.fav;
    const on = wl.toggle(cache.get(id) || { id, name: 'Carte' });
    $$(`[data-fav="${CSS.escape(id)}"]`).forEach((b) => b.classList.toggle('on', on));
    if (route().name === 'watchlist') render(true);
    return;
  }
  const item = e.target.closest('[data-id]');
  if (item && !e.target.closest('a,input,select,button:not([data-id])')) openDetail(item.dataset.id);
});
document.addEventListener('keydown', (e) => {
  if (e.key === 'Enter' && e.target.matches('[data-id]')) openDetail(e.target.dataset.id);
  if (e.key === '/' && !e.target.matches('input,select,textarea')) { e.preventDefault(); openPalette(); }
});

const cache = new Map();
const remember = (list) => list.forEach((c) => cache.set(c.id, c));

// ---------- router ----------
const route = () => {
  const [name = '', ...rest] = location.hash.replace(/^#\/?/, '').split('?')[0].split('/');
  return { name: name || 'home', arg: rest.join('/') };
};
window.addEventListener('hashchange', () => render());

let lastView = null;
async function render(force) {
  const r = route();
  if (r.name === 'card' && r.arg) {
    if (!lastView) { history.replaceState(null, '', '#/'); await render(); history.pushState(null, '', `#/card/${r.arg}`); }
    if (!$('#detail').open) openDetail(decodeURIComponent(r.arg), false);
    return;
  }
  if ($('#detail').open) { skipNext = false; $('#detail').close(); }
  $$('.tabs a').forEach((a) => a.classList.toggle('active', a.dataset.route === r.name));
  const key = location.hash.split('?')[0] || '#/';
  // returning from a card modal to the same view: keep the page (scroll, filters) as is
  if (force !== true && key === lastView && skipNext) { skipNext = false; return; }
  skipNext = false;
  lastView = key;
  const views = { home: viewHome, explore: viewExplore, watchlist: viewWatchlist, method: viewMethod };
  await (views[r.name] || viewHome)();
  app.focus({ preventScroll: true });
}

// ---------- status / sync ----------
let status = null;
async function pollStatus() {
  try {
    const prev = status;
    status = await api('/api/status');
    const s = $('#sync');
    s.hidden = !status.refreshing;
    if (status.refreshing && status.progress) {
      const { step, done, total } = status.progress;
      $('#sync-text').textContent = `${step} · ${done}/${total}`;
      $('#sync-bar').style.width = `${(done / total) * 100}%`;
    }
    if (prev?.refreshing && !status.refreshing) { toast('Marchés synchronisés ✓', '📈'); meta = null; if (!dlg.open) render(true); }
    else if (status.refreshing && !status.updatedAt && route().name === 'home' && status.cards > 0 && (!prev || status.cards - (prev.cards || 0) > 150) && !dlg.open) render(true);
  } catch {}
  setTimeout(pollStatus, status?.refreshing ? 2500 : 60000);
}

const loadingView = (msg = 'Chargement…') => `<div class="empty"><div class="empty-ball"></div><h3>${msg}</h3><p>Les données de marché arrivent.</p></div>`;
const emptyView = (title, text, cta = '') => `<div class="empty view"><div class="empty-ball"></div><h3>${title}</h3><p>${text}</p>${cta}</div>`;

// ---------- HOME ----------
async function viewHome() {
  if (!app.innerHTML.trim()) app.innerHTML = loadingView();
  const d = await api('/api/dashboard');
  if (!d.tracked) {
    app.innerHTML = emptyView('Première synchronisation en cours', 'HoloVault récupère les prix Cardmarket & TCGplayer de près de 2 000 cartes rares. Ça prend 2 à 4 minutes la première fois. La page se met à jour seule.');
    return;
  }
  [d.picks, d.gainers, d.losers, d.arbitrage, d.grails].forEach(remember);
  const hero = d.picks.slice(0, 3);
  const buyCount = d.counts.strong + d.counts.buy;
  app.innerHTML = `
  <div class="view">
    <section class="hero">
      <div>
        <span class="eyebrow"><i></i> Marché en direct · ${ago(d.updatedAt)}</span>
        <h1>Repère les cartes qui vont <em>évoluer</em> avant tout le monde.</h1>
        <p class="lead">HoloVault croise les ventes <b>Cardmarket</b>, le marché US <b>TCGplayer</b> et les annonces <b>eBay</b>, puis note chaque carte rare de 0 à 100 selon son potentiel d'investissement.</p>
        <div class="hero-ctas">
          <a class="btn btn-primary" href="#/explore?signal=strong,buy">⚡ Voir les ${buyCount} opportunités</a>
          <button class="btn btn-ghost" id="hero-search">🔍 Rechercher une carte</button>
        </div>
      </div>
      <div class="hero-stage">${hero.map((c) => `<div class="tcg" data-id="${esc(c.id)}" style="--glow:${TYPE_GLOW[c.types?.[0]] || '#ffd23f'}"><div class="tcg-inner"><img src="${esc(px(c.image))}" alt="${esc(c.name)}"/></div></div>`).join('')}</div>
    </section>

    <div class="stats">
      <div class="stat" style="--c:var(--yellow)"><label>Cartes suivies</label><b>${d.tracked.toLocaleString('fr-FR')}</b><small class="muted">raretés premium</small></div>
      <div class="stat" style="--c:var(--blue)"><label>Indice HoloVault</label><b>${eur(d.index.value, 0)}</b><small class="${cls(d.index.change30)}">${pct(d.index.change30)} sur 30 j</small></div>
      <div class="stat" style="--c:var(--green)"><label>Signaux d'achat</label><b>${buyCount}</b><small class="muted">${d.counts.strong} achat fort · ${d.counts.buy} achat</small></div>
      <div class="stat" style="--c:var(--orange)"><label>En surchauffe</label><b>${d.counts.hot}</b><small class="muted">hausse trop rapide</small></div>
    </div>

    <section class="section">
      <div class="section-head">
        <div><h2><span class="h-icon">🏆</span>Top investissements</h2><p>Meilleurs scores, hors cartes en surchauffe.</p></div>
        <a class="link-btn" href="#/explore">Tout explorer →</a>
      </div>
      <div class="grid">${d.picks.map((c, i) => tile(c, i, i + 1)).join('')}</div>
    </section>

    <section class="section cols">
      <div class="panel"><h3><span class="h-icon">🚀</span>Plus fortes hausses <small class="muted">· 30 j</small></h3>${d.gainers.map((c) => row(c)).join('')}</div>
      <div class="panel"><h3><span class="h-icon">📉</span>Plus fortes baisses <small class="muted">· 30 j</small></h3>${d.losers.map((c) => row(c)).join('')}</div>
      <div class="panel"><h3><span class="h-icon">🌍</span>Écart EU → US</h3><p class="muted" style="margin:-6px 0 8px;font-size:13px">Moins cher sur Cardmarket qu'aux US</p>${d.arbitrage.map((c) => row(c, 'gap')).join('')}</div>
    </section>

    <section class="section">
      <div class="section-head"><div><h2><span class="h-icon">💎</span>Les cartes les plus chères</h2><p>Les cartes les plus chères du marché actuel.</p></div></div>
      <div class="grid">${d.grails.map((c, i) => tile(c, i)).join('')}</div>
    </section>

    <section class="section panel">
      <div class="section-head"><div><h2><span class="h-icon">📊</span>Marché par rareté</h2><p>Prix moyen et variation moyenne sur 30 jours (Cardmarket).</p></div></div>
      <div class="rbars">${(() => { const mx = Math.max(...d.rarities.map((r) => r.avg)); return d.rarities.map((r, i) => `
        <div class="rbar"><span>${rarityFr(r.rarity)} <small class="muted">(${r.n})</small></span><div class="track"><i style="width:${(r.avg / mx) * 100}%;animation-delay:${i * 60}ms"></i></div><span class="mono">${eur(r.avg)}</span><span class="chg ${cls(r.change30)} hide-sm">${pct(r.change30)}</span></div>`).join(''); })()}
      </div>
    </section>
  </div>`;
  $('#hero-search').onclick = openPalette;
  bindTilt(app);
  checkAlerts();
}

// ---------- EXPLORE ----------
let meta = null;
const explore = { q: '', rarity: '', set: '', type: '', signal: '', min: '', max: '', sort: 'score', offset: 0 };

async function viewExplore() {
  const params = new URLSearchParams(location.hash.split('?')[1] || '');
  for (const k of Object.keys(explore)) if (params.has(k)) explore[k] = params.get(k);
  meta ||= await api('/api/meta');
  const opt = (arr, cur, lab = (x) => x, val = (x) => x) => arr.map((x) => `<option value="${esc(val(x))}" ${val(x) === cur ? 'selected' : ''}>${esc(lab(x))}</option>`).join('');
  app.innerHTML = `
  <div class="view">
    <div class="section-head" style="margin-bottom:18px"><div><h2><span class="h-icon">🧭</span>Explorer le marché</h2><p>Filtre, trie et compare toutes les cartes suivies.</p></div></div>
    <div class="filters">
      <label class="field grow"><span>🔍</span><input id="f-q" placeholder="Nom, set, illustrateur…" value="${esc(explore.q)}" /></label>
      <label class="field"><select id="f-rarity"><option value="">Toutes raretés</option>${opt(meta.rarities, explore.rarity, rarityFr)}</select></label>
      <label class="field"><select id="f-set"><option value="">Tous les sets</option>${opt(meta.sets, explore.set, (s) => `${s.name} (${s.n})`, (s) => s.id)}</select></label>
      <label class="field"><select id="f-type"><option value="">Tous types</option>${opt(meta.types, explore.type, (t) => `${TYPE_ICON[t] || ''} ${t}`)}</select></label>
      <label class="field num">€<input id="f-min" type="number" min="0" placeholder="min" value="${esc(explore.min)}" />–<input id="f-max" type="number" min="0" placeholder="max" value="${esc(explore.max)}" /></label>
      <label class="field"><select id="f-sort">${opt([
        ['score', 'Meilleur score'], ['signal', 'Signal'], ['gainers', 'Plus fortes hausses'], ['losers', 'Plus fortes baisses'],
        ['arbitrage', 'Écart EU/US'], ['price', 'Prix décroissant'], ['priceAsc', 'Prix croissant'], ['newest', 'Sets récents'],
      ], explore.sort, (x) => x[1], (x) => x[0])}</select></label>
      <div class="chips" id="f-signal">${Object.entries(SIGNALS).map(([k, s]) => `<button class="chip ${explore.signal.split(',').includes(k) ? 'on' : ''}" data-sig="${k}" style="--c:${s.color}">${s.label}</button>`).join('')}</div>
    </div>
    <p class="result-meta" id="r-meta"></p>
    <div class="grid" id="r-grid"></div>
    <div class="more"><button class="btn btn-ghost" id="r-more" hidden>Charger plus de cartes</button></div>
  </div>`;
  let timer;
  const update = (k, v) => { explore[k] = v; explore.offset = 0; clearTimeout(timer); timer = setTimeout(() => runExplore(false), k === 'q' ? 220 : 0); };
  $('#f-q').oninput = (e) => update('q', e.target.value);
  ['rarity', 'set', 'type', 'sort', 'min', 'max'].forEach((k) => ($(`#f-${k}`).onchange = (e) => update(k, e.target.value)));
  $('#f-signal').onclick = (e) => {
    const b = e.target.closest('[data-sig]'); if (!b) return;
    b.classList.toggle('on');
    update('signal', $$('#f-signal .on').map((x) => x.dataset.sig).join(','));
  };
  $('#r-more').onclick = () => { explore.offset += 48; runExplore(true); };
  await runExplore(false);
}

async function runExplore(append) {
  const p = new URLSearchParams(Object.entries(explore).filter(([, v]) => v !== '' && v != null));
  p.set('limit', 48);
  const r = await api(`/api/cards?${p}`);
  remember(r.items);
  const grid = $('#r-grid');
  if (!grid) return;
  const start = append ? grid.children.length : 0;
  const html = r.items.map((c, i) => tile(c, i)).join('');
  if (append) grid.insertAdjacentHTML('beforeend', html); else grid.innerHTML = html;
  $('#r-meta').textContent = `${r.total.toLocaleString('fr-FR')} carte${r.total > 1 ? 's' : ''} · affichées : ${Math.min(start + r.items.length, r.total)}`;
  $('#r-more').hidden = start + r.items.length >= r.total;
  if (!r.total) grid.innerHTML = emptyView('Aucune carte trouvée', 'Essaie d\'élargir tes filtres, ou cherche n\'importe quelle carte avec la touche /.');
  bindTilt(grid);
  const qs = new URLSearchParams(Object.entries(explore).filter(([k, v]) => v && k !== 'offset' && !(k === 'sort' && v === 'score')));
  history.replaceState(null, '', `#/explore${qs.toString() ? `?${qs}` : ''}`);
}

// ---------- WATCHLIST ----------
async function viewWatchlist() {
  const ids = Object.keys(wl.data);
  if (!ids.length) {
    app.innerHTML = emptyView('Ta collection est vide', 'Clique sur le ❤ d\'une carte pour la suivre, noter ton prix d\'achat et définir une alerte de prix.', '<p><a class="btn btn-primary" href="#/explore">Explorer les cartes</a></p>');
    return;
  }
  app.innerHTML = loadingView('Chargement de ta collection…');
  const r = await api(`/api/cards?ids=${encodeURIComponent(ids.join(','))}&limit=200`);
  remember(r.items);
  const known = new Set(r.items.map((c) => c.id));
  // cards outside the tracked universe: fetch detail live
  const extra = await Promise.all(ids.filter((id) => !known.has(id)).map((id) => api(`/api/card/${encodeURIComponent(id)}`).then((c) => ({ ...c, price: c.metrics.price, m30: c.metrics.m30 })).catch(() => null)));
  const items = [...r.items, ...extra.filter(Boolean)];
  remember(items);
  let invested = 0, value = 0, count = 0;
  for (const c of items) {
    const w = wl.data[c.id]; const q = Number(w.qty) || 0;
    count += q; value += (c.price || 0) * q; invested += (Number(w.buy) || 0) * q;
  }
  const pl = invested ? value - invested : null;
  app.innerHTML = `
  <div class="view">
    <div class="section-head"><div><h2><span class="h-icon">⭐</span>Ma Collection</h2><p>Tes cartes suivies, ton portefeuille et tes alertes. Tout est enregistré dans ce navigateur.</p></div>
      <button class="btn btn-ghost btn-sm" id="export">⬇ Exporter CSV</button></div>
    <div class="portfolio">
      <div class="stat" style="--c:var(--yellow)"><label>Cartes</label><b>${count}</b><small class="muted">${items.length} références</small></div>
      <div class="stat" style="--c:var(--blue)"><label>Valeur actuelle</label><b>${eur(value, 0)}</b><small class="muted">tendance Cardmarket</small></div>
      <div class="stat" style="--c:var(--violet)"><label>Investi</label><b>${invested ? eur(invested, 0) : '—'}</b><small class="muted">renseigne tes prix d'achat</small></div>
      <div class="stat" style="--c:${pl >= 0 ? 'var(--green)' : 'var(--red)'}"><label>Plus-value</label><b class="${cls(pl)}">${pl == null ? '—' : eur(pl, 0)}</b><small class="${cls(pl)}">${invested ? pct(value / invested - 1) : ''}</small></div>
    </div>
    <table class="table">
      <thead><tr><th>Carte</th><th>Score</th><th>Prix</th><th class="hide-sm">30 j</th><th class="hide-sm">Depuis ajout</th><th class="hide-sm">Achat × qté</th><th>Alerte</th><th></th></tr></thead>
      <tbody>${items.sort((a, b) => b.score - a.score).map((c) => {
        const w = wl.data[c.id];
        const since = w.priceAtAdd && c.price ? c.price / w.priceAtAdd - 1 : null;
        const hit = w.alert && c.price && c.price <= Number(w.alert);
        return `<tr data-id="${esc(c.id)}">
          <td><div class="cell-card"><img src="${esc(px(c.imageLow))}" alt=""/><div><b>${esc(c.name)}</b><div class="muted" style="font-size:12px">${esc(c.set.name)} · #${esc(c.localId)}</div></div></div></td>
          <td>${signalChip(c.signal)} <span class="mono">${c.score}</span></td>
          <td class="mono"><b>${eur(c.price)}</b></td>
          <td class="chg ${cls(c.m30)} hide-sm">${pct(c.m30)}</td>
          <td class="chg ${cls(since)} hide-sm">${pct(since)}</td>
          <td class="mono hide-sm">${w.buy ? `${eur(Number(w.buy))} × ${w.qty}` : '<span class="muted">—</span>'}</td>
          <td class="mono">${w.alert ? `<span class="${hit ? 'alert-on' : 'muted'}">${hit ? '🔔 ' : '≤ '}${eur(Number(w.alert))}</span>` : '<span class="muted">—</span>'}</td>
          <td><button class="fav on" style="position:static;opacity:1;transform:none" data-fav="${esc(c.id)}" aria-label="Retirer">${heartSvg}</button></td>
        </tr>`; }).join('')}</tbody>
    </table>
  </div>`;
  $('#export').onclick = () => {
    const lines = [['id', 'nom', 'set', 'score', 'signal', 'prix_eur', 'achat_eur', 'quantite', 'alerte_eur']];
    items.forEach((c) => { const w = wl.data[c.id]; lines.push([c.id, c.name, c.set.name, c.score, c.signal, c.price?.toFixed(2), w.buy || '', w.qty, w.alert || '']); });
    const blob = new Blob([lines.map((l) => l.map((x) => `"${String(x ?? '').replace(/"/g, '""')}"`).join(';')).join('\n')], { type: 'text/csv' });
    const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(blob), download: 'holovault-collection.csv' });
    a.click();
  };
}

function checkAlerts() {
  const ids = Object.keys(wl.data).filter((id) => wl.data[id].alert);
  if (!ids.length) return;
  api(`/api/cards?ids=${encodeURIComponent(ids.join(','))}&limit=200`).then((r) => {
    r.items.forEach((c) => { if (c.price <= Number(wl.data[c.id].alert)) toast(`${c.name} est à ${eur(c.price)} : sous ton alerte !`, '🔔'); });
  }).catch(() => {});
}

// ---------- METHOD ----------
function viewMethod() {
  const F = [
    ['🚀', 'Momentum', '24 %', 'Compare la tendance Cardmarket à ses moyennes de vente sur 1, 7 et 30 jours. Une hausse régulière de 5 à 20 % rapporte le plus de points. Au-delà de +35 % en 7 jours, la carte passe en « Surchauffe » : le risque de correction est fort. Les instantanés quotidiens enregistrés par HoloVault affinent ce calcul avec le temps.'],
    ['💧', 'Liquidité', '14 %', 'Écart entre l\'offre la plus basse et le prix de vente moyen. Un écart serré signifie beaucoup de vendeurs et d\'acheteurs, donc une carte facile à revendre. Une carte sans vente la veille perd des points.'],
    ['🌍', 'Écart EU / US', '12 %', 'Compare le prix Cardmarket (en €) au « Market Price » TCGplayer converti au taux de la BCE. Une carte moins chère en Europe qu\'aux États-Unis est souvent sous-évaluée.'],
    ['💎', 'Rareté', '15 %', 'Les illustrations spéciales rares, les méga hyper rares et les holos vintage sont les plus recherchées par les collectionneurs sur le long terme.'],
    ['⭐', 'Attrait collection', '15 %', 'Les Pokémon icônes (Dracaufeu, Pikachu, Noctali, Mew, Lugia, les évolutions d\'Évoli…) et les dresseuses populaires gardent une demande structurelle.'],
    ['⏳', 'Maturité du set', '12 %', 'Un set de 9 à 36 mois arrive en fin d\'impression : l\'offre se raréfie. Un set de moins de 3 mois est pénalisé, car les réimpressions et les boosters ouverts font baisser les prix.'],
    ['🏷️', 'Tranche de prix', '8 %', 'La tranche de 25 à 400 € est la plus intéressante. En dessous de 3 €, les frais mangent la marge. Au-dessus de 1 500 €, les acheteurs sont rares.'],
  ];
  app.innerHTML = `
  <div class="view">
    <div class="section-head"><div><h2><span class="h-icon">🧪</span>Comment fonctionne le score</h2><p>Un modèle transparent à 7 facteurs, recalculé à chaque synchronisation.</p></div></div>
    <div class="prose">
      <p>Sources : les prix <b>Cardmarket</b> (tendance, moyennes 1/7/30 j, offre la plus basse) et <b>TCGplayer</b> (market price US) viennent de l'API ouverte <b>TCGdex</b>, mise à jour chaque jour. Le taux USD→EUR vient de la <b>BCE</b>. Les annonces <b>eBay</b> sont analysées via l'API officielle Browse si tu ajoutes tes clés. Chaque fiche carte a aussi un lien direct vers les <b>ventes réussies eBay</b> pour vérifier les prix réels.</p>
      <p>Signaux : <span class="signal sig-strong">Achat fort</span> à partir de 74 · <span class="signal sig-buy">Achat</span> à partir de 63 · <span class="signal sig-watch">À surveiller</span> à partir de 50 · <span class="signal sig-avoid">Éviter</span> en dessous · <span class="signal sig-hot">Surchauffe</span> si la hausse est anormale, quel que soit le score.</p>
    </div>
    <div class="method section">${F.map(([i, t, w, p]) => `<div class="panel"><h3><span class="h-icon">${i}</span>${t}<span class="w">${w}</span></h3><p>${p}</p></div>`).join('')}</div>
    <p class="prose section" style="font-size:14px">⚠️ Le score est un outil d'aide à la décision, pas un conseil financier. Le marché des cartes est spéculatif et peu liquide : vérifie toujours les ventes récentes et l'état (grade) de la carte avant d'acheter.</p>
  </div>`;
}

// ---------- DETAIL ----------
const dlg = $('#detail');
var skipNext = false;
dlg.addEventListener('close', () => { if (location.hash.startsWith('#/card/')) { skipNext = true; history.back(); } });
dlg.addEventListener('click', (e) => { if (e.target === dlg) dlg.close(); });

async function openDetail(id, push = true) {
  if (push) history.pushState(null, '', `#/card/${encodeURIComponent(id)}`);
  const pre = cache.get(id);
  dlg.innerHTML = `<button class="close" aria-label="Fermer">×</button><div class="detail-grid"><div class="detail-left">${pre ? tcg(pre, { hi: true, max: 18 }) : '<div class="tcg"><div class="tcg-inner"><div class="tcg-skel"></div></div></div>'}</div><div>${loadingView('Analyse des marchés…')}</div></div>`;
  $('.close', dlg).onclick = () => dlg.close();
  if (!dlg.open) dlg.showModal();
  bindTilt(dlg);
  let c;
  try { c = await api(`/api/card/${encodeURIComponent(id)}`); }
  catch (e) { $('.detail-grid > div:last-child', dlg).innerHTML = emptyView('Carte introuvable', esc(e.message)); return; }
  const m = c.metrics, cm = c.cm || {}, tp = c.tcp;
  cache.set(c.id, { ...c, price: m.price, m30: m.m30 });
  const w = wl.data[c.id];
  const FLAB = { momentum: ['🚀', 'Momentum'], liquidity: ['💧', 'Liquidité'], arbitrage: ['🌍', 'Écart EU/US'], rarity: ['💎', 'Rareté'], appeal: ['⭐', 'Attrait'], maturity: ['⏳', 'Maturité du set'], price: ['🏷️', 'Tranche de prix'] };
  const fcol = (v) => (v >= 75 ? 'var(--green)' : v >= 55 ? 'var(--cyan)' : v >= 40 ? 'var(--yellow)' : 'var(--orange)');
  const e = c.ebay;
  dlg.innerHTML = `
  <button class="close" aria-label="Fermer">×</button>
  <div class="detail-grid">
    <div class="detail-left">
      ${tcg(c, { hi: true, max: 18 })}
      <button class="btn ${w ? 'btn-ghost' : 'btn-primary'}" id="d-fav" style="justify-content:center">${w ? '✓ Dans ma collection' : '❤ Suivre cette carte'}</button>
      <div class="own" id="d-own" ${w ? '' : 'hidden'}>
        <h4>💼 Mon portefeuille</h4>
        <div class="inputs">
          <label>Achat €<input type="number" step="0.01" min="0" id="o-buy" value="${esc(w?.buy ?? '')}" placeholder="0,00"/></label>
          <label>Quantité<input type="number" min="1" id="o-qty" value="${esc(w?.qty ?? 1)}"/></label>
          <label>Alerte ≤ €<input type="number" step="0.01" min="0" id="o-alert" value="${esc(w?.alert ?? '')}" placeholder="—"/></label>
        </div>
      </div>
    </div>
    <div>
      <div class="d-head">
        ${scoreBadge(c.score, c.signal, true)}
        <div class="d-title">
          <div style="display:flex;gap:8px;align-items:center;margin-bottom:6px">${signalChip(c.signal)}${typeDots(c.types)}</div>
          <h2>${esc(c.name)}</h2>
          <div class="meta">
            <span>${c.set.symbol ? `<img src="${esc(px(c.set.symbol))}" alt="" onerror="this.remove()">` : ''}${esc(c.set.name)} · #${esc(c.localId)}${c.set.total ? `/${c.set.total}` : ''}</span>
            <span class="tag">${rarityFr(c.rarity)}</span>
            ${c.set.releaseDate ? `<span>Sorti le ${new Date(c.set.releaseDate).toLocaleDateString('fr-FR', { month: 'long', year: 'numeric', day: 'numeric' })}</span>` : ''}
            ${c.illustrator ? `<span>🎨 ${esc(c.illustrator)}</span>` : ''}
          </div>
        </div>
      </div>

      <div class="markets">
        <div class="market" style="--c:var(--blue)">
          <div class="src"><span>🇪🇺 Cardmarket</span><span class="chg ${cls(m.m30)}">${pct(m.m30)} · 30 j</span></div>
          <div class="big">${eur(cm.trend)}</div>
          <dl><dt>Moy. 1 j</dt><dd>${eur(cm.avg1)}</dd><dt>Moy. 7 j</dt><dd>${eur(cm.avg7)}</dd><dt>Moy. 30 j</dt><dd>${eur(cm.avg30)}</dd><dt>Offre min.</dt><dd>${eur(cm.low)}</dd></dl>
          <p style="margin:10px 0 0"><a href="${esc(c.links.cardmarket)}" target="_blank" rel="noopener">Voir sur Cardmarket ↗</a></p>
        </div>
        <div class="market" style="--c:var(--violet)">
          <div class="src"><span>🇺🇸 TCGplayer</span><span class="chg ${cls(m.gap)}" title="Écart vs Cardmarket">${pct(m.gap)} vs EU</span></div>
          <div class="big">${tp ? usd(tp.market) : '—'}</div>
          <dl><dt>≈ en euros</dt><dd>${eur(m.tcpEur)}</dd><dt>Bas</dt><dd>${tp ? usd(tp.low) : '—'}</dd><dt>Médian</dt><dd>${tp ? usd(tp.mid) : '—'}</dd><dt>Variante</dt><dd style="font-family:var(--body)">${esc(tp?.variant || '—')}</dd></dl>
          <p style="margin:10px 0 0"><a href="${esc(c.links.tcgplayer)}" target="_blank" rel="noopener">Voir sur TCGplayer ↗</a></p>
        </div>
        <div class="market" style="--c:var(--yellow)">
          <div class="src"><span>🛒 eBay</span><span>${e?.count ? `${e.count} annonces` : ''}</span></div>
          ${e?.median ? `<div class="big">${e.currency === 'EUR' ? eur(e.median) : usd(e.median)}</div><p class="ebay-note">Prix médian des annonces actives non gradées.</p>
            <div class="ebay-list">${e.sample.slice(0, 3).map((s) => `<a href="${esc(s.url)}" target="_blank" rel="noopener"><span>${esc(s.title)}</span><span class="mono">${s.price}</span></a>`).join('')}</div>`
          : `<div class="big muted">—</div><p class="ebay-note">${c.ebayEnabled ? (c.ebayError ? `Erreur eBay : ${esc(c.ebayError)}` : 'Aucune annonce correspondante.') : 'Ajoute tes clés API eBay dans <code>.env</code> pour voir les annonces en direct.'}</p>`}
          <p style="margin:10px 0 0;display:grid;gap:4px"><a href="${esc(c.links.ebaySold)}" target="_blank" rel="noopener">Ventes réussies eBay ↗</a><a href="${esc(c.links.ebaySoldPSA10)}" target="_blank" rel="noopener">Ventes réussies PSA 10 ↗</a></p>
        </div>
      </div>

      <div class="chart-wrap">
        <div class="chart-head"><h4>Évolution du prix</h4>
          <div class="legend"><span style="--c:var(--yellow)"><i></i>Cardmarket</span><span style="--c:var(--violet)"><i></i>TCGplayer (€)</span></div></div>
        <div id="chart"></div>
      </div>

      <p class="h-sub">Détail du score</p>
      <div class="factors">${Object.entries(c.factors).map(([k, v]) => `
        <div class="factor"><div class="fl"><span>${FLAB[k][0]} ${FLAB[k][1]} <small>· ${Math.round(c.weights[k] * 100)} %</small></span><b class="mono">${v}</b></div><div class="track"><i style="width:${v}%;--c:${fcol(v)}"></i></div></div>`).join('')}
      </div>
      <div class="insights">
        <div><p class="h-sub" style="margin-top:14px">Points forts</p><ul class="pos">${c.reasons.map((r) => `<li>${esc(r)}</li>`).join('') || '<li class="muted">Aucun signal positif marquant</li>'}</ul></div>
        <div><p class="h-sub" style="margin-top:14px">Points de vigilance</p><ul class="neg">${c.warnings.map((r) => `<li>${esc(r)}</li>`).join('') || '<li class="muted">Aucun risque majeur détecté</li>'}</ul></div>
      </div>
      ${m.fair ? `<p class="muted" style="font-size:13px;margin-top:20px">Valeur de référence multi-marchés : <b class="mono" style="color:var(--text)">${eur(m.fair)}</b> (${pct(m.upside)} vs prix actuel) · Taux USD→EUR ${c.fx.rate?.toFixed(4)} (${esc(c.fx.source || '')})</p>` : ''}
    </div>
  </div>`;
  $('.close', dlg).onclick = () => dlg.close();
  bindTilt(dlg);
  drawChart($('#chart', dlg), c);
  $('#d-fav').onclick = (ev) => {
    const on = wl.toggle({ id: c.id, name: c.name, price: m.price });
    ev.currentTarget.className = `btn ${on ? 'btn-ghost' : 'btn-primary'}`;
    ev.currentTarget.textContent = on ? '✓ Dans ma collection' : '❤ Suivre cette carte';
    $('#d-own').hidden = !on;
    $$(`[data-fav="${CSS.escape(c.id)}"]`).forEach((b) => b.classList.toggle('on', on));
  };
  [['o-buy', 'buy'], ['o-qty', 'qty'], ['o-alert', 'alert']].forEach(([el, k]) => ($(`#${el}`).onchange = (ev) => { wl.update(c.id, { [k]: ev.target.value || null }); toast('Enregistré', '💾'); }));
}

// ---------- SVG chart ----------
function drawChart(el, c) {
  const DAY = 864e5, now = Date.now();
  const cm = c.cm || {};
  let A = c.history.filter((h) => h[1]).map((h) => ({ t: new Date(h[0]).getTime(), v: h[1] }));
  const B = c.history.filter((h) => h[2]).map((h) => ({ t: new Date(h[0]).getTime(), v: h[2] }));
  let note = '';
  if (A.length < 4) {
    // Not enough local snapshots yet: rebuild the curve from Cardmarket rolling averages
    const pts = [[30, cm.avg30], [7, cm.avg7], [1, cm.avg1], [0, cm.trend]].filter((p) => p[1]).map(([d, v]) => ({ t: now - d * DAY, v }));
    A = [...pts.filter((p) => !A.some((a) => Math.abs(a.t - p.t) < DAY / 2)), ...A].sort((x, y) => x.t - y.t);
    note = 'Courbe reconstruite à partir des moyennes Cardmarket (30 j, 7 j, 1 j, tendance). Les relevés quotidiens d\'HoloVault s\'y ajoutent automatiquement.';
  }
  if (A.length < 2 && B.length < 2) { el.innerHTML = '<p class="muted" style="padding:20px">Pas encore assez de données de prix.</p>'; return; }
  const W = 760, H = 230, P = { l: 52, r: 14, t: 14, b: 26 };
  const all = [...A, ...B];
  const t0 = Math.min(...all.map((p) => p.t)), t1 = Math.max(...all.map((p) => p.t));
  let v0 = Math.min(...all.map((p) => p.v)), v1 = Math.max(...all.map((p) => p.v));
  const pad = (v1 - v0) * 0.15 || v1 * 0.1; v0 = Math.max(0, v0 - pad); v1 += pad;
  const x = (t) => P.l + ((t - t0) / (t1 - t0 || 1)) * (W - P.l - P.r);
  const y = (v) => H - P.b - ((v - v0) / (v1 - v0 || 1)) * (H - P.t - P.b);
  const path = (S) => S.map((p, i) => `${i ? 'L' : 'M'}${x(p.t).toFixed(1)},${y(p.v).toFixed(1)}`).join('');
  const area = (S) => `${path(S)}L${x(S[S.length - 1].t)},${H - P.b}L${x(S[0].t)},${H - P.b}Z`;
  const ticks = Array.from({ length: 4 }, (_, i) => v0 + ((v1 - v0) * i) / 3);
  const dates = Array.from({ length: 4 }, (_, i) => t0 + ((t1 - t0) * i) / 3);
  el.innerHTML = `
    <svg class="chart" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" role="img" aria-label="Graphique du prix">
      <defs><linearGradient id="ga" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="#ffd23f" stop-opacity=".35"/><stop offset="1" stop-color="#ffd23f" stop-opacity="0"/></linearGradient></defs>
      ${ticks.map((v) => `<line x1="${P.l}" x2="${W - P.r}" y1="${y(v)}" y2="${y(v)}" stroke="rgba(255,255,255,.06)"/><text x="${P.l - 8}" y="${y(v) + 4}" text-anchor="end">${v >= 100 ? Math.round(v) : v.toFixed(1)}€</text>`).join('')}
      ${dates.map((t) => `<text x="${x(t)}" y="${H - 6}" text-anchor="middle">${new Date(t).toLocaleDateString('fr-FR', { day: '2-digit', month: 'short' })}</text>`).join('')}
      ${A.length > 1 ? `<path d="${area(A)}" fill="url(#ga)"/><path d="${path(A)}" fill="none" stroke="#ffd23f" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round" pathLength="1" style="stroke-dasharray:1;stroke-dashoffset:1;animation:draw 1.2s var(--ease) forwards"/>` : ''}
      ${B.length > 1 ? `<path d="${path(B)}" fill="none" stroke="#a77bff" stroke-width="2" stroke-dasharray="5 4"/>` : ''}
      ${A.map((p) => `<circle cx="${x(p.t)}" cy="${y(p.v)}" r="3.5" fill="#0b0f2c" stroke="#ffd23f" stroke-width="2"/>`).join('')}
      <g id="tip" style="display:none"><line class="tip-line" y1="${P.t}" y2="${H - P.b}"/><rect rx="8" height="26" fill="#1d2463" stroke="rgba(255,255,255,.2)"/><text fill="#fff" style="fill:#fff;font-size:12px"></text></g>
      <rect x="${P.l}" y="0" width="${W - P.l - P.r}" height="${H}" fill="transparent" id="hit"/>
    </svg>${note ? `<p class="muted" style="font-size:12px;margin:4px 0 6px">${note}</p>` : ''}`;
  if (!document.getElementById('draw-kf')) document.head.insertAdjacentHTML('beforeend', '<style id="draw-kf">@keyframes draw{to{stroke-dashoffset:0}}</style>');
  const svg = $('svg', el), tip = $('#tip', svg), hit = $('#hit', svg);
  hit.addEventListener('pointermove', (ev) => {
    const r = svg.getBoundingClientRect();
    const tx = ((ev.clientX - r.left) / r.width) * W;
    const near = A.reduce((b, p) => (Math.abs(x(p.t) - tx) < Math.abs(x(b.t) - tx) ? p : b), A[0]);
    const nx = x(near.t);
    tip.style.display = '';
    $('line', tip).setAttribute('x1', nx); $('line', tip).setAttribute('x2', nx);
    const label = `${new Date(near.t).toLocaleDateString('fr-FR', { day: '2-digit', month: 'short' })} · ${eur(near.v)}`;
    const tw = label.length * 7 + 16, rx = Math.min(Math.max(nx - tw / 2, P.l), W - P.r - tw);
    const rect = $('rect', tip); rect.setAttribute('x', rx); rect.setAttribute('y', P.t); rect.setAttribute('width', tw);
    const t = $('text', tip); t.setAttribute('x', rx + 8); t.setAttribute('y', P.t + 17); t.textContent = label;
  });
  hit.addEventListener('pointerleave', () => (tip.style.display = 'none'));
}

// ---------- Search palette ----------
const pal = $('#palette'), palQ = $('#palette-q'), palR = $('#palette-results');
$('#open-search').onclick = openPalette;
pal.addEventListener('click', (e) => { if (e.target === pal) pal.close(); });
function openPalette() {
  pal.showModal(); palQ.value = ''; palQ.focus();
  palR.innerHTML = '<div class="hint">Cherche n\'importe quelle carte Pokémon (noms anglais) : Charizard, Umbreon, Pikachu…<br/>Elle sera notée en direct, même si elle n\'est pas dans le radar.</div>';
}
let palTimer, palSeq = 0;
palQ.addEventListener('input', () => {
  clearTimeout(palTimer);
  const q = palQ.value.trim();
  if (q.length < 2) return;
  palR.innerHTML = '<div class="hint"><span class="mini-ball spin" style="display:inline-block"></span></div>';
  palTimer = setTimeout(async () => {
    const seq = ++palSeq;
    const res = await api(`/api/search?q=${encodeURIComponent(q)}`).catch(() => []);
    if (seq !== palSeq) return;
    palR.innerHTML = res.length ? res.map((c) => `
      <button class="p-item" data-pid="${esc(c.id)}"><img src="${esc(px(c.image + '/low.webp'))}" alt="" loading="lazy"/><span>${esc(c.name)}</span><small>${esc(c.id)} ${c.tracked ? '· 📈' : ''}</small></button>`).join('')
      : '<div class="hint">Aucun résultat. Essaie le nom anglais (ex. « Umbreon » pour Noctali).</div>';
  }, 260);
});
palR.addEventListener('click', (e) => {
  const b = e.target.closest('[data-pid]'); if (!b) return;
  pal.close(); openDetail(b.dataset.pid);
});

// ---------- boot ----------
render();
pollStatus();
