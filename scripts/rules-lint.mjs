#!/usr/bin/env node
// Checks the project rules that ESLint does not cover; exits 1 on any finding.
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';

const THEME_FILES = new Set(['packages/ui/src/theme/tokens.ts']);
const SOURCE = /^(apps|packages|plugins|scripts|e2e)\/.*\.(ts|tsx|mjs|css)$/;
const TEXT = /\.(ts|tsx|mjs|css|md|json|yaml|yml|html|sql)$/;
const UI_SOURCE = /^(apps\/desktop\/src\/renderer|packages\/ui|plugins\/[^/]+\/src\/ui)\/.*\.(ts|tsx|css)$/;
// names of other tools that source must not mention; each clone keeps its own list, one name per line
const NAMES_FILE = '.git/info/rules-lint-names';
const BLOCKED = existsSync(NAMES_FILE)
  ? readFileSync(NAMES_FILE, 'utf8')
      .split('\n')
      .map((n) => n.trim().toLowerCase())
      .filter(Boolean)
  : [];
const SELF = 'scripts/rules-lint.mjs';
const EM_DASH = String.fromCharCode(0x2014);

const files = execFileSync('git', ['ls-files', '--cached', '--others', '--exclude-standard'], {
  encoding: 'utf8',
})
  .split('\n')
  .filter((f) => f && TEXT.test(f) && f !== SELF);

const findings = [];
const add = (file, line, msg) => findings.push(`${file}:${line}: ${msg}`);

for (const file of files) {
  let text;
  try {
    text = readFileSync(file, 'utf8');
  } catch {
    continue;
  }
  const lines = text.split('\n');
  let commentRun = 0;
  lines.forEach((line, i) => {
    const n = i + 1;
    if (line.includes(EM_DASH)) add(file, n, 'em dash; use "-"');
    if (line.includes('[DBG-')) add(file, n, 'debug tag left in');
    if (!SOURCE.test(file)) return;
    const lower = line.toLowerCase();
    if (BLOCKED.some((name) => lower.includes(name))) add(file, n, 'names another tool');
    commentRun = /^\s*\/\/(?!\/)/.test(line) ? commentRun + 1 : 0;
    if (commentRun === 3) add(file, n, 'comment longer than two lines');
    if (!UI_SOURCE.test(file) || THEME_FILES.has(file)) return;
    if (/#[0-9a-fA-F]{3,8}\b/.test(line) && /['"`]#[0-9a-fA-F]{3,8}['"`]|:\s*#[0-9a-fA-F]{3,8}/.test(line))
      add(file, n, 'hex color outside the theme; use a theme token');
    if (/<select[\s>]/.test(line)) add(file, n, 'native <select>; use the kit Select');
    if (/border(Left|Top|-left|-top)\s*[:=]\s*['"`]?(?!none|0\b)/.test(line))
      add(file, n, 'edge border; show emphasis with a fill or text color');
    if (/inset\s+\d/.test(line) && /box-?[sS]hadow/.test(line)) add(file, n, 'inset shadow stripe');
  });
}

if (findings.length) {
  console.error(findings.join('\n'));
  console.error(`\n${findings.length} finding(s)`);
  process.exit(1);
}
console.log('rules-lint: 0 findings');
