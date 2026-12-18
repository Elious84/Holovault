import { Link } from 'react-router-dom';
import { useMutation } from '@tanstack/react-query';
import { api } from '../api/client';
import { useMe } from '../api/queries';
import { Remote } from './Remote';
import { Button, Panel } from '../components/ui/primitives';
import { SEGMENTS } from '../lib/labels';
export function Radar({ params }: { params: URLSearchParams }) {
  const me = useMe();
  const m = useMutation({
    mutationFn: (id: string) => {
      const q = new URLSearchParams(params);
      q.delete('sort');
      return id ? api('/api/me/radar/' + id, { method: 'DELETE' }) : api('/api/me/radar', { method: 'POST', body: Object.fromEntries(q) });
    },
  });
  if (!me.data?.user)
    return (
      <Link className="text-volt" to="/connexion" state={{ from: '/bonnes-affaires?' + params }}>
        Se connecter pour créer un radar
      </Link>
    );
  return (
    <details>
      <summary className="cursor-pointer font-bold text-volt">Mon radar privé</summary>
      <Remote<{ id: string; filters: string }[]> path="/api/me/radar">
        {(rows, reload) => (
          <Panel className="p-4 space-y-3">
            <p>
              Enregistre les filtres ci-dessus. Remise minimale de 15 %. Seules les nouvelles annonces vérifiées déclenchent une alerte dans ta collection. Budget
              hors port.
            </p>
            <Button disabled={m.isPending} onClick={() => m.mutate('', { onSuccess: reload })}>
              Enregistrer cette recherche
            </Button>
            {m.error && <p role="alert">{m.error.message}</p>}
            {rows.length ? (
              rows.map((r) => {
                const q = new URLSearchParams(JSON.parse(r.filters));
                const state = q.get('segment') as keyof typeof SEGMENTS;
                return (
                  <div className="flex flex-wrap gap-3 items-center" key={r.id}>
                    <Link className="underline" to={'/bonnes-affaires?' + q}>
                      {[q.get('set'), q.get('rarity'), SEGMENTS[state]?.label, q.get('max') && q.get('max') + ' € max.', q.get('discount') + ' % min.']
                        .filter(Boolean)
                        .join(' · ')}
                    </Link>
                    <Button variant="quiet" disabled={m.isPending} onClick={() => m.mutate(r.id, { onSuccess: reload })}>
                      Supprimer
                    </Button>
                  </div>
                );
              })
            ) : (
              <p>Aucune recherche enregistrée</p>
            )}
          </Panel>
        )}
      </Remote>
    </details>
  );
}
