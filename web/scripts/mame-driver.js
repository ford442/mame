// Small helpers that read driver information from the MAME source tree.
const fs = require('fs');
const path = require('path');

// Returns { source, suggestions }: the file that mame.lst lists the driver
// under, or similar driver names if there is no such driver.
function findDriverSource(mameRoot, driver) {
  const list = fs.readFileSync(path.join(mameRoot, 'src', 'mame', 'mame.lst'), 'utf8');
  const suggestions = [];
  let source;
  for (const line of list.split(/\r?\n/)) {
    const name = line.replace(/\/\/.*$/, '').trim();
    if (name.startsWith('@source:')) {
      source = `src/mame/${name.slice('@source:'.length)}`;
    } else if (source && name === driver) {
      return { source, suggestions: [] };
    } else if (source && /^\w+$/.test(name) && name.includes(driver) && suggestions.length < 10) {
      suggestions.push(name);
    }
  }
  return { source: null, suggestions };
}

// Parses the GAME/GAMEL/SYST/CONS/COMP line that registers a driver, or
// returns null if the source text has none.
function parseDriverDeclaration(text, driver) {
  const start = new RegExp(
    // Only block comments may precede the macro, so commented-out lines do not match.
    `^[ \\t]*(?:/\\*.*?\\*/[ \\t]*)*(GAMEL?|SYST|CONS|COMP)\\s*\\(\\s*[\\w?+]+\\s*,\\s*${driver}\\s*,\\s*(\\w+)\\s*,`, 'm'
  ).exec(text);
  if (!start) {
    return null;
  }

  // Walk to the closing parenthesis, collecting string literals (company, full
  // name) and ignoring anything inside comments.
  const token = /\/\/[^\n]*|\/\*[\s\S]*?\*\/|"((?:\\.|[^"\\])*)"|[()]|[^"()/]+|\//y;
  token.lastIndex = start.index;
  const strings = [];
  let code = '';
  let depth = 0;
  let match;
  while ((match = token.exec(text))) {
    if (match[0].startsWith('//') || match[0].startsWith('/*')) {
      continue;
    }
    code += match[0];
    if (match[1] !== undefined) {
      strings.push(match[1].replace(/\\(.)/g, '$1'));
    } else if (match[0] === '(') {
      depth += 1;
    } else if (match[0] === ')' && --depth === 0) {
      break;
    }
  }

  return {
    macro: start[1],
    parent: start[2] === '0' ? null : start[2],
    company: strings[0] || '',
    fullName: strings[1] || driver,
    vertical: /\bROT(90|270)\b/.test(code),
    notWorking: /\bMACHINE_NOT_WORKING\b/.test(code),
    isBios: /\bMACHINE_IS_BIOS_ROOT\b/.test(code),
  };
}

module.exports = { findDriverSource, parseDriverDeclaration };
