# Adding a game

This guide takes you from a ROM zip to a web app in `web/dist/`. You only need
to edit one JSON file, and often not even that. All commands are run from the
repository root.

```bash
./web/scripts/new-game.sh pacman    # create the profile
./web/scripts/build-all.sh pacman   # build everything into web/dist/
```

## One-time setup

You need Node.js 18 or later, Python 3, Git, Make and a C++ compiler.

Install Emscripten **6.0.2** with the Emscripten SDK, next to this checkout (not
inside it):

```bash
git clone https://github.com/emscripten-core/emsdk ../emsdk
../emsdk/emsdk install 6.0.2
../emsdk/emsdk activate 6.0.2
```

Use that version rather than `latest`: 7.0.5 fails to compile this source tree
with errors such as `no template named 'vector' in namespace 'std'`.

You do not need to `source` anything, as the build script does that. If the SDK
is somewhere else, set `EMSDK_ENV=/path/to/emsdk/emsdk_env.sh`.

## 1. Add your ROM

Copy the ROM zip into `roms/`, for example `roms/pacman.zip`. You supply the ROM
yourself; use only ROMs you have the right to use. Do not commit it: Git already
ignores new files in `roms/`. The built `.wasm` file **contains the ROM**, so the
same applies to anything you deploy.

Only one zip is built into each game. It must contain every file the game needs:

- For a **clone** (for example `pacman`, whose parent is `puckman`), use a
  non-merged set, or use the parent's merged zip (`--rom puckman.zip`).
- For a game that needs a **BIOS** (all Neo Geo games), the BIOS files must be
  inside the game's zip.

## 2. Find the driver short name

MAME identifies every game by a short name. If you have MAME installed:

```bash
mame -listfull | grep -i "pac-man"
```

If not, search the source:

```bash
grep -rhiE '^GAMEL?\(.*"pac-man' src/mame
```

```
GAME( 1980, pacman,    puckman,  pacman, ...  "Pac-Man (Midway)", ...
            ^ driver   ^ parent (0 if it is not a clone)
```

## 3. Create the profile

```bash
./web/scripts/new-game.sh pacman
```

Run it without arguments to be asked for the driver, ROM file, title and
controls instead. The options are:

| Option | Default |
|--------|---------|
| `--title "My title"` | MAME's name without the part in parentheses |
| `--rom file.zip` | `<driver>.zip` |
| `--preset platformer\|shooter\|neogeo` | `neogeo` for Neo Geo games, otherwise `platformer` |
| `--force` | off; an existing profile is not overwritten |

It writes three files. Commit all of them:

