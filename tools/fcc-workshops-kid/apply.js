#!/usr/bin/env node
/* NGG's simpler wording for the workshops (one file per workshop here, <slug>.js), and the tool that puts it
   into assets/workshops/ without needing the freeCodeCamp snapshot that tools/fcc-workshops.js reads.

     node tools/fcc-workshops-kid/apply.js           write the wording into assets/workshops/<slug>.json + index.json
     node tools/fcc-workshops-kid/apply.js --check   fail if any workshop file is not what the wording makes,
                                                     or if a step's wording drops text the step's checks need

   It does exactly what tools/fcc-workshops.js does with the same files (that script calls kidFor() below), so
   the two can never disagree: each step gains `kid`, the workshop takes the NGG title, and the credit line says
   the instructions were rewritten — or, when the wording file gives `changes`, says exactly what changed.

   THE GUARD: a step's original instructions put the exact text the checks look for on a line of its own, in
   backticks (`CatPhotoApp`, `See more cat photos in our gallery.`). Every such text must appear, letter for
   letter, in the simpler wording too — otherwise a child would follow the friendly words and fail the check. */
'use strict';
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..', '..');
const OUT = path.join(ROOT, 'assets', 'workshops');
const PLAIN = 'Checks run in NGG’s own sandbox; layout changed to fit NGG.';
const KIDLY = 'Instructions rewritten in simpler words for younger learners; checks run in NGG’s own sandbox.';

function kidFor(slug) {
  const f = path.join(__dirname, slug + '.js');
  if (!fs.existsSync(f)) return null;
  delete require.cache[require.resolve(f)];
  return require(f);
}

/** The texts a step's checks need, as its original instructions give them: a backticked value alone on a line. */
function mustKeep(md) {
  return String(md || '').split('\n').map(l => l.trim()).filter(l => /^`[^`]+`$/.test(l)).map(l => l.slice(1, -1));
}

function apply(slug, w, kid) {
  if (kid.steps.length !== w.steps.length) throw new Error(`${slug}: the NGG wording has ${kid.steps.length} steps; the workshop has ${w.steps.length}`);
  const problems = [];
  w.steps.forEach((st, i) => {
    const k = kid.steps[i];
    delete st.noOrig;
    if (!k) { if ((kid.hideOriginal || []).includes(i + 1)) problems.push(`${slug} step ${st.n}: hideOriginal needs NGG wording for the step`); delete st.kid; return; }
    /* The original words stay a tap away, except where they point a child at something NGG does not have (the
       wording file's `hideOriginal`, by step number). The credit line still says what changed, and links the original. */
    if ((kid.hideOriginal || []).includes(i + 1)) st.noOrig = true;
    for (const t of mustKeep(st.md)) if (!k.includes(t)) problems.push(`${slug} step ${st.n}: the wording drops "${t}", which the checks need`);
    if (/<\/?[a-z][^>]*>/i.test(k.replace(/`[^`]*`/g, ''))) problems.push(`${slug} step ${st.n}: a tag outside backticks would be dropped on screen — put code in backticks`);
    st.kid = k;
  });
  if (kid.title) w.title = kid.title;
  w.credit.changes = w.credit.changes.replace(PLAIN, kid.changes || KIDLY);
  return problems;
}

if (require.main === module) {
  const check = process.argv.includes('--check');
  const ixPath = path.join(OUT, 'index.json');
  const ix = JSON.parse(fs.readFileSync(ixPath, 'utf8'));
  const problems = [], stale = [];
  for (const f of fs.readdirSync(__dirname).filter(f => f.endsWith('.js') && f !== 'apply.js')) {
    const slug = f.slice(0, -3), file = path.join(OUT, slug + '.json');
    if (!fs.existsSync(file)) { problems.push(`${f}: there is no workshop ${slug}`); continue; }
    const before = fs.readFileSync(file, 'utf8'), w = JSON.parse(before);
    problems.push(...apply(slug, w, kidFor(slug)));
    const text = JSON.stringify(w) + '\n';
    const row = (ix.workshops || []).find(x => x.slug === slug);
    if (row) { row.title = w.title; row.kid = true; row.kb = Math.round(text.length / 1024); }
    if (text !== before) { if (check) stale.push(slug); else fs.writeFileSync(file, text); }
  }
  const ixText = JSON.stringify(ix) + '\n';
  if (ixText !== fs.readFileSync(ixPath, 'utf8')) { if (check) stale.push('index.json'); else fs.writeFileSync(ixPath, ixText); }
  if (problems.length) { console.error(problems.join('\n')); process.exit(1); }
  if (stale.length) { console.error('Stale — run node tools/fcc-workshops-kid/apply.js: ' + stale.join(', ')); process.exit(1); }
  console.log(check ? 'workshop wording is current and keeps every text the checks need.' : 'Wrote the NGG wording into assets/workshops/.');
}

module.exports = { kidFor, mustKeep, apply };
