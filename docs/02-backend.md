# 02 — Backend

Node.js ≥ 20.19, TypeScript exécuté par `tsx` (pas d'étape de compilation), Express 5.

## Commandes (`backend/`)

| Commande | Rôle |
| --- | --- |
| `npm run dev` | Serveur avec rechargement automatique |
| `npm start` | Serveur |
| `npm test` | Tests (unitaires + API complète) |
| `npm run typecheck` | Vérification TypeScript |
| `npm run check:ebay` | Teste les clés eBay, la catégorie et le filtre de langue (3 appels max) |
| `npm run db:migrate` | Applique les migrations sans lancer le serveur |

## Services

| Service | Rôle |
| --- | --- |
| `catalogSync` | Importe les cartes françaises des raretés suivies depuis TCGdex (nom, extension, numéro, rareté, illustrateur, image officielle FR). Détails relus au plus une fois par semaine. |
| `priceRefresh` | Choisit les cartes du cycle (suivies d'abord, puis jamais relevées, puis les plus anciennes), interroge eBay.fr, filtre, calcule les statistiques par état, enregistre. |
| `marketIndex` | Indice HoloVault FR (base 100) recalculé après chaque cycle. |
| `forecast` | Prévisions 7/30/90 jours à partir de l'historique en base. |
| `scoring` | Score d'investissement 0-100 et signal. |
| `marketView` | Cache mémoire des lignes « carte + prix + score », reconstruit après chaque relevé. |
| `scheduler` | Tâches exclusives : marché toutes les 5 min, catalogue toutes les 24 h, maintenance horaire. |
| `imageCache` | Proxy d'images TCGdex avec cache disque et préchargement. |
| `events` | Diffusion SSE vers les navigateurs. |

## Routes de l'API (préfixe `/api`)

Toutes les réponses sont en JSON ; les erreurs ont la forme `{ error, code, details? }`.
Les requêtes qui modifient des données exigent l'en-tête `X-HoloVault: 1` (voir [07-securite.md](07-securite.md)).

### Marché et cartes (publiques)

| Méthode | Route | Description |
| --- | --- | --- |
| GET | `/status` | Fraîcheur des données, dernier/prochain cycle, état des sources, quota eBay |
| GET | `/events` | Flux SSE : `market:updated`, `catalog:updated`, `status` |
| GET | `/market/overview?period=` | Tableau de bord : valeur, moyenne, variations 24 h/7 j/30 j/1 an, hausses, baisses, plus consultées, meilleurs scores |
| GET | `/market/index?period=` | Courbe de l'indice FR |
| GET | `/meta` | Listes de filtres (raretés, extensions, types) |
| GET | `/cards` | Liste filtrée/triée (`q`, `rarity`, `set`, `type`, `signal`, `min`, `max`, `priced`, `ids`, `sort`, `limit`, `offset`) |
| GET | `/cards/:id` | Fiche complète : prix par état, annonces retenues, sources, liens |
| GET | `/cards/:id/history?segment=&period=` | Historique quotidien (médiane, min, max, nb d'offres) |
| GET | `/cards/:id/forecast?segment=` | Prévision + validation sur le passé |
| GET | `/compare?ids=a,b,c&period=` | Historiques de 1 à 5 cartes |
| GET | `/search?q=` | Recherche locale + catalogue TCGdex FR |
| GET | `/img?u=` | Image officielle (TCGdex uniquement), mise en cache |

### Comptes

| Méthode | Route | Description |
| --- | --- | --- |
| POST | `/auth/register` | Création de compte (pseudo, email, mot de passe) |
| POST | `/auth/login` | Connexion |
| POST | `/auth/logout` | Déconnexion |
| GET | `/auth/me` | Utilisateur courant (`user: null` si non connecté) |
| PATCH | `/me` | Pseudo / email (le changement d'email exige le mot de passe) |
| POST | `/me/password` | Changement de mot de passe (déconnecte les autres appareils) |
| DELETE | `/me` | Suppression du compte et de sa collection |

### Collection (connecté)

| Méthode | Route | Description |
| --- | --- | --- |
| GET | `/me/watchlist` | Cartes suivies + prix du segment choisi |
| PUT | `/me/watchlist/:cardId` | Suivre / modifier (état, prix d'achat, quantité, alerte, note) |
| DELETE | `/me/watchlist/:cardId` | Ne plus suivre |
| POST | `/me/watchlist/import` | Reprise de la liste de la v1 (stockée dans le navigateur) |
| POST | `/cards/:id/import` | Ajoute au catalogue une carte FR hors raretés suivies |
