# HoloVault

Suivi du **marché français** des cartes Pokémon : cartes en français uniquement, prix relevés sur les annonces eBay.fr pour des articles situés en France, en euros, séparés par état (non gradée, quasi neuve, gradée 10, 9, autres). Historique en base, indice de marché, comparaisons, prévisions avec fourchette d'incertitude et score d'investissement expliqué.

> Aucun prix n'est inventé : sans relevé français exploitable, une carte est affichée « Sans cote FR ».

## Démarrage

Prérequis : Node.js ≥ 20.19.

```bash
npm run install:all        # dépendances backend + frontend
cp backend/.env.example backend/.env   # puis renseigner les clés eBay (voir ci-dessous)
npm run dev                # backend :4000 + frontend http://localhost:5173
```

Production locale (un seul serveur, frontend compilé servi par le backend) :

```bash
npm start                  # http://127.0.0.1:4000
```

Sous Windows : `npm run dev:win`.

## Activer les prix français (eBay)

1. Créer un compte développeur gratuit sur <https://developer.ebay.com>.
2. *Application Keys* → créer un jeu de clés **Production**.
3. Copier l'**App ID (Client ID)** et le **Cert ID (Client Secret)** dans `backend/.env` :
   ```
   EBAY_CLIENT_ID=...
   EBAY_CLIENT_SECRET=...
   ```
4. Vérifier : `npm run check:ebay` (clés, catégorie, filtre « Langue : Français », exemple de relevé).
5. Relancer le serveur : le premier relevé démarre dans les 5 minutes.

Sans clés, l'application fonctionne (catalogue, visuels, comptes, collection) mais n'affiche aucun prix.

## Commandes

| Commande | Rôle |
| --- | --- |
| `npm run dev` | Développement (backend + frontend) |
| `npm test` | Tests backend (API, base, auth, calculs) et frontend |
| `npm run typecheck` | TypeScript backend + frontend |
| `npm run lint` | ESLint frontend |
| `npm run build` | Compilation du frontend |
| `npm start` | Compilation + serveur unique |
| `npm run check:ebay` | Diagnostic eBay |

## Documentation

Voir [docs/](docs/README.md) : architecture, API, données du marché français, base de données, prévisions et score, sécurité, actualisation.

## Données et limites

- Prix = **prix demandés** des annonces actives eBay.fr (les ventes conclues sont réservées par eBay à ses partenaires agréés), hors frais de port.
- Les cotes Cardmarket et TCGplayer ne sont pas utilisées : elles mélangent les langues ou concernent le marché américain.
- Les courbes, variations et prévisions s'enrichissent au fil des relevés.
- Les analyses ne sont pas des conseils financiers.

Données de cartes et visuels : [TCGdex](https://tcgdex.dev). Projet non officiel, sans lien avec The Pokémon Company, Nintendo ou eBay.

La première version (v1) est conservée dans [archive/v1](archive/v1/).

## Comparer et surveiller

- [Bonnes affaires](docs/10-bonnes-affaires.md) dans /bonnes-affaires, avec filtrage et export CSV.
- [Comparaison](docs/03-frontend.md) dans /comparer, avec tableau, écarts par état et prime nette de gradation. Le tableau de bord présente également quatre listes de cartes intéressantes.
- [Notifications de collection et email facultatif](docs/11-alertes.md) dans /collection.

Les nouvelles annonces décotées et les notifications apparaissent après les prochains relevés réussis. Les tests d’intégration utilisent des serveurs factices et ne nécessitent pas de clés eBay. Pour examiner la démo existante sur une installation neuve, lancer npm run build puis npm run demo:online --prefix backend sur le port 4001. Cette commande reconstruit la base de démonstration à partir du fichier fourni. Son historique simulé est réservé au mode démo, sans collecte ni envoi d’email.

### Fiabilité des relevés

Consulter [la méthode, les limites et les contrôles](docs/12-fiabilite.md). La page /sources présente les volumes reçus et les recherches incomplètes. La page /bonnes-affaires détaille la confiance, la vérification de disponibilité et le calcul de marge. Pour la livraison, définir éventuellement EBAY_DELIVERY_ZIP avec un code postal français de référence public. Aucun prix de revente n’est renseigné automatiquement.
