import { opportunity } from '../lib/opportunity';
import { useState } from 'react';
import type { Deal } from '../api/queries';
import { margin, type Costs } from '../lib/margin';
import { eur } from '../lib/format';

const labels: Record<keyof Costs, string> = {
  shipping: 'Livraison à l’achat (€)',
  buyer: 'Frais acheteur (€)',
  sale: 'Revente envisagée (€)',
  rate: 'Commission (%)',
  fixed: 'Autres frais (€)',
  pack: 'Emballage (€)',
  outgoing: 'Port à ta charge (€)',
  target: 'Marge visée (€), facultatif',
};
export function MarginCalculator({ deal }: { deal: Deal }) {
  const [edits, set] = useState<Partial<Costs>>({});
  const fields: Costs = {
    shipping: deal.shipping?.toFixed(2).replace('.', ',') ?? '',
    buyer: '',
    sale: '',
    rate: '',
    fixed: '',
    pack: '',
    outgoing: '',
    target: '',
    ...edits,
  };
  const result = margin(deal.price, fields);
  const rank = opportunity(deal, result.net !== null && result.paid ? result.net / result.paid : null);
  return (
    <>
      <details className="w-full text-sm">
        <summary className="cursor-pointer">
          <strong className="text-volt">Opportunité {rank.score}/100</strong> · poids renseigné {rank.weight} % ·{' '}
          {result.net === null ? 'hors marge' : 'avec simulation'}
        </summary>
        <ul className="grid sm:grid-cols-3 gap-2 my-3">
          {rank.parts.map((p) => (
            <li key={p.label}>
              {p.label} · {p.points.toLocaleString('fr-FR', { maximumFractionDigits: 1 })} / {p.weight}
            </li>
          ))}
        </ul>
        <p className="text-muted">
          Points divisés par le poids renseigné. Le volume reflète les annonces, pas les ventes. Le tri exclut la simulation. Prix demandés, aucun conseil financier.
        </p>
      </details>
      <details className="w-full text-sm">
        <summary className="text-volt cursor-pointer font-semibold">Simuler la marge et le prix d’achat maximal</summary>
        <p className="mt-3 mb-4 text-muted">
          Saisis tes hypothèses, y compris 0 pour les frais absents. Commission sur la revente. Seul le port communiqué par eBay est prérempli. Les saisies restent
          sur cette page.
        </p>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {(Object.keys(labels) as (keyof Costs)[]).map((k) => (
            <label key={k} className="min-w-0">
              {labels[k]}
              <input
                className="mt-1 block w-full scroll-mb-24 rounded-xl border border-line bg-panel-solid px-3 h-11"
                inputMode="decimal"
                placeholder="À saisir"
                value={fields[k]}
                onChange={(e) => set({ ...edits, [k]: e.target.value })}
              />
            </label>
          ))}
        </div>
        <div aria-live="polite" className="mt-4 flex gap-4 flex-wrap tnum">
          <span>
            Coût total <b>{eur(result.paid, 2)}</b>
          </span>
          <span>
            Marge simulée <b className={result.net == null ? '' : result.net > 0 ? 'text-up' : 'text-ember'}>{eur(result.net, 2)}</b>
          </span>
          <span>
            Achat max. hors port <b>{result.maximum != null && result.maximum < 0 ? 'Objectif inaccessible' : eur(result.maximum, 2)}</b>
          </span>
        </div>
        {result.net == null && (
          <p className="mt-2 text-muted">
            Pour calculer la marge, renseigne les sept premiers champs avec des valeurs positives ou nulles, une revente supérieure à zéro et une commission jusqu’à
            100 %.
          </p>
        )}
      </details>
    </>
  );
}
