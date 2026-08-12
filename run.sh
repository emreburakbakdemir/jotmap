#!/usr/bin/env bash
set -e

BINARY="./jotmap"
PORT="${PORT:-8080}"
CORRELATE=""
INITX_STORE=""

# Parse flags
while [[ $# -gt 0 ]]; do
  case $1 in
    --correlate)   CORRELATE="$2";   shift 2 ;;
    --initx-store) INITX_STORE="$2"; shift 2 ;;
    --port)        PORT="$2";        shift 2 ;;
    *) echo "Unknown flag: $1"; exit 1 ;;
  esac
done

# Check dependencies
command -v go   >/dev/null 2>&1 || { echo "error: go is not installed"; exit 1; }
command -v npm  >/dev/null 2>&1 || { echo "error: npm is not installed"; exit 1; }

echo "==> Installing UI dependencies..."
cd ui && npm install --silent && cd ..

echo "==> Building UI..."
cd ui && npm run build --silent && cd ..

echo "==> Building jotmap..."
go build -o jotmap .

echo "==> Starting server on http://localhost:${PORT}"
ARGS="--port $PORT"
[[ -n "$CORRELATE" ]]   && ARGS="$ARGS --correlate $CORRELATE"
[[ -n "$INITX_STORE" ]] && ARGS="$ARGS --initx-store $INITX_STORE"

exec $BINARY server $ARGS