- `web/games/pacman.json`, the [game profile](games/README.md)
- `scripts/target/mame/pacman_web.lua` and `src/mame/pacman_web.flt`, the
  generated [MAME subtarget](games/README.md#subtarget-generation)

Read any `Note:` lines it prints. If the ROM is already in place, it also
compares its CRCs with the driver and warns about files that do not match. The
warning does not stop the build, but MAME will not start a game with missing
files.

You never need to copy or edit any React, TypeScript or webpack files. The one
web app reads everything it needs from the profile.

## 4. Check the controls

`ui.controls` in the profile is the list of controls the web app shows. The
presets use MAME's default player 1 keys:

| Preset | Buttons | Plus |
|--------|---------|------|
| `platformer` | Attack: Left Ctrl, Jump: Left Alt | arrows, Start: 1, Coin: 5 |
| `shooter` | Fire: Left Ctrl, Bomb: Left Alt | arrows, Start: 1, Coin: 5 |
| `neogeo` | A: Left Ctrl, B: Left Alt, C: Space, D: Left Shift | arrows, Start: 1, Coin: 5 |

Remove buttons the game does not have (Pac-Man has none, so delete Attack and
Jump). For a game with more buttons, add entries to `ui.controls`. MAME's defaults for
buttons 3 to 6 are Space, Left Shift, Z and X; write them as `" "`, `"Shift"`,
`"z"` and `"x"`.

**Keep MAME's default keys for now.** The browser's key presses reach MAME
directly, and remapping in the web app does not change what MAME reads
([issue #25](https://github.com/ford442/mame/issues/25)). Putting other keys in
the profile only makes the on-screen list wrong.

`new-game.sh` sets `ui.aspectRatio` to `3:4` for games with a vertical screen and
`4:3` otherwise.

## 5. Build and play

```bash
./web/scripts/build-all.sh pacman
```

This checks the profile and ROM, builds the web app, generates the subtarget,
compiles MAME with Emscripten and copies the `.js` and `.wasm` files into
`web/dist/`. The first build compiles the MAME core and takes about 10 minutes on
4 cores. Later builds reuse it, and take about 4 minutes, mostly linking. Set
`CORES` to limit parallel compile jobs.

Then serve the folder and open <http://localhost:8000>:

```bash
python3 -m http.server 8000 --directory web/dist
```

`web/dist/` holds **one game at a time**. Copy it elsewhere before you build
another game.

To work on the web app itself, `GAME=pacman npm run dev` (in `web/`) serves it
with live reload.

## Worked example: Ghosts 'n Goblins

The repository already ships this game, so you can follow along without adding
anything.

**ROM.** `roms/gng.zip` is included.

**Driver name.**

```bash
grep -rhiE "^GAMEL?\(.*\"ghosts'n goblins" src/mame
```

The list starts with `gng`, the parent set. Further down, `gnga`, `gngb`,
`gngt` and others name `gng` as their parent.

**Profile.** This is the command that creates a profile for it:

```bash
./web/scripts/new-game.sh gng
```

It stops because `web/games/gng.json` already exists. That file differs from a
freshly generated one only in its controls and title spacing.

**Controls.** This repository's copy of `src/mame/capcom/gng.cpp` changes player
1 to W/A/S/D, K and L, replacing MAME's default keys. That is why `gng.json`
lists K and L. (It still lists the arrows for movement, but only W/A/S/D move.)
This change is specific to this driver: do not copy those keys into other
profiles.

**Build.**

```bash
./web/scripts/build-all.sh gng
```

The ROM check warns that `mm_c_03`, `mm_c_04` and `mm_c_05` are not found. The
included zip is a different revision from the `gng` set (it matches `gngb` and
`gngt`), so MAME will report missing files when the game starts. To play it,
either replace `roms/gng.zip` with a `gng` set, or create a profile for the
revision the zip contains:

```bash
./web/scripts/new-game.sh gngt --rom gng.zip
```

`gngt` uses the same driver source, so it has the W/A/S/D, K and L keys too.
Copy the `ui.controls` block from `web/games/gng.json` into
`web/games/gngt.json`, then build and play it:

```bash
./web/scripts/build-all.sh gngt
```

## Troubleshooting

| Problem | What to do |
|---------|------------|
| `Driver "..." is not listed in src/mame/mame.lst` | Check the short name (step 2). The error suggests similar names. |
| `ROM file not found` | The file name in `rom.file` must exist in `roms/`. |
| `Emscripten environment not found` | See [one-time setup](#one-time-setup), or set `EMSDK_ENV`. |
| The page loads but the game does not start | Open the browser console. MAME lists any missing ROM files there. |
| A coin is not counted | Tap `5` instead of holding it. Ghosts 'n Goblins, for one, ignores a long press. |
| Link warnings such as `undefined symbol: glShadeModel`, or errors after changing Emscripten versions | Old object files are being reused. Delete `build/asmjs` and build again. |
| Compile or link errors about a missing device | Add it with [`build.devices`](games/README.md#device-flags). |

Useful environment variables are `CORES`, `EMSDK_ENV`, `WORKSPACE` and
`MAME_DIR`; see the [web README](README.md#building-mame-for-web).

## Building several games in CI

[`examples/build-games.yml`](examples/build-games.yml) is an example GitHub
Actions workflow that builds one game per matrix job. It is not enabled in this
repository. To use it, copy it to `.github/workflows/` and list your profile IDs
in `matrix.game`. Each job needs that game's ROM in `roms/`, so think about who
can access the repository and the build artifacts before adding ROMs there.
