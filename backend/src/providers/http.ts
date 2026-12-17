// Client HTTP commun : délai d'attente, nouvelles tentatives avec attente croissante, respect de Retry-After.
export class HttpError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly url: string,
    readonly body?: string,
  ) {
    super(message);
  }
  get retryable() {
    return this.status === 0 || this.status === 429 || this.status >= 500;
  }
}

export interface RequestOptions extends RequestInit {
  timeoutMs?: number;
  retries?: number;
  /** Appelée à chaque requête réellement envoyée (comptage du quota) */
  onAttempt?: () => void;
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export async function request(url: string, opts: RequestOptions = {}): Promise<Response> {
  const { timeoutMs = 15_000, retries = 2, onAttempt, ...init } = opts;
  let last: HttpError | undefined;
  for (let attempt = 0; attempt <= retries; attempt++) {
    await onAttempt?.();
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), timeoutMs);
    try {

      const res = await fetch(url, { ...init, signal: ctrl.signal });
      if (res.ok) return res;
      const body = await res.text().catch(() => '');
      last = new HttpError(`HTTP ${res.status}`, res.status, url, body.slice(0, 500));
      if (!last.retryable) throw last;
      const ra = Number(res.headers.get('retry-after'));
      await sleep(Number.isFinite(ra) && ra > 0 ? Math.min(ra, 30) * 1000 : 800 * 2 ** attempt);
    } catch (e) {
      if (e instanceof HttpError && !e.retryable) throw e;
      if (!(e instanceof HttpError)) {
        const reason = (e as Error).name === 'AbortError' ? `délai dépassé (${timeoutMs} ms)` : (e as Error).message;
        last = new HttpError(`réseau : ${reason}`, 0, url);
      }
      if (attempt < retries) await sleep(800 * 2 ** attempt);
    } finally {
      clearTimeout(timer);
    }
  }
  throw last ?? new HttpError('échec inconnu', 0, url);
}

export async function requestJson<T>(url: string, opts?: RequestOptions): Promise<T> {
  const res = await request(url, { ...opts, headers: { Accept: 'application/json', ...(opts?.headers || {}) } });
  return (await res.json()) as T;
}

/** Exécute fn sur chaque élément avec au plus `size` appels simultanés. */
export async function pool<T, R>(items: T[], size: number, fn: (item: T, i: number) => Promise<R>): Promise<PromiseSettledResult<R>[]> {
  const out: PromiseSettledResult<R>[] = new Array(items.length);
  let next = 0;
  await Promise.all(
    Array.from({ length: Math.min(size, items.length) }, async () => {
      while (next < items.length) {
        const i = next++;
        try {
          out[i] = { status: 'fulfilled', value: await fn(items[i] as T, i) };
        } catch (reason) {
          out[i] = { status: 'rejected', reason };
        }
      }
    }),
  );
  return out;
}
