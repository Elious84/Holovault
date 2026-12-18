// Prévision statistique : historique réel + médiane prévue + zone d'incertitude (80 %), scénarios, confiance.
import { useMemo, useState } from 'react';
import { useForecast, useHistory } from '../../api/queries';
import type { Segment } from '../../api/types';
import { Legend, TimeChart } from '../../components/charts/TimeChart';
import { Change, ErrorState, Panel, SectionHeader, Segmented, Skeleton } from '../../components/ui/primitives';
import { cx } from '../../components/ui/cx';
import { dateTime, eur, pct } from '../../lib/format';

export function ForecastSection({ id, segment }: { id: string; segment: Segment }) {
  const f = useForecast(id, segment);
  const h = useHistory(id, segment, 'all');
  const [horizon, setHorizon] = useState<'7' | '30' | '90'>('30');

  const progress = f.data?.history;
  const required = progress?.minObservations ?? 8;
  const span = progress?.minSpanDays ?? 14;
  const chart = useMemo(() => {
    const data = f.data;
    if (!data || data.status !== 'ok') return null;
    const hz = data.horizons.find((x) => String(x.days) === horizon && x.available) ?? data.horizons.filter((x) => x.available).pop();
    if (!hz?.path) return null;
    const last = Date.parse(data.currentAt ?? hz.path[0]?.t ?? '');
    const lookback = Math.max(hz.days * 2, 30) * 864e5;
    const hist = (h.data?.points ?? [])
      .filter((p) => p.median !== null && Date.parse(p.t) >= last - lookback)
      .map((p) => ({ t: Date.parse(p.t), v: p.median as number }));
    return {
      hz,
      last,
      hist,
      med: hz.path.map((p) => ({ t: Date.parse(p.t), v: p.median })),
      band: hz.path.map((p) => ({ t: Date.parse(p.t), lo: p.low, hi: p.high })),
    };
  }, [f.data, h.data, horizon]);

  return (
    <Panel className="mt-6">
      <SectionHeader icon="🔮" title="Prévision du prix" sub="Modèle statistique appliqué à l'historique réel de la carte. Une estimation, jamais une certitude." />
      {f.isError ? (
        <ErrorState error={f.error} retry={() => f.refetch()} />
      ) : !f.data ? (
        <Skeleton className="h-72" />
      ) : f.data.status === 'insufficient' ? (
        <div className="space-y-4 text-sm">
          <h3 className="font-bold text-ink">Prévision à 7 jours en attente</h3>
          <p>{f.data.currentAt ? 'Dernière médiane observée le ' + dateTime(f.data.currentAt) + ' · ' + eur(f.data.current, 2) : 'Sans cote FR pour cet état'}</p>
          {progress && (
            <div className="grid gap-4 sm:grid-cols-2">
              {(
                [
                  ['Jours distincts avec cote', progress.observations, required],
                  ['Durée couverte en jours', progress.spanDays, span],
                ] as const
              ).map(([label, value, max]) => (
                <label className="block" key={label}>
                  {label} · {value} / {max}
                  <progress className="block w-full mt-2 accent-volt" value={Math.min(value, max)} max={max} />
                </label>
              ))}
            </div>
          )}
          <p className="text-muted">
            {progress && progress.observations >= required && progress.spanDays >= span
              ? f.data.reason
              : 'Seul le dernier prix exploitable de chaque jour UTC compte. Les deux conditions doivent être réunies avec une cote récente.'}
          </p>
          <p className="text-muted">Les projections à 30 et 90 jours nécessitent respectivement 30 et 90 jours d’historique.</p>
        </div>
      ) : (
        <>
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <Segmented
              label="Horizon"
              value={chart ? (String(chart.hz.days) as typeof horizon) : horizon}
              onChange={setHorizon}
              options={f.data.horizons.filter((x) => x.available).map((x) => ({ id: String(x.days) as '7' | '30' | '90', label: `${x.days} jours` }))}
            />
            {f.data.confidence && (
              <span
                className={cx(
                  'rounded-full border px-3 py-1 text-[13px] font-bold',
                  f.data.confidence.label === 'élevée' && 'border-up/40 bg-up/10 text-up',
                  f.data.confidence.label === 'moyenne' && 'border-volt/40 bg-volt/10 text-volt',
                  f.data.confidence.label === 'faible' && 'border-ember/40 bg-ember/10 text-ember',
                )}
                title={f.data.confidence.reasons.join('\n')}
              >
                Confiance {f.data.confidence.label} · {f.data.confidence.score}/100
              </span>
            )}
          </div>

          {h.isError ? (
            <ErrorState error={h.error} retry={() => h.refetch()} />
          ) : !h.data ? (
            <Skeleton className="h-64" />
          ) : (
            chart && (
              <>
                <Legend
                  items={[
                    { label: 'Prix réel (médiane FR)', color: '#ffd23f' },
                    { label: 'Prévision (scénario neutre)', color: '#38e1ff', dashed: true },
                    { label: 'Fourchette probable à 80 %', color: '#38e1ff', band: true },
                  ]}
                />
                <TimeChart
                  ariaLabel="Prix réel et prévision"
                  series={[
                    { id: 'hist', label: 'Réel', color: '#ffd23f', points: chart.hist, dots: chart.hist.length < 30 },
                    { id: 'fc', label: 'Prévision', color: '#38e1ff', points: chart.med, dashed: true },
                  ]}
                  bands={[{ id: 'band', color: '#38e1ff', points: chart.band }]}
                  marker={{ t: chart.last, label: 'Dernier relevé' }}
                  format={(v) => eur(v, v >= 100 ? 0 : 2)}
                />
              </>
            )
          )}

          <div className="mt-5 -mx-2 overflow-x-auto">
            <table className="w-full min-w-[520px] text-sm">
              <thead>
                <tr className="text-left text-[11px] tracking-wider text-muted uppercase">
                  <th className="px-3 py-2">Horizon</th>
                  <th className="px-3 py-2 text-right">Baissier (10 %)</th>
                  <th className="px-3 py-2 text-right">Neutre</th>
                  <th className="px-3 py-2 text-right">Haussier (90 %)</th>
                  <th className="px-3 py-2 text-right">vs actuel</th>
                </tr>
              </thead>
              <tbody>
                {f.data.horizons.map((x) => (
                  <tr key={x.days} className="border-t border-line">
                    <td className="px-3 py-2.5 font-semibold">{x.days} jours</td>
                    {x.available ? (
                      <>
                        <td className="tnum px-3 py-2.5 text-right font-mono text-down">{eur(x.low)}</td>
                        <td className="tnum px-3 py-2.5 text-right font-mono font-bold">{eur(x.median)}</td>
                        <td className="tnum px-3 py-2.5 text-right font-mono text-up">{eur(x.high)}</td>
                        <td className="px-3 py-2.5 text-right">
                          <Change value={x.changeMedian} />
                        </td>
                      </>
                    ) : (
                      <td colSpan={4} className="px-3 py-2.5 text-right text-xs text-dim">
                        Indisponible : {x.reason}
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="mt-2 text-xs text-dim">
            Prix actuel : {eur(f.data.current)}. Dans 8 cas sur 10 environ, le prix devrait rester entre les scénarios baissier et haussier si le marché se comporte
            comme par le passé.
          </p>

          <div className="mt-5 grid gap-3 md:grid-cols-3">
            <Info title="Validation sur le passé">
              {f.data.backtest ? (
                <>
                  Erreur moyenne à 7 jours : <b className="text-ink">{pct(f.data.backtest.mape)}</b>
                  <br />
                  Prix réel dans la fourchette : <b className="text-ink">{Math.round(f.data.backtest.coverage80 * 100)} %</b> des {f.data.backtest.tests} tests
                </>
              ) : (
                'Pas encore assez de recul pour tester le modèle sur le passé.'
              )}
            </Info>
            <Info title="Offre (annonces FR)">
              {f.data.supply?.trend ? (
                <>
                  Offre en <b className="text-ink">{f.data.supply.trend}</b> sur 30 jours ({pct(f.data.supply.change30d, 0)}).
                  <br />
                  {f.data.supply.offersNow} annonces au dernier relevé.
                </>
              ) : (
                "Évolution de l'offre mesurable après 30 jours de relevés."
              )}
            </Info>
            <Info title="Saisonnalité et volumes">{f.data.seasonality.reason} Les volumes de ventes ne sont pas publiés par eBay.</Info>
          </div>
          <ul className="mt-4 grid gap-1 text-xs text-dim">
            {f.data.notes.map((n) => (
              <li key={n}>• {n}</li>
            ))}
          </ul>
        </>
      )}
    </Panel>
  );
}

function Info({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="rounded-xl border border-line bg-white/[0.03] px-4 py-3 text-[13px] leading-relaxed text-muted">
      <p className="mb-1 text-[11px] font-bold tracking-wider text-muted uppercase">{title}</p>
      {children}
    </div>
  );
}
