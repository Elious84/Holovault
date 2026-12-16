# Sécurité

## Signaler une faille

Merci de ne pas ouvrir de ticket public : contacter le mainteneur du dépôt en privé, avec une description et, si possible, les étapes pour reproduire le problème.

## Mesures en place

Résumé (détails dans [docs/07-securite.md](docs/07-securite.md)) :

- mots de passe hachés avec scrypt, jamais stockés ni journalisés en clair ;
- sessions par cookie HttpOnly/SameSite, seule l'empreinte du jeton est en base ;
- protection CSRF par en-tête dédié + contrôle d'origine ;
- validation de toutes les entrées (zod), limitation des tentatives de connexion ;
- isolation stricte des collections entre utilisateurs ;
- clés eBay uniquement côté serveur (`backend/.env`, non versionné) ;
- serveur à l'écoute de `127.0.0.1` par défaut.

## Bonnes pratiques de déploiement

- Servir l'application derrière HTTPS et définir `NODE_ENV=production` (cookie `Secure`).
- Définir `APP_ORIGIN` sur l'URL publique.
- Sauvegarder régulièrement `backend/data/holovault.sqlite`.
