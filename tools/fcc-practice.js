'use strict';
/* ============================================================================
   freeCodeCamp practice for the Coding course (owner, 11 Dec 2026: "Use
   freeCodeCamp's content. We'll cite them … make it easy to understand for a
   ten year old").

   What NGG may do with freeCodeCamp, and what it does:
     · freeCodeCamp's SOFTWARE is BSD-3-Clause; its LEARNING RESOURCES (the
       /curriculum folder) are "copyright © 2014 freeCodeCamp.org"
       (github.com/freeCodeCamp/freeCodeCamp#license). Citing is not a licence
       to copy. So NGG LINKS to the exact workshop or lab and credits it; the
       words a learner reads here are NGG's own (docs/curriculum/
       freecodecamp-overlap-audit.md).
     · Each lesson's map entry (tools/fcc-practice-map.json) names a CORE
       workshop step range (at most 65 steps, so the practice is a session's
       work, not a weekend's) and STRETCH work: the rest of the workshop and a
       lab, which is built from a list of requirements against freeCodeCamp's
       own tests. Doing, then doing it unaided: the progression the research
       for this course recommends (docs/curriculum/research/coding.md).

   Usage:
     node tools/fcc-practice.js           write the practice into the seed
     node tools/fcc-practice.js --check   fail if the seed is not what the map says
   Links are checked over the network by tools/curriculum-link-check.js.

   Idempotent: items with source "freeCodeCamp" are removed and rewritten; the
   lesson's own practice problems are never touched.
   ============================================================================ */
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.join(__dirname, '..');
const SEED = path.join(ROOT, 'api/_lib/seeds/curriculum-practical-coding-2026.json');
const MAP = JSON.parse(fs.readFileSync(path.join(__dirname, 'fcc-practice-map.json'), 'utf8'));
const CAT = JSON.parse(fs.readFileSync(path.join(__dirname, 'fcc-catalogue.json'), 'utf8'));
const SOURCE = 'freeCodeCamp';
const CORE_MAX_STEPS = 65;

/* freeCodeCamp's URL for a challenge is /learn/<course>/<block>/<dashedName>. The dashedName is not always the
   title made into a slug ("Design a Set of Colored Boxes" is set-of-colored-boxes), so the catalogue records the
   real one for every challenge linked; a link to a challenge it has no slug for is refused. */
function urlFor(block, step) {
  const b = CAT.blocks[block];
  const s = (b.slugs || {})[String(step || 1)];
  if (!s) throw new Error(`${block}: no slug recorded for challenge ${step || 1} (add it to tools/fcc-catalogue.json)`);
  return `https://www.freecodecamp.org/learn/${b.superblock}/${block}/${s}`;
}
/* challengeType 12, 13, 32 and 33 run in freeCodeCamp's own coding space (a computer and an account), not the
   in-browser editor a phone can use; everything else opens in the browser. */
const COMPUTER_TYPES = [12, 13, 32, 33];
const needsComputer = b => COMPUTER_TYPES.includes(CAT.blocks[b].challengeType);
const isWorkshop = b => CAT.blocks[b].label === 'workshop' && !needsComputer(b);

/* The words a learner reads. Written for a ten-year-old: one job, how they will
   know it worked, and what to do when stuck — never freeCodeCamp's own text. */
function item(entry, tier, tie, isFirst) {
  const [block, from, to] = entry;
  const b = CAT.blocks[block];
  const total = b.challenges.length;
  const a = from || 1, z = to || total;
  const steps = isWorkshop(block) ? z - a + 1 : 0;
  let title, md, est;
  if (needsComputer(block)) {
    title = `On a computer: ${b.title}`;
    md = `This one runs in freeCodeCamp's own coding space, so it needs a computer and a free freeCodeCamp account. Ask your instructor for a centre computer. Follow its instructions until every test passes.`
      + (isFirst && tie ? ` ${tie}` : '');
    est = 60;
  } else if (isWorkshop(block)) {
    const range = a === 1 && z === total ? `all ${total} steps` : `steps ${a} to ${z} of ${total}`;
    title = `${tier === 'core' ? 'Guided' : 'Keep going'}: ${b.title} (${range})`;
    md = (tier === 'core'
      ? 'Each step is tiny, and it checks your code before you move on, so you cannot get lost. Read the step, type, press Check. Stuck? Read the step again, slowly, before you ask for help.'
      : 'Only if you finished the core practice and still have energy. Same rules: one small step at a time.')
      + (a > 1 ? ` Start at step ${a}. You did the earlier steps last time.` : '')
      + (isFirst && tie ? ` ${tie}` : '');
    est = Math.max(10, Math.round(steps * 1.5));
  } else {
    title = `On your own: ${b.title}`;
    md = 'No steps this time, just a list of what your page or program must do, and tests that turn green when it does. Try to pass every test before you ask for help. When it all passes, change one thing so it is about your own centre.'
      + (isFirst && tie ? ` ${tie}` : '');
    est = 45;
  }
  const out = { title, md, url: urlFor(block, a), source: SOURCE, est, benchmark: `freeCodeCamp · ${b.course}` };
  if (steps) out.steps = steps;   // read by the PHP suite's 65-step rule; the engine ignores it
  return { out, steps: tier === 'core' ? steps : 0 };
}

/* NGG's own builds — its projects (assets/projects/, tools/ngg-projects/) and its copies of freeCodeCamp's
   workshops (assets/workshops/, tools/fcc-workshops.js) — are not practice links any more: each one is part of
   the Coding lesson it fits, as that lesson's "Build it" section, and runs inside the lesson page (owner,
   12 Dec 2026: "These should be inside with lessons"). tools/lesson-builds.json says which lesson holds which;
   this script writes it into the seed as `build: {kind, slug}` and refuses a map that leaves any build out,
   places one twice, or names one that does not exist. */
