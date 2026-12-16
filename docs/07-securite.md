# 07 — Sécurité

## Comptes

- Mots de passe : 10 caractères minimum, hachés avec **scrypt** (N = 2¹⁵, sel aléatoire de 16 octets), comparaison à temps constant.
- Connexion avec un email inconnu : un hachage factice est calculé pour que le temps de réponse ne révèle pas si le compte existe.
- Limitation : 10 tentatives de connexion/inscription par 15 minutes et par adresse IP.
- Changer d'email exige le mot de passe ; changer de mot de passe déconnecte les autres appareils ; supprimer le compte exige le mot de passe et efface sa collection (cascade).

## Sessions

- Jeton aléatoire de 256 bits dans un cookie `hv_session` **HttpOnly**, **SameSite=Lax** (et `Secure` en production).
- Seule l'empreinte SHA-256 du jeton est stockée en base : une fuite de la base ne permet pas d'ouvrir de session.
- Durée : 30 jours (`SESSION_DAYS`), prolongée à l'usage.

## Requêtes

- **CSRF** : toute requête qui modifie des données doit porter l'en-tête `X-HoloVault: 1` (impossible à ajouter depuis un autre site sans autorisation CORS) et, si présent, un en-tête `Origin` autorisé.
- **Validation** : toutes les entrées passent par des schémas zod ; corps JSON limité à 200 ko.
- **Isolation** : toutes les requêtes de collection filtrent sur l'identifiant de l'utilisateur de la session ; un utilisateur ne peut ni lire ni modifier les données d'un autre (testé).
- **En-têtes** : helmet + politique CSP stricte (scripts du site uniquement).
- **Proxy d'images** : n'accepte que des URL `https://assets.tcgdex.net/…` (pas de relais ouvert).

## Secrets

- Les clés eBay restent dans `backend/.env` (non versionné) et ne sont jamais envoyées au navigateur.
- Le serveur écoute par défaut sur `127.0.0.1` uniquement.

Signalement d'une faille : voir [SECURITY.md](../SECURITY.md).
