'use strict';
/* ============================================================================
   Dead PHP: a function the server declares and nothing calls (owner, 1 Dec 2026:
   "delete all unused code"). tools/dead-code.js holds the same rule for what the
   browser downloads; this is its server half.

   A top-level `function name(` under api/ is DEAD when its name appears nowhere
   else in the product: not in another PHP file, not in the op map (backend.php
   names functions as strings), not in the SPA, not in a test. Tests count, as
   they do for the frontend: tested code is deliberate API.

   PHP also calls functions BY BUILT NAME — `'mpa_job_' . $name`, `"wifi_setup_{$kind}"`,
   `$fn = 'rcl_verify_' . $key`. A word count cannot see those callers, so every
   prefix the server builds a name from is read first, and a function under one
   of those prefixes is never reported. That is the one place this can be wrong
   in the safe direction only.

   Ranges are found by PHP's own tokenizer (php -r token_get_all), never a regex:
   a brace inside a string or a heredoc is text, not structure.

   Used by tests/dead-php.test.js, and as `node tools/dead-php.js --prune` to
   remove what it finds (whole functions with their own doc comment, repeated
   until nothing new is orphaned).
   ========================================================================== */

const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');
const ROOT = path.resolve(__dirname, '..');
const SKIP_DIRS = new Set(['node_modules', 'dist', '.git', '.build', 'docs', 'vendor', 'screens']);

function texts() {
  const out = [];
  (function walk(d) {
    for (const f of fs.readdirSync(d)) {
      const p = path.join(d, f);
      if (SKIP_DIRS.has(f)) continue;
      const st = fs.statSync(p);
      if (st.isDirectory()) walk(p);
      else if (/\.(php|jsx|js|html|json)$/.test(f)) out.push([path.relative(ROOT, p), fs.readFileSync(p, 'utf8')]);
    }
  })(ROOT);
  return out;
}

/** The server's own PHP (not its tests): where functions are declared. */
const isServerPhp = f => f.startsWith('api/') && f.endsWith('.php') && !f.startsWith('api/tests/');

