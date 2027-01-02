# Web game profiles

Each web game is defined by a JSON file in this directory. The profile ID is
the filename without the `.json` extension and is used to select the profile
when building the web app or MAME.

To add a game, `./web/scripts/new-game.sh <driver>` creates its profile; see
[Adding a game](../ADDING_A_GAME.md).

## Profile format

```json
{
  "id": "gng",
  "title": "Ghosts 'n Goblins",
  "driver": "gng",
  "rom": {
    "file": "gng.zip",
    "embedPath": "/roms/gng.zip"
  },
  "build": {
    "subtarget": "gng_web",
    "sources": ["src/mame/capcom/gng.cpp"],
    "outputJs": "gng_web.js"
  },
  "ui": {
    "aspectRatio": "4:3",
    "controls": [
      { "label": "Up", "port": "P1_JOYSTICK_UP", "defaultKey": "ArrowUp" }
    ]
  }
}
```

- `id` is the profile's filename and MAME driver short name.
- `title` is shown in the web app; `driver` is passed to MAME at startup.
- `rom.file` is relative to the repository's `roms/` directory, and
  `rom.embedPath` is its absolute path in Emscripten's virtual filesystem.
- `build.subtarget` is the MAME web subtarget and must end in `_web`, `build.sources` contains source
  paths relative to the repository root, and `build.outputJs` is the generated
  MAME JavaScript filename loaded by the app.
- `build.devices` is optional and overrides the detected
  [device flags](#device-flags).
- `ui.aspectRatio` is written as `width:height`.
- `ui.controls` lists the controls. `label` is shown to the user. `port` is the MAME
  port type: `P1_JOYSTICK_UP` (`DOWN`, `LEFT`, `RIGHT`), `P1_BUTTON1` to
  `P1_BUTTON16`, the same for `P2_`, or `START1`, `START2`, `COIN1` and `COIN2`.
  `defaultKey` is the initial key as a `KeyboardEvent.code`, such as `KeyK`, `Digit1`
  or `Space`. Ports and keys must not repeat. See [Controls](../KEYBOARD.md).

The validator checks the profile fields, controls, ROM and source files, and that the
driver is registered in one of the listed source files:

```bash
cd web
npm run validate-profiles
node scripts/validate-game-profile.js gng
```

Select the profile for the web app with `GAME=<id>` (default `gng`), e.g.
`GAME=snowbros npm run build` or `GAME=snowbros npm run dev`. The MAME build scripts accept the profile ID:

```bash
npm run build:game -- gng
npm run build:game -- snowbros
```

## Subtarget generation

MAME needs a subtarget definition listing the devices and source files to
compile. It is generated from the profile, so a new game does not need any
hand-written Lua. `build:game` runs the generator on every build; it can also be
run from the repository root (Node.js and Python 3 are required):

```bash
./web/scripts/generate-subtarget.sh gng
```

This writes two files, which should be committed with the profile:

- `scripts/target/mame/<subtarget>.lua` - device flags and driver project
- `src/mame/<subtarget>.flt` - the driver sources to register

The subtarget can then be built directly:

```bash
emmake make SUBTARGET=gng_web OSD=sdl3
```

Do not also pass `SOURCES=`; MAME ignores the subtarget files when it is set.

### Device flags

The generator uses MAME's `scripts/build/makedep.py` to follow the `#include`s
of `build.sources`. That finds the CPU, sound, video, machine, bus and format
flags, as well as companion files such as `snowbros_v.cpp`. If a driver needs a
source file that is not found this way, add it to `build.sources`.

To set flags explicitly, add a `build.devices` block. Its categories are `cpus`,
`sounds`, `videos`, `machines`, `buses` and `formats`. A listed category
replaces everything detected for that category; the others are still detected.
Names are the keys used in `scripts/src/*.lua`, and unknown names are rejected.

```json
"devices": {
  "cpus": ["M6809", "Z80"],
  "sounds": ["YM2203"]
}
```

### Overrides

If a game needs a custom definition, check in `web/games/<id>.lua.override`. It
is copied to `scripts/target/mame/<subtarget>.lua` unchanged in place of the
generated Lua (`build.devices` is then ignored), and must define
`createProjects_mame_<subtarget>` and `linkProjects_mame_<subtarget>`. The
`.flt` file is still generated from `build.sources`.

See the [web README](../README.md#building-mame-for-web) for build setup and
configuration.
