#!/bin/bash
set -e

SCRIPT_DIR="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"
echo "Deprecated: use web/build-game.sh <game-id>; output is now in web/dist/." >&2
if [ "$#" -eq 0 ]; then
    set -- gng
fi
exec "${SCRIPT_DIR}/../web/build-game.sh" "$@"
