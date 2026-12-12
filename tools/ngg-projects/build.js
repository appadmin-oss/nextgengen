#!/usr/bin/env node
/* Builds NGG's own projects (tools/ngg-projects/<slug>.js) into assets/projects/<slug>.json and index.json.
 * Owner: the NGG owner. Version date: 12 Dec 2026. The rules for writing a project: tools/ngg-projects/README.md.
 *
 *   node tools/ngg-projects/build.js           write the files
 *   node tools/ngg-projects/build.js --check   fail if a written file is stale or a project breaks a rule
 *
 * What a learner's browser gets: each mission's problem, its principles (name, why, and the check as code),
 * the questions that help them think, and the starting files. NOT the solutions or the wrong attempts: those
 * stay here, for tests/ngg-projects.test.js, which proves every check passes on several different right answers
 * and fails each unprincipled one for the reason it names. */
'use strict';
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..', '..');
const OUT = path.join(ROOT, 'assets', 'projects');
/* The order learners see them in: the first web build, then problem solving from easiest to hardest. */
const ORDER = ['notice-board', 'savings-planner', 'change-machine', 'market-prices', 'exam-clash', 'fair-teams', 'password-coach'];

function load(only) {
  return ORDER.filter(slug => !only || slug.includes(only)).map(slug => {
    const p = require('./' + slug + '.js');
    if (p.slug !== slug) throw new Error(slug + '.js: its slug is "' + p.slug + '"');
    return p;
  });
}

/* The files a mission starts from IN THE PROOF TEST (tests/ngg-projects.test.js): its own, otherwise the previous
   mission's first right answer, plus any file this mission adds. A learner carries on from their own code instead
   (src/modules/learn/lrn-project.jsx npjStart), so this is never shipped. */
function startOf(p, i) {
  const m = p.missions[i];
  const base = m.files || (i ? Object.assign({}, p.missions[i - 1].solutions[0]) : {});
  return Object.assign({}, m.add || {}, base);
}

function rules(p) {
  const bad = [];
  const need = (c, msg) => { if (!c) bad.push(p.slug + ': ' + msg); };
  need(/^[a-z0-9-]+$/.test(p.slug), 'slug');
  ['title', 'skill', 'icon', 'kind', 'intro'].forEach(k => need(typeof p[k] === 'string' && p[k], 'needs ' + k));
  need([1, 2, 3].includes(p.level), 'level is 1, 2 or 3');
  need(Array.isArray(p.missions) && p.missions.length >= 2, 'at least two missions');
  (p.missions || []).forEach((m, i) => {
    const at = 'mission ' + (i + 1) + ': ';
    need(m.title && m.problem && m.reason, at + 'needs title, problem and reason');
    need(i > 0 || m.files, at + 'the first mission needs its files');
    need(Array.isArray(m.think) && m.think.length >= 2, at + 'at least two think questions');
    need(Array.isArray(m.principles) && m.principles.length >= 2, at + 'at least two principles');
    const ids = new Set();
    (m.principles || []).forEach(pr => {
      need(pr.id && !ids.has(pr.id), at + 'principle ids are unique (' + pr.id + ')');
      ids.add(pr.id);
      need(pr.name && pr.why && pr.why.length >= 40, at + pr.id + ' needs a name and a why of a sentence or more');
      need(typeof pr.check === 'function', at + pr.id + ' needs a check function');
      need(checkJs(pr).length <= 7000, at + pr.id + ' check is too long for the sandbox');
    });
    // "The solution could vary": at least two right answers that really differ.
    need(Array.isArray(m.solutions) && m.solutions.length >= 2, at + 'at least two different right answers');
    if (m.solutions && m.solutions.length >= 2) need(JSON.stringify(m.solutions[0]) !== JSON.stringify(m.solutions[1]), at + 'the right answers are the same');
    need(Array.isArray(m.wrong) && m.wrong.length >= 2, at + 'at least two wrong attempts');
    (m.wrong || []).forEach(w => need(ids.has(w.fails) && w.note, at + 'a wrong attempt names a principle of this mission and a note (' + w.fails + ')'));
  });
  return bad;
}

const checkJs = pr => '(' + pr.check.toString() + ')(__NGG_P)';

function built(p) {
  return {
    v: 1, slug: p.slug, title: p.title, skill: p.skill, icon: p.icon, kind: p.kind, level: p.level, intro: p.intro,
    licence: 'NGG’s own project. Owner: the NGG owner.',
    missions: p.missions.map((m, i) => {
      /* Only a mission's own fresh start is shipped. A mission that carries on from the last one starts from the
         LEARNER's code for it (the player keeps it), plus `add` for any new file; startOf() — which uses the previous
         mission's model answer — is for the proof test only, and the answers never reach the browser. */
      const o = { n: i + 1, title: m.title, problem: m.problem };
      if (m.files) o.files = m.files;
      if (m.add) o.add = m.add;
      o.principles = m.principles.map(pr => ({ id: pr.id, name: pr.name, why: pr.why, js: checkJs(pr) }));
      o.think = m.think;
      o.reason = m.reason;
      return o;
    }),
  };
}

function main() {
  const check = process.argv.includes('--check');
  const all = load();
  const bad = [].concat(...all.map(rules));
  if (bad.length) { console.error(bad.join('\n')); process.exit(1); }
  const files = {};
  all.forEach(p => { files[p.slug + '.json'] = JSON.stringify(built(p)) + '\n'; });
  files['index.json'] = JSON.stringify({ v: 1, projects: all.map(p => ({ slug: p.slug, title: p.title, skill: p.skill, icon: p.icon, kind: p.kind, level: p.level, missions: p.missions.length })) }, null, 1) + '\n';
  let stale = [];
  Object.entries(files).forEach(([name, text]) => {
    const f = path.join(OUT, name);
    if (check) { if (!fs.existsSync(f) || fs.readFileSync(f, 'utf8') !== text) stale.push(name); }
    else { fs.mkdirSync(OUT, { recursive: true }); fs.writeFileSync(f, text); }
  });
  if (check) {
    const extra = fs.existsSync(OUT) ? fs.readdirSync(OUT).filter(n => n.endsWith('.json') && !files[n]) : [];
    stale = stale.concat(extra.map(n => n + ' (not a project)'));
    if (stale.length) { console.error('assets/projects is stale: ' + stale.join(', ') + '. Run node tools/ngg-projects/build.js'); process.exit(1); }
    console.log('NGG projects are current: ' + all.length + ' projects, ' + all.reduce((s, p) => s + p.missions.length, 0) + ' missions.');
  } else console.log('Wrote ' + Object.keys(files).length + ' files to assets/projects.');
}

module.exports = { load, startOf, checkJs, ORDER };
if (require.main === module) main();
