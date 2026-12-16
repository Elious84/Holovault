# 09 — À faire / pistes

## À faire

- [ ] Renseigner les clés eBay Production dans `backend/.env`, puis `npm run check:ebay` (le nom exact de l'aspect « Langue » et la catégorie 183454 sur EBAY_FR n'ont pas pu être vérifiés sans clés ; le code détecte l'aspect automatiquement et se replie sur l'analyse du titre).
- [ ] Laisser tourner quelques semaines : variations 30 j, indice et prévisions 30/90 j n'apparaissent qu'avec assez d'historique.
- [ ] Ajuster la liste d'exclusions (`ebayParse.ts`) après observation des premières annonces réelles.

## Pistes

- Ventes conclues : demander l'accès à l'API eBay Marketplace Insights (partenaires agréés) pour remplacer les prix demandés par des prix de vente.
- Alertes par email lorsque la cote passe sous le seuil défini dans la collection.
- Passage à PostgreSQL pour un hébergement multi-instances (voir [05-base-de-donnees.md](05-base-de-donnees.md)).
- Produits scellés (displays, ETB) en français.
- Distinction des éditions (1ʳᵉ édition, reverse) dans le filtrage des titres.
