# 01 — Architecture

HoloVault suit la même organisation que FocusGuard : un dossier par application, orchestrés depuis le `package.json` racine.

```
holovault/
├── backend/            Node.js + TypeScript (Express 5, SQLite via better-sqlite3 + Kysely)
│   ├── migrations/     Fichiers SQL numérotés, appliqués automatiquement au démarrage
│   ├── src/
│   │   ├── config.ts   Variables d'environnement validées (zod)
│   │   ├── db/         Connexion SQLite, schéma typé, migrations
│   │   ├── providers/  Accès aux API externes (TCGdex, eBay) + client HTTP robuste
│   │   ├── repos/      Accès aux données (une classe par domaine, aucune logique métier)
│   │   ├── services/   Logique métier : synchro catalogue, relevés de prix, indice, prévision, score, planificateur
│   │   ├── auth/       Hachage des mots de passe, sessions, protection CSRF
│   │   ├── routes/     Routes HTTP (validation des entrées, mise en forme des réponses)
│   │   ├── http/       Erreurs d'API communes
│   │   ├── scripts/    Outils en ligne de commande (check:ebay)
│   │   └── tests/      Tests node:test (faux serveurs eBay/TCGdex, base en mémoire)
│   └── data/           Base SQLite + cache d'images (non versionné)
├── frontend/           Vite + React 19 + TypeScript + Tailwind CSS v4 + TanStack Query
│   └── src/
│       ├── api/        Client HTTP, types partagés, hooks de requêtes
│       ├── components/ ui/ (primitives), cards/, charts/, layout/
│       ├── pages/      Une page par route
│       ├── hooks/      Temps réel (SSE)
│       └── lib/        Formatage, libellés, calculs de graphiques
├── docs/               Cette documentation
├── archive/v1/         Première version (conservée intacte)
├── start-dev.sh/.ps1   Lancement backend + frontend en développement
└── .github/workflows/  Intégration continue
```

## Flux de données

```
TCGdex (FR) ──► catalogSync ──► cards / sets ──┐
                                               ├─► marketView (cache mémoire) ─► routes ─► frontend
eBay.fr Browse ─► priceRefresh ─► price_snapshots / price_latest ─┘
                       │                     │
                       └─► marketIndex ──────┴─► forecast / scoring
planificateur (5 min) ─► événements SSE ─► le frontend recharge uniquement les données de marché
```

- **Séparation stricte** : les *providers* ne connaissent pas la base ; les *repos* ne connaissent pas HTTP ; les *routes* ne contiennent pas de calcul.
- **`context.ts`** assemble tout (injection de dépendances simple) : les tests remplacent les URL des API par de faux serveurs.
- En production, le backend sert aussi `frontend/dist` : une seule commande (`npm start`) suffit.
