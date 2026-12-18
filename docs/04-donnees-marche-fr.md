# 04 — Données du marché français

## Règle

HoloVault n'affiche **que** des cartes en français et des prix du marché français, en euros. Aucun prix n'est inventé, estimé ou converti : sans relevé exploitable, la carte est « Sans cote FR ».

## Sources

| Donnée | Source | Pourquoi |
| --- | --- | --- |
| Catalogue, noms, extensions, numéros, raretés, visuels | TCGdex, langue `fr` | Base ouverte, noms et visuels officiels français |
| Prix | eBay France — API officielle *Browse* | Seule source officielle accessible donnant des annonces françaises filtrables par langue de carte |

### Sources écartées volontairement

- **Cardmarket** (prix intégrés à TCGdex) : moyennes toutes langues confondues — la même valeur est renvoyée pour la version FR et EN. Le site bloque l'accès automatisé et son API est réservée aux vendeurs professionnels.
- **TCGplayer / pokemontcg.io** : marché américain, en dollars.
- **Ventes conclues eBay** (Marketplace Insights) : API réservée aux partenaires agréés par eBay. Chaque fiche propose un lien vers les ventes réussies eBay.fr pour vérification manuelle.

## Requête eBay

- Marketplace `EBAY_FR`, catégorie `183454` (cartes Pokémon à l'unité), annonces à **prix fixe**, **articles situés en France**, prix en **EUR**, ≥ 1 €.
- Mots-clés : `pokemon <nom FR sans tirets> <numéro>` (ex. `pokemon Dracaufeu ex 199`).
- **Langue** : eBay propose un aspect « Langue : Français » ; HoloVault le détecte automatiquement au premier relevé (mémorisé en base) et demande à eBay de filtrer dessus. À défaut, la langue est déduite du titre et toute annonce mentionnant une autre langue (anglais, japonais, coréen, chinois, allemand, italien, espagnol…) est écartée.

## Filtrage des annonces

1. **Pertinence** : le titre doit contenir le nom français et le numéro de la carte ; une variante (ex : « Dracaufeu » vs « Dracaufeu-ex ») est rejetée.
2. **Exclusions** : lots, proxies/fakes, cartes « custom », boosters/displays, classeurs, sleeves, cartes jumbo, etc.
3. **État** : chaque annonce est rangée dans un segment :
   - `raw` — non gradée (tous états)
   - `raw_nm` — non gradée, quasi neuve (NM/mint/neuve dans le titre)
   - `graded_10` — gradée 10 (PSA, PCA, CGC, BGS…)
   - `graded_9` — gradée 9 ou 9,5
   - `graded_other` — autres notes
4. **Valeurs aberrantes** : à partir de 5 annonces, règle de Tukey sur les log-prix (écarte les prix délirants).

## Statistiques enregistrées (par carte et par état)

Nombre d'offres, minimum, 1er quartile, médiane, moyenne, 3e quartile, maximum, date du relevé, méthode de filtrage de la langue. Les variations 24 h / 7 j / 30 j / 1 an comparent la médiane actuelle à la médiane relevée à cette date (avec une tolérance), jamais à une valeur extrapolée.

## Limites à connaître

- Ce sont des **prix demandés** (annonces actives), pas des prix de vente. Ils sont en général un peu au-dessus du prix réellement payé.
- Les frais de port ne sont pas inclus.
- L'état non gradé est celui annoncé par le vendeur.
- L'historique commence au premier relevé : courbes, variations et prévisions s'enrichissent avec le temps.

## Comparaison par source

Seul eBay.fr est branché. Les offres portant des marqueurs de conversion de devise sont écartées. Une fiche expose priceSources, avec une liste de médianes par état, datées séparément et accompagnées de leur effectif. Une panne est distinguée d’une absence de cote.

Chaque nouveau fournisseur devra justifier les droits de diffusion, la langue française, le pays vendeur FR, le montant en euros sans conversion, la variante et l’état. Le contrat PriceSource lit les relevés via un adaptateur par fournisseur. Ajouter ce lecteur à compareSources sans écraser price_latest, dont la clé carte/état reste réservée à eBay. Garder des historiques séparés et ne pas agréger les médianes.

## Séries séparées
Depuis la migration 013, une offre ne contribue qu’à un état. Les anciennes médianes non gradées incluaient des quasi neuves. Elles restent consultables via les archives de la fiche et GET /api/cards/:id/legacy. Les variations, l’indice et les projections repartent sur la série séparée. Les anciennes recommandations sont écartées de la mesure des résultats. Les relevés peuvent être temporairement absents. Les prix sont des demandes en euros, hors port. Les doublons vendeur et les prix atypiques de l’échantillon affiché portent un motif d’exclusion.

## Variation d’une carte
Le dernier prix demandé est comparé à la dernière médiane disponible au plus tard à J − période, pour cette carte et cet état. La fenêtre de recherche remonte au maximum à J − (1,5 × période + 1 jour). La référence peut donc précéder la partie visible du graphique. La base 100 du comparateur reste ancrée sur le premier point visible. Sans référence, la variation reste vide. L’indice global suit le panier de cartes et ne mesure pas une carte individuelle. Aucune vente conclue n’est déduite de ces annonces.

## Explorer
Le filtre d’état change ensemble les offres, la médiane, le score, les variations et la confiance. Une confiance inconnue ne satisfait aucun seuil numérique. Les raretés « Magnifique » et « Magnifique rare » sont regroupées. La sélection de cinq cartes maximum se partage avec son état. Le mode tableau n’affiche pas les visuels. Les images de la grille après les premières cartes et les vignettes des annonces sont chargées à la demande.

### Transition des cotes non gradées

Si la dernière cote non gradée mélange encore les états, ouvrir la fiche permet de demander un nouveau relevé même avant expiration du cache, dans les limites du quota. Une recherche sans offre ne déclenche pas de boucle. La collection ignore les médianes non gradées enregistrées à l’ajout avant la migration 013 et conserve les prix d’achat saisis. Les anciens relevés restent consultables dans les archives.
