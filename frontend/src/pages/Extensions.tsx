import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Remote } from './Remote';
import { SectionHeader, inputCls } from '../components/ui/primitives';
import { eur, pct } from '../lib/format';
type Movement = { change: number | null; count: number };
type SetRow = { id: string; name: string; total: number; priced: number; offers: number; median: number | null; week: Movement; month: Movement };
export default function Extensions() {
  const [period, choose] = useState<'week' | 'month'>('week');
  const [text, set] = useState('');
  return (
    <Remote<SetRow[]> path="/api/market/extensions">
      {(rows) => {
        const visible = rows.filter((x) => x.name.toLowerCase().includes(text.toLowerCase()));
        return (
          <>
            <SectionHeader title="Carte thermique des extensions" sub="Prix demandés non gradés · relevés sur 14 jours · aucun conseil financier" />
            <div className="grid sm:grid-cols-2 gap-3">
              <label>
                Extension
                <input className={inputCls} type="search" value={text} onChange={(e) => set(e.target.value)} />
              </label>
              <label>
                Variation médiane
                <select className={inputCls} value={period} onChange={(e) => choose(e.target.value === 'week' ? 'week' : 'month')}>
                  <option value="week">7 jours</option>
                  <option value="month">30 jours</option>
                </select>
              </label>
            </div>
            <p className="text-sm text-muted">
              La couleur indique le sens et l’intensité du mouvement. La couverture porte sur le catalogue suivi. Ouvre une extension pour explorer ses cartes.
            </p>
            {!visible.length ? (
              <p>Aucune extension trouvée</p>
            ) : (
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {visible.map((s) => {
                  const { change, count } = s[period];
                  return (
                    <Link
                      key={s.id}
                      to={'/explorer?set=' + encodeURIComponent(s.id)}
                      className="panel block p-5 hover:underline"
                      style={{
                        backgroundColor: change
                          ? 'rgba(' + (change > 0 ? '36,196,137' : '248,104,80') + ',' + Math.min(0.42, 0.08 + Math.abs(change)) + ')'
                          : undefined,
                      }}
                    >
                      <h2 className="font-bold">{s.name}</h2>
                      <strong className="text-xl tnum">{change === null ? 'Variation indisponible' : pct(change)}</strong> · {count} comparables
                      <p>
                        {s.median === null ? 'Sans cote FR' : 'Médiane ' + eur(s.median, 2)} · {s.offers} offres
                      </p>
                      <p className="text-sm">
                        {s.priced} / {s.total} cartes cotées
                      </p>
                    </Link>
                  );
                })}
              </div>
            )}
          </>
        );
      }}
    </Remote>
  );
}
