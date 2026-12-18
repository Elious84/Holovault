import { Remote } from './Remote';
import { SectionHeader, Panel, EmptyState } from '../components/ui/primitives';
import { pct } from '../lib/format';
const labels = { top: 'Meilleurs scores', momentum: 'Dynamique positive', value: 'Décote relative', hot: 'Surchauffe' };
type Outcome = { horizon: number; cohort: keyof typeof labels; measured: number; pending: number; missed: number; median: number | null; rising: number };
export default function Results() {
  return (
    <Remote<Outcome[]> path="/api/market/results">
      {(rows) => (
        <>
          <SectionHeader title="Résultats des sélections" sub="Évolution des prix demandés en France · cartes non gradées · aucun conseil financier" />
          <p>
            Chaque sélection quotidienne compte une fois par carte et par catégorie. Une même carte peut revenir plusieurs jours. On compare sa médiane initiale au
            premier relevé exploitable dans les 24 h suivant chaque échéance. Ces variations ne mesurent pas un bénéfice de revente.
          </p>
          {!rows.length ? (
            <EmptyState title="Aucune sélection enregistrée">Le suivi débute au prochain cycle de marché exploitable, hors démonstration.</EmptyState>
          ) : (
            [30, 60, 90].map((n) => (
              <section key={n}>
                <h2 className="text-xl font-bold mb-3">À {n} jours</h2>
                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                  {rows
                    .filter((r) => r.horizon === n)
                    .map((r) => (
                      <Panel className="p-4" key={r.cohort}>
                        <h3>{labels[r.cohort]}</h3>
                        <p className="text-lg font-semibold my-2">{r.median === null ? 'Aucune mesure' : 'Médiane ' + pct(r.median)}</p>
                        <p>
                          {r.measured} mesures · {r.rising} en hausse
                        </p>
                        <p className="text-sm text-muted">
                          {r.pending} en attente · {r.missed} sans cote FR
                        </p>
                      </Panel>
                    ))}
                </div>
              </section>
            ))
          )}
        </>
      )}
    </Remote>
  );
}
