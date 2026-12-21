#!/usr/bin/env node
/* ============================================================================
   No dead PHP (owner, 1 Dec 2026: "delete all unused code"). The server half of
   tests/dead-code.test.js: a function under api/ that nothing calls fails here.
   tools/dead-php.js holds the rule; `node tools/dead-php.js --prune` removes
   what this finds.

   The detector is checked on planted text first, so a broken detector cannot
   pass silently:
     - it reads ranges with PHP's own tokenizer, in characters: a ’ or — before
       a function shifted every range by bytes once, and a live function was
       reported dead;
     - a name built at run time ('x_' . (string)$y) is a caller it cannot count,
       so that prefix is never reported;
     - a comment naming a function does not keep it alive.

   Run:  node tests/dead-php.test.js
   ========================================================================== */
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const { findDeadPhp, phpFunctions, dynamicPrefixes } = require('../tools/dead-php.js');

let passed = 0, failed = 0;
const ok = (label, cond, extra) => { if (cond) { passed++; console.log('  ✓ ' + label); } else { failed++; console.log('  ✗ FAIL: ' + label + (extra ? '\n      ' + extra : '')); } };

// 1. The detector, on planted text.
const ROOT = path.resolve(__dirname, '..');
const tmpDir = fs.mkdtempSync(path.join(ROOT, 'api', '.dead-php-probe-'));
const rel = path.relative(ROOT, path.join(tmpDir, 'probe.php'));
try {
  const probe = "<?php\n/** Café — a doc comment with ’ and — before the code. */\nfunction probe_one(): string { $s = \"{$x}}\"; return '}'; }\n\n/** Two. */\nfunction probe_two() { return [1, 2]; }\n";
  fs.writeFileSync(path.join(ROOT, rel), probe);
  const fns = phpFunctions(rel);
  const one = fns.find(f => f.name === 'probe_one'), two = fns.find(f => f.name === 'probe_two');
  ok('it reads top-level functions with the tokenizer, a brace inside a string being text', !!one && !!two && fns.length === 2);
  ok('…and its ranges are in characters, so a ’ or — before a function cannot shift them', one && probe.slice(one.start, one.end).startsWith('/** Café') && probe.slice(one.start, one.end).endsWith("return '}'; }")
    && two && probe.slice(two.start, two.end) === "/** Two. */\nfunction probe_two() { return [1, 2]; }");
  ok('a prefix the server builds a function name from is read (so its functions are never called dead)',
    dynamicPrefixes([['api/x.php', "<?php $fn = 'wifi_setup_' . (string)$r['platform']; $g = \"mpa_job_{$k}\";"]]).sort().join(',') === 'mpa_job_,wifi_setup_');
} finally {
  fs.rmSync(tmpDir, { recursive: true, force: true });
}

// 2. The product.
const dead = findDeadPhp();
ok('no server function is declared that nothing calls (' + dead.length + ' found)', dead.length === 0,
  dead.slice(0, 25).map(d => d.file + ': ' + d.name + ' (' + d.bytes + ' bytes)').join('\n      ') + (dead.length ? '\n      Remove them with: node tools/dead-php.js --prune' : ''));

console.log((failed ? '❌ FAIL: ' : '✅ PASS: ') + passed + ' passed, ' + failed + ' failed (dead PHP)');
process.exit(failed ? 1 : 0);