const BUILDS = JSON.parse(fs.readFileSync(path.join(__dirname, 'lesson-builds.json'), 'utf8')).lessons;
const WS_INDEX = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'assets', 'workshops', 'index.json'), 'utf8')).workshops;
const PJ_INDEX = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'assets', 'projects', 'index.json'), 'utf8')).projects;
/* freeCodeCamp builds a lesson must not link at all: owner, 12 Dec 2026, "I do not want the cat photo app". */
const LEFT_OUT = new Set(['workshop-cat-photo-app']);
function buildOf(key, errors) {
  const v = BUILDS[key];
  if (!v) return null;
  const m = /^(project|workshop):([a-z0-9-]{1,120})$/.exec(v);
  if (!m) { errors.push(`${key}: "${v}" is not project:<slug> or workshop:<slug>`); return null; }
  const list = m[1] === 'project' ? PJ_INDEX : WS_INDEX;
  if (!list.some(x => x.slug === m[2])) { errors.push(`${key}: ${m[1]} ${m[2]} is not in assets/${m[1]}s/index.json`); return null; }
  return { kind: m[1], slug: m[2] };
}

function build() {
  const seed = JSON.parse(fs.readFileSync(SEED, 'utf8'));
  const errors = [];
  const keys = new Set(Object.keys(MAP.lessons));
  const placed = [], buildKeys = new Set(Object.keys(BUILDS));
  for (const lesson of seed.lessons) {
    const key = `${lesson.week}.${lesson.position}`;
    const m = MAP.lessons[key];
    keys.delete(key);
    /* The links live in their OWN list, `practiceMore`, beside the lesson's practice — never inside its core,
       stretch or contest tiers. Those tiers are the lesson's timed session budget (6–10 core problems, 60–90
       minutes in all, tests/curriculum-v2.php) and render into the lesson body; a freeCodeCamp workshop is extra
       guided practice on top, so it must not change either. */
    for (const tier of ['core', 'stretch', 'contest']) {
      if (lesson.practice && lesson.practice[tier]) lesson.practice[tier] = lesson.practice[tier].filter(p => p.source !== SOURCE);
    }
    delete lesson.practiceMore;
    delete lesson.build;
    const b = buildOf(key, errors);
    if (b) { lesson.build = b; placed.push(b.kind + ':' + b.slug); }
    if (!m) continue;
    let coreSteps = 0, first = true;
    const made = [];
    for (const tier of ['core', 'stretch']) {
      for (const e of m[tier] || []) {
        if (!CAT.blocks[e[0]]) { errors.push(`${key}: ${e[0]} is not in tools/fcc-catalogue.json`); continue; }
        const n = CAT.blocks[e[0]].challenges.length;
        if ((e[1] && (e[1] < 1 || e[1] > n)) || (e[2] && (e[2] < (e[1] || 1) || e[2] > n))) { errors.push(`${key}: ${e[0]} has ${n} steps; ${e[1]}–${e[2]} is outside it`); continue; }
        if (LEFT_OUT.has(e[0])) continue;
        const r = item(e, tier, m.tie, first);
        first = false;
        coreSteps += r.steps;
        made.push({ ...r.out, tier });
      }
    }
    if (made.length) lesson.practiceMore = made;
    if (coreSteps > CORE_MAX_STEPS) errors.push(`${key}: ${coreSteps} core freeCodeCamp steps; at most ${CORE_MAX_STEPS}`);
    lesson.credits = (lesson.credits || []).filter(c => c.owner !== 'freeCodeCamp.org');
    lesson.credits.push({ owner: 'freeCodeCamp.org', title: 'freeCodeCamp curriculum (practice links)', url: 'https://www.freecodecamp.org/learn',
      licence: '© freeCodeCamp.org, linked not copied', note: `Exercises at revision ${MAP.revision.slice(0, 8)}, checked ${MAP.checked}. The instructions here are NGG's own.` });
  }
  for (const k of keys) errors.push(`${k}: in the map but no such Coding lesson`);
  for (const l of seed.lessons) buildKeys.delete(`${l.week}.${l.position}`);
  for (const k of buildKeys) errors.push(`${k}: in tools/lesson-builds.json but no such Coding lesson`);
  const want = PJ_INDEX.map(x => 'project:' + x.slug).concat(WS_INDEX.map(x => 'workshop:' + x.slug));
  for (const w of want) {
    const n = placed.filter(x => x === w).length;
    if (n !== 1) errors.push(`${w}: placed in ${n} lessons; every build sits in exactly one (tools/lesson-builds.json)`);
  }
  return { seed, errors };
}

const { seed, errors } = build();
if (errors.length) { console.error(errors.join('\n')); process.exit(1); }
const text = JSON.stringify(seed, null, 2) + '\n';
if (process.argv.includes('--check')) {
  if (fs.readFileSync(SEED, 'utf8') !== text) { console.error('The Coding seed is out of step with tools/fcc-practice-map.json: run node tools/fcc-practice.js'); process.exit(1); }
  console.log('Coding seed matches the freeCodeCamp practice map.');
} else {
  fs.writeFileSync(SEED, text);
  const n = seed.lessons.reduce((s, l) => s + (l.practiceMore || []).length, 0);
  console.log(`Wrote ${n} freeCodeCamp practice links into ${Object.keys(MAP.lessons).length} Coding lessons, and ${seed.lessons.filter(l => l.build).length} builds into their lessons.`);
}
