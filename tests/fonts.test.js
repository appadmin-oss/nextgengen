#!/usr/bin/env node
/* ============================================================================
   The brand's type has ONE structure (owner, 1 Dec 2026: "Use my Epilogue and
   Source Sans. We're rebranding NGG … Get rid of Geist, Sora and Bricolage.
   For the Control Room, use just Source Sans." — then: "Fix this structure").

   The roles live in assets/fonts/fonts.css :root (--v2-font-display, -body,
   -mono, -staff); tools/font-roles.js is the map from a design's fonts to
   them, applied by tools/dc-compile.js. This holds:
     1. no retired face (Geist, Geist Mono, Sora, Bricolage) anywhere that
        ships — Sora survives only in the printed-card registry, for
        templates already published in it;
     2. no stylesheet names a font family, except the files whose job it is
        (fonts.css, the share card's qcard.css);
     3. no inline fontFamily in a component names one, except the printed
        card renderers (print data, not the brand);
     4. a canvas, which cannot read a CSS variable, may name only a brand face;
     5. the roles exist; the Control Room maps every one to Source Sans and
        the studios map their text to it (keeping the mono, CLAUDE.md §8);
        no role is a cycle; every font file named exists; and Epilogue's
        600 is never faked into a heavier weight;
     6. the compiler's map turns a design's fonts into roles (checked on
        planted text, so a broken map cannot pass).

   Run: node tests/fonts.test.js
   ========================================================================== */
'use strict';
const fs = require('fs');
const path = require('path');
const ROOT = path.resolve(__dirname, '..');
const { RETIRED, mapCss, DESIGN_FONT_ROLE, firstFamily } = require('../tools/font-roles.js');
/* A literal is an offence when it names a face the brand has a ROLE for (Epilogue, Source Sans, Inter, JetBrains
   Mono, a retired face…): that face must be reached through the role, or a rebrand misses it. A face with no role is
   deliberate and stays — the printed documents' Courier and Georgia, the reading mode's Atkinson Hyperlegible, the
   maths font, `inherit`. */
