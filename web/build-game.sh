#!/bin/bash
set -e

SCRIPT_DIR="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"
CHECKOUT_DIR="$(dirname -- "${SCRIPT_DIR}")"
if [ -n "${WORKSPACE:-}" ]; then
    MAME_DIR="${MAME_DIR:-${WORKSPACE}/mame}"
else
    MAME_DIR="${MAME_DIR:-${CHECKOUT_DIR}}"
    WORKSPACE="$(dirname -- "${CHECKOUT_DIR}")"
fi
EMSDK_ENV="${EMSDK_ENV:-${WORKSPACE}/emsdk/emsdk_env.sh}"
CORES="${CORES:-$(nproc)}"

if [ "$#" -ne 1 ]; then
    echo "Usage: $0 <game-id>" >&2
    exit 1
fi

if [ ! -d "${MAME_DIR}" ]; then
    echo "Error: MAME directory not found: ${MAME_DIR}" >&2
    exit 1
fi
MAME_DIR="$(cd -- "${MAME_DIR}" && pwd)"

PROFILE_JSON="$(node "${SCRIPT_DIR}/scripts/validate-game-profile.js" "$1" "${MAME_DIR}" --json)"
mapfile -t PROFILE_VALUES < <(node -e 'const p = JSON.parse(process.argv[1]); console.log(p.build.subtarget); console.log(p.rom.file); console.log(p.rom.embedPath); console.log(p.build.outputJs);' "${PROFILE_JSON}")
SUBTARGET="${PROFILE_VALUES[0]}"
ROM_PATH="${MAME_DIR}/roms/${PROFILE_VALUES[1]}"
EMBED_PATH="${PROFILE_VALUES[2]}"
OUTPUT_JS="${PROFILE_VALUES[3]}"
OUTPUT_BASE="${OUTPUT_JS%.js}"

if [ ! -f "${EMSDK_ENV}" ]; then
    echo "Error: Emscripten environment not found: ${EMSDK_ENV}" >&2
    exit 1
fi
if [[ ! "${CORES}" =~ ^[1-9][0-9]*$ ]]; then
    echo "Error: CORES must be a positive integer" >&2
    exit 1
fi
if [[ "${MAME_DIR}" == *'$'* || "${MAME_DIR}" == *'@'* || "${MAME_DIR}" == *$'\n'* ]]; then
    echo "Error: MAME_DIR cannot contain \$, @, or a newline" >&2
    exit 1
fi

source "${EMSDK_ENV}"
cd "${MAME_DIR}"

# SOURCES must stay unset, otherwise MAME ignores the generated subtarget.
unset SOURCES SOURCEFILTER
COMMON_FLAGS=(
    "SUBTARGET=${SUBTARGET}"
    "OSD=sdl3"
    "TOOLS=0"
    "USE_QTDEBUG=0"
    "NOWERROR=1"
    "USE_BGFX=0"
    # MAME's OpenGL renderer does not draw under WebGL; without it MAME uses SDL's renderer.
    "NO_OPENGL=1"
    "DEBUG=0"
    "SEPARATE_BIN=0"
)

printf -v ROM_ARG '%q' "${ROM_PATH}@${EMBED_PATH}"
printf -v OUTPUT_ARG '%q' "${MAME_DIR}/${OUTPUT_JS}"
# Browsers' TextDecoder rejects resizable buffers, so keep the growable heap off them.
WEB_LDFLAGS="-sASYNCIFY -sFORCE_FILESYSTEM=1 -sGROWABLE_ARRAYBUFFERS=0 --embed-file ${ROM_ARG} -o ${OUTPUT_ARG}"

echo "--- [STEP 1] Generating Project Files ---"
"${SCRIPT_DIR}/scripts/generate-subtarget.sh" "$1" "${MAME_DIR}"
make "-j${CORES}" "${COMMON_FLAGS[@]}" REGENIE=1 generate

echo "--- [STEP 2] Compiling MAME for Web ---"
# The generated makefile tracks an HTML target even though -o selects JavaScript.
rm -f -- "mame${SUBTARGET//-/_}.html" "${OUTPUT_JS}" "${OUTPUT_BASE}.wasm" "${OUTPUT_BASE}.data"
emmake make "-j${CORES}" "${COMMON_FLAGS[@]}" REGENIE=0 "LDFLAGS=${WEB_LDFLAGS}"

for extension in js wasm; do
    if [ ! -f "${OUTPUT_BASE}.${extension}" ]; then
        echo "Error: Expected build output not found: ${MAME_DIR}/${OUTPUT_BASE}.${extension}" >&2
        exit 1
    fi
done

mkdir -p "${SCRIPT_DIR}/dist"
cp -- "${OUTPUT_JS}" "${OUTPUT_BASE}.wasm" "${SCRIPT_DIR}/dist/"
if [ -f "${OUTPUT_BASE}.data" ]; then
    cp -- "${OUTPUT_BASE}.data" "${SCRIPT_DIR}/dist/"
else
    rm -f -- "${SCRIPT_DIR}/dist/${OUTPUT_BASE}.data"
fi
echo "Build complete: ${SCRIPT_DIR}/dist/${OUTPUT_JS}"
