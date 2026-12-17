# Alertes de collection

Suivre une carte et choisir son état sur sa fiche. Dans la collection, saisir le seuil de médiane en euros. Au prochain relevé réussi, une médiane inférieure ou égale au seuil déclenche une notification, même si c’est la première. Seule une remontée au-dessus du seuil réarme la notification. Un changement de seuil ou d’état lance un nouveau suivi. Sans cote, on conserve le dernier état de déclenchement.

Le détecteur signale aussi chaque nouvel identifiant d’annonce admissible à partir de 15 % de remise dans l’état exact suivi. Les quasi neuves relèvent de raw_nm pour ces alertes, même si leur prix contribue aussi à la médiane raw. Le filtre de remise de la page Bonnes affaires ne modifie pas les alertes. Les notifications historiques restent lisibles même si l’annonce expire ou si la carte est retirée de la collection.

GET /api/me/alerts renvoie les notifications du compte, le nombre non lu et le statut SMTP. PATCH /api/me/alerts accepte un objet JSON avec read à true pour tout marquer comme lu ou email à true ou false pour modifier le consentement. Les écritures utilisent X-HoloVault comme les autres routes du compte.

## Email facultatif

Configurer SMTP_HOST, SMTP_PORT (465 par défaut), SMTP_FROM, et si nécessaire SMTP_USER et SMTP_PASS dans backend/.env sur le serveur qui collecte les prix. Redémarrer puis cocher l’envoi dans la collection. La connexion utilise TLS direct sur 465 et impose STARTTLS sinon. L’option est associée à l’adresse du compte au moment de l’activation. Après un changement d’adresse, activer à nouveau. L’envoi est désactivé en mode démo.

Le relevé et les notifications sont enregistrés dans une même transaction. L’envoi est tenté une fois après validation. Un échec SMTP laisse la notification en base et un avertissement dans les journaux, sans nouvelle tentative automatique. Aucun SMTP n’est nécessaire aux tests.

## Exports

Les commandes Exporter en CSV dans /bonnes-affaires et /comparer exportent la sélection courante. Le comparateur produit quatre lignes par carte avec l’état, les indicateurs, la référence, les écarts et la prime. Les valeurs absentes restent vides. Encodage UTF-8, séparateur point-virgule et virgule décimale.
