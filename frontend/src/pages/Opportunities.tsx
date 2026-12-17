import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useMeta, useOpportunities } from '../api/queries';
import { Panel, SectionHeader, EmptyState, ErrorState, Skeleton } from '../components/ui/primitives';
import { eur, pct } from '../lib/format';
import { SIGNALS } from '../lib/labels';
import { cardImage } from '../lib/images';
const lists = [
  ['top', 'Meilleurs scores', 'Hors surchauffe'],
  ['momentum', 'Hausse et liquidité', 'Hausse à 7 et 30 jours avec au moins 10 offres'],
  ['value', 'Décote relative', 'Au moins 20 % sous la médiane de cinq autres cartes ou plus de même rareté et extension'],
  ['hot', 'Surchauffe à éviter', 'Hausse supérieure à 35 % sur 7 jours ou 50 % sur 30 jours'],
] as const;
export function Opportunities() {
  const [filters, set] = useState<Record<string, string>>({});
  const result = useOpportunities(filters);
  const meta = useMeta();
  function field(k: string) {
    return {
      value: filters[k] ?? '',
      className: 'block mt-1 px-3 h-11 w-full rounded-xl border border-line bg-panel-solid text-ink',
      onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => set({ ...filters, [k]: e.target.value }),
    };
  }
  return (
    <section id="interessantes" className="mt-9 scroll-mt-24">
      <SectionHeader
        title="Cartes intéressantes"
        sub="Cotes non gradées des 14 derniers jours. La liquidité est mesurée ici par le nombre d’offres, sans garantie de revente."
      />
      {meta.isError ? (
        <ErrorState error={meta.error} retry={() => meta.refetch()} />
      ) : !meta.data ? (
        <Skeleton className="h-20" />
      ) : (
        <div className="grid sm:grid-cols-2 lg:grid-cols-5 gap-3 text-sm text-muted">
          <label>
            Budget max. (€)
            <input type="number" min="0" step=".01" placeholder="Illimité" {...field('max')} />
          </label>
          <label>
            Extension
            <select {...field('set')}>
              <option value="">Toutes</option>
              {meta.data.sets.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          </label>
          <label>
            Rareté
            <select {...field('rarity')}>
              <option value="">Toutes</option>
              {meta.data.rarities.map((s) => (
                <option key={s}>{s}</option>
              ))}
            </select>
          </label>
          <label>
            Signal
            <select {...field('signal')}>
              <option value="">Tous</option>
              {Object.entries(SIGNALS)
                .filter(([id]) => id !== 'unpriced')
                .map(([id, s]) => (
                  <option key={id} value={id}>
                    {s.label}
                  </option>
                ))}
            </select>
          </label>
          <label>
            Offres min.
            <input type="number" min="0" placeholder="Toutes" {...field('offers')} />
          </label>
        </div>
      )}
      {result.isError ? (
        <ErrorState error={result.error} retry={() => result.refetch()} />
      ) : (
        <div className="grid lg:grid-cols-2 gap-5 mt-5">
          {lists.map(([id, title, description]) => (
            <Panel key={id}>
              <h3 className="text-xl font-display">{title}</h3>
              <p className="mb-3 text-sm text-muted">{description}</p>
              {!result.data ? (
                <Skeleton className="h-32" />
              ) : !result.data[id].length ? (
                <EmptyState title="Aucune carte admissible">Ajuste les filtres ou attends de nouveaux relevés.</EmptyState>
              ) : (
                <div className="max-h-96 overflow-y-auto">
                  {result.data[id].map(({ card: c, discount }) => {
                    const p = c.price!;
                    const reason =
                      id === 'value'
                        ? pct(-discount! / 100) + ' face aux cartes comparables'
                        : id === 'momentum'
                          ? pct(p.change7d) + ' sur 7 j et ' + pct(p.change30d) + ' sur 30 j'
                          : id === 'hot'
                            ? 'Hausse rapide avec risque de correction'
                            : (c.score.reasons[0] ?? c.score.warnings[0] ?? 'Liquidité ' + c.score.factors?.liquidity + '/100 avec ' + p.offers + ' offres');
                    return (
                      <Link
                        key={c.id}
                        className="flex items-center gap-3 py-3 border-t border-line hover:bg-white/5 focus-visible:outline-volt focus-visible:-outline-offset-2"
                        to={'/carte/' + encodeURIComponent(c.id)}
                      >
                        {c.image && <img loading="lazy" alt="" src={cardImage(c.image) ?? ''} className="w-11 rounded" />}
                        <div className="flex-1 min-w-0">
                          <strong>{c.name}</strong>{' '}
                          <span className="text-xs text-muted">
                            {c.set.name} · {c.number}
                          </span>
                          <p className="text-sm">{reason}.</p>
                          {c.score.warnings
                            .filter((w) => w !== reason)
                            .slice(0, 1)
                            .map((w) => (
                              <p key={w} className="text-xs text-ember">
                                {w}
                              </p>
                            ))}
                        </div>
                        <div className="text-right text-sm">
                          <b>{eur(p.median, 2)}</b>
                          <div className="text-muted">{p.offers} offres</div>
                          <div>
                            {SIGNALS[c.score.signal].label} · {c.score.score}/100
                          </div>
                        </div>
                      </Link>
                    );
                  })}
                </div>
              )}
            </Panel>
          ))}
        </div>
      )}
    </section>
  );
}
