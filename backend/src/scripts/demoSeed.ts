// npm run demo:seed — exporte les données RÉELLES nécessaires à la démo en ligne (backend/demo/seed.json.gz) :
// catalogue FR, derniers prix relevés sur eBay.fr, annonces retenues, aspect de langue détecté.
// Aucun compte, aucune clé, aucune donnée personnelle : uniquement des données publiques du marché.
import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';
import SQLite from 'better-sqlite3';
import { loadConfig } from '../config.ts';

const SEED_FILE = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', 'demo', 'seed.json.gz');
const SEED_TABLES = ['sets', 'cards', 'price_latest', 'listings_sample', 'provider_meta'] as const;

{
  const config = loadConfig();
  const db = new SQLite(config.dbPath, { readonly: true });
  const seed: Record<string, unknown[]> = { exportedAt: [new Date().toISOString()] };
  for (const t of SEED_TABLES) seed[t] = db.prepare(`SELECT * FROM ${t}`).all();
  db.close();
  mkdirSync(path.dirname(SEED_FILE), { recursive: true });
  const buf = gzipSync(JSON.stringify(seed), { level: 9 });
  writeFileSync(SEED_FILE, buf);
  const priced = (seed.price_latest as { segment: string; price_median: number | null }[]).filter((p) => p.segment === 'raw' && p.price_median).length;
  console.log(`Graine de démo : ${SEED_FILE} (${(buf.length / 1024).toFixed(0)} Ko, ${(seed.cards as unknown[]).length} cartes, ${priced} cotées)`);
}
