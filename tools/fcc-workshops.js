#!/usr/bin/env node
/* ============================================================================
   freeCodeCamp's step-by-step workshops, adapted into NGG (owner, 11 Dec 2026:
   "Can we get this?" — the CC BY-SA 4.0 curriculum — chosen with a small credit).

   WHAT MAY BE USED, AND WHY
     freeCodeCamp's learning resources were licensed CC BY-SA 4.0 up to and including
     revision d5535acf213c4a9fc9f7f45566ef84b5f681ad9c (12 June 2023). The next commit,
     34182fcf4 ("chore: update verbiage on the README"), deleted curriculum/LICENSE.md
     and called them "copyright". A CC licence cannot be withdrawn from copies already
     released, so THIS revision may be adapted on its terms:
       · credit freeCodeCamp.org, name the licence and link it, and say what changed;
       · share the adapted workshops under CC BY-SA 4.0 too.
     Every workshop file written here carries that notice, and the player shows a one-line
     credit at its foot. Nothing from a later revision is used.

     Left out on purpose, as they are other people's work under other licences: The Odin
     Project (16-the-odin-project), Project Euler (18-project-euler) and Rosetta Code
     (in 10-coding-interview-prep). Only the two step-by-step courses below are imported.

   WHAT IT DOES
     Reads a checkout of that revision (only curriculum/challenges is needed) and writes one
     file per workshop to assets/workshops/<slug>.json: each step's instructions, starting
     files (with freeCodeCamp's editable region), and its checks and their hints. Repeated
     file contents are stored once (`blobs`). An index, assets/workshops/index.json, lists them.

   GETTING THE SNAPSHOT (about 25 MB)
     git init fcc && cd fcc && git remote add origin https://github.com/freeCodeCamp/freeCodeCamp
     git sparse-checkout init --no-cone
     printf '/curriculum/LICENSE.md\n/curriculum/challenges/english/14-responsive-web-design-22/\n/curriculum/challenges/english/15-javascript-algorithms-and-data-structures-22/\n/curriculum/challenges/_meta/\n' > .git/info/sparse-checkout
     git fetch --depth 1 --filter=blob:none origin d5535acf213c4a9fc9f7f45566ef84b5f681ad9c && git checkout FETCH_HEAD

   RUN
     node tools/fcc-workshops.js <path-to-snapshot>          write assets/workshops/
     node tools/fcc-workshops.js <path-to-snapshot> --check  fail if assets/workshops/ differ
   ========================================================================== */
'use strict';
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const REVISION = 'd5535acf213c4a9fc9f7f45566ef84b5f681ad9c';
const COURSES = ['14-responsive-web-design-22', '15-javascript-algorithms-and-data-structures-22'];
const ROOT = path.resolve(__dirname, '..');
const OUT = path.join(ROOT, 'assets', 'workshops');
const FIXES = require('./fcc-workshops-fixes.js');           // NGG's repairs to checks that refuse right answers (see there)
const KID = path.join(__dirname, 'fcc-workshops-kid');   // NGG's own simpler wording, per workshop (see there)
const FILE_OF = { html: 'index.html', css: 'styles.css', js: 'script.js' };
/* Workshops NGG chose not to host, with who decided and why. They are skipped as if absent from the snapshot. */
const LEFT_OUT = {
  'learn-html-by-building-a-cat-photo-app': 'owner, 12 Dec 2026: "I do not want the cat photo app". Replaced by NGG\'s own open-ended project, Our Notice Board (tools/ngg-projects/notice-board.js).',
};

const SNAP = process.argv[2];
if (!SNAP || !fs.existsSync(path.join(SNAP, 'curriculum', 'challenges'))) {
  console.error('usage: node tools/fcc-workshops.js <path-to-freeCodeCamp-checkout-at-' + REVISION.slice(0, 8) + '> [--check]');
  process.exit(2);
}
const licence = fs.readFileSync(path.join(SNAP, 'curriculum', 'LICENSE.md'), 'utf8');
if (!/^Attribution-ShareAlike 4\.0 International/.test(licence)) { console.error('The snapshot has no CC BY-SA 4.0 licence: wrong revision?'); process.exit(1); }

