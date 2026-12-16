// Mise à jour automatique des données de marché ; le compte et la saisie en cours ne sont jamais touchés.
//  - En local : événements du serveur (SSE), rechargement dès la fin d'un cycle de relevé.
//  - En ligne (VITE_REALTIME=false, Netlify → Render) : pas de connexion permanente, qui empêcherait le serveur
//    gratuit de s'endormir ; on suit l'état (/api/status, toutes les 60 s quand l'onglet est visible) et on recharge
//    quand un nouveau relevé est enregistré.
import { useEffect, useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { MARKET_KEYS } from '../api/queries';
import type { Status } from '../api/types';

const REALTIME = import.meta.env.VITE_REALTIME !== 'false';

export function useMarketEvents() {
  const qc = useQueryClient();
  const [connected, setConnected] = useState(false);
  const [lastUpdateAt, setLastUpdateAt] = useState<string | null>(null);
  const seenCycle = useRef<string | null>(null);

  useEffect(() => {
    const refreshMarket = () => {
      for (const key of MARKET_KEYS) qc.invalidateQueries({ queryKey: [key] });
      qc.invalidateQueries({ queryKey: ['status'] });
    };

    if (!REALTIME) {
      return qc.getQueryCache().subscribe((ev) => {
        if (ev.type !== 'updated' || ev.query.queryKey[0] !== 'status') return;
        const at = (ev.query.state.data as Status | undefined)?.lastCycle?.at ?? null;
        if (!at || at === seenCycle.current) return;
        const first = seenCycle.current === null;
        seenCycle.current = at;
        if (!first) {
          setLastUpdateAt(at);
          for (const key of MARKET_KEYS) qc.invalidateQueries({ queryKey: [key] });
        }
      });
    }

    const es = new EventSource('/api/events');
    es.onopen = () => setConnected(true);
    es.onerror = () => setConnected(false);
    es.addEventListener('market:updated', (e) => {
      setLastUpdateAt(JSON.parse((e as MessageEvent).data).at);
      refreshMarket();
    });
    es.addEventListener('catalog:updated', refreshMarket);
    es.addEventListener('status', () => qc.invalidateQueries({ queryKey: ['status'] }));
    const fallback = setInterval(() => {
      if (es.readyState !== EventSource.OPEN) refreshMarket();
    }, 5 * 60_000);
    return () => {
      es.close();
      clearInterval(fallback);
    };
  }, [qc]);

  return { connected, lastUpdateAt };
}