/** Prefixes the server builds function names from: 'x_' . $y, "x_{$y}", "x_$y". */
function dynamicPrefixes(all) {
  const out = new Set();
  for (const [f, t] of all) {
    if (!isServerPhp(f)) continue;
    // 'x_' joined to anything that is not another literal: $y, (string)$y, strtolower($y), …
    for (const m of t.matchAll(/['"]([a-z][a-z0-9_]*_)['"]\s*\.\s*(?!['"])\S/g)) out.add(m[1]);
    for (const m of t.matchAll(/"([a-z][a-z0-9_]*_)\{?\$/g)) out.add(m[1]);
  }
  return [...out];
}

/** Top-level functions of one PHP file, with byte ranges that take their own doc comment. */
function phpFunctions(file) {
  const code = `$src = file_get_contents($argv[1]); $t = token_get_all($src); $pos = 0; $depth = 0; $out = []; $doc = null; $cur = null;
foreach ($t as $i => $tok) {
  $txt = is_array($tok) ? $tok[1] : $tok; $start = $pos; $pos += strlen($txt);
  if (is_array($tok) && $tok[0] === T_DOC_COMMENT && $depth === 0) { $doc = $start; continue; }
  if (is_array($tok) && in_array($tok[0], [T_WHITESPACE, T_COMMENT], true)) continue;
  if ($depth === 0 && is_array($tok) && $tok[0] === T_FUNCTION) {
    for ($j = $i + 1; isset($t[$j]) && is_array($t[$j]) && $t[$j][0] === T_WHITESPACE; $j++);
    if (isset($t[$j]) && is_array($t[$j]) && $t[$j][0] === T_STRING) $cur = ['name' => $t[$j][1], 'start' => $doc ?? $start, 'open' => false];
  }
  // Only a real brace token counts: text inside a string ("{$x}}") can be the character } as well.
  if ((!is_array($tok) && $txt === '{') || (is_array($tok) && in_array($tok[0], [T_CURLY_OPEN, T_DOLLAR_OPEN_CURLY_BRACES], true))) { $depth++; if ($cur && $depth === 1) $cur['open'] = true; }
  if (!is_array($tok) && $txt === '}') { $depth--; if ($cur && $cur['open'] && $depth === 0) { $out[] = [$cur['name'], $cur['start'], $pos]; $cur = null; } }
  if (!(is_array($tok) && $tok[0] === T_DOC_COMMENT)) $doc = null;
}
echo json_encode($out);`;
  // PHP counts BYTES; a JavaScript string is indexed by UTF-16 units, so every ’ or — before a function would shift
  // its range. Offsets are converted through the file's own bytes.
  const buf = fs.readFileSync(path.join(ROOT, file));
  const at = n => buf.subarray(0, n).toString('utf8').length;
  return JSON.parse(execFileSync('php', ['-r', code, path.join(ROOT, file)], { encoding: 'utf8' }))
    .map(([name, start, end]) => ({ name, start: at(start), end: at(end) }));
}

/* A comment never calls anything: "REMOVED: x() did …" kept x alive for a month. Comments are dropped before
   names are counted — PHP's by its own tokenizer, in one process for every file; JavaScript's by the vendored
   Babel parser, which keeps strings (a name in a string can be a real reference) and drops only comments. */
function withoutPhpComments(files) {
  const code = `$out = []; foreach (json_decode(stream_get_contents(STDIN), true) as $f) { $s = '';
  foreach (token_get_all(file_get_contents($f)) as $t) { if (is_array($t) && in_array($t[0], [T_COMMENT, T_DOC_COMMENT], true)) continue; $s .= is_array($t) ? $t[1] : $t; }
  $out[$f] = $s; } echo json_encode($out);`;
  return JSON.parse(execFileSync('php', ['-r', code], { input: JSON.stringify(files.map(f => path.join(ROOT, f))), encoding: 'utf8', maxBuffer: 1 << 30 }));
}
let _babel = null;
function withoutJsComments(text) {
  if (!_babel) _babel = require(path.join(ROOT, 'vendor', 'babel.min.js'));
  try { return _babel.transform(text, { presets: ['react'], comments: false, compact: false, configFile: false, babelrc: false, sourceType: 'script' }).code; }
  catch (_) { return text; }   // a file Babel cannot read is counted as written: never a false "dead"
}

/** A function's own text without its comments (its doc comment names it; that is not a call). */
function stripPhpComments(src) { return src.replace(/\/\*[\s\S]*?\*\//g, ' ').replace(/(^|[^:'"\\])\/\/[^\n]*/g, '$1').replace(/^\s*#[^\n]*/gm, ''); }

/** Dead functions: [{ file, name, start, end, bytes }]. */
function findDeadPhp() {
  const all = texts();
  const php = withoutPhpComments(all.filter(([f]) => f.endsWith('.php')).map(([f]) => f));
  const counts = new Map();
  for (const [f, t] of all) {
    const bare = f.endsWith('.php') ? php[path.join(ROOT, f)] : /\.(jsx|js)$/.test(f) ? withoutJsComments(t) : t;
    for (const m of bare.matchAll(/[A-Za-z_][\w]*/g)) counts.set(m[0], (counts.get(m[0]) || 0) + 1);
  }
  const prefixes = dynamicPrefixes(all);
  const dead = [];
  for (const [f, t] of all) {
    if (!isServerPhp(f) || !/^\s*function\s/m.test(t)) continue;
    for (const fn of phpFunctions(f)) {
      if (prefixes.some(p => fn.name.startsWith(p))) continue;
      const own = (stripPhpComments(t.slice(fn.start, fn.end)).match(new RegExp('\\b' + fn.name + '\\b', 'g')) || []).length;
      if ((counts.get(fn.name) || 0) <= own) dead.push({ file: f, name: fn.name, start: fn.start, end: fn.end, bytes: fn.end - fn.start });
    }
  }
  return dead;
}

/** Remove dead functions until none is left (removing one can orphan another). */
function prune() {
  let total = 0;
  for (let round = 0; round < 10; round++) {
    const dead = findDeadPhp();
    if (!dead.length) break;
    const byFile = {};
    for (const d of dead) (byFile[d.file] = byFile[d.file] || []).push(d);
    for (const [f, list] of Object.entries(byFile)) {
      let src = fs.readFileSync(path.join(ROOT, f), 'utf8');
      for (const d of list.sort((a, b) => b.start - a.start)) {
        // Take the line break after it too, so no empty gap is left where it stood.
        let end = d.end; while (src[end] === '\n' && src[end + 1] === '\n') end++;
        if (src[end] === '\n') end++;
        src = src.slice(0, d.start).replace(/[ \t]*$/, '') + src.slice(end);
        console.log('removed ' + f + ': ' + d.name + ' (' + d.bytes + ' bytes)');
        total++;
      }
      fs.writeFileSync(path.join(ROOT, f), src);
      execFileSync('php', ['-l', path.join(ROOT, f)], { stdio: 'pipe' });
    }
  }
  return total;
}

module.exports = { findDeadPhp, phpFunctions, dynamicPrefixes, prune };
if (require.main === module) {
  if (process.argv.includes('--prune')) console.log(prune() + ' function(s) removed');
  else for (const d of findDeadPhp()) console.log(d.file + ': ' + d.name + ' (' + d.bytes + ' bytes)');
}