/* One step file: front matter, then "# --section--" parts. */
function sections(text) {
  const fm = /^---\n([\s\S]*?)\n---\n/.exec(text);
  const meta = {};
  if (fm) fm[1].split('\n').forEach(l => { const m = /^(\w+):\s*(.*)$/.exec(l); if (m) meta[m[1]] = m[2].trim(); });
  const body = fm ? text.slice(fm[0].length) : text;
  const out = {}; let cur = null;
  body.split('\n').forEach(line => {
    const m = /^(#{1,2}) --([a-z-]+)--\s*$/.exec(line);
    if (m) { cur = (m[1] === '#' ? '' : (cur || '').split('/')[0] + '/') + m[2]; out[cur] = []; return; }
    if (cur) out[cur].push(line);
  });
  Object.keys(out).forEach(k => { out[k] = out[k].join('\n').trim(); });
  return { meta, out };
}
/* Fenced code blocks, in order: [{lang, code}]. */
function fences(s) {
  // A fence left open at the end of a section still ends there (football-team-cards' last solution is one).
  const r = []; const re = /```([a-z]*)\n([\s\S]*?)(?:\n```|\s*$(?![\s\S]))/g; let m;
  while ((m = re.exec(s || ''))) r.push({ lang: m[1], code: m[2] });
  return r;
}
/* Hints: a paragraph of text, then its ```js check. */
function hints(s) {
  const out = []; const re = /([\s\S]*?)```js\n([\s\S]*?)\n```/g; let m;
  while ((m = re.exec(s || ''))) out.push({ text: m[1].trim(), js: m[2] });
  return out;
}
/* A file with freeCodeCamp's editable region marked: the contents without the markers, and the lines between. */
function editable(code) {
  const lines = code.split('\n');
  const at = lines.reduce((a, l, i) => (l.trim() === '--fcc-editable-region--' ? a.concat(i) : a), []);
  if (at.length < 2) return { contents: code, from: null, to: null };
  const kept = lines.filter((_, i) => i !== at[0] && i !== at[1]);
  return { contents: kept.join('\n'), from: at[0] + 1, to: at[1] - 1 };   // 1-based, inclusive
}

