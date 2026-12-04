#!/bin/bash
set -e

SCRIPT_DIR="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"
echo "Deprecated: use build-game.sh snowbros instead." >&2
exec "${SCRIPT_DIR}/build-game.sh" snowbros "$@"
