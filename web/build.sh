#!/bin/bash
set -e

SCRIPT_DIR="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"
echo "Deprecated: use build-game.sh <game-id> instead." >&2
if [ "$#" -eq 0 ]; then
    set -- gng
fi
exec "${SCRIPT_DIR}/build-game.sh" "$@"
