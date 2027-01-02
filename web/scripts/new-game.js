// Scaffolds web/games/<driver>.json and its MAME subtarget from a driver name.
const fs = require('fs');
const path = require('path');
const readline = require('readline');
const { GAMES_DIR, DEFAULT_MAME_ROOT, validateGameProfile } = require('./validate-game-profile');
const { generateSubtarget } = require('./generate-subtarget');
const { findDriverSource, parseDriverDeclaration } = require('./mame-driver');
const { checkRom } = require('./check-rom');

const USAGE = `Usage: new-game.sh [<driver>] [options]

  <driver>            MAME driver short name, e.g. pacman (asked for if omitted)
  --title <title>     title shown in the web app (default: from the driver)
  --rom <file>        ROM file name inside roms/ (default: <driver>.zip)
  --preset <name>     controls: platformer, shooter or neogeo
                      (default: neogeo for Neo Geo games, otherwise platformer)
  --force             overwrite an existing profile`;

// The keys are MAME's player 1 defaults, as KeyboardEvent.code values.
const control = (label, port, defaultKey) => ({ label, port, defaultKey });
const button = (number, label) =>
  control(label, `P1_BUTTON${number}`, ['ControlLeft', 'AltLeft', 'Space', 'ShiftLeft'][number - 1]);
const DIRECTIONS = ['Up', 'Down', 'Left', 'Right'].map(name =>
  control(name, `P1_JOYSTICK_${name.toUpperCase()}`, `Arrow${name}`));
const START_COIN = [control('Start', 'START1', 'Digit1'), control('Coin', 'COIN1', 'Digit5')];
const preset = (...labels) =>
  [...DIRECTIONS, ...labels.map((label, index) => button(index + 1, label)), ...START_COIN];
const PRESETS = {
  platformer: preset('Attack', 'Jump'),
  shooter: preset('Fire', 'Bomb'),
  neogeo: preset('A', 'B', 'C', 'D'),
};

function parseArgs(args) {
  const options = {};
  for (let index = 0; index < args.length; index += 1) {
    const arg = args[index];
    if (arg === '--help' || arg === '-h') {
      options.help = true;
    } else if (arg === '--force') {
      options.force = true;
    } else if (['--title', '--rom', '--preset'].includes(arg)) {
      index += 1;
      if (args[index] === undefined) {
        throw new Error(`${arg} needs a value`);
      }
      options[arg.slice(2)] = args[index];
    } else if (arg.startsWith('-') || options.driver) {
      throw new Error(`Unexpected argument: ${arg}\n\n${USAGE}`);
    } else {
      options.driver = arg;
    }
  }
  return options;
}

function lookUpDriver(driver, mameRoot) {
  if (!/^[a-z0-9_]+$/.test(driver)) {
    throw new Error(`"${driver}" is not a driver short name (lower-case letters, digits and "_")`);
  }
  const { source, suggestions } = findDriverSource(mameRoot, driver);
  if (!source) {
    const hint = suggestions.length ? `\nSimilar drivers: ${suggestions.join(', ')}` : '';
    throw new Error(`Driver "${driver}" is not listed in src/mame/mame.lst${hint}`);
  }
  const text = fs.readFileSync(path.join(mameRoot, source), 'utf8');
  const declaration = parseDriverDeclaration(text, driver);
  if (!declaration) {
    throw new Error(`Could not find the declaration of "${driver}" in ${source}`);
  }
  if (declaration.isBios) {
    throw new Error(`"${driver}" is a BIOS set, not a game`);
  }
  const parent = declaration.parent && parseDriverDeclaration(text, declaration.parent);
  return { ...declaration, source, parentIsBios: Boolean(parent && parent.isBios) };
}

// "Pac-Man (Midway)" -> "Pac-Man"
function defaultTitle(fullName) {
  let title = fullName;
  while (/\s*\([^()]*\)\s*$/.test(title)) {
    title = title.replace(/\s*\([^()]*\)\s*$/, '');
  }
  return title || fullName;
}

function defaultPreset(info) {
  return info.source === 'src/mame/snk/neogeo.cpp' ? 'neogeo' : 'platformer';
}

