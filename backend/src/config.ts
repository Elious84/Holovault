// Configuration validée au démarrage : une valeur invalide arrête le serveur avec un message clair.
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { z } from 'zod';

const BACKEND_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

const bool = z.union([z.boolean(), z.string()]).transform((v) => (typeof v === 'boolean' ? v : !['0', 'false', 'no', 'off', ''].includes(v.toLowerCase())));

/** Raretés françaises suivies par défaut (noms TCGdex FR) */
export const DEFAULT_RARITIES = [
  'Illustration spéciale rare',
  'Méga Hyper Rare',
  'Hyper rare',
  'Illustration rare',
  'Chromatique ultra rare',
  'Magnifique rare',
  'Magnifique',
  'Rare Holo',
  'Holo Rare VMAX',
  'Shiny rare',
];

const schema = z.object({
  NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
  HOST: z.string().default('127.0.0.1'),
  PORT: z.coerce.number().int().min(0).max(65535).default(4000),
  APP_ORIGIN: z.string().url().default('http://localhost:5173'),
  DATA_DIR: z.string().default(path.join(BACKEND_DIR, 'data')),
  SQLITE_FILE: z.string().default('holovault.sqlite'),
  // PostgreSQL (Supabase, chaîne « Session pooler ») : remplace SQLite quand il est défini
  DATABASE_URL: z
    .string()
    .optional()
    .transform((v) => v || undefined),
  // Schéma PostgreSQL dédié (base partagée avec un autre projet Supabase), ex. « holovault »
  DATABASE_SCHEMA: z
    .string()
    .regex(/^[a-z_][a-z0-9_]*$/, 'nom de schéma invalide')
    .optional()
    .or(z.literal('').transform(() => undefined)),
  // Nombre de proxys devant le serveur (Render + Netlify = 2) pour lire la vraie adresse IP du visiteur
  TRUST_PROXY: z.coerce.number().int().min(0).max(5).default(0),
  FRONTEND_DIST: z.string().default(path.join(BACKEND_DIR, '..', 'frontend', 'dist')),

  // Démonstration (npm run demo) : base séparée, historique simulé, aucun appel eBay
  ADMIN_USER_IDS: z.string().default('').transform(s=>s.split(',').map(x=>x.trim()).filter(x=>/^[1-9]\d*$/.test(x)).map(Number).filter(Number.isSafeInteger)),
  DEMO_MODE: bool.default(false),

  // Planificateur
  MARKET_FALLBACK:bool.default(true),
  SCHEDULER_ENABLED: bool.default(true),
  MARKET_REFRESH_MINUTES: z.coerce.number().min(1).max(1440).default(5),
  CATALOG_REFRESH_HOURS: z.coerce.number().min(1).max(720).default(24),
  MAX_CARDS_PER_CYCLE: z.coerce.number().int().min(1).max(200).default(120),
  // Premier passage : cartes jamais relevées, plus vite, tant que le quota garde une réserve de 25 %
  BACKFILL_PER_CYCLE: z.coerce.number().int().min(0).max(200).default(80),
  // Relevés à la demande (fiche ouverte sans prix) par heure
  ON_DEMAND_PER_HOUR: z.coerce.number().int().min(0).max(1000).default(120),
  WATCHED_MIN_AGE_MINUTES: z.coerce.number().min(5).default(30),
  RARITIES: z
    .string()
    .optional()
    .transform((v) =>
      v
        ? v
            .split('|')
            .map((s) => s.trim())
            .filter(Boolean)
        : DEFAULT_RARITIES,
    ),

  // TCGdex (catalogue FR, images officielles)
  TCGDEX_API_BASE: z.string().url().default('https://api.tcgdex.net/v2/fr'),

  // eBay France (prix du marché français)
  EBAY_DELIVERY_ZIP:z.string().regex(/^\d{5}$/).optional(),
  EBAY_CLIENT_ID: z.string().optional(),
  EBAY_CLIENT_SECRET: z.string().optional(),
  EBAY_API_BASE: z.string().url().default('https://api.ebay.com'),
  EBAY_CATEGORY_ID: z.string().regex(/^\d+$/).default('183454'),
  EBAY_DAILY_CALL_BUDGET: z.coerce.number().int().min(10).default(4500),

  // Comptes
  VAPID_PUBLIC_KEY:z.string().optional(),
  VAPID_PRIVATE_KEY:z.string().optional(),
  VAPID_EMAIL:z.string().email().optional(),
  SMTP_HOST: z.string().min(1).optional(),
  SMTP_PORT: z.coerce.number().int().positive().max(65535).default(465),
  SMTP_USER: z.string().optional(),
  SMTP_PASS: z.string().optional(),
  SMTP_FROM: z.string().email().optional(),
  SESSION_DAYS: z.coerce.number().int().min(1).max(365).default(30),

  // Images
  IMAGE_CACHE_MAX_MB: z.coerce.number().min(50).default(1024),
  IMAGE_PREFETCH: bool.default(true),
});

export type Config = z.infer<typeof schema> & { ebayConfigured: boolean; dbPath: string };

export function loadConfig(env: NodeJS.ProcessEnv = process.env): Config {
  const parsed = schema.safeParse(env);
  if (!parsed.success) {
    const msg = parsed.error.issues.map((i) => `  - ${i.path.join('.')} : ${i.message}`).join('\n');
    throw new Error(`Configuration invalide :\n${msg}`);
  }
  const c = parsed.data;
  return {
    ...c,
    ebayConfigured: Boolean(c.EBAY_CLIENT_ID && c.EBAY_CLIENT_SECRET),
    dbPath: c.SQLITE_FILE === ':memory:' ? ':memory:' : path.resolve(c.DATA_DIR, c.SQLITE_FILE),
  };
}
