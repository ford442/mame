const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const {
  KEY_TOKENS,
  MAME_DEFAULT_KEYS,
  buildControllerConfig,
  defaultBindings,
  findConflict,
  isBindableKey,
  isPort,
  joystickNumbers,
  keyLabel,
  restoreBindings,
} = require('../src/controls');

const MAME_ROOT = path.resolve(__dirname, '..', '..');
const readSource = file => fs.readFileSync(path.join(MAME_ROOT, file), 'utf8');
const loadControls = id =>
  JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'games', `${id}.json`), 'utf8')).ui.controls;
const CONTROLS = loadControls('gng');

// port type -> input sequence
function sequences(xml) {
  const ports = [...xml.matchAll(/<port type="(\w+)">\s*<newseq type="standard">([^<]+)<\/newseq>\s*<\/port>/g)];
  assert.equal(ports.length, xml.match(/<port /g).length);
  const result = Object.fromEntries(ports.map(([, port, sequence]) => [port, sequence]));
  assert.equal(Object.keys(result).length, ports.length, 'each port is listed once');
  return result;
}

test('writes a MAME controller file for all systems', () => {
  const xml = buildControllerConfig({ P1_BUTTON1: 'KeyK' });
  assert.match(xml, /^<\?xml version="1.0"\?>\n<mameconfig version="10">\n\s*<system name="default">\n\s*<input>\n/);
  assert.match(xml, /<\/input>\n\s*<\/system>\n<\/mameconfig>\n$/);
});

for (const id of ['gng', 'snowbros']) {
  test(`${id} defaults reach MAME`, () => {
    const result = sequences(buildControllerConfig(defaultBindings(loadControls(id))));
    assert.equal(result.P1_JOYSTICK_UP, 'KEYCODE_UP');
    assert.equal(result.P1_JOYSTICK_LEFT, 'KEYCODE_LEFT');
    assert.equal(result.P1_BUTTON1, 'KEYCODE_K');
    assert.equal(result.P1_BUTTON2, 'KEYCODE_L');
    assert.equal(result.START1, 'KEYCODE_1');
    assert.equal(result.COIN1, 'KEYCODE_5');
    assert.equal(result.P2_BUTTON1, 'KEYCODE_A');
  });
}

test('gamepads are added next to the keys', () => {
  const result = sequences(buildControllerConfig(defaultBindings(CONTROLS), { 1: 1, 2: 3 }));
  assert.equal(result.P1_JOYSTICK_UP, 'KEYCODE_UP OR JOYCODE_1_YAXIS_UP_SWITCH OR JOYCODE_1_HAT1UP');
  assert.equal(result.P1_BUTTON1, 'KEYCODE_K OR JOYCODE_1_BUTTON1');
  assert.equal(result.START1, 'KEYCODE_1 OR JOYCODE_1_START');
  assert.equal(result.COIN1, 'KEYCODE_5 OR JOYCODE_1_SELECT');
  assert.equal(result.P2_JOYSTICK_LEFT, 'KEYCODE_D OR JOYCODE_3_XAXIS_LEFT_SWITCH OR JOYCODE_3_HAT1LEFT');
  assert.equal(result.P2_BUTTON2, 'KEYCODE_S OR JOYCODE_3_BUTTON2');
  assert.equal(result.START2, 'KEYCODE_2 OR JOYCODE_3_START');
  assert.equal(result.COIN2, 'KEYCODE_6 OR JOYCODE_3_SELECT');
});

test('player 2 gets player 1 buttons that have no default key', () => {
  assert.equal(sequences(buildControllerConfig({ P1_BUTTON6: 'KeyX' }, { 2: 2 })).P2_BUTTON6, 'JOYCODE_2_BUTTON6');
});

test('a taken key is released from other MAME inputs', () => {
  const bindings = { P1_BUTTON1: 'KeyA', P1_BUTTON2: 'KeyT', COIN1: 'Digit6' };
  const result = sequences(buildControllerConfig(bindings));
  assert.equal(result.P1_BUTTON1, 'KEYCODE_A');
  assert.equal(result.P2_BUTTON1, 'NONE');
  assert.equal(result.TILT, 'NONE');
  assert.equal(result.COIN2, 'NONE');
  assert.equal(result.P2_BUTTON2, 'KEYCODE_S');
  assert.equal(sequences(buildControllerConfig(bindings, { 2: 1 })).P2_BUTTON1, 'JOYCODE_1_BUTTON1');
});

