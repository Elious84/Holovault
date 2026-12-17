import type { Deal } from '../api/queries';
type Input = Pick<Deal, 'confidence' | 'discount' | 'captured_at' | 'offers'>;
export function opportunity(d: Input, roi: number | null = null, now = Date.now()) {
  const parts: { label: string; weight: number; points: number }[] = [];
  function add(label: string, weight: number, ratio: number | null) {
    if (ratio !== null && Number.isFinite(ratio)) parts.push({ label, weight, points: weight * Math.max(0, Math.min(1, ratio)) });
  }
  const id = d.confidence?.factors[1];
  add('Décote', 30, d.discount / 100);
  add('Confiance', 25, d.confidence ? d.confidence.score / 100 : null);
  const age = now - Date.parse(d.captured_at);
  add('Fraîcheur', 15, age >= 0 ? 1 - age / 21600000 : null);
  add('Marge sur coût', 15, roi);
  add('Activité · volume d’offres', 10, d.offers / 20);
  add('Identification', 5, id ? id.points / id.weight : null);
  const weight = parts.reduce((s, p) => s + p.weight, 0);
  return { weight, parts, score: Math.round((parts.reduce((s, p) => s + p.points, 0) * 100) / weight) };
}
