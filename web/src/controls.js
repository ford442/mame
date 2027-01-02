// Turns a profile's controls and the user's key bindings into a MAME controller
// file (docs/source/advanced/ctrlr_config.rst). CommonJS, because the web app,
// the profile validator and the tests all load it.

// Bindable keys: KeyboardEvent.code -> MAME token. Keys that MAME's own user
// interface reacts to during play (Tab, Esc, F1-F12, Insert, `) are left out,
// as are lock and system keys.
const KEY_TOKENS = {
  ArrowUp: 'KEYCODE_UP',
  ArrowDown: 'KEYCODE_DOWN',
  ArrowLeft: 'KEYCODE_LEFT',
  ArrowRight: 'KEYCODE_RIGHT',
  Space: 'KEYCODE_SPACE',
  Enter: 'KEYCODE_ENTER',
  Backspace: 'KEYCODE_BACKSPACE',
  ControlLeft: 'KEYCODE_LCONTROL',
  ControlRight: 'KEYCODE_RCONTROL',
  AltLeft: 'KEYCODE_LALT',
  AltRight: 'KEYCODE_RALT',
  ShiftLeft: 'KEYCODE_LSHIFT',
  ShiftRight: 'KEYCODE_RSHIFT',
  Minus: 'KEYCODE_MINUS',
  Equal: 'KEYCODE_EQUALS',
  BracketLeft: 'KEYCODE_OPENBRACE',
  BracketRight: 'KEYCODE_CLOSEBRACE',
  Semicolon: 'KEYCODE_COLON',
  Quote: 'KEYCODE_QUOTE',
  Backslash: 'KEYCODE_BACKSLASH',
  IntlBackslash: 'KEYCODE_BACKSLASH2',
  Comma: 'KEYCODE_COMMA',
  Period: 'KEYCODE_STOP',
  Slash: 'KEYCODE_SLASH',
  NumpadDivide: 'KEYCODE_SLASHPAD',
  NumpadMultiply: 'KEYCODE_ASTERISK',
  NumpadSubtract: 'KEYCODE_MINUSPAD',
  NumpadAdd: 'KEYCODE_PLUSPAD',
  NumpadDecimal: 'KEYCODE_DELPAD',
  NumpadEnter: 'KEYCODE_ENTERPAD',
};
for (const letter of 'ABCDEFGHIJKLMNOPQRSTUVWXYZ') {
  KEY_TOKENS[`Key${letter}`] = `KEYCODE_${letter}`;
}
for (const digit of '0123456789') {
  KEY_TOKENS[`Digit${digit}`] = `KEYCODE_${digit}`;
  KEY_TOKENS[`Numpad${digit}`] = `KEYCODE_${digit}PAD`;
}

// MAME port types a control can use. The groups give the player number.
const PORT_PATTERN = /^(?:P([12])_(JOYSTICK_(?:UP|DOWN|LEFT|RIGHT)|BUTTON(?:[1-9]|1[0-6]))|(START|COIN)([12]))$/;

// MAME's default keys (src/emu/inpttype.ipp) for inputs the profile may not list.
// They give way when the user binds the same key to something else.
const MAME_DEFAULT_KEYS = {
  P1_JOYSTICK_UP: 'ArrowUp',
  P1_JOYSTICK_DOWN: 'ArrowDown',
  P1_JOYSTICK_LEFT: 'ArrowLeft',
  P1_JOYSTICK_RIGHT: 'ArrowRight',
  P1_BUTTON1: 'ControlLeft',
  P1_BUTTON2: 'AltLeft',
  P1_BUTTON3: 'Space',
  P1_BUTTON4: 'ShiftLeft',
  P1_BUTTON5: 'KeyZ',
  P1_BUTTON6: 'KeyX',
  P1_BUTTON7: 'KeyC',
  P1_BUTTON8: 'KeyV',
  P1_BUTTON9: 'KeyB',
  P1_BUTTON10: 'KeyN',
  P1_BUTTON11: 'KeyM',
  P2_JOYSTICK_UP: 'KeyR',
  P2_JOYSTICK_DOWN: 'KeyF',
  P2_JOYSTICK_LEFT: 'KeyD',
  P2_JOYSTICK_RIGHT: 'KeyG',
  P2_BUTTON1: 'KeyA',
  P2_BUTTON2: 'KeyS',
  P2_BUTTON3: 'KeyQ',
  P2_BUTTON4: 'KeyW',
  P2_BUTTON5: 'KeyE',
  START2: 'Digit2',
  START3: 'Digit3',
  START4: 'Digit4',
  COIN2: 'Digit6',
  COIN3: 'Digit7',
  COIN4: 'Digit8',
  SERVICE1: 'Digit9',
  TILT: 'KeyT',
};

// Browser gamepad index used by each player. Index 1 is often a duplicate.
const PLAYER_GAMEPAD_INDEX = { 1: 0, 2: 2 };

const GAMEPAD_ITEMS = {
  JOYSTICK_UP: ['YAXIS_UP_SWITCH', 'HAT1UP'],
  JOYSTICK_DOWN: ['YAXIS_DOWN_SWITCH', 'HAT1DOWN'],
  JOYSTICK_LEFT: ['XAXIS_LEFT_SWITCH', 'HAT1LEFT'],
  JOYSTICK_RIGHT: ['XAXIS_RIGHT_SWITCH', 'HAT1RIGHT'],
  START: ['START'],
  COIN: ['SELECT'],
};

