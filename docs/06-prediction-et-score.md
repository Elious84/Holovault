# 06 — Indice, prévisions et score

Tous les calculs utilisent exclusivement l'historique enregistré en base (relevés eBay.fr). Code : `backend/src/services/`, tests : `src/tests/forecast.test.ts`.

## Indice HoloVault FR (`marketIndex.ts`)

Indice chaîné, base 100 au premier jour : chaque jour, variation médiane des cartes cotées les deux jours (une carte sans nouveau relevé garde sa dernière valeur 7 jours au plus). Les entrées/sorties de cartes ne créent donc pas de sauts artificiels.

## Prévisions 7 / 30 / 90 jours (`forecast.ts`)

Modèle : marche aléatoire géométrique avec tendance amortie.

1. **Tendance** : pente d'une régression pondérée du log-prix (poids à demi-vie de 45 jours).
2. **Rétrécissement** : tant que l'historique est court, la tendance de la carte est rapprochée de celle du marché.
3. **Amortissement** : la tendance s'atténue avec l'horizon (τ = 45 jours) — une hausse récente ne se prolonge pas indéfiniment.
4. **Volatilité** : écart absolu médian (MAD) des variations de log-prix, ramené à un jour.
5. **Scénarios** : baissier = 10e centile, neutre = médiane, haussier = 90e centile (fourchette à 80 %).
6. **Confiance** : déduite de la longueur d'historique, du nombre d'offres et d'une **validation sur le passé** (le modèle est rejoué sur l'historique : erreur moyenne en % et taux de prix réels tombés dans la fourchette).

### Données insuffisantes

Aucun chiffre n'est produit (message explicite) si :

- moins de 8 relevés quotidiens ;
- historique couvrant moins de 14 j (horizon 7 j), 30 j (horizon 30 j) ou 90 j (horizon 90 j) ;
- dernier relevé de plus de 14 jours.

L'interface rappelle systématiquement qu'une prévision n'est pas une certitude ni un conseil financier.

## Score d'investissement (`scoring.ts`)

Score 0-100 sur six facteurs, tous issus du marché français :

| Facteur | Poids | Mesure |
| --- | --- | --- |
| Dynamique | 25 % | Variations 7 j et 30 j de la médiane |
| Liquidité | 20 % | Nombre d'offres et dispersion des prix (écart interquartile) |
| Rareté | 17 % | Rareté officielle FR |
| Attrait | 16 % | Pokémon / dresseurs les plus recherchés (noms français) |
| Maturité | 13 % | Âge de l'extension (fin de réimpression) |
| Prix | 9 % | Niveau de prix (ni trop bas pour être un placement, ni trop haut pour être liquide) |

Signaux : **Achat fort**, **Achat**, **À surveiller**, **Surchauffe** (hausse brutale récente), **Éviter**, **Sans cote FR**. Chaque fiche affiche le détail des facteurs et les raisons.

La liquidité du score mesure des offres et leur dispersion. Le libellé ne promet plus une revente facile. Depuis la mise à jour du collecteur, les offres d’un vendeur identifié ne comptent qu’une fois par segment. Les coefficients restent identiques.

## Opportunité d’une annonce
Le score de carte reste indépendant. Dans les bonnes affaires, les critères connus sont pondérés puis divisés par le poids disponible. Les ratios sont bornés de zéro à un. La décote relative pèse 30, la confiance 25, la fraîcheur linéaire sur six heures 15, la marge nette simulée divisée par le coût total 15, le volume de comparables rapporté à 20 offres 10 et la précision d’identification des comparables 5. Le tri ignore les simulations locales. Une marge négative contribue zéro avec son poids entier. Sans hypothèses de frais complètes, elle sort du dénominateur. Aucun seuil de score ne bloque les annonces.

## Suivi prospectif
Le premier cycle exploitable de chaque journée UTC fige les quatre sélections sans filtre, hors démonstration. Pour chaque carte, la référence est la médiane non gradée disponible à la sélection. À 30, 60 et 90 jours révolus, le premier relevé FR exploitable des 24 heures suivantes fixe définitivement le résultat. Une échéance manquée est comptée à part. Les cartes répétées à plusieurs dates ont autant d’observations. Les résultats sur /resultats décrivent les variations des médianes demandées et ne constituent ni des ventes réalisées ni un rendement net. Aucune reconstitution rétroactive.

## Lecture des séries courtes
L’historique de la fiche conserve les heures de relevé. Les observations du même jour restent visibles, même si leurs médianes sont identiques. Le tableau permet de consulter les bornes et l’effectif de chaque relevé. Les périodes filtrent la série disponible, sans compléter les jours manquants. L’indice quotidien utilise les dates UTC et la règle de report de sept jours. La variation affichée au-dessus de la courbe porte sur les points visibles.
La prévision agrège les relevés par jour UTC et par état. Plusieurs relevés le même jour ne débloquent pas une projection. L’API expose les deux minimums de la première échéance pour afficher la progression.
Une fiche ouverte sans contrôle depuis six heures peut déclencher un nouveau relevé dans la limite du quota. Les cycles réguliers peuvent rattraper les appels non utilisés au prorata du temps UTC écoulé, dans la limite du plafond par cycle et du budget journalier. Cette reprise ne recrée aucun relevé passé.

## Garde-fous d’Achat fort
Un score d’au moins 74 exige aussi 15 offres retenues ou plus, une confiance de cote d’au moins 80/100, un relevé strictement plus récent que 24 h et une variation mesurable à 30 jours pour le même état. En cas de manque, le signal devient « À surveiller » avec les motifs. La surchauffe reste prioritaire. Ces seuils ne masquent pas les annonces à 15 % de décote.
