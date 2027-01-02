# Controls in MAME Web

The web app does not forward key presses itself. SDL3 reads the keyboard and
gamepads directly, and the app tells MAME what they mean with a
[controller file](../docs/source/advanced/ctrlr_config.rst).

## How it works

1. The [game profile](games/README.md) lists the controls. Each has a label, a
   MAME port type such as `P1_BUTTON1`, and a default key.
2. The configuration screen lets the user change the keys. Changes are saved in
   `localStorage` under `mame-web:controls:<game id>`. A key that another control
   already uses is rejected.
3. When the game starts, `buildControllerConfig()` in
   [`src/controls.js`](src/controls.js) turns the mapping into XML. The app writes
   it to `/ctrlr/web.cfg` in Emscripten's file system and starts MAME with
   `-ctrlrpath /ctrlr -ctrlr web`.

Keys are stored as
[`KeyboardEvent.code`](https://developer.mozilla.org/en-US/docs/Web/API/UI_Events/Keyboard_event_code_values)
values. They name the physical key, whatever the keyboard layout. `KEY_TOKENS` in
`controls.js` lists the keys that can be used. Esc, Tab, Insert, `` ` `` and F1-F12 are
missing on purpose, because they control MAME itself.

A controller file only changes MAME's default inputs. Drivers that set their own
keys with `PORT_CODE` are not affected by it, so do not add `PORT_CODE` to a
driver to change the web controls.

## Default keys

Ghosts 'n Goblins and Snow Bros. use:

| Action | Key |
|--------|-----|
| Move | Arrow keys |
| Attack | K |
| Jump | L |
| Start | 1 |
| Coin | 5 |

Player 2 uses MAME's default keys: R/F/D/G to move, A and S for buttons 1 and 2, 2
to start and 6 for a coin. If player 1 takes one of these keys, it stops working
for player 2. The same goes for MAME's service coin (9) and tilt (T) keys.

## Gamepads

| Player | Browser gamepad index |
|--------|-----------------------|
| 1 | 0 |
| 2 | 2 |

Other indexes are ignored. The left stick and D-pad move, the face buttons are
buttons 1 to 4, Start starts and Select/Back inserts a coin.

Press a button on each gamepad **before** starting the game. Browsers hide gamepads
until then, and MAME only looks for them at startup. If a gamepad disconnects during
the game, reload the page to use it again.

**Controller Setup** shows what the browser receives from each gamepad. It does not
send anything to MAME.

## Tests

```bash
cd web
npm test
```
