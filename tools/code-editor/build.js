#!/usr/bin/env node
/* Builds vendor/ngg-editor/ngg-editor.js from tools/code-editor/entry.js (see there).
     node tools/code-editor/build.js           write it
     node tools/code-editor/build.js --check   fail if the committed file is not what the sources build
   The versions are pinned in package.json (devDependencies); every package's licence notice is copied into the
   file's header, as MIT and ISC ask. */
'use strict';
const fs = require('fs');
const path = require('path');
const esbuild = require('esbuild');

const ROOT = path.resolve(__dirname, '..', '..');
const OUT = path.join(ROOT, 'vendor', 'ngg-editor', 'ngg-editor.js');
const r = esbuild.buildSync({ entryPoints: [path.join(__dirname, 'entry.js')], bundle: true, minify: true, format: 'iife',
  target: ['es2019'], write: false, legalComments: 'none', logLevel: 'error', metafile: true });
// Every package that went into the bundle, from esbuild's own list of inputs.
const pkgs = new Set();
for (const f of Object.keys(r.metafile.inputs)) {
  const m = f.match(/node_modules\/((?:@[^/]+\/)?[^/]+)\//);
  if (m) pkgs.add(m[1]);
}
const notices = [...pkgs].sort().map(p => {
  const dir = path.join(ROOT, 'node_modules', p), j = JSON.parse(fs.readFileSync(path.join(dir, 'package.json'), 'utf8'));
  const lf = fs.readdirSync(dir).find(f => /^licen[cs]e/i.test(f));
  if (!lf) throw new Error(p + ' has no licence file to copy');
  return ' * ' + j.name + ' ' + j.version + ' (' + j.license + ')\n' + fs.readFileSync(path.join(dir, lf), 'utf8').trim().split('\n').map(l => ' *   ' + l).join('\n');
});
const header = '/*!\n * NGG code editor — built by tools/code-editor/build.js. Third-party software inside, with its notices:\n *\n' + notices.join('\n *\n') + '\n */\n';
const text = header + r.outputFiles[0].text;
if (process.argv.includes('--check')) {
  if (!fs.existsSync(OUT) || fs.readFileSync(OUT, 'utf8') !== text) { console.error('vendor/ngg-editor/ngg-editor.js is stale: run node tools/code-editor/build.js'); process.exit(1); }
  console.log('code editor is current.');
} else {
  fs.mkdirSync(path.dirname(OUT), { recursive: true });
  fs.writeFileSync(OUT, text);
  // vendor/VERSIONS.json identifies every vendored file by package, version and hash (tests/build.test.js checks it).
  const man = path.join(ROOT, 'vendor', 'VERSIONS.json'), m = JSON.parse(fs.readFileSync(man, 'utf8'));
  const cm = JSON.parse(fs.readFileSync(path.join(ROOT, 'node_modules', 'codemirror', 'package.json'), 'utf8')).version;
  m.files['ngg-editor/ngg-editor.js'] = { package: 'codemirror', version: cm, bytes: Buffer.byteLength(text),
    sha256: require('crypto').createHash('sha256').update(text).digest('hex'),
    note: 'Built by tools/code-editor/build.js: CodeMirror 6 + language packs + One Dark + Emmet + canvas-confetti, versions pinned in package.json; every licence is in the file header. Loaded only by the workshop player.' };
  fs.writeFileSync(man, JSON.stringify(m, null, 2) + '\n');
  console.log('Wrote ' + path.relative(ROOT, OUT) + ' (' + Math.round(text.length / 1024) + ' KB, ' + pkgs.size + ' packages).');
}
