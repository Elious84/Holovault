import type { Factor, Period, Segment, Signal } from '../api/types';

export const SIGNALS: Record<Signal, { label: string; color: string; hint: string }> = {
  strong: { label: 'Achat fort', color: 'var(--color-s-strong)', hint: 'Score ≥ 74 · 15 offres · confiance ≥ 80 · moins de 24 h · historique 30 j' },
  buy: { label: 'Achat', color: 'var(--color-s-buy)', hint: 'Score ≥ 63' },
  watch: { label: 'À surveiller', color: 'var(--color-s-watch)', hint: 'Score ≥ 50' },
  hot: { label: 'Surchauffe', color: 'var(--color-s-hot)', hint: 'Hausse anormalement rapide' },
  avoid: { label: 'Éviter', color: 'var(--color-s-avoid)', hint: 'Score < 50' },
  unpriced: { label: 'Sans cote FR', color: 'var(--color-dim)', hint: 'Aucune annonce française exploitable' },
};

export const SEGMENTS: Record<Segment, { label: string; short: string; hint: string }> = {
  raw: { label: 'Non gradée hors quasi neuve', short: 'Non gradée', hint: 'Cartes non gradées sans mention quasi neuve' },
  raw_nm: { label: 'Non gradée — quasi neuve', short: 'Quasi neuve', hint: 'Titre annonçant « NM », « mint », « neuve »…' },
  graded_10: { label: 'Gradée 10', short: 'Gradée 10', hint: 'PSA, PCA, CGC… note 10' },
  graded_9: { label: 'Gradée 9 / 9,5', short: 'Gradée 9', hint: 'Note 9 ou 9,5' },
  graded_other: { label: 'Gradée ≤ 8,5', short: 'Gradée ≤ 8,5', hint: 'Autres notes explicites' },
};

export const PERIODS: { id: Period; label: string }[] = [
  { id: '7d', label: '7 j' },
  { id: '30d', label: '30 j' },
  { id: '90d', label: '90 j' },
  { id: '1y', label: '1 an' },
  { id: 'all', label: 'Tout' },
];

export const FACTORS: Record<Factor, { label: string; icon: string; text: string }> = {
  momentum: { label: 'Tendance', icon: '🚀', text: 'Évolution de la médiane française sur 30 jours. Une hausse régulière de 5 à 20 % rapporte le plus ; au-delà de +35 % en 7 jours, la carte passe en « Surchauffe ».' },
  liquidity: { label: 'Liquidité', icon: '💧', text: "Nombre d'annonces françaises et dispersion de leurs prix : une carte très proposée, à des prix proches, se revend facilement." },
  rarity: { label: 'Rareté', icon: '💎', text: 'Les illustrations spéciales rares, méga hyper rares et holos anciennes sont les plus recherchées sur la durée.' },
  appeal: { label: 'Attrait', icon: '⭐', text: 'Pokémon emblématiques (Dracaufeu, Pikachu, Noctali, Mew…) et dresseuses populaires : une demande structurelle.' },
  maturity: { label: "Âge de l'extension", icon: '⏳', text: "Une extension de 9 à 36 mois arrive en fin d'impression : l'offre se raréfie. Moins de 3 mois : réimpressions et boosters ouverts font baisser les prix." },
  price: { label: 'Tranche de prix', icon: '🏷️', text: 'La tranche 25-400 € est la plus intéressante ; sous 3 €, les frais mangent la marge ; au-delà de 1 500 €, les acheteurs sont rares.' },
};

export const TYPE_ICON: Record<string, string> = {
  Feu: '🔥', Eau: '💧', Plante: '🍃', Électrique: '⚡', Psy: '🔮', Combat: '👊', Obscurité: '🌙', Métal: '⚙️', Dragon: '🐉', Fée: '✨', Incolore: '⭐',
};
export const TYPE_COLOR: Record<string, string> = {
  Feu: '#ff7b3a', Eau: '#3fa1ff', Plante: '#4fc66a', Électrique: '#ffd23f', Psy: '#c46cff', Combat: '#d1693c', Obscurité: '#7b6cff', Métal: '#b6c2d4', Dragon: '#e0b52f', Fée: '#ff8ad8', Incolore: '#e3e3ea',
};
