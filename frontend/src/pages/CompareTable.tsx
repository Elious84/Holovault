import { ConfidenceDetails } from '../components/cards/ConfidenceDetails';
import { useSearchParams } from 'react-router-dom';
import type { CompareSeries, Segment } from '../api/types';
import { eur, pct, dateTime } from '../lib/format';
import { premium } from '../lib/grading';
import { SEGMENTS, SIGNALS } from '../lib/labels';
import { download } from '../lib/csv';
import { Button, Panel } from '../components/ui/primitives';

const metrics = ['median', 'min', 'max', 'offers', 'change7d', 'change30d', 'score'] as const;
const headers = ['Carte', 'Médiane', 'Min.', 'Max.', 'Offres', '7 j', '30 j', 'Score', 'Signal'];
const states: Segment[] = ['raw', 'raw_nm', 'graded_9', 'graded_10','graded_other'];
function values({ card: c }: CompareSeries) {
  const p = c.price;
  return [c.name, ...metrics.map((k) => (k === 'score' ? c.score.score : (p?.[k] ?? null))), SIGNALS[c.score.signal].label];
}
const style = 'rounded-xl border border-line bg-panel-solid p-2 ml-2 max-w-44';
export function CompareTable({ series }: { series: CompareSeries[] }) {
  const [params, set] = useSearchParams();
  const change = (key: string, value: string) => {
    const p = new URLSearchParams(params);
    p.set(key, value);
    set(p, { replace: true });
  };
  const col = Number(params.get('sort')) || 0;
  const desc = params.get('dir') === 'desc';
  const base = params.get('base') === 'raw' ? 'raw' : 'raw_nm';
  const cost = params.get('cost') || '';
  const rows = series.map((s) => ({ s, cells: values(s) }));
  const best = metrics.map((_, i) => {
    const nums = rows.flatMap((r) => (typeof r.cells[i + 1] === 'number' ? [Number(r.cells[i + 1])] : []));
    return nums.length > 1 ? (i < 3 ? Math.min : Math.max)(...nums) : null;
  });
  if (params.has('sort'))
    rows.sort((a, b) => {
      const x = a.cells[col],
        y = b.cells[col];
      if (x == null || y == null) return Number(x == null) - Number(y == null);
      return (desc ? -1 : 1) * (typeof x === 'number' && typeof y === 'number' ? x - y : String(x).localeCompare(String(y), 'fr'));
    });
  function exportComparison() {
    download('comparaison', [
      [
        'Carte',
        'Extension',
        'Numéro',
        'État',
        'Médiane EUR',
        'Min EUR',
        'Max EUR',
        'Offres',
        '7 j %',
        '30 j %',
        'Score de la sélection',
        'Signal de la sélection',
        'Référence',
        'Écart EUR',
        'Écart %',
        'Coût EUR',
        'Prime nette EUR',
        'Relevé UTC',
      ],
      ...rows.flatMap(({ s }) =>
        states.map((k) => {
          const p = s.segments[k];
          const diff = premium(s.segments[base]?.median ?? null, p?.median ?? null, cost ? Number(cost) : null);
          return [
            s.card.name,
            s.card.set.name,
            s.card.number,
            SEGMENTS[k].label,
            p?.median,
            p?.min,
            p?.max,
            p?.offers,
            p?.change7d == null ? null : p.change7d * 100,
            p?.change30d == null ? null : p.change30d * 100,
            k === s.card.price?.segment ? s.card.score.score : null,
            k === s.card.price?.segment ? SIGNALS[s.card.score.signal].label : '',
            SEGMENTS[base].label,
            diff?.gross,
            diff ? diff.ratio * 100 : null,
            cost ? Number(cost) : null,
            k.startsWith('graded') ? diff?.net : null,
            p?.capturedAt,
          ];
        }),
      ),
    ]);
  }
  return (
    <>
      <Panel>
        <Button className="float-right" size="sm" onClick={exportComparison}>
          Exporter en CSV
        </Button>
        <h2 className="font-display text-2xl">Cotes non gradées</h2>
        <p className="clear-both pt-2 mb-4 text-sm text-muted">
          Prix demandés hors port. ★ indique le prix le plus bas, le plus d’offres, la plus forte variation ou le score le plus élevé.
        </p>
        <div className="overflow-x-auto" tabIndex={0} role="region" aria-label="Cotes comparées">
          <table className="w-full text-right text-sm tnum">
            <thead>
              <tr>
                {headers.map((h, i) => (
                  <th key={h} className="first:text-left" aria-sort={params.has('sort') && col === i ? (desc ? 'descending' : 'ascending') : 'none'}>
                    <button
                      className="p-3 whitespace-nowrap hover:text-volt"
                      onClick={() => {
                        const p = new URLSearchParams(params);
                        p.set('sort', String(i));
                        p.set('dir', params.has('sort') && i === col && !desc ? 'desc' : 'asc');
                        set(p, { replace: true });
                      }}
                    >
                      {h} {params.has('sort') && i === col ? (desc ? '↓' : '↑') : '↕'}
                    </button>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map(({ s, cells }) => (
                <tr className="border-t border-line" key={s.card.id}>
                  {cells.map((v, i) => {
                    const win = v != null && best[i - 1] === v;
                    return (
                      <td key={i} className={'p-3 whitespace-nowrap first:text-left ' + (win ? 'text-up font-bold' : '')}>
                        {win ? '★ ' : ''}
                        {v == null ? (i === 1 ? 'Sans cote FR' : '—') : typeof v === 'string' ? v : i < 4 ? eur(v, 2) : i === 5 || i === 6 ? pct(v) : v}
                        {i === 0 && (
                          <div className="text-xs text-muted">
                            {s.card.set.name} · {s.card.number}
                            {s.card.score.score !== null && (
                              <p className="max-w-52 whitespace-normal">
                                {s.card.score.warnings[0] ?? s.card.score.reasons[0] ?? 'Liquidité ' + s.card.score.factors?.liquidity + '/100'}
                              </p>
                            )}
                          </div>
                        )}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Panel>
      <Panel>
        <h2 className="font-display text-2xl">Prime de gradation</h2>
        <div className="my-4 flex flex-wrap gap-4 text-sm">
          <label>
            Référence
            <select className={style} value={base} onChange={(e) => change('base', e.target.value)}>
              <option value="raw_nm">Quasi neuve</option>
              <option value="raw">Non gradée</option>
            </select>
          </label>
          <label>
            Coût par carte (€)
            <input type="number" min="0" step=".01" placeholder="À saisir" className={style} value={cost} onChange={(e) => change('cost', e.target.value)} />
          </label>
        </div>
        <p className="text-sm text-muted">
          Prime nette = écart de médiane moins le coût saisi. Une prime positive suppose d’obtenir la note indiquée et de vendre au prix demandé, avant frais de
          vente.
        </p>
        {rows.map(({ s }) => (
          <section key={s.card.id} className="mt-5">
            <h3 className="font-bold">
              {s.card.name} · {s.card.set.name} · {s.card.number}
            </h3>
            <div className="grid gap-3 mt-2 sm:grid-cols-2 lg:grid-cols-4">
              {states.map((k) => {
                const price = s.segments[k];
                const diff = premium(s.segments[base]?.median ?? null, price?.median ?? null, cost.trim() ? Number(cost) : null);
                return (
                  <div key={k} className="border-l-2 border-line pl-3 text-sm">
                    <div className="text-muted">
                      {SEGMENTS[k].label}
                      {k === base ? ' · référence' : ''}
                    </div>
                    {!price?.median ? (
                      'Sans cote FR'
                    ) : (
                      <>
                        <strong className="text-lg">{eur(price.median, 2)}</strong>
                        <ConfidenceDetails value={price.confidence} />
                        <div className="text-xs text-muted">
                          {dateTime(price.capturedAt)} · {price.offers} offres
                        </div>
                        {k !== base &&
                          (diff ? (
                            <>
                              <p>
                                Écart {eur(diff.gross, 2)} ({pct(diff.ratio)})
                              </p>
                              {k.startsWith('graded') && <p className="font-bold">Prime nette {eur(diff.net, 2)}</p>}
                            </>
                          ) : (
                            <p>Référence sans cote FR</p>
                          ))}
                      </>
                    )}
                  </div>
                );
              })}
            </div>
          </section>
        ))}
      </Panel>
    </>
  );
}
