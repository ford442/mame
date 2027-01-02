# **web** #

Contains web application part of MAME

Licensed under [The BSD 3-Clause License](http://opensource.org/licenses/BSD-3-Clause)

## Building the Web Application

This directory contains a modern React/TypeScript web application for running MAME in the browser using Emscripten.

### Prerequisites

- Node.js 16 or later
- npm or yarn

### Installation

```bash
cd web
npm install
```

### Development

To start the development server:

```bash
npm run dev
```

This will start a webpack dev server on http://localhost:8080

### Production Build

To build the web application for production:

```bash
npm run build
```

This will create optimized production files in the `dist/` directory.

### Building MAME for Web

**To add a new game, follow [Adding a game](ADDING_A_GAME.md).**

Install and activate Emscripten 6.0.2 with its SDK, and place the game's ROM under
`roms/` as specified by its [game profile](games/README.md). Then build the web
app and MAME into `web/dist/` with one command, from the repository root:

```bash
./web/scripts/build-all.sh gng
# Or: ./web/scripts/build-all.sh snowbros
```

The two halves can also be run separately. Build the web application first
(webpack cleans `dist/`), selecting the same game, then compile MAME:

```bash
cd web
GAME=gng npm run build
npm run build:game -- gng

# Dev server for any profile
GAME=snowbros npm run dev
```

The build validates the profile and ROM, [generates the MAME
subtarget](games/README.md#subtarget-generation), compiles it, then copies the
profile's JavaScript output and its matching `.wasm` and optional `.data` files
to `web/dist/`. Run the MAME build again after any webpack production build.

The script defaults to this checkout as `MAME_DIR`, a sibling `emsdk` directory,
and all available CPU cores. Set `WORKSPACE` to change the parent directory
containing `mame` and `emsdk`, or override `MAME_DIR`, `EMSDK_ENV` (the path to
`emsdk_env.sh`), and `CORES` individually. For example:

```bash
WORKSPACE=/content/build_space CORES=8 npm run build:game -- gng
```

`build.sh`, `build_snowbros.sh`, and `../scripts/build_wasm.sh` are deprecated
compatibility wrappers. The latter now runs both build steps and writes to
`web/dist/` instead of `public/`.

### File Structure

- `src/` - Source files for the web application
  - `App.tsx` - Main React component
  - `index.tsx` - Entry point
  - `index.html` - HTML template
- `package.json` - NPM dependencies and scripts
- `project.json` - Project configuration
- `tsconfig.json` - TypeScript configuration
- `webpack.config.js` - Webpack build configuration

### Integration with MAME

The web application is designed to load and run MAME compiled with Emscripten. It:

1. Provides a canvas element for MAME to render to
2. Sets up the Emscripten Module configuration
3. Loads the compiled MAME JavaScript file
4. Provides UI controls for interacting with MAME (reset buttons, etc.)
5. Handles keyboard input and maps it to MAME's SDL keyboard system

### Keyboard Controls

The application includes a keyboard handler that maps browser keyboard events to MAME's SDL input system. See [KEYBOARD.md](KEYBOARD.md) for detailed information about:

- Keyboard control mappings
- SDL scancode reference
- Customization guide

**Default controls for Ghosts n Goblins:**
- Movement: W/A/S/D
- Attack: K
- Jump: L
- Start: 1
- Coin: 5

### Custom HTML Template

Instead of using Emscripten's default HTML output, this custom web application provides:

- Modern React-based UI
- Custom styling and layout
- Better control integration
- Improved user experience