/* A var() with a fallback is read for its fallback (var(--reading-mode, Sora) shows Sora to everybody else). */
const roleFace = v => {
  let s = String(v).trim();
  while (/^var\(--[\w-]+\s*,/.test(s)) s = s.replace(/^var\(--[\w-]+\s*,\s*/, '').replace(/\)\s*$/, '');
  if (/^var\(--/.test(s)) return false;
  const f = firstFamily(s).replace(/\)+$/, '');
  return Object.prototype.hasOwnProperty.call(DESIGN_FONT_ROLE, f) && f !== 'system-ui';
};

let passed = 0, failed = 0;
const ok = (label, cond, extra) => { if (cond) { passed++; console.log('  ✓ ' + label); } else { failed++; console.log('  ✗ FAIL: ' + label + (extra ? '\n      ' + extra : '')); } };

// What ships: the build ORDER, the plain scripts, every stylesheet, the shells, the Journal, PHP that emits pages.
const SKIP = new Set(['node_modules', 'dist', '.git', '.build', 'docs', 'vendor', 'screens', 'tests', 'tools']);
const files = [];
(function walk(d) {
  for (const f of fs.readdirSync(d)) {
    const p = path.join(d, f);
    if (SKIP.has(f)) continue;
    const st = fs.statSync(p);
    if (st.isDirectory()) walk(p);
    else if (/\.(jsx|js|css|html|php)$/.test(f) && !p.includes(path.join('assets', 'learn-media'))) files.push(path.relative(ROOT, p));
  }
})(ROOT);
const read = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
// Comments are not type: a note explaining the rebrand may name what it retired.
const bare = (f, t) => /\.(css)$/.test(f) ? t.replace(/\/\*[\s\S]*?\*\//g, ' ')
  : /\.(jsx|js)$/.test(f) ? t.replace(/\/\*[\s\S]*?\*\//g, ' ').replace(/(^|[^:"'`\\])\/\/[^\n]*/g, '$1')
  : t.replace(/<!--[\s\S]*?-->/g, ' ').replace(/\/\*[\s\S]*?\*\//g, ' ');

/* The printed card's own faces: print data, not the brand. A card in a wallet must match the next one printed. */
const CARD_PRINT = new Set(['card-template.jsx', 'src/modules/idcards/ids-member-back.jsx']);
/* The files whose job is to declare faces. */
const FACE_FILES = new Set(['assets/fonts/fonts.css', 'assets/fonts/qcard/qcard.css']);
/* User-chosen poster styles (the timetable maker's themes): a learner's choice, data like the card's faces. */
const THEME_DATA = new Set(['src/modules/timetable/tt-core.jsx']);

// 1. Retired faces.
const retiredHits = [];
for (const f of files) {
  const t = bare(f, read(f));
  for (const name of RETIRED) {
    const re = new RegExp('["\']' + name.replace(/ /g, ' ') + '["\']', 'g');
    if (!re.test(t)) continue;
    if (name === 'Sora' && (CARD_PRINT.has(f) || f === 'assets/fonts/fonts.css')) continue;
    retiredHits.push(f + ': ' + name);
  }
}
ok('no retired face (Geist, Geist Mono, Sora, Bricolage) is named anywhere that ships', retiredHits.length === 0, retiredHits.slice(0, 20).join('\n      '));

// 2. Stylesheets name roles, not families.
const familyDecl = /font-family\s*:\s*((?:"[^"]*"|'[^']*'|[^;}"'])+)|(?:^|[;{\s])font\s*:\s*([^;}]+)/g;
const cssHits = [];
for (const f of files.filter(x => x.endsWith('.css') && !FACE_FILES.has(x))) {
  const t = bare(f, read(f)).replace(/@font-face\s*\{[^}]*\}/g, '');
  for (const m of t.matchAll(familyDecl)) {
    const v = (m[1] || m[2] || '').trim();
    const fam = m[1] ? v : (v.match(/(?:"[^"]+"|'[^']+'|var\([^)]*\))[\s\S]*$/) || [''])[0];
    if (/["']/.test(fam) && !/^var\(--v2-font/.test(fam) && roleFace(fam)) cssHits.push(f + ': ' + v.slice(0, 70));
  }
}
ok('no stylesheet names a font family: every one reads a role (' + cssHits.length + ' found)', cssHits.length === 0, cssHits.slice(0, 20).join('\n      '));

// 3. Components' inline styles read roles too.
const jsxHits = [];
for (const f of files.filter(x => /\.(jsx|js)$/.test(x) && !CARD_PRINT.has(x) && !THEME_DATA.has(x))) {
  const t = bare(f, read(f));
  for (const m of t.matchAll(/fontFamily\s*:\s*("[^"]*"|'[^']*'|`[^`]*`)/g)) {
    const v = m[1].slice(1, -1);
    if (roleFace(v)) jsxHits.push(f + ': ' + m[1].slice(0, 70));
  }
}
ok('no component names a font family inline: fontFamily reads a role (' + jsxHits.length + ' found)', jsxHits.length === 0, jsxHits.slice(0, 20).join('\n      '));

// 4. A canvas cannot read a CSS variable, so it names a face: only a brand face.
const BRAND = ['Epilogue', 'Source Sans 3', 'JetBrains Mono'];
const canvasHits = [];
for (const f of files.filter(x => /\.(jsx|js)$/.test(x) && !CARD_PRINT.has(x) && !THEME_DATA.has(x))) {
  const t = bare(f, read(f));
  for (const m of t.matchAll(/(?:\.font\s*=|fonts\.load\(|px\s*["'`]?\s*\+)[^;\n]{0,160}/g)) {
    for (const q of m[0].matchAll(/["']([A-Z][A-Za-z0-9 ]+?)["']/g)) {
      const fam = q[1];
      if (/^(QC|NGG)/.test(fam) || BRAND.includes(fam)) continue;
      if (/^(Aa|Hello|Lorem)/.test(fam)) continue;
      if (RETIRED.includes(fam) || ['Inter', 'Space Grotesk', 'Bricolage Grotesque', 'Poppins'].includes(fam)) canvasHits.push(f + ': ' + fam);
    }
  }
}
ok('a canvas names only a brand face (Epilogue, Source Sans 3, JetBrains Mono)', canvasHits.length === 0, canvasHits.slice(0, 20).join('\n      '));

// 5. The roles, the staff surfaces, the weight.
const fontsCss = read('assets/fonts/fonts.css');
ok('the roles are declared once, in fonts.css: display Epilogue, body Source Sans 3, mono JetBrains Mono, staff Source Sans 3',
  /--v2-font-display:\s*"Epilogue"/.test(fontsCss) && /--v2-font-body:\s*"Source Sans 3"/.test(fontsCss)
  && /--v2-font-mono:\s*"JetBrains Mono"/.test(fontsCss) && /--v2-font-staff:\s*"Source Sans 3"/.test(fontsCss));
const declaredElsewhere = files.filter(f => f !== 'assets/fonts/fonts.css' && /--v2-font-(display|body|mono|staff)\s*:\s*["']/.test(bare(f, read(f))));
ok('…and nowhere else defines them with a family (a scope may only point a role at another role)', declaredElsewhere.length === 0, declaredElsewhere.join(', '));
ok('Epilogue ships at 600 only, so a heavier ask uses the real 600, never a synthesised bold', /font-synthesis-weight:\s*none/.test(fontsCss));
const app = bare('styles-app.css', read('styles-app.css'));
const rules = [...app.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map(m => ({ sels: m[1].split(',').map(x => x.trim()), body: m[2] }));
const roleRule = (sel, prop) => rules.some(x => x.sels.includes(sel) && new RegExp(prop + ':\\s*var\\(--v2-font-staff\\)').test(x.body));
const TEXT = ['--v2-font-display', '--v2-font-body', '--font-display', '--font-body', '--font-sans'], MONO = ['--v2-font-mono', '--font-mono'];
ok('the Control Room uses just Source Sans: display, body, mono and the legacy aliases all point at the staff role',
  [...TEXT, ...MONO].every(p => roleRule('.cr-app', p)));
for (const [label, sel] of [['the ID Card Studio', '.ids-app'], ['the Design Studio', '.dsn-wrap']]) {
  ok(label + ' sets its text in Source Sans and keeps the brand\'s mono for figures and labels (CLAUDE.md §8)',
    TEXT.every(p => roleRule(sel, p)) && !MONO.some(p => roleRule(sel, p)));
}
// A custom property defined as itself is a cycle: CSS makes it invalid, and the scope it sits in loses its font.
const cycles = [];
for (const f of files.filter(x => x.endsWith('.css'))) {
  for (const m of bare(f, read(f)).matchAll(/(--[\w-]+)\s*:\s*var\(\s*(--[\w-]+)\s*\)/g)) if (m[1] === m[2]) cycles.push(f + ': ' + m[1]);
}
ok('no custom property is defined as itself (a cycle leaves its scope with no value at all)', cycles.length === 0, cycles.join('\n      '));
ok('Hausa\'s hooked letters are in each role in the brand\'s own design (NGG Hooks Epilogue / Sans)',
  /--v2-font-display:[^;]*"NGG Hooks Epilogue"/.test(fontsCss) && /--v2-font-body:[^;]*"NGG Hooks Sans"/.test(fontsCss)
  && fs.existsSync(path.join(ROOT, 'assets/fonts/ngg-hooks-epilogue-600.woff2')) && fs.existsSync(path.join(ROOT, 'assets/fonts/LICENSE-ngg-hooks.txt')));
// A font file named anywhere that ships must exist: a precache with one missing file installs nothing (journal/sw.js).
const missing = [];
for (const f of files) {
  const t = read(f);
  for (const m of t.matchAll(/(\/assets\/fonts\/[\w./-]+\.woff2)/g)) if (!fs.existsSync(path.join(ROOT, m[1]))) missing.push(f + ': ' + m[1]);
  if (f.startsWith('assets/fonts/')) for (const m of t.matchAll(/url\(\s*["']?(\.{1,2}\/[\w./-]+\.woff2)/g)) if (!fs.existsSync(path.join(ROOT, path.dirname(f), m[1]))) missing.push(f + ': ' + m[1]);
}
ok('every font file a page, stylesheet or service worker names exists', missing.length === 0, missing.slice(0, 20).join('\n      '));
const deadFiles = fs.readdirSync(path.join(ROOT, 'assets/fonts')).filter(f => /^(geist|sora|bricolage|space-)/.test(f) && !/^sora/.test(f));
ok('no retired face\'s file is left in assets/fonts', deadFiles.length === 0, deadFiles.join(', '));

// 6. The compiler's map, on planted text.
const planted = mapCss(".a{font-family:'Geist',system-ui,sans-serif}.b{font:600 13px/1.2 'Bricolage Grotesque',sans-serif}.c{--x-font:\"Geist Mono\",monospace}.d{font-family:'Caveat Brush',cursive}");
ok('the compiler maps a design\'s fonts to roles, and leaves a face it does not know alone',
  planted.includes('.a{font-family:var(--v2-font-body)}') && planted.includes('font:600 13px/1.2 var(--v2-font-display)')
  && planted.includes('--x-font:var(--v2-font-mono)') && planted.includes("font-family:'Caveat Brush',cursive"), planted);
const scoped = mapCss('.lrn{--v2-font-display:"Epilogue",system-ui}');
ok('…and never maps a role into itself (that cycle once took Learn\'s fonts away)', scoped === '.lrn{--v2-font-display:"Epilogue",system-ui}', scoped);

console.log((failed ? '❌ FAIL: ' : '✅ PASS: ') + passed + ' passed, ' + failed + ' failed (fonts)');
process.exit(failed ? 1 : 0);
