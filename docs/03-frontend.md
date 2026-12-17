# 03 — Frontend

Vite 8, React 19, TypeScript, Tailwind CSS v4 (jetons de thème dans `src/styles/index.css`), TanStack Query 5, React Router 7. Polices auto-hébergées (Lilita One, Outfit, JetBrains Mono) : aucune requête vers un service tiers.

## Commandes (`frontend/`)

`npm run dev` (port 5173, proxy `/api` et `/img` vers le backend), `npm run build`, `npm run lint`, `npm test`.

## Pages

| Route | Page |
| --- | --- |
| `/` | Tableau de bord du marché français : indice, variations par période, hausses/baisses, plus consultées, meilleurs scores, répartition par rareté |
| `/explorer` | Toutes les cartes suivies, filtres conservés dans l'URL |
| `/carte/:id` | Fiche : visuel officiel FR, prix par état (médiane, moyenne, min, max, offres, variation), historique, prévision, détail du score, annonces retenues, liens eBay |
| `/comparer` | Jusqu'à 5 cartes sur un même graphique (base 100 ou €) |
| `/collection` | Cartes suivies, valeur, plus-value, alertes, export CSV, reprise de la v1 |
| `/connexion`, `/compte` | Comptes |
| `/methode` | Explication des calculs |
| `/sources` | État des sources, dernier relevé, quota, configuration eBay |

Les pages sont chargées à la demande (`React.lazy`). Une erreur d'affichage est confinée à la page (`ErrorBoundary` dans `App.tsx`).

## Principes

- **Chargement / erreur / vide** : chaque bloc a un squelette, un `ErrorState` avec bouton « Réessayer » et un `EmptyState` qui explique *pourquoi* il n'y a pas de données (jamais de valeur inventée : « — » à la place).
- **Fraîcheur** : l'indicateur en haut à droite affiche l'âge du dernier relevé ; le flux SSE (`useMarketEvents`) recharge uniquement les données de marché, sans toucher à la session ni aux formulaires. En cas de coupure du flux, rechargement de secours toutes les 5 min.
- **Images** : toujours le visuel français officiel via `/img` (cache serveur). Si TCGdex n'a pas encore publié le visuel FR, un emplacement « Visuel français non publié » est affiché plutôt qu'une image d'une autre langue.
- **Graphiques** : composant SVG maison `TimeChart` (plusieurs séries, bandes d'incertitude, info-bulle, redimensionnement), sans dépendance lourde.
- **Raccourcis** : `/` ou `Ctrl+K` ouvre la recherche.

Dans /comparer, le lien partagé conserve ids, period, mode, sort, dir, base et cost. Les prix courants par état sont fournis par /api/compare, indépendamment de la période du graphique. Le groupe 9 inclut 9,5. L’écart relatif rapporte la différence de médianes à la référence choisie. La prime nette déduit uniquement le coût saisi, sans prédire la note ni la revente.

La section Cartes intéressantes interroge GET /api/opportunities (max, set, rarity, signal, offers). Les quatre listes affichent au maximum douze cartes chacune. Les cartes en surchauffe ont une liste dédiée. La décote compare chaque médiane non gradée avec celles des autres cartes cotées de même extension et rareté, avant filtrage. Les relevés de plus de 14 jours sont exclus.