const index = [];
const written = {};
for (const course of COURSES) {
  const dir = path.join(SNAP, 'curriculum', 'challenges', 'english', course);
  for (const block of fs.readdirSync(dir).sort()) {
    const metaFile = path.join(SNAP, 'curriculum', 'challenges', '_meta', block, 'meta.json');
    if (!fs.existsSync(metaFile) || LEFT_OUT[block]) continue;
    const meta = JSON.parse(fs.readFileSync(metaFile, 'utf8'));
    const byId = {};
    for (const f of fs.readdirSync(path.join(dir, block))) {
      const s = sections(fs.readFileSync(path.join(dir, block, f), 'utf8'));
      byId[s.meta.id] = s;
    }
    const order = meta.challengeOrder.map(x => x[0]);
    if (order.length < 2) continue;                       // the certification projects: one page, no steps
    const blobs = [], blobAt = {};
    const blob = s => { const h = crypto.createHash('sha1').update(s).digest('hex'); if (!(h in blobAt)) { blobAt[h] = blobs.length; blobs.push(s); } return blobAt[h]; };
    const steps = order.map((id, n) => {
      const s = byId[id];
      if (!s) throw new Error(`${block}: step ${id} is in the order but has no file`);
      const files = {}; let edit = null;
      fences(s.out['seed/seed-contents']).forEach(f => {
        const name = FILE_OF[f.lang]; if (!name) return;
        const e = editable(f.code);
        files[name] = blob(e.contents);
        if (e.from !== null) edit = { file: name, from: e.from, to: e.to };
      });
      const before = fences(s.out['seed/before-user-code']).map(f => f.code).join('\n');
      const after = fences(s.out['seed/after-user-code']).map(f => f.code).join('\n');
      const step = { n: n + 1, md: s.out.description || '', files, edit, hints: hints(s.out.hints) };
      if (before) step.before = blob(before);
      if (after) step.after = blob(after);
      const sol = fences(s.out.solutions || s.out['seed/solutions']);
      if (sol.length) { step.solution = {}; sol.forEach(f => { const name = FILE_OF[f.lang]; if (name) step.solution[name] = blob(f.code.replace(/^\s*--fcc-editable-region--\s*$\n?/gm, '')); }); }
      return step;
    });
    const fix = FIXES[block] || { steps: {} };
    let repaired = 0;
    for (const [n, f] of Object.entries(fix.steps)) {
      const st = steps[n - 1];
      if (!st) throw new Error(`${block}: a fix names step ${n}, which does not exist`);
      for (const [i, h] of Object.entries(f.hints || {})) {
        if (!st.hints[i]) throw new Error(`${block} step ${n}: a fix names check ${i}, which does not exist`);
        st.hints[i] = { text: h.text || st.hints[i].text, js: h.js, repaired: h.why };
        repaired++;
      }
      if (f.passesAtStart) st.passesAtStart = f.passesAtStart;
      // The player's "Show me" builds the finished lines the way tests/workshops.test.js does, repairs included.
      if (f.verify) st.verify = f.verify;
      for (const e of f.seed || []) {
        const text = blobs[st.files[e.file]];
        if (typeof text !== 'string' || !text.includes(e.find)) throw new Error(`${block} step ${n}: a seed fix's text is not in ${e.file}`);
        st.files[e.file] = blob(text.replace(e.find, e.replace));
        st.seedRepaired = f.why;
        repaired++;
      }
    }
    const kid = require('./fcc-workshops-kid/apply.js').kidFor(block);
    if (kid) {
      if (kid.steps.length !== steps.length) throw new Error(`${block}: the NGG wording has ${kid.steps.length} steps; the workshop has ${steps.length}`);
      kid.steps.forEach((k, i) => { if (k) steps[i].kid = k; });
    }
    const ws = {
      v: 1, slug: block, title: kid && kid.title ? kid.title : meta.name, original: meta.name, time: meta.time || '',
      kind: steps.some(st => st.files['script.js'] || /<script/i.test(blobs[st.files['index.html']] || '')) && course.startsWith('15') ? 'js' : 'web',
      steps, blobs, ...(fix.mocks ? { mocks: fix.mocks } : {}),
      credit: {
        line: 'Adapted from freeCodeCamp.org’s “' + meta.name + '” (CC BY-SA 4.0).',
        owner: 'freeCodeCamp.org', url: 'https://github.com/freeCodeCamp/freeCodeCamp/tree/' + REVISION + '/curriculum/challenges/english/' + course + '/' + block,
        licence: 'CC BY-SA 4.0', licenceUrl: 'https://creativecommons.org/licenses/by-sa/4.0/', revision: REVISION, date: '2023-06-12',
        changes: (kid ? kid.changes || 'Instructions rewritten in simpler words for younger learners; checks run in NGG’s own sandbox.' : 'Checks run in NGG’s own sandbox; layout changed to fit NGG.')
          + (repaired ? ' ' + repaired + ' check' + (repaired === 1 ? '' : 's') + ' repaired to accept right answers they refused (each marked “repaired”, with the reason).' : '')
          + (fix.mocks ? ' Data the workshop fetched from the internet is replaced by NGG’s own sample data.' : ''),
        shareAlike: 'This adapted workshop is shared under CC BY-SA 4.0.',
      },
    };
    const text = JSON.stringify(ws) + '\n';
    written[block + '.json'] = text;
    index.push({ slug: block, title: ws.title, original: meta.name, steps: steps.length, kind: ws.kind, course: course.startsWith('14') ? 'Responsive Web Design' : 'JavaScript', kid: !!kid,
      kb: Math.round(text.length / 1024) });
  }
}
written['index.json'] = JSON.stringify({ v: 1, revision: REVISION, licence: 'CC BY-SA 4.0', workshops: index }, null, 1) + '\n';
written['LICENSE.md'] = '# The workshops in this folder\n\nAdapted from the freeCodeCamp.org curriculum at revision `' + REVISION + '` (12 June 2023), which was licensed under the Creative Commons Attribution-ShareAlike 4.0 International licence. Changes are listed in each file\'s `credit.changes`. These adapted workshops are shared under the same licence, reproduced below.\n\nThe rest of NGG is not covered by this licence.\n\n---\n\n' + licence;

if (process.argv.includes('--check')) {
  const bad = Object.keys(written).filter(f => !fs.existsSync(path.join(OUT, f)) || fs.readFileSync(path.join(OUT, f), 'utf8') !== written[f]);
  if (bad.length) { console.error('assets/workshops is out of step: ' + bad.slice(0, 5).join(', ')); process.exit(1); }
  console.log('assets/workshops matches the snapshot.');
} else {
  fs.mkdirSync(OUT, { recursive: true });
  for (const f of fs.readdirSync(OUT)) if (!written[f]) fs.unlinkSync(path.join(OUT, f));
  for (const [f, t] of Object.entries(written)) fs.writeFileSync(path.join(OUT, f), t);
  const kb = Object.values(written).reduce((s, t) => s + t.length, 0) / 1024;
  console.log(`Wrote ${index.length} workshops, ${index.reduce((s, w) => s + w.steps, 0)} steps, ${Math.round(kb)} KB, to assets/workshops/.`);
}
