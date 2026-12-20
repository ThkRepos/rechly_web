#!/usr/bin/env node
// PreToolUse hook for the helper agents in .claude/agents/.
// Usage: node agent-bash-guard.cjs <tests|git>
// Reads the hook JSON from stdin and exits 2 (= block) unless the Bash command
// is on a short allow-list. It only guards the helper agent that names it.
'use strict';

const mode = process.argv[2];
let raw = '';
process.stdin.on('data', (c) => (raw += c));
process.stdin.on('end', () => {
  let command = '';
  try {
    command = String(JSON.parse(raw).tool_input.command || '').trim();
  } catch {
    block("can't read hook input");
  }

  // No chaining, redirects or substitution; only relative paths.
  if (/[;&|<>`$(){}\\\n\r]/.test(command)) block('shell operators are not allowed');
  if (/(^|[\s=])(\/|~)/.test(command) || (mode === 'tests' && command.includes('..'))) block('only relative paths inside the repo are allowed');

  const args = '(?: [A-Za-z0-9_@:=.,*/\\-]+)*';
  const rules = {
    tests: [
      /^npm ci$/,
      /^npm test$/,
      new RegExp('^npm test --' + args + '$'),
      /^npm run (lint|typecheck|test:unit|test:screens|test:girocode|test:einvoice)$/,
      new RegExp('^npm run (lint|typecheck|test:unit|test:screens|test:girocode|test:einvoice) --' + args + '$'),
      /^npx tsc --noEmit$/,
      new RegExp('^npx tsx --test' + args + '$'),
      new RegExp('^npx jest' + args + '$'),
      new RegExp('^node --test' + args + '$'),
    ],
    git: [
      new RegExp('^git (diff|log|show|status|rev-parse|merge-base|ls-files|blame)' + args + '$'),
      /^git branch( --show-current| -a| -r| --list)?$/,
    ],
  };
  const list = rules[mode];
  if (!list) block('unknown guard mode');
  if (/--(output|ext-diff|textconv|exec|eval|config)\b|(^| )-c( |$)/.test(command)) block('option not allowed');
  if (/test:integration/.test(command)) block('integration tests need a running server; ask the main agent');
  if (!list.some((re) => re.test(command))) block('command is not on the allow-list for this helper agent');
  process.exit(0);
});

function block(why) {
  process.stderr.write('Blocked by agent-bash-guard: ' + why + '. This helper agent may only run its own checks; hand anything else back to the main agent.\n');
  process.exit(2);
}
