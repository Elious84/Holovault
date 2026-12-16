#!/usr/bin/env bash
# Lance HoloVault en développement : backend (:4000) + frontend Vite (:5173).
# Ctrl+C arrête les deux. Les données (comptes, historique) restent dans backend/data.
set -euo pipefail

PROJECT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PIDS=()
cleanup() { for pid in "${PIDS[@]:-}"; do kill "$pid" 2>/dev/null || true; done; }
trap cleanup EXIT

wait_for() { # url, secondes
  for _ in $(seq 1 "$2"); do curl -s "$1" > /dev/null 2>&1 && return 0; sleep 1; done
  echo "  ⚠ $1 ne répond pas après $2 s" >&2
}

echo "Lancement de HoloVault (dev)…"
for dir in backend frontend; do
  [ -d "$PROJECT_DIR/$dir/node_modules" ] || { echo "  Installation des dépendances ($dir)…"; npm ci --prefix "$PROJECT_DIR/$dir"; }
done
[ -f "$PROJECT_DIR/backend/.env" ] || echo "  ℹ backend/.env absent : aucun prix eBay ne sera relevé (voir backend/.env.example)"

if ! curl -s http://127.0.0.1:4000/api/status > /dev/null 2>&1; then
  echo "  Backend sur :4000…"
  (cd "$PROJECT_DIR/backend" && npm run dev) &
  PIDS+=($!)
  wait_for http://127.0.0.1:4000/api/status 20
else
  echo "  Backend déjà lancé sur :4000"
fi

echo "  Frontend sur http://localhost:5173"
cd "$PROJECT_DIR/frontend" && npm run dev -- --port 5173 --strictPort
