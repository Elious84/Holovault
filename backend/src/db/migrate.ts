// npm run db:migrate — applique les migrations sans démarrer le serveur (SQLite local ou DATABASE_URL).
import { loadConfig } from '../config.ts';
import { openConfiguredDatabase } from '../context.ts';

const config = loadConfig();
const { close, kind } = await openConfiguredDatabase(config);
await close();
console.log(`Base à jour : ${kind === 'postgres' ? 'PostgreSQL (DATABASE_URL)' : config.dbPath}`);
