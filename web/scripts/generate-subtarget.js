// Generates the MAME subtarget definition for a web game profile:
//   scripts/target/mame/<subtarget>.lua  device flags and driver project
//   src/mame/<subtarget>.flt             driver sources to register
const { execFileSync } = require('child_process');
const fs = require('fs');
const path = require('path');
const { DEVICE_TABLES, GAMES_DIR, DEFAULT_MAME_ROOT, loadGameProfile } = require('./validate-game-profile');

const FLAG_PATTERN = /^([A-Z]+)\["([A-Za-z0-9_]+)"\] = true$/;

// makedep.py is what MAME itself uses to resolve SOURCES= builds.
function makedep(mameRoot, command, args, sources) {
  return execFileSync(
    process.env.PYTHON || 'python3',
    [path.join('scripts', 'build', 'makedep.py'), '-r', '.', command, ...args,
      '-l', path.join('src', 'mame', 'mame.lst'), ...sources],
    { cwd: mameRoot, encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'] }
  );
}

// Device flags known to MAME, from the "--@<header>,<flag>" script annotations.
function knownFlags(mameRoot) {
  const flags = new Set();
  for (const script of ['bus', 'cpu', 'machine', 'sound', 'video', 'formats']) {
    const text = fs.readFileSync(path.join(mameRoot, 'scripts', 'src', `${script}.lua`), 'utf8');
    for (const match of text.matchAll(/^--@.*,(.*?)\s*$/gm)) {
      flags.add(match[1]);
    }
  }
  return flags;
}

function applyDevices(detected, devices, mameRoot) {
  const known = knownFlags(mameRoot);
  const explicit = [];
  for (const [category, names] of Object.entries(devices)) {
    for (const name of names) {
      const flag = `${DEVICE_TABLES[category]}["${name}"] = true`;
      if (!known.has(flag)) {
        throw new Error(`Unknown device "${name}" in build.devices.${category}`);
      }
      explicit.push(flag);
    }
  }
  const replaced = new Set(Object.keys(devices).map(category => DEVICE_TABLES[category]));
  return [...detected.filter(flag => !replaced.has(flag.match(FLAG_PATTERN)[1])), ...explicit];
}

function generateLua(profile, subtarget, mameRoot) {
  const output = makedep(mameRoot, 'sourcesproject', ['-t', subtarget], profile.build.sources);
  const lines = output.split(/\r?\n/).map(line => line.trimEnd());
  const bodyStart = lines.findIndex(line => line.startsWith('function '));
  const detected = lines.slice(0, bodyStart).filter(Boolean);
  const unexpected = detected.find(line => !FLAG_PATTERN.test(line));
  if (bodyStart < 0 || unexpected) {
    throw new Error(`Unexpected makedep.py output${unexpected ? `: ${unexpected}` : ''}`);
  }
  const flags = [...new Set(applyDevices(detected, profile.build.devices || {}, mameRoot))].sort();

  return `-- license:BSD-3-Clause
-- copyright-holders:MAMEdev Team

---------------------------------------------------------------------------
--
--   ${subtarget}.lua
--
--   Generated from web/games/${profile.id}.json by
--   web/scripts/generate-subtarget.sh - do not edit
--
---------------------------------------------------------------------------

${flags.join('\n')}

${lines.slice(bodyStart).join('\n').trimEnd()}
`;
}

function readOverride(overridePath, subtarget) {
  const lua = fs.readFileSync(overridePath, 'utf8');
  for (const name of [`createProjects_mame_${subtarget}`, `linkProjects_mame_${subtarget}`]) {
    if (!new RegExp(`\\b${name}\\b`).test(lua)) {
      throw new Error(`${overridePath} does not define ${name}`);
    }
  }
  return lua;
}

function writeIfChanged(filePath, content) {
  if (!fs.existsSync(filePath) || fs.readFileSync(filePath, 'utf8') !== content) {
    fs.writeFileSync(filePath, content);
  }
}

function generateSubtarget(profileId, mameRoot = DEFAULT_MAME_ROOT) {
  // Only the sources matter here, so this works before the ROM is in place.
  const profile = loadGameProfile(profileId, mameRoot, { requireRom: false });
  // The makefile replaces hyphens before looking up the subtarget.
  const subtarget = profile.build.subtarget.replace(/-/g, '_');

  const overridePath = path.join(GAMES_DIR, `${profile.id}.lua.override`);
  const lua = fs.existsSync(overridePath)
    ? readOverride(overridePath, subtarget)
    : generateLua(profile, subtarget, mameRoot);
  const filter = makedep(mameRoot, 'sourcesfilter', [], profile.build.sources);
  if (!filter.trim()) {
    throw new Error('None of the listed source files are in src/mame/mame.lst');
  }

  const outputs = [
    [path.join('scripts', 'target', 'mame', `${subtarget}.lua`), lua],
    [path.join('src', 'mame', `${subtarget}.flt`), filter],
  ];
  for (const [relativePath, content] of outputs) {
    writeIfChanged(path.join(mameRoot, relativePath), content);
  }
  return outputs.map(([relativePath]) => relativePath);
}

if (require.main === module) {
  const [profileId, mameRoot, ...extra] = process.argv.slice(2);
  if (!profileId || extra.length) {
    console.error('Usage: generate-subtarget.sh <game-id> [mame-dir]');
    process.exit(1);
  }
  try {
    for (const output of generateSubtarget(profileId, mameRoot && path.resolve(mameRoot))) {
      console.log(`Generated ${output}`);
    }
  } catch (error) {
    console.error(`Subtarget generation failed: ${error.message}`);
    process.exitCode = 1;
  }
}

module.exports = { generateSubtarget };
