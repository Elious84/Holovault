# 08 — Actualisation automatique

## Planificateur (`services/scheduler.ts`)

| Tâche | Fréquence | Rôle |
| --- | --- | --- |
| Marché | toutes les 5 min (`MARKET_REFRESH_MINUTES`) | Relevé eBay d'un lot de cartes, puis indice et cache recalculés |
| Catalogue | toutes les 24 h (`CATALOG_REFRESH_HOURS`) et au premier démarrage | Nouvelles cartes / extensions FR depuis TCGdex |
| Maintenance | toutes les heures | Suppression des sessions expirées |

Les tâches sont exclusives (jamais deux relevés en même temps) ; une tâche interrompue par un arrêt est marquée comme telle au redémarrage. Le cache d'images est plafonné (`IMAGE_CACHE_MAX_MB`) : les fichiers les moins récemment utilisés sont supprimés en premier.

## Quota eBay

L'API Browse autorise environ 5 000 appels par jour. HoloVault vise `EBAY_DAILY_CALL_BUDGET` (4 500) et **répartit** ce budget sur la journée : à chaque cycle, il calcule combien de cartes il peut encore relever d'ici minuit UTC, dans la limite de `MAX_CARDS_PER_CYCLE`.

Ordre de priorité : cartes suivies par au moins un utilisateur (si leur relevé a plus de 30 min) → cartes jamais relevées → relevés les plus anciens.

## Pannes et lenteurs

- Chaque appel a un délai maximal ; les erreurs temporaires (réseau, 5xx, 429) sont retentées avec attente progressive (en respectant `Retry-After`).
- **Disjoncteur** : clés refusées (401/403) → pause 1 h ; quota dépassé (429) → pause 30 min ; 5 échecs consécutifs → pause 15 min.
- **Aucune donnée n'est effacée** en cas d'échec : la dernière valeur valide reste affichée avec sa date ; la page « Sources » indique l'erreur.
- Une carte sans annonce exploitable est marquée « aucune annonce » (pas de prix à 0).

## Temps réel côté navigateur

Le backend publie des événements SSE (`/api/events`). À chaque `market:updated`, le frontend recharge les données de marché seulement — la session, la collection en cours d'édition et la position de défilement sont conservées. Si le flux est coupé, un rechargement de secours a lieu toutes les 5 minutes. La date et l'heure du dernier relevé sont toujours visibles (en-tête, tableau de bord, fiches).
