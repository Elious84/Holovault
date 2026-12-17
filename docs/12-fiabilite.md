# Fiabilité des annonces

Une offre est suivie par carte et identifiant eBay pendant sa présence dans les relevés. La base conserve sa première observation, le prix précédent et la date du dernier changement. Une absence ne prouve jamais une vente. La fiche montre au maximum les 30 offres les moins chères. Les lignes expirées disparaissent de la lecture après six heures ou à la fin déclarée. Le cycle de collecte les purge. Une notification ancienne reste un événement privé, son lien et son prix sont masqués sans offre active correspondante.

Le plafond de six heures suit la [licence API eBay, section sur la fraîcheur des annonces](https://developer.ebay.com/support/api-license-agreement). Le [filtre de localisation](https://developer.ebay.com/api-docs/buy/static/ref-buy-browse-filters.html) concerne l’article. La résidence du vendeur n’est pas établie.

La page Sources et GET /api/quality comptent le dernier contrôle de chaque carte sur six heures. Une recherche parcourt au plus cinq pages de 200, dans le budget journalier partagé, nouvelles tentatives comprises. Si des pages manquent ou si la déduplication révèle moins de résultats que le total annoncé, les offres sont retirées. Le prix précédent garde sa date. Un incident réseau est signalé séparément dans la santé du fournisseur. Les résultats reçus sont comptés avant filtrage et les annonces retenues après filtrage, avant le calcul statistique.

## Identité et indépendance

Un numéro fractionnaire doit être unique et son dénominateur doit correspondre au total officiel si connu. Les variantes explicitement signalées comme reverse, première édition, dédicacées, estampillées ou cartes à erreur sont écartées de la cote standard. Un état contradictoire est écarté. Le titre ne garantit ni l’authenticité ni l’absence d’une variante non mentionnée.

Pour un même segment, la cote retient le prix le moins cher de chaque vendeur identifié dans la réponse. Son nom ne quitte pas le traitement en mémoire. Deux vendeurs inconnus ne sont pas présumés identiques. Pour les bonnes affaires, le groupe de référence exige en plus le numéro complet, le même état précis, la même finition annoncée et, pour les cartes gradées, le même organisme et la même note (9 distinct de 9,5). Les vues générales conservent le groupe 9–9,5. L’absence de précision sur la finition forme un groupe à part.

## Confiance de la cote

La note décrit les données et ne filtre pas les alertes. Chaque composante est bornée puis arrondie au point. Les seuils ci-dessous constituent une grille initiale, à calibrer manuellement sur des annonces réelles.

| Critère | Maximum | Calcul |
|---|---:|---|
| Volume | 25 | Proportion de 20 offres après filtrage |
| Identification | 25 | Part respectant les règles strictes du détecteur, dont fraction et état explicite |
| Vendeurs | 15 | Proportion de 10 vendeurs distincts connus sur le relevé |
| Dispersion | 15 | Un moins l’écart interquartile divisé par la médiane, zéro si moins de deux offres |
| Fraîcheur | 10 | Décroissance linéaire de 10 à 0 en six heures |
| Historique | 10 | Nombre de jours UTC avec médiane non simulée sur les 30 jours précédents, divisé par 30 |

Pour une annonce, les cinq premières composantes portent sur ses comparables hors candidat. L’historique reste celui du segment de la carte, qui peut être plus large que le groupe de comparaison. Les relevés antérieurs à cette version n’ont pas les métadonnées nécessaires. La note ne représente ni une probabilité ni une authentification.

## Livraison et simulation

Définir EBAY_DELIVERY_ZIP dans backend/.env avec un code postal français de référence **public** à cinq chiffres. Il est envoyé à eBay dans [contextualLocation](https://developer.ebay.com/api-docs/buy/api-browse.html) et affiché avec le prix livré. Le port retenu est le moins cher annoncé pour cette destination en euros natifs. Sans destination ou sans tarif exploitable, le port reste inconnu. Le budget, la cote et la remise restent hors port.

Le simulateur de /bonnes-affaires calcule en centimes. Coût total = annonce + port entrant + frais acheteur. Marge simulée = revente saisie − commission sur cette revente − frais fixes − emballage − port sortant − coût total. Le prix d’achat maximal hors port retranche également la marge visée du produit net de la vente, après prise en compte du port entrant et des frais acheteur. Le résultat dépend de toutes les hypothèses saisies. Aucune vente réalisée ne se déduit de ce calcul.

## Contrôle avant alerte

Une recherche seule n’établit pas qu’une annonce reste achetable. Avant la première notification d’une bonne affaire sur l’état suivi, HoloVault demande le détail via [Browse getItem](https://developer.ebay.com/api-docs/buy/static/api-browse.html). Une seule relecture est nécessaire pour tous les abonnés à cette offre dans le cycle. L’identifiant, le titre, le prix en euros natifs, la localisation en France, l’achat immédiat, la langue et le segment doivent concorder. Le stock doit être explicitement disponible et la fin éventuelle encore future. Les annonces invalidées sont retirées avant le recalcul des références.

Le contrôle a moins d’une minute à la création de la notification. En cas de panne, aucune nouvelle alerte d’annonce non vérifiée n’est créée. Réessai au prochain relevé si l’annonce est encore admissible. Un relevé sans abonné ou déjà notifié peut rester visible avec la mention de recherche simple. La date de vérification vaut pour ce contrôle uniquement. Le prix et le stock peuvent évoluer ensuite. Les seuils de collection portent toujours sur la médiane observée du segment.
