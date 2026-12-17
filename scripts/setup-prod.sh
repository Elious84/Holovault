#!/usr/bin/env bash
# Mise en ligne de HoloVault — à lancer UNE fois, dans ton propre terminal (les secrets ne s'affichent pas).
# Prérequis : le rôle « holovault » et le schéma « holovault » créés dans Supabase (projet finalproject),
#             gh connecté au compte GitHub, backend/.env contenant les clés eBay.
# Ce que fait le script :
#   1. crée les tables dans Supabase (schéma holovault) ;
#   2. y copie les prix déjà relevés en local (aucun compte) ;
#   3. enregistre les 3 secrets GitHub utilisés par la collecte automatique ;
#   4. écrit backend/.env.production (non versionné) pour les coller ensuite dans Render ;
#   5. lance une première collecte GitHub Actions.
set -euo pipefail
cd "$(dirname "$0")/../backend"

REF=jkoyxcdzejkecjnmztuu
REPO=Elious84/Holovault

envval() { grep -E "^$1=" .env | head -1 | cut -d= -f2- | sed -E 's/^["'\'']//; s/["'\'']$//'; }
EBAY_ID=$(envval EBAY_CLIENT_ID)
EBAY_SECRET=$(envval EBAY_CLIENT_SECRET)
[ -n "$EBAY_ID" ] && [ -n "$EBAY_SECRET" ] || { echo "Clés eBay introuvables dans backend/.env"; exit 1; }

read -rsp "Mot de passe choisi pour le rôle holovault dans Supabase : " PW; echo
ENC=$(PW="$PW" node -e 'process.stdout.write(encodeURIComponent(process.env.PW))')
unset PW

URL=""
for host in aws-0-eu-west-1 aws-1-eu-west-1; do
  CAND="postgresql://holovault.$REF:$ENC@$host.pooler.supabase.com:5432/postgres"
  echo "→ Connexion via $host…"
  if DATABASE_URL="$CAND" DATABASE_SCHEMA=holovault npm run -s db:migrate; then URL="$CAND"; break; fi
done
[ -n "$URL" ] || { echo "Connexion impossible : vérifie le mot de passe et que le SQL a bien été exécuté dans Supabase."; exit 1; }

echo "→ Copie des prix déjà relevés…"
DATABASE_URL="$URL" DATABASE_SCHEMA=holovault npm run -s push:data

echo "→ Secrets GitHub…"
printf %s "$URL" | gh secret set DATABASE_URL -R "$REPO"
printf %s "$EBAY_ID" | gh secret set EBAY_CLIENT_ID -R "$REPO"
printf %s "$EBAY_SECRET" | gh secret set EBAY_CLIENT_SECRET -R "$REPO"

umask 077
printf 'DATABASE_URL=%s\nEBAY_CLIENT_ID=%s\nEBAY_CLIENT_SECRET=%s\n' "$URL" "$EBAY_ID" "$EBAY_SECRET" > .env.production
echo "→ Valeurs pour Render écrites dans backend/.env.production (ne pas partager)."

gh workflow run collect.yml -R "$REPO" && echo "→ Première collecte lancée sur GitHub Actions."
echo "Terminé ✔"