/** @param {string} port */
const isPort = port => PORT_PATTERN.test(port);

/** @param {string} code */
const isBindableKey = code => Object.hasOwn(KEY_TOKENS, code);

/**
 * "KeyK" -> "K", "ControlLeft" -> "Control Left"
 * @param {string} code
 */
const keyLabel = code => code.replace(/^(Key|Digit)/, '').replace(/([a-z])([A-Z0-9])/g, '$1 $2');

/**
 * @param {{ port: string, defaultKey: string }[]} controls
 * @returns {Record<string, string>} port -> KeyboardEvent.code
 */
function defaultBindings(controls) {
  return Object.fromEntries(controls.map(({ port, defaultKey }) => [port, defaultKey]));
}

/**
 * The port that already uses a key, other than the one being bound.
 * @param {Record<string, string>} bindings
 * @param {string} port
 * @param {string} code
 * @returns {string | undefined}
 */
function findConflict(bindings, port, code) {
  return Object.keys(bindings).find(other => other !== port && bindings[other] === code);
}

/**
 * Applies saved bindings (JSON) to the defaults. Entries that no longer fit the
 * profile are ignored; if the result has duplicate keys, the defaults are used.
 * @param {{ port: string, defaultKey: string }[]} controls
 * @param {string | null} saved
 * @returns {Record<string, string>}
 */
function restoreBindings(controls, saved) {
  const defaults = defaultBindings(controls);
  let stored;
  try {
    stored = JSON.parse(saved || 'null');
  } catch {
    return defaults;
  }
  if (!stored || typeof stored !== 'object') {
    return defaults;
  }
  const bindings = { ...defaults };
  for (const port of Object.keys(defaults)) {
    if (Object.hasOwn(stored, port) && isBindableKey(stored[port])) {
      bindings[port] = stored[port];
    }
  }
  const keys = Object.values(bindings);
  return new Set(keys).size === keys.length ? bindings : defaults;
}

/**
 * MAME numbers joysticks in browser index order, skipping empty slots, so a
 * player's JOYCODE number depends on which gamepads are connected.
 * @param {ArrayLike<unknown>} gamepads result of navigator.getGamepads()
 * @returns {Record<string, number>} player -> JOYCODE number, if connected
 */
function joystickNumbers(gamepads) {
  const slots = Array.from(gamepads);
  /** @type {Record<string, number>} */
  const numbers = {};
  for (const [player, index] of Object.entries(PLAYER_GAMEPAD_INDEX)) {
    if (slots[index]) {
      numbers[player] = slots.slice(0, index + 1).filter(Boolean).length;
    }
  }
  return numbers;
}

/**
 * @param {string} port
 * @param {Record<string, number>} joysticks
 * @returns {string[]}
 */
function gamepadTokens(port, joysticks) {
  const match = PORT_PATTERN.exec(port);
  const number = match && joysticks[match[1] || match[4]];
  if (!match || !number) {
    return [];
  }
  const input = match[2] || match[3];
  return (GAMEPAD_ITEMS[input] || [input]).map(item => `JOYCODE_${number}_${item}`);
}

/**
 * @param {Record<string, string>} bindings port -> KeyboardEvent.code
 * @param {Record<string, number>} [joysticks] result of joystickNumbers()
 * @returns {string} contents of the controller file
 */
function buildControllerConfig(bindings, joysticks = {}) {
  /** @type {Record<string, string | undefined>} */
  const keys = {};
  const used = new Set();
  for (const [port, code] of Object.entries(bindings)) {
    if (!isPort(port)) {
      throw new Error(`Unsupported MAME port type "${port}"`);
    }
    if (!isBindableKey(code)) {
      throw new Error(`Key "${code}" cannot be bound to ${port}`);
    }
    if (used.has(code)) {
      throw new Error(`Key "${code}" is bound more than once`);
    }
    keys[port] = code;
    used.add(code);
  }
  for (const [port, code] of Object.entries(MAME_DEFAULT_KEYS)) {
    if (!Object.hasOwn(keys, port)) {
      keys[port] = used.has(code) ? undefined : code;
    }
  }
  // A newseq replaces MAME's whole default, so it has to name the gamepad too.
  // Player 2's gamepad gets every button that player 1 has.
  for (const port of Object.keys(bindings)) {
    const other = port.replace(/^P1_/, 'P2_');
    if (!Object.hasOwn(keys, other)) {
      keys[other] = undefined;
    }
  }

  const ports = Object.entries(keys).map(([port, code]) => {
    const tokens = [...(code ? [KEY_TOKENS[code]] : []), ...gamepadTokens(port, joysticks)];
    return `            <port type="${port}">
                <newseq type="standard">${tokens.join(' OR ') || 'NONE'}</newseq>
            </port>`;
  });
  return `<?xml version="1.0"?>
<mameconfig version="10">
    <system name="default">
        <input>
${ports.join('\n')}
        </input>
    </system>
</mameconfig>
`;
}

module.exports = {
  KEY_TOKENS,
  MAME_DEFAULT_KEYS,
  PLAYER_GAMEPAD_INDEX,
  buildControllerConfig,
  defaultBindings,
  findConflict,
  isBindableKey,
  isPort,
  joystickNumbers,
  keyLabel,
  restoreBindings,
};
