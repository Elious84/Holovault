// Comparaison de l'évolution de 2 à 5 cartes (en € ou en base 100).
import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useCards, useCompare } from '../api/queries';
import { CompareTable } from './CompareTable';
import { Legend, TimeChart } from '../components/charts/TimeChart';
import { Button, EmptyState, ErrorState, Panel, SectionHeader, Segmented, Skeleton } from '../components/ui/primitives';
import { cardImage } from '../lib/images';
import { eur, pct, priceLabel, dateTime } from '../lib/format';
import type { Segment } from '../api/types';
import { SEGMENTS, PERIODS } from '../lib/labels';

const COLORS = ['#ffd23f', '#38e1ff', '#ff5e7e', '#2ee59d', '#a77bff'];

export default function Compare() {
  const [params, setParams] = useSearchParams();
  const ids = (params.get('ids') ?? '').split(',').filter(Boolean).slice(0, 5);
  const periods = [{ id: '24h' as const, label: '24 h' }, ...PERIODS];
  const period = periods.find((p) => p.id === params.get('period'))?.id ?? '90d';
  const mode = params.get('mode') === 'eur' ? 'eur' : 'base100';
  const update = (k: string) => (v: string) => {
    const p = new URLSearchParams(params);
    p.set(k, v);
    setParams(p, { replace: true });
  };
  const [copy, setCopy] = useState('');
  const [q, setQ] = useState('');

  const segment = (Object.keys(SEGMENTS).find((k) => k === params.get('segment')) as Segment | undefined) ?? 'raw';
  const sugg = useCards({ q, segment,limit: 8, sort: 'score' }, q.trim().length >= 2);
  const cmp = useCompare(ids, period, segment);

  const setIds = (next: string[]) => {
    const p = new URLSearchParams(params);
    if (next.length) p.set('ids', next.join(','));
    else p.delete('ids');
    setParams(p, { replace: true });
  };

  const series = (cmp.data?.series ?? []).map((s, i) => ({
    id: s.card.id,
    label: s.card.name,
    color: COLORS[i % COLORS.length] as string,
    points: s.points.map((p) => ({ t: Date.parse(p.t), v: mode === 'base100' ? (p.base100 ?? 0) : p.v })),
    dots: s.points.length < 30,
  }));
  const plotted = series.filter((s) => s.points.length > 0);

  return (
    <div className="animate-rise space-y-5">
      <SectionHeader
        icon="⚖️"
        title="Comparer des cartes"
        sub="Prix demandés FR hors port, selon l’état choisi. Base 100 au premier point visible. Variation calculée sur la période complète."
      />
      <Panel>
        <div className="flex flex-wrap items-center gap-2">
          {(cmp.data?.series ?? []).map((s, i) => (
            <span key={s.card.id} className="flex items-center gap-2 rounded-full border border-line-2 bg-white/5 py-1 pr-1.5 pl-1 text-sm">
              {s.card.image && <img src={cardImage(s.card.image) ?? ''} alt="" className="h-8 rounded" />}
              <i className="size-2.5 rounded-full" style={{ background: COLORS[i] }} />
              <Link to={`/carte/${encodeURIComponent(s.card.id)}?segment=${segment}`} className="font-semibold hover:underline">
                {s.card.name}
              </Link>
              <span className="text-xs text-muted">{s.card.set.name}</span>
              <button
                aria-label={`Retirer ${s.card.name}`}
                onClick={() => setIds(ids.filter((x) => x !== s.card.id))}
                className="grid size-6 place-items-center rounded-full hover:bg-ball/30"
              >
                ×
              </button>
            </span>
          ))}
          {ids.length < 5 && (
            <div className="relative w-full sm:w-auto">
              <input
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder="+ Ajouter une carte…"
                aria-label="Ajouter une carte à la comparaison"
                className="h-10 w-full rounded-full sm:w-64 border border-line bg-white/5 px-4 text-sm outline-none focus:border-volt"
              />
              {q.trim().length >= 2 && sugg.isLoading && <Skeleton className="h-10" />}
              {q.trim().length >= 2 && sugg.isError && <ErrorState error={sugg.error} retry={() => sugg.refetch()} />}
              {q.trim().length >= 2 && sugg.data && (
                <ul className="absolute top-12 left-0 z-30 w-full overflow-hidden sm:w-80 rounded-2xl border border-line-2 bg-panel-solid shadow-2xl">
                  {sugg.data.items
                    .filter((c) => !ids.includes(c.id))
                    .map((c) => (
                      <li key={c.id}>
                        <button
                          onClick={() => {
                            setIds([...ids, c.id]);
                            setQ('');
                          }}
                          className="flex w-full items-center gap-3 px-3 py-2 text-left text-sm hover:bg-white/5"
                        >
                          {c.image ? <img src={cardImage(c.image) ?? ''} alt="" className="h-10 rounded" /> : <span className="h-10 w-7 rounded bg-white/5" />}
                          <span className="min-w-0 flex-1">
                            <span className="block break-words font-semibold">{c.name}</span>
                            <span className="block break-words text-xs text-muted">
                              {c.set.name} · {c.number}
                            </span>
                          </span>
                          <span className={`tnum font-mono text-xs ${c.price?.median ? '' : 'text-dim'}`}>{priceLabel(c)}</span>
                        </button>
                      </li>
                    ))}
                  {!sugg.data.items.length && <li className="px-3 py-3 text-sm text-muted">Aucune carte suivie ne correspond.</li>}
                </ul>
              )}
            </div>
          )}
        </div>

        <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
          <select
            aria-label="État comparé"
            className="max-w-full rounded-xl border border-line bg-panel-solid p-2"
            value={segment}
            onChange={(e) => update('segment')(e.target.value)}
          >
            {Object.entries(SEGMENTS).map(([id, s]) => (
              <option key={id} value={id}>
                {s.label}
              </option>
            ))}
          </select>
          <Segmented
            label="Unité"
            value={mode}
            onChange={update('mode')}
            options={[
              { id: 'base100', label: 'Base 100' },
              { id: 'eur', label: 'En euros' },
            ]}
          />
          <Segmented label="Période" value={period} onChange={update('period')} options={periods} />
        </div>

        <div className="mt-5">
          {!ids.length ? (
            <EmptyState title="Choisis des cartes à comparer">
              Ajoute jusqu'à 5 cartes avec le champ ci-dessus. La base 100 compare les évolutions quel que soit le prix de départ.
            </EmptyState>
          ) : cmp.isError ? (
            <ErrorState error={cmp.error} retry={() => cmp.refetch()} />
          ) : !cmp.data ? (
            <Skeleton className="h-72" />
          ) : plotted.length ? (
            <>
              <Legend items={plotted.map((s) => ({ label: s.label, color: s.color }))} />
              <TimeChart ariaLabel="Comparaison de cartes" series={plotted} format={(v) => (mode === 'base100' ? v.toFixed(2) : eur(v, 2))} height={320} />
              <div className="mt-5 -mx-2 overflow-x-auto">
                <table className="w-full min-w-[480px] text-sm">
                  <thead>
                    <tr className="text-left text-[11px] tracking-wider text-muted uppercase">
                      <th className="px-3 py-2">Carte</th>
                      <th className="px-3 py-2 text-right">Premier point visible</th>
                      <th className="px-3 py-2 text-right">Dernière cote</th>
                      <th className="px-3 py-2 text-right">Évolution</th>
                    </tr>
                  </thead>
                  <tbody>
                    {cmp.data.series.map((s, i) => {
                      const a = s.points[0]?.v;
                      const b = s.card.price?.median;
                      return (
                        <tr key={s.card.id} className="border-t border-line">
                          <td className="px-3 py-2.5">
                            <span className="mr-2 inline-block size-2.5 rounded-full" style={{ background: COLORS[i] }} />
                            {s.card.name}
                            <small className="block text-muted">{dateTime(s.card.price?.capturedAt ?? s.card.priceCheckedAt)}</small>
                          </td>
                          <td className="tnum px-3 py-2.5 text-right font-mono">{eur(a)}</td>
                          <td className="tnum px-3 py-2.5 text-right font-mono">{eur(b)}</td>
                          <td className="tnum px-3 py-2.5 text-right font-mono">{pct(s.change)}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </>
          ) : (
            <EmptyState title="Pas encore d'historique sur cette période">Ces cartes n'ont pas encore de relevés de prix enregistrés.</EmptyState>
          )}
        </div>
        {ids.length > 0 && (
          <div className="mt-4 flex flex-wrap items-center justify-end gap-3">
            <span role="status">{copy}</span>
            <Button
              size="sm"
              onClick={async () => {
                try {
                  await navigator.clipboard.writeText(location.href);
                  setCopy('Lien copié');
                } catch {
                  setCopy('Copie l’adresse dans la barre du navigateur.');
                }
              }}
            >
              Partager
            </Button>
            <Button size="sm" variant="quiet" onClick={() => setIds([])}>
              Tout retirer
            </Button>
          </div>
        )}
      </Panel>
      {ids.length > 0 &&
        !cmp.isError &&
        cmp.data &&
        (cmp.data.series.length ? (
          <CompareTable series={cmp.data.series} />
        ) : (
          <EmptyState title="Cartes introuvables">Vérifie les identifiants du lien.</EmptyState>
        ))}
    </div>
  );
}
