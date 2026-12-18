import { useMutation } from '@tanstack/react-query';
import { Remote } from './Remote';
import { Button } from '../components/ui/primitives';
import { api } from '../api/client';
export function Push() {
  const m = useMutation({
    mutationFn: async (key: string | null) => {
      if (key && (await Notification.requestPermission()) !== 'granted') throw Error('Autorisation refusée par le navigateur');
      await navigator.serviceWorker.register('/push.js');
      const { pushManager } = await navigator.serviceWorker.ready;
      const existing = await pushManager.getSubscription();
      if (!key) {
        if (existing) {
          await api('/api/me/push', { method: 'DELETE', body: { endpoint: existing.endpoint } });
          await existing.unsubscribe();
        }
        return 'Notifications désactivées sur cet appareil.';
      }
      const sub = existing ?? (await pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key }));
      await api('/api/me/push', { method: 'POST', body: sub.toJSON() });
      return 'Notifications activées sur cet appareil.';
    },
  });
  if (!('serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window)) return <p>Notifications push indisponibles dans ce navigateur.</p>;
  return (
    <Remote<{ key: string | null }> path="/api/me/push">
      {({ key }) => (
        <div className="space-y-2">
          <h3 className="font-bold">Notifications sur cet appareil</h3>
          {key ? (
            <Button disabled={m.isPending} onClick={() => m.mutate(key)}>
              Activer les notifications
            </Button>
          ) : (
            <p>Envoi push non configuré sur le serveur.</p>
          )}{' '}
          <Button variant="quiet" disabled={m.isPending} onClick={() => m.mutate(null)}>
            Désactiver
          </Button>
          <p role="status">{m.isPending ? 'Enregistrement…' : m.error ? 'Échec de la modification. Vérifie les autorisations du navigateur.' : m.data}</p>
        </div>
      )}
    </Remote>
  );
}
