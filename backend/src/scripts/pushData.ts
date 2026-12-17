// npm run push:data — copie les données de marché RÉELLES de la base SQLite locale vers DATABASE_URL
// (Supabase), pour que le site en ligne démarre avec les prix déjà relevés. Aucun compte n'est copié.
import { loadConfig } from '../config.ts';
import { openDatabase } from '../db/index.ts';
import { copyMarketData } from '../db/copy.ts';

const config = loadConfig();
if (!config.DATABASE_URL) {
  console.error('DATABASE_URL manquant : rien à faire.');
  process.exit(1);
}
const source = await openDatabase({ file: config.dbPath });
const target = await openDatabase({ url: config.DATABASE_URL, schema: config.DATABASE_SCHEMA });
try {
  await copyMarketData(source.db, target.db, (m) => console.log(`  ${m}`));
  console.log('Données copiées vers PostgreSQL.');
} finally {
  await source.close();
  await target.close();
}
