import type { Confidence } from '../../api/types';

export function ConfidenceDetails({ value }: { value: Confidence | null }) {
  if (!value) return <p className="mt-2 text-xs text-muted">Confiance non mesurée</p>;
  return (
    <details className="my-2 text-sm">
      <summary className="cursor-pointer font-semibold text-volt">Confiance de la cote · {value.score}/100</summary>
      <dl className="my-2 space-y-1">
        {value.factors.map((f) => (
          <div key={f.label} className="flex gap-2 justify-between">
            <dt className="text-muted">{f.label}</dt>
            <dd className="font-mono">
              {f.points}/{f.weight}
            </dd>
          </div>
        ))}
      </dl>
      <p className="text-xs text-muted">Qualité des données au dernier calcul. Cet indice ne prédit ni l’authenticité ni la revente.</p>
    </details>
  );
}
