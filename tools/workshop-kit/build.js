#!/usr/bin/env node
/* Builds assets/sandbox/workshop-kit.js from tools/workshop-kit/entry.js (see there).
     node tools/workshop-kit/build.js           write it
     node tools/workshop-kit/build.js --check   fail if the committed file is not what the sources build */
'use strict';
const fs = require('fs');
const path = require('path');
const esbuild = require('esbuild');

const ROOT = path.resolve(__dirname, '..', '..');
const OUT = path.join(ROOT, 'assets', 'sandbox', 'workshop-kit.js');
const lic = f => fs.readFileSync(f, 'utf8').trim().split('\n').map(l => ' * ' + l).join('\n');
const header = '/*!\n * NGG workshop kit — built by tools/workshop-kit/build.js. Third-party software inside, with its notices:\n *\n'
  + ' * chai 4.3.7 (MIT)\n' + lic(path.join(ROOT, 'node_modules', 'chai', 'LICENSE')) + '\n *\n'
  + ' * @freecodecamp/curriculum-helpers 1.1.0 (BSD-3-Clause)\n' + lic(path.join(__dirname, 'vendor', 'curriculum-helpers-1.1.0', 'LICENSE')) + '\n */\n';

const r = esbuild.buildSync({ entryPoints: [path.join(__dirname, 'entry.js')], bundle: true, minify: true, format: 'iife',
  target: ['es2019'], write: false, legalComments: 'none', logLevel: 'error' });
const text = header + r.outputFiles[0].text;
if (process.argv.includes('--check')) {
  if (!fs.existsSync(OUT) || fs.readFileSync(OUT, 'utf8') !== text) { console.error('assets/sandbox/workshop-kit.js is stale: run node tools/workshop-kit/build.js'); process.exit(1); }
  console.log('workshop kit is current.');
} else {
  fs.writeFileSync(OUT, text);
  console.log('Wrote ' + path.relative(ROOT, OUT) + ' (' + Math.round(text.length / 1024) + ' KB).');
}
