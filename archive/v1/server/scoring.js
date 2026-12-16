// HoloVault investment score: transparent multi-factor model (0-100)
const clamp = (v, a = 0, b = 100) => Math.max(a, Math.min(b, v));
const lerp = (x, x0, x1, y0, y1) => y0 + ((clamp(x, Math.min(x0, x1), Math.max(x0, x1)) - x0) / (x1 - x0)) * (y1 - y0);

export const WEIGHTS = {
  momentum: 0.24,
  liquidity: 0.14,
  arbitrage: 0.12,
  rarity: 0.15,
  appeal: 0.15,
  maturity: 0.12,
  price: 0.08,
};

const RARITY = {
  'Mega Hyper Rare': 100,
  'Special illustration rare': 95,
  'Rare Holo': 85, // vintage holos (WOTC)
  'Hyper rare': 78,
  'Shiny Ultra Rare': 75,
  'Illustration rare': 72,
  'Secret Rare': 70,
  'Amazing Rare': 66,
  'Holo Rare VMAX': 62,
  'Shiny rare': 55,
  'Ultra Rare': 50,
};

const TIER1 = ['charizard', 'pikachu', 'umbreon', 'mew', 'mewtwo', 'lugia', 'rayquaza', 'gengar', 'eevee', 'sylveon', 'espeon', 'greninja', 'gardevoir', 'blastoise', 'venusaur', 'dragonite', 'snorlax', 'giratina', 'arceus', 'ho-oh', 'gyarados'];
const TIER2 = ['vaporeon', 'jolteon', 'flareon', 'leafeon', 'glaceon', 'mimikyu', 'lucario', 'tyranitar', 'alakazam', 'celebi', 'jirachi', 'darkrai', 'zekrom', 'reshiram', 'moltres', 'zapdos', 'articuno', 'dragapult', 'garchomp', 'ceruledge', 'squirtle', 'charmander', 'bulbasaur', 'psyduck', 'lapras', 'mimikyu', 'latias', 'latios', 'kyogre', 'groudon', 'dialga', 'palkia', 'suicune', 'entei', 'raikou', 'scizor', 'metagross', 'salamence', 'ninetales', 'arcanine', 'pikachu', 'iono', 'lillie', 'marnie', 'cynthia', 'erika', 'misty', 'acerola', 'serena', 'n\'s', 'miriam', 'penny', 'nemona', 'zoroark', 'terapagos', 'koraidon', 'miraidon', 'roaring moon', 'iron valiant', 'pecharunt', 'hydreigon', 'kingdra', 'clefairy', 'jigglypuff', 'togepi', 'magikarp', 'ditto', 'cubone', 'lucario'];

function appealScore(card) {
  const n = card.name.toLowerCase();
  if (TIER1.some((k) => n.includes(k))) return { v: 100, tier: 'Icône' };
  if (TIER2.some((k) => n.includes(k))) return { v: 76, tier: 'Très demandé' };
  if (card.category === 'Trainer') return { v: 62, tier: 'Dresseur' };
  return { v: 42, tier: 'Standard' };
}

function monthsSince(date) {
  if (!date) return null;
  return (Date.now() - new Date(date).getTime()) / (30.44 * 24 * 3600e3);
}

const pct = (v) => `${v >= 0 ? '+' : ''}${(v * 100).toFixed(1)}%`;

/** Linear regression slope (%/day) from snapshot history [[date, eur]] */
function historySlope(hist) {
  const pts = (hist || []).filter((h) => h[1] > 0);
  if (pts.length < 7) return null;
  const t0 = new Date(pts[0][0]).getTime();
  const xs = pts.map((p) => (new Date(p[0]).getTime() - t0) / 864e5);
  const ys = pts.map((p) => Math.log(p[1]));
  const mx = xs.reduce((a, b) => a + b) / xs.length;
  const my = ys.reduce((a, b) => a + b) / ys.length;
  let num = 0, den = 0;
  xs.forEach((x, i) => { num += (x - mx) * (ys[i] - my); den += (x - mx) ** 2; });
  return den ? Math.exp(num / den) - 1 : null; // daily growth rate
}

