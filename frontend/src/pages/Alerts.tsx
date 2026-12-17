import { Link } from 'react-router-dom';
import { useAlerts, useAlertSettings } from '../api/queries';
import { Panel, Button, Skeleton, ErrorState } from '../components/ui/primitives';
import { dateTime, eur } from '../lib/format';
import { SEGMENTS } from '../lib/labels';

export function Alerts({ user }: { user: number }) {
  const q = useAlerts(user);
  const edit = useAlertSettings();
  if (q.isError) return <ErrorState error={q.error} retry={() => q.refetch()} />;
  if (!q.data) return <Skeleton className="h-32" />;
  const { items, email, unread, smtp } = q.data;
  return (
    <Panel className="mb-5">
      <div className="flex items-center flex-wrap gap-3 justify-between">
        <h2 className="font-display text-2xl">
          Notifications · {unread} non lue{unread === 1 ? '' : 's'}
        </h2>
        {unread > 0 && (
          <Button size="sm" disabled={edit.isPending} onClick={() => edit.mutate({ read: true })}>
            Tout marquer comme lu
          </Button>
        )}
      </div>
      <p className="my-2 text-sm text-muted">
        Dès le prochain relevé de l’état suivi, tu recevras une alerte au seuil choisi et pour chaque nouvelle annonce à −15 % ou mieux. Prix demandés hors port.
      </p>
      {smtp || email ? (
        <label className="flex items-center gap-2">
          <input type="checkbox" checked={email} disabled={edit.isPending} onChange={(e) => edit.mutate({ email: e.target.checked })} />
          Recevoir aussi les alertes par email sur mon adresse de compte
        </label>
      ) : (
        <p className="text-sm text-muted">Envoi par email indisponible sur ce serveur.</p>
      )}
      {edit.isError && <p role="alert">{edit.error.message}</p>}
      {!items.length ? (
        <p className="mt-3">Aucune notification pour l’instant.</p>
      ) : (
        <ul className="mt-4 max-h-72 overflow-auto">
          {items.map((n) => (
            <li key={n.card_id + n.event_key} className="flex gap-2 flex-wrap items-center border-t border-line py-3 text-sm">
              {!n.seen && <b className="text-volt">Nouveau</b>}
              <Link className="font-bold underline" to={'/carte/' + encodeURIComponent(n.card_id)}>
                {n.name}
              </Link>
              {SEGMENTS[n.segment].label} · {n.price==null?"Annonce non confirmée":eur(n.price, 2)}
              {n.url ? (
                <a href={n.url} className="text-volt underline" rel="noopener noreferrer" target="_blank">
                  Bonne affaire eBay ↗
                </a>
              ) : (
                n.threshold!==null?'Seuil atteint · ' + eur(n.threshold, 2):null
              )}
              <time className="text-muted ml-auto">{dateTime(n.created_at)}</time>
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}