test('a taken key is released from unlisted player 1 buttons', () => {
  const bindings = { ...defaultBindings(loadControls('snowbros')), P1_BUTTON1: 'Space' };
  const result = sequences(buildControllerConfig(bindings));
  assert.equal(result.P1_BUTTON1, 'KEYCODE_SPACE');
  assert.equal(result.P1_BUTTON3, 'NONE');
  assert.equal(result.P1_BUTTON4, 'KEYCODE_LSHIFT');
});

test('a profile can list player 2 controls itself', () => {
  const result = sequences(buildControllerConfig({ P1_BUTTON1: 'KeyK', P2_BUTTON1: 'Numpad0' }));
  assert.equal(result.P2_BUTTON1, 'KEYCODE_0PAD');
});

test('invalid bindings are rejected', () => {
  assert.throws(() => buildControllerConfig({ P1_BUTTON1: 'KeyK', P1_BUTTON2: 'KeyK' }), /bound more than once/);
  assert.throws(() => buildControllerConfig({ P1_BUTTON1: 'Escape' }), /cannot be bound/);
  assert.throws(() => buildControllerConfig({ '"/>': 'KeyK' }), /Unsupported MAME port/);
});

test('players use browser gamepads 0 and 2', () => {
  const pad = {};
  assert.deepEqual(joystickNumbers([]), {});
  assert.deepEqual(joystickNumbers([pad, null, null, null]), { 1: 1 });
  assert.deepEqual(joystickNumbers([pad, pad, pad, null]), { 1: 1, 2: 3 });
  assert.deepEqual(joystickNumbers([pad, null, pad, null]), { 1: 1, 2: 2 });
  assert.deepEqual(joystickNumbers([null, null, pad, null]), { 2: 1 });
  assert.deepEqual(joystickNumbers([null, pad, null, null]), {});
});

test('saved bindings are merged with the defaults', () => {
  const defaults = defaultBindings(CONTROLS);
  const saved = JSON.stringify({ P1_BUTTON1: 'Space', P1_BUTTON9: 'KeyZ', P1_BUTTON2: 'Escape' });
  assert.deepEqual(restoreBindings(CONTROLS, saved), { ...defaults, P1_BUTTON1: 'Space' });
  for (const invalid of [null, '', '{', '3', '[]', 'null', '{"P1_BUTTON1":"KeyL"}', '{"P1_BUTTON1":{}}']) {
    assert.deepEqual(restoreBindings(CONTROLS, invalid), defaults, String(invalid));
  }
});

test('conflicts ignore the control being bound', () => {
  const bindings = { P1_BUTTON1: 'KeyK', P1_BUTTON2: 'KeyL' };
  assert.equal(findConflict(bindings, 'P1_BUTTON1', 'KeyL'), 'P1_BUTTON2');
  assert.equal(findConflict(bindings, 'P1_BUTTON1', 'KeyK'), undefined);
  assert.equal(findConflict(bindings, 'P1_BUTTON1', 'KeyM'), undefined);
});

test('ports, keys and labels', () => {
  assert.ok(isPort('P1_BUTTON16') && isPort('P2_JOYSTICK_DOWN') && isPort('COIN2'));
  assert.ok(!isPort('P1_BUTTON17') && !isPort('P3_BUTTON1') && !isPort('k'));
  assert.ok(isBindableKey('KeyA') && !isBindableKey('a') && !isBindableKey('F5') && !isBindableKey('toString'));
  assert.deepEqual(['KeyK', 'Digit5', 'ControlLeft', 'Numpad4'].map(keyLabel), ['K', '5', 'Control Left', 'Numpad 4']);
});

test('every key token exists in MAME', () => {
  const tokens = new Set([...readSource('src/emu/input.cpp').matchAll(/\{ ITEM_ID_\w+,\s*"(\w+)" \}/g)].map(m => m[1]));
  for (const token of Object.values(KEY_TOKENS)) {
    assert.ok(tokens.has(token.replace('KEYCODE_', '')), token);
  }
});

test('the default keys match MAME', () => {
  const source = readSource('src/emu/inpttype.ipp');
  for (const [port, code] of Object.entries(MAME_DEFAULT_KEYS)) {
    const [, player, type] = /^(?:P(\d)_)?(\w+)$/.exec(port);
    const row = new RegExp(`DIGITAL_TYPE\\(\\s*${player || 0},\\s*\\w+,\\s*${type},.*input_seq\\((KEYCODE_\\w+)`).exec(source);
    assert.equal(row?.[1], KEY_TOKENS[code], port);
  }
});
