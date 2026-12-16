# HoloVault ⚡ — tracker d'investissement cartes Pokémon

Site web qui suit le prix d'environ 1 800 cartes Pokémon rares et note chacune de 0 à 100 selon son potentiel d'investissement.

## Lancer

```bash
npm start            # http://localhost:5173  (PORT=xxxx pour changer)
```

Aucune dépendance à installer : il faut Node ≥ 20.6.
La première synchronisation prend environ 3 minutes (≈ 2 000 cartes). Ensuite, les données sont relues depuis `data/` et rafraîchies toutes les 12 h.

## Sources de données

| Source | Données | Accès |
|---|---|---|
| **Cardmarket** (via API TCGdex) | tendance, moyennes 1/7/30 j, offre la plus basse | gratuit, mis à jour chaque jour |
| **TCGplayer** (via API TCGdex) | market / low / mid (USD) | gratuit |
| **BCE** (Frankfurter) | taux USD → EUR | gratuit |
| **eBay** Browse API | médiane des annonces actives non gradées | clés gratuites sur developer.ebay.com |
| eBay ventes réussies | lien direct (FR + PSA 10) sur chaque fiche | — |

> L'API eBay des *ventes réalisées* (Marketplace Insights) est réservée aux partenaires agréés par eBay. HoloVault utilise donc l'API publique Browse pour les annonces actives, et met un lien vers les ventes réussies pour vérifier les prix.

### Activer eBay
Copier `.env.example` en `.env` et renseigner `EBAY_CLIENT_ID` et `EBAY_CLIENT_SECRET` (clés « Production » de l'application eBay).

## Score d'investissement (7 facteurs)
Momentum 24 % · Liquidité 14 % · Écart EU/US 12 % · Rareté 15 % · Attrait du Pokémon 15 % · Maturité du set 12 % · Tranche de prix 8 %.
Signaux : Achat fort ≥ 74, Achat ≥ 63, À surveiller ≥ 50, Éviter en dessous, et Surchauffe si la hausse est anormale.
Le détail est dans `server/scoring.js` et sur la page « Méthode ».

Ce score n'est pas un conseil financier.

## Structure
```
server/index.js    API HTTP, cache, synchronisation, historique quotidien, proxy images
server/sources.js  TCGdex, taux de change, eBay
server/scoring.js  modèle de score
public/            interface (HTML/CSS/JS sans build)
data/              cache JSON, historique des prix, miniatures
```

## Variables
`PORT`, `REFRESH_HOURS` (12), `MIN_PRICE` (2 €), `RARITIES` (liste séparée par `|`), `EBAY_CLIENT_ID`, `EBAY_CLIENT_SECRET`, `EBAY_MARKETPLACE` (EBAY_FR).
