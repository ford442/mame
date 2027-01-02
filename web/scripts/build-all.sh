#!/bin/bash
# Builds a complete web app for one game profile into web/dist/.
set -e

SCRIPT_DIR="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"
WEB_DIR="$(dirname -- "${SCRIPT_DIR}")"

if [ "$#" -ne 1 ]; then
    echo "Usage: $0 <game-id>" >&2
    exit 1
fi
GAME_ID="$1"

cd "${WEB_DIR}"

echo "=== [1/3] Checking profile and ROM ==="
node scripts/validate-game-profile.js "${GAME_ID}"
node scripts/check-rom.js "${GAME_ID}"

# webpack empties dist/, so it has to run before the MAME files are copied there.
echo "=== [2/3] Building the web app ==="
if [ ! -d node_modules ]; then
    npm ci
fi
GAME="${GAME_ID}" npm run build

echo "=== [3/3] Building MAME and copying it to dist/ ==="
./build-game.sh "${GAME_ID}"

echo
echo "To play, serve web/dist/ and open http://localhost:8000:"
echo "  python3 -m http.server 8000 --directory ${WEB_DIR}/dist"