export function scoreCard(card, fx, hist) {
  const cm = card.cm || {};
  const reasons = [];
  const warnings = [];
  const usdEur = fx?.rate || 0.93;
  const tcpEur = card.tcp?.market ? card.tcp.market * usdEur : null;
  const price = cm.trend || cm.avg || tcpEur || 0;

  // 1) Momentum (Cardmarket rolling averages)
  const m30 = cm.trend && cm.avg30 ? cm.trend / cm.avg30 - 1 : null;
  const m7 = cm.avg7 && cm.avg30 ? cm.avg7 / cm.avg30 - 1 : null;
  const m1 = cm.avg1 && cm.avg7 ? cm.avg1 / cm.avg7 - 1 : null;
  let momentum = 50;
  if (m30 !== null) {
    if (m30 < 0) momentum = lerp(m30, -0.3, 0, 12, 52);
    else if (m30 <= 0.2) momentum = lerp(m30, 0, 0.2, 52, 96);
    else momentum = lerp(m30, 0.2, 0.6, 96, 45);
    if (m30 > 0.03) reasons.push(`Tendance Cardmarket ${pct(m30)} vs moyenne 30 j`);
    if (m30 < -0.08) warnings.push(`Prix en baisse (${pct(m30)} vs moy. 30 j)`);
  }
  const slope = historySlope(hist);
  if (slope !== null) {
    const monthly = (1 + slope) ** 30 - 1;
    momentum = clamp(momentum * 0.6 + lerp(monthly, -0.2, 0.2, 10, 95) * 0.4);
    if (monthly > 0.04) reasons.push(`Historique HoloVault : ${pct(monthly)} / mois`);
  }
  const overheated = (m7 !== null && m7 > 0.35) || (m1 !== null && m1 > 0.5) || (m30 !== null && m30 > 0.45);
  if (overheated) warnings.push('Hausse très rapide : risque de correction (hype)');

  // 2) Liquidity / market depth (spread lowest offer vs average sale)
  let liquidity = 45;
  if (cm.low && cm.avg) {
    const spread = 1 - cm.low / cm.avg;
    liquidity = clamp(100 - spread * 130);
    if (spread < 0.2) reasons.push('Marché liquide : offres serrées autour du prix moyen');
    if (spread > 0.5) warnings.push('Écart offre/vente important : marché peu profond');
  }
  if (!cm.avg1) liquidity = clamp(liquidity - 12);

  // 3) Cross-market arbitrage (US TCGplayer vs EU Cardmarket)
  let arbitrage = 50;
  let gap = null;
  const rawGap = tcpEur && cm.trend ? tcpEur / cm.trend - 1 : null;
  // |gap| this large usually means the two markets list different variants/editions: ignore it
  if (rawGap !== null && (rawGap > 0.9 || rawGap < -0.6)) warnings.push('Prix EU et US difficilement comparables (variante ou édition différente ?)');
  else if (rawGap !== null) {
    gap = rawGap;
    arbitrage = clamp(50 + gap * 140);
    if (gap > 0.12) reasons.push(`Sous-coté en Europe : ${pct(gap)} moins cher que le marché US`);
    if (gap < -0.25) warnings.push(`Plus cher en Europe qu'aux US (${pct(gap)})`);
  }

  // 4) Rarity
  const rarity = RARITY[card.rarity] ?? 45;
  if (rarity >= 85) reasons.push(`Rareté premium : ${card.rarity}`);

  // 5) Collector appeal
  const ap = appealScore(card);
  if (ap.v >= 76) reasons.push(`Pokémon/dresseur très recherché (${ap.tier})`);

  // 6) Set maturity (print-run lifecycle)
  const age = monthsSince(card.set.releaseDate);
  let maturity = 60;
  if (age !== null) {
    if (age < 3) { maturity = 28; warnings.push('Set très récent : réimpressions et offre abondante'); }
    else if (age < 9) maturity = 55;
    else if (age < 36) { maturity = 92; reasons.push('Set en fin de cycle d\'impression : l\'offre se raréfie'); }
    else if (age < 96) maturity = 76;
    else { maturity = 72; reasons.push('Carte vintage : demande historique établie'); }
  }

  // 7) Price band (sweet spot for collectors)
  let priceS = 50;
  if (price < 3) priceS = 15;
  else if (price < 10) priceS = 45;
  else if (price < 25) priceS = 68;
  else if (price < 400) priceS = 88;
  else if (price < 1500) priceS = 72;
  else priceS = 58;

  const factors = { momentum, liquidity, arbitrage, rarity, appeal: ap.v, maturity, price: priceS };
  let score = Object.entries(WEIGHTS).reduce((s, [k, w]) => s + factors[k] * w, 0);
  if (overheated) score -= 10;
  if (!card.cm) score -= 8;
  score = Math.round(clamp(score));

  let signal;
  if (overheated) signal = 'hot';
  else if (score >= 74) signal = 'strong';
  else if (score >= 63) signal = 'buy';
  else if (score >= 50) signal = 'watch';
  else signal = 'avoid';

  // Multi-market reference value (EUR) & upside to it
  const refs = [cm.trend, cm.avg30, cm.avg7, tcpEur].filter(Boolean);
  const fair = refs.length ? refs.reduce((a, b) => a + b) / refs.length : null;
  const upside = fair && price ? fair / price - 1 : null;

  return {
    score,
    signal,
    factors: Object.fromEntries(Object.entries(factors).map(([k, v]) => [k, Math.round(v)])),
    metrics: { price, tcpEur, m30, m7, m1, gap, fair, upside, ageMonths: age, appealTier: ap.tier, slope },
    reasons: reasons.slice(0, 5),
    warnings,
  };
}