function createProfile(options, info) {
  const { driver } = options;
  const presetName = options.preset || defaultPreset(info);
  if (!Object.hasOwn(PRESETS, presetName)) {
    throw new Error(`Unknown preset "${presetName}". Presets: ${Object.keys(PRESETS).join(', ')}`);
  }
  const file = (options.rom || `${driver}.zip`).replace(/^(\.\/)?roms\//, '');
  // MAME looks ROMs up by set name, whatever the file is called locally.
  const extension = path.extname(file) || '.zip';
  const setName = path.basename(file, path.extname(file));
  const embedName = [driver, info.parent].includes(setName) ? setName : driver;

  return {
    id: driver,
    title: options.title || defaultTitle(info.fullName),
    driver,
    rom: { file, embedPath: `/roms/${embedName}${extension}` },
    build: {
      subtarget: `${driver}_web`,
      sources: [info.source],
      outputJs: `${driver}_web.js`,
    },
    ui: { aspectRatio: info.vertical ? '3:4' : '4:3', controls: PRESETS[presetName] },
  };
}

// JSON.stringify, but with each control on one line like the other profiles.
function formatProfile(profile) {
  const controls = profile.ui.controls.map(({ label, port, defaultKey }) =>
    `      { "label": ${JSON.stringify(label)}, "port": ${JSON.stringify(port)}, ` +
    `"defaultKey": ${JSON.stringify(defaultKey)} }`);
  const text = JSON.stringify({ ...profile, ui: { ...profile.ui, controls: [] } }, null, 2);
  return `${text.replace('"controls": []', () => `"controls": [\n${controls.join(',\n')}\n    ]`)}\n`;
}

async function promptForOptions(options, mameRoot) {
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  const ask = (question, fallback) => new Promise(resolve => {
    rl.question(`${question}${fallback ? ` [${fallback}]` : ''}: `, answer => resolve(answer.trim() || fallback));
  });
  try {
    options.driver = await ask('MAME driver short name');
    if (!options.driver) {
      throw new Error('A driver name is required');
    }
    const info = lookUpDriver(options.driver, mameRoot);
    options.rom = await ask('ROM file in roms/', options.rom || `${options.driver}.zip`);
    options.title = await ask('Display title', options.title || defaultTitle(info.fullName));
    options.preset = await ask(
      `Controls (${Object.keys(PRESETS).join(', ')})`, options.preset || defaultPreset(info));
  } finally {
    rl.close();
  }
}

function warnings(profile, info) {
  const notes = [];
  const { driver } = profile;
  if (info.notWorking) {
    notes.push('MAME marks this driver as not working.');
  }
  if (!['GAME', 'GAMEL'].includes(info.macro)) {
    notes.push('This is a console or computer. The web app passes no cartridge or disk to it.');
  }
  if (info.parentIsBios) {
    notes.push(`This game needs the "${info.parent}" BIOS. Only one zip is embedded, so ` +
      `${profile.rom.file} must contain the BIOS files too.`);
  } else if (info.parent) {
    notes.push(`This is a clone of "${info.parent}". Only one zip is embedded, so it must hold ` +
      `the parent's files too: use a non-merged ${driver}.zip, or --rom ${info.parent}.zip with a merged set.`);
  }
  return notes;
}

async function main(args, mameRoot = DEFAULT_MAME_ROOT) {
  const options = parseArgs(args);
  if (options.help) {
    console.log(USAGE);
    return;
  }
  if (!options.driver) {
    if (!process.stdin.isTTY) {
      throw new Error(USAGE);
    }
    await promptForOptions(options, mameRoot);
  }

  const info = lookUpDriver(options.driver, mameRoot);
  const profile = createProfile(options, info);
  validateGameProfile(profile, profile.id, mameRoot, { requireRom: false });

  const profilePath = path.join(GAMES_DIR, `${profile.id}.json`);
  const relativeProfile = path.relative(mameRoot, profilePath);
  if (fs.existsSync(profilePath) && !options.force) {
    throw new Error(`${relativeProfile} already exists (use --force to overwrite it)`);
  }
  fs.writeFileSync(profilePath, formatProfile(profile));
  console.log(`Created ${relativeProfile} for ${info.fullName}`);
  for (const output of generateSubtarget(profile.id, mameRoot)) {
    console.log(`Generated ${output}`);
  }

  for (const note of warnings(profile, info)) {
    console.warn(`Note: ${note}`);
  }
  const romPath = path.join('roms', profile.rom.file);
  const hasRom = fs.existsSync(path.join(mameRoot, romPath));
  if (hasRom) {
    const result = checkRom(profile, mameRoot);
    (result.ok ? console.log : console.warn)(result.message);
  }

  console.log(`
Next steps:
  1. ${hasRom ? `Check the controls in ${relativeProfile}` : `Copy your ROM to ${romPath}`}
  2. ./web/scripts/build-all.sh ${profile.id}
See web/ADDING_A_GAME.md for details.`);
}

if (require.main === module) {
  main(process.argv.slice(2)).catch(error => {
    console.error(error.message);
    process.exitCode = 1;
  });
}
