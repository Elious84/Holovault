// Images officielles des cartes (TCGdex) servies via un cache disque.
// - seules les URL assets.tcgdex.net de forme connue sont acceptées (pas de proxy ouvert) ;
// - une image est téléchargée une seule fois, même demandée en parallèle ;
// - le cache est plafonné (IMAGE_CACHE_MAX_MB) : les fichiers les moins récemment utilisés partent en premier.
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync } from 'node:fs';
import { readdir, readFile, stat, unlink, utimes, writeFile, rename } from 'node:fs/promises';
import path from 'node:path';
import { request } from '../providers/http.ts';
import { pool } from '../providers/http.ts';
import { logger } from '../logger.ts';

const log = logger('images');
const ALLOWED = /^https:\/\/assets\.tcgdex\.net\/(fr|en|univ)\/[a-z0-9.\-/]+\/(low|high)\.(webp|png|jpg)$/i;
const SYMBOL = /^https:\/\/assets\.tcgdex\.net\/(fr|en|univ)\/[a-z0-9.\-/]+\/(symbol|logo)\.(webp|png)$/i;
const TYPES: Record<string, string> = { webp: 'image/webp', png: 'image/png', jpg: 'image/jpeg' };

export function isAllowedImageUrl(u: string) {
  return ALLOWED.test(u) || SYMBOL.test(u);
}

export function createImageCache(dir: string, maxMb: number) {
  mkdirSync(dir, { recursive: true });
  const inflight = new Map<string, Promise<Buffer>>();
  let writesSincePrune = 0;

  const fileFor = (url: string) => path.join(dir, createHash('sha1').update(url).digest('hex') + path.extname(new URL(url).pathname));

  async function prune() {
    const files = await readdir(dir);
    const entries = (
      await Promise.all(
        files.map(async (f) => {
          const s = await stat(path.join(dir, f)).catch(() => null);
          return s ? { f, size: s.size, at: s.atimeMs > s.mtimeMs ? s.atimeMs : s.mtimeMs } : null;
        }),
      )
    ).filter((x): x is { f: string; size: number; at: number } => Boolean(x));
    let total = entries.reduce((a, b) => a + b.size, 0);
    const max = maxMb * 1024 * 1024;
    if (total <= max) return;
    entries.sort((a, b) => a.at - b.at);
    for (const e of entries) {
      if (total <= max * 0.9) break;
      await unlink(path.join(dir, e.f)).catch(() => {});
      total -= e.size;
    }
    log.info(`cache d'images réduit à ${(total / 1048576).toFixed(0)} Mo`);
  }

  async function get(url: string): Promise<{ body: Buffer; type: string }> {
    if (!isAllowedImageUrl(url)) throw Object.assign(new Error('URL non autorisée'), { status: 400 });
    const ext = path.extname(new URL(url).pathname).slice(1).toLowerCase();
    const type = TYPES[ext] ?? 'application/octet-stream';
    const file = fileFor(url);
    if (existsSync(file)) {
      const body = await readFile(file);
      const t = new Date();
      utimes(file, t, t).catch(() => {});
      return { body, type };
    }
    let p = inflight.get(file);
    if (!p) {
      p = (async () => {
        const res = await request(url, { timeoutMs: 20_000, retries: 2 });
        const body = Buffer.from(await res.arrayBuffer());
        const tmp = `${file}.${process.pid}.tmp`;
        await writeFile(tmp, body);
        await rename(tmp, file);
        if (++writesSincePrune >= 200) {
          writesSincePrune = 0;
          void prune();
        }
        return body;
      })().finally(() => inflight.delete(file));
      inflight.set(file, p);
    }
    return { body: await p, type };
  }

  return {
    get,
    prune,
    /** Préchargement en tâche de fond des miniatures (2 téléchargements simultanés pour ménager le CDN). */
    async prefetch(urls: string[]) {
      const todo = urls.filter((u) => isAllowedImageUrl(u) && !existsSync(fileFor(u)));
      if (!todo.length) return;
      log.info(`préchargement de ${todo.length} miniatures`);
      const r = await pool(todo, 2, (u) => get(u));
      log.info(`miniatures en cache : ${r.filter((x) => x.status === 'fulfilled').length}/${todo.length}`);
    },
  };
}
export type ImageCache = ReturnType<typeof createImageCache>;
