// Warns when a ROM zip does not match the CRCs in the driver source. This is a
// hint only: it never fails the build, and MAME has the final say.
const fs = require('fs');
const path = require('path');
const { DEFAULT_MAME_ROOT, loadGameProfile } = require('./validate-game-profile');

// Reads names and CRC32s from the zip central directory (no decompression).
function readZipEntries(zipPath) {
  const data = fs.readFileSync(zipPath);
  // The end of central directory record is followed by at most 65535 bytes.
  let end = data.length - 22;
  while (end >= 0 && end >= data.length - 22 - 0xffff && data.readUInt32LE(end) !== 0x06054b50) {
    end -= 1;
  }
  if (end < 0 || data.readUInt32LE(end) !== 0x06054b50) {
    throw new Error('not a zip file');
  }
  const entries = [];
  let offset = data.readUInt32LE(end + 16);
  for (let count = data.readUInt16LE(end + 10); count > 0; count -= 1) {
    if (data.readUInt32LE(offset) !== 0x02014b50) {
      throw new Error('damaged or unsupported zip directory');
    }
    const nameLength = data.readUInt16LE(offset + 28);
    entries.push({
      name: data.toString('utf8', offset + 46, offset + 46 + nameLength),
      crc: data.readUInt32LE(offset + 16),
    });
    offset += 46 + nameLength + data.readUInt16LE(offset + 30) + data.readUInt16LE(offset + 32);
  }
  return entries;
}

// The { name, crc } pairs listed between ROM_START( driver ) and ROM_END.
// ROMs that come from macros (such as Neo Geo BIOS sets) are not seen.
function expectedRoms(sourceText, driver) {
  const code = sourceText.replace(/\/\*[\s\S]*?\*\/|\/\/[^\n]*/g, '');
  const block = code.match(new RegExp(`\\bROM_START\\(\\s*${driver}\\s*\\)([\\s\\S]*?)\\bROM_END\\b`));
  if (!block) {
    return [];
  }
  const roms = [];
  for (const line of block[1].split('\n')) {
    const rom = line.match(/"([^"]+)".*\bCRC\(\s*([0-9a-fA-F]{1,8})\s*\)/);
    // Alternative BIOS versions are optional, so they are not expected.
    if (rom && !line.includes('ROM_BIOS(')) {
      roms.push({ name: rom[1], crc: parseInt(rom[2], 16) });
    }
  }
  return roms;
}

function checkRom(profile, mameRoot = DEFAULT_MAME_ROOT) {
  const romName = profile.rom.file;
  let expected = [];
  for (const source of profile.build.sources) {
    expected = expectedRoms(fs.readFileSync(path.join(mameRoot, source), 'utf8'), profile.driver);
    if (expected.length) {
      break;
    }
  }
  if (!expected.length) {
    return { ok: true, message: `ROM check skipped: no CRC list found for "${profile.driver}"` };
  }

  let entries;
  try {
    entries = readZipEntries(path.join(mameRoot, 'roms', romName));
  } catch (error) {
    return { ok: false, message: `ROM check skipped: cannot read ${romName}: ${error.message}` };
  }

  const found = new Set(entries.map(entry => entry.crc));
  const names = new Set(entries.map(entry => path.posix.basename(entry.name).toLowerCase()));
  const missing = expected.filter(rom => !found.has(rom.crc));
  if (!missing.length) {
    return { ok: true, message: `ROM check: all ${expected.length} files in ${romName} match` };
  }

  const shown = missing.slice(0, 10).map(rom => {
    const crc = rom.crc.toString(16).padStart(8, '0');
    const reason = names.has(rom.name.toLowerCase()) ? 'wrong CRC' : 'not found';
    return `  ${rom.name} (expected CRC ${crc}): ${reason}`;
  });
  if (missing.length > shown.length) {
    shown.push(`  ...and ${missing.length - shown.length} more`);
  }
  return {
    ok: false,
    message: `Warning: ${missing.length} of ${expected.length} ROM files for "${profile.driver}" ` +
      `do not match ${romName}\n${shown.join('\n')}\n` +
      'The build will continue, but the game may not start. Check the ROM set version.',
  };
}

if (require.main === module) {
  const [profileId, mameRoot = DEFAULT_MAME_ROOT] = process.argv.slice(2);
  try {
    const root = path.resolve(mameRoot);
    const result = checkRom(loadGameProfile(profileId, root), root);
    (result.ok ? console.log : console.warn)(result.message);
  } catch (error) {
    console.error(`ROM check failed: ${error.message}`);
    process.exitCode = 1;
  }
}

module.exports = { checkRom };
