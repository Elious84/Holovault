// Diffusion d'événements serveur → navigateur (Server-Sent Events) : l'interface se met à jour
// dès qu'un cycle de relevé se termine, sans recharger la page ni toucher aux données du compte.
import type { Response } from 'express';

export type MarketEvent =
  | { type: 'market:updated'; at: string; refreshed: number }
  | { type: 'catalog:updated'; at: string }
  | { type: 'status'; at: string };

export function createEventBus() {
  const clients = new Set<Response>();
  const heartbeat = setInterval(() => {
    for (const res of clients) res.write(': ping\n\n');
  }, 25_000);
  heartbeat.unref();

  return {
    subscribe(res: Response) {
      res.writeHead(200, {
        'Content-Type': 'text/event-stream; charset=utf-8',
        'Cache-Control': 'no-cache, no-transform',
        Connection: 'keep-alive',
        'X-Accel-Buffering': 'no',
      });
      res.write('retry: 10000\n\n');
      clients.add(res);
      res.on('close', () => clients.delete(res));
    },
    emit(e: MarketEvent) {
      const data = `event: ${e.type}\ndata: ${JSON.stringify(e)}\n\n`;
      for (const res of clients) res.write(data);
    },
    size: () => clients.size,
    close() {
      clearInterval(heartbeat);
      for (const res of clients) res.end();
      clients.clear();
    },
  };
}
export type EventBus = ReturnType<typeof createEventBus>;
