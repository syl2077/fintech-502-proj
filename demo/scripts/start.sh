#!/usr/bin/env bash
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
BACKEND="$ROOT/backend"
WEB="$ROOT/web"
URL="http://127.0.0.1:8000"

cd "$BACKEND"

if [[ ! -d .venv ]]; then
  echo "Creating Python venv..."
  python3 -m venv .venv
  .venv/bin/pip install -q -r requirements.txt
fi

if [[ ! -d "$WEB/node_modules" ]]; then
  echo "Installing frontend dependencies..."
  (cd "$WEB" && npm install)
fi

if [[ ! -f "$WEB/dist/index.html" ]]; then
  echo "Building frontend..."
  (cd "$WEB" && npm run build)
fi

if curl -sf "${URL}/api/health" >/dev/null 2>&1; then
  echo "Server already running at ${URL}"
else
  if lsof -nP -iTCP:8000 -sTCP:LISTEN >/dev/null 2>&1; then
    echo "Port 8000 is in use but health check failed."
    echo "Free the port or fix the other process, then retry."
    exit 1
  fi
  echo "Starting Midpoint at ${URL} ..."
  (sleep 2 && open "$URL" 2>/dev/null || true) &
  exec .venv/bin/uvicorn main:app --host 127.0.0.1 --port 8000
fi

echo "Opening ${URL} ..."
open "$URL" 2>/dev/null || echo "Open in your browser: ${URL}"
