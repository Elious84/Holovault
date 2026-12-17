# Bonnes affaires

La page /bonnes-affaires utilise GET /api/deals. Les paramètres facultatifs sont set (identifiant), rarity, segment, max (euros), discount (0–100, défaut 15), sort (discount, price ou recent).

Chaque relevé réussi remplace les candidats de la carte dans deals. Les offres actives au relevé expirent au bout de 24 h ou à la fin indiquée par eBay si elle survient avant. Vérifier la disponibilité sur eBay avant achat.

Sur les résultats FR à prix fixe en EUR, on exige un numéro complet avec le total officiel, un état explicite (quasi neuf, très bon état ou même organisme et même note) et un lien eBay. On exclut notamment les titres contradictoires, certaines variantes et les vendeurs dont le score d’évaluation connu est nul ou négatif. Un historique absent de la réponse reste inconnu. Le titre ne garantit ni authenticité ni état.

Pour chaque candidat, la médiane porte sur les autres offres admissibles du relevé avant échantillonnage, après filtrage de Tukey. Il en faut au moins cinq. Remise en % = 100 × (médiane − prix demandé) / médiane. Hors frais de port. Ce ne sont ni des ventes conclues ni des conseils financiers.
