# 05 — Base de données

SQLite (fichier `backend/data/holovault.sqlite`, mode WAL, clés étrangères activées), requêtes typées avec **Kysely**.

## Migrations

- Fichiers `backend/migrations/NNN_nom.sql`, appliqués dans l'ordre au démarrage, chacun dans une transaction, et notés dans `schema_migrations`.
- Une migration n'est **jamais** modifiée une fois livrée : on en ajoute une nouvelle.
- Aucune opération ne vide les tables `users`, `sessions` ou `watchlist` : les comptes et collections survivent aux redémarrages, mises à jour et resynchronisations du catalogue.

## Tables

| Table | Contenu |
| --- | --- |
| `sets`, `cards` | Catalogue FR (TCGdex). `in_universe` = carte suivie automatiquement ; une carte importée par un utilisateur reste en base. |
| `price_snapshots` | Historique : une ligne par carte, état et relevé (stats complètes) |
| `price_latest` | Dernier relevé par carte et état + variations 24 h/7 j/30 j/1 an |
| `listings_sample` | Annonces retenues au dernier relevé (titre, prix, lien) |
| `market_index` | Indice HoloVault FR quotidien |
| `card_views` | Consultations (pour « les plus consultées ») |
| `api_usage` | Appels API par jour et par fournisseur (quota) |
| `provider_status`, `provider_meta` | Santé des sources (pannes, pause), aspect de langue eBay détecté |
| `job_runs` | Journal des tâches planifiées |
| `users` | Comptes (email unique, hachage scrypt) |
| `sessions` | Sessions (seule l'empreinte SHA-256 du jeton est stockée) |
| `watchlist` | Collection par utilisateur (clé `user_id + card_id`, suppression en cascade) |

## Sauvegarde

Arrêter le serveur puis copier `backend/data/holovault.sqlite` (ou utiliser `sqlite3 holovault.sqlite ".backup sauvegarde.sqlite"` à chaud).

## Passage à une base distante

Toutes les requêtes passent par Kysely dans `src/repos/`. Pour PostgreSQL :

1. remplacer `SqliteDialect` par `PostgresDialect` dans `src/db/index.ts` ;
2. adapter les migrations SQL (types `INTEGER PRIMARY KEY` → `SERIAL`, dates ISO en `TEXT` → `TIMESTAMPTZ` si souhaité) ;
3. rendre asynchrones les quelques transactions synchrones de `pricesRepo.saveRefresh` (better-sqlite3 est synchrone).

Les routes et services n'ont pas à changer.
