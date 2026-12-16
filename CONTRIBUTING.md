# Contribuer à HoloVault

## Règles du projet

1. **Marché français uniquement** : cartes en français, prix en euros de vendeurs situés en France. Ne jamais mélanger de cote étrangère.
2. **Aucune donnée inventée** : une valeur absente s'affiche « — » avec une explication, jamais une estimation.
3. **Les données utilisateur sont sacrées** : aucune migration, synchronisation ou tâche ne doit vider `users`, `sessions` ou `watchlist`.

## Organisation du code

- `backend/src/providers` : appels aux API externes, sans accès à la base.
- `backend/src/repos` : accès aux données, sans logique métier.
- `backend/src/services` : logique métier, testable sans HTTP.
- `backend/src/routes` : validation (zod) et mise en forme des réponses.
- `frontend/src/components/ui` : primitives réutilisables ; pages dans `frontend/src/pages`.

## Avant de proposer une modification

```bash
npm run typecheck
npm test
npm run lint
npm run build
```

- Nouvelle table ou colonne : ajouter `backend/migrations/NNN_description.sql` (ne jamais modifier une migration existante) et mettre à jour `backend/src/db/schema.ts`.
- Nouvelle route : test dans `backend/src/tests/api.test.ts` et ligne dans `docs/02-backend.md`.
- Tests sans réseau : utiliser les faux serveurs de `backend/src/tests/helpers.ts`.
