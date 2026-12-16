# Lance HoloVault en développement sous Windows : backend (:4000) + frontend Vite (:5173).
$ErrorActionPreference = 'Stop'
$root = $PSScriptRoot

foreach ($dir in 'backend', 'frontend') {
  if (-not (Test-Path "$root\$dir\node_modules")) {
    Write-Host "  Installation des dépendances ($dir)…"
    npm ci --prefix "$root\$dir"
  }
}
if (-not (Test-Path "$root\backend\.env")) {
  Write-Host "  backend\.env absent : aucun prix eBay ne sera relevé (voir backend\.env.example)"
}

Write-Host "Lancement de HoloVault (dev)…"
$backend = Start-Process -PassThru -NoNewWindow -FilePath 'npm.cmd' -ArgumentList 'run', 'dev' -WorkingDirectory "$root\backend"
try {
  Set-Location "$root\frontend"
  npm run dev -- --port 5173 --strictPort
} finally {
  Stop-Process -Id $backend.Id -ErrorAction SilentlyContinue
}
