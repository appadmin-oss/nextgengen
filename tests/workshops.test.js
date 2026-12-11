/* Every workshop step's checks, run in NGG's own sandbox (assets/sandbox/code-sandbox.html, message 'ngg-page')
   with the kit the player sends (assets/sandbox/workshop-kit.js).

   For each step N of each workshop in assets/workshops/ (imported by tools/fcc-workshops.js):
     · its checks must ALL PASS on the code that the next step starts from (the last step: its solution) —
       that code is what a learner has once step N is done right, the same rule freeCodeCamp's own curriculum
       tests use;
     · its checks must NOT all pass on its own starting code, or the step would be done before it began.
   A step whose checks cannot run here is listed in KNOWN, with the reason, and is skipped by the player's
   checker in the same way (assets/workshops/<slug>.json → step.offline). Anything else failing fails the suite.

     node tests/workshops.test.js                   every workshop
     node tests/workshops.test.js cat-photo         only workshops whose slug contains "cat-photo"
     WORKSHOP_REPORT=1 node tests/workshops.test.js  print every failing check, not only the count */
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');
const { chromium } = require('playwright-core');
const { waitForServer } = require('./_serve');

const root = path.join(__dirname, '..');
const dir = path.join(root, 'assets/workshops');
const sandboxPath = '/assets/sandbox/code-sandbox.html';
const kit = fs.readFileSync(path.join(root, 'assets/sandbox/workshop-kit.js'), 'utf8');
const only = process.argv[2] || '';
const PARALLEL = 6;
const FIXES = require('../tools/fcc-workshops-fixes.js');

const index = JSON.parse(fs.readFileSync(path.join(dir, 'index.json'), 'utf8'));
const workshops = index.workshops.filter(w => w.slug.includes(only))
  .map(w => JSON.parse(fs.readFileSync(path.join(dir, w.slug + '.json'), 'utf8')));

function filesOf(w, refs) {
  const out = {};
  for (const [name, i] of Object.entries(refs || {})) out[name] = w.blobs[i];
  return out;
}
/* The editable region's text: its lines in the step's own file, and in the passing code the same start with the
   end moved by however many lines the file grew. */
function editable(step, files, base) {
  if (!step.edit || typeof files[step.edit.file] !== 'string') return '';
  const lines = files[step.edit.file].split('\n');
  const grew = base ? lines.length - base[step.edit.file].split('\n').length : 0;
  return lines.slice(step.edit.from - 1, Math.max(step.edit.from - 1, step.edit.to + grew)).join('\n');
}

async function run(page, files, ed, hints, mocks) {
  return page.evaluate(({ sandboxPath, files, ed, tests, kit, mocks }) => new Promise(resolve => {
    document.body.innerHTML = '';
    const frame = document.createElement('iframe');
    frame.sandbox = 'allow-scripts allow-forms allow-modals';
    frame.src = sandboxPath;
    const done = setTimeout(() => resolve(null), 30000);
    window.onmessage = event => {
      if (event.source !== frame.contentWindow) return;
      if (event.data?.type === 'ngg-ready') frame.contentWindow.postMessage({ type: 'ngg-page', files, editable: ed, tests, kit, mocks }, '*');
      if (event.data?.type === 'ngg-tests') { clearTimeout(done); resolve(event.data.results); }
    };
    document.body.append(frame);
  }), { sandboxPath, files, ed, tests: hints.map((h, i) => ({ name: String(i), js: h.js })), kit, mocks });
}

async function main() {
  const server = http.createServer((request, response) => {
    response.setHeader('Content-Type', 'text/html; charset=utf-8');
    response.end(request.url === sandboxPath ? fs.readFileSync(path.join(root, sandboxPath), 'utf8') : '<!doctype html><meta charset="utf-8"><body>');
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const base = `http://127.0.0.1:${server.address().port}`;
  let browser;
  const problems = [];
  let steps = 0, checks = 0, skipped = 0;
  try {
    await waitForServer(base);
    const exe = require('./_responsive-probe').chromiumPath(fs);
    browser = await chromium.launch(exe ? { headless: true, executablePath: exe } : { headless: true });
    const jobs = [];
    for (const w of workshops) {
      w.steps.forEach((step, i) => {
        if (step.hints.some(h => !h.js.trim()) && !step.passesAtStart) problems.push(`${w.slug} step ${step.n}: a check is empty, so any answer passes`);
        if (!step.hints.length) return;
        if (step.offline) { skipped++; return; }
        const own = filesOf(w, step.files);
        // Only the files the learner has at this step: a later step can add one (styles.css arrives mid-workshop).
        const ahead = i + 1 < w.steps.length ? filesOf(w, w.steps[i + 1].files) : { ...own, ...filesOf(w, step.solution) };
        const next = Object.fromEntries(Object.keys(own).map(name => [name, ahead[name] ?? own[name]]));
        for (const v of FIXES[w.slug]?.steps?.[step.n]?.verify || []) {
          assert(next[v.file]?.includes(v.find), `${w.slug} step ${step.n}: a verify edit's text is not in ${v.file}`);
          next[v.file] = next[v.file].replace(v.find, v.replace);
        }
        jobs.push({ w, step, own, next });
      });
    }
    let at = 0;
    const worker = async () => {
      const page = await browser.newPage();
      await page.goto(base);
      while (at < jobs.length) {
        const { w, step, own, next } = jobs[at++];
        const label = `${w.slug} step ${step.n}`;
        const after = await run(page, next, editable(step, next, own), step.hints, w.mocks);
        if (!after) { problems.push(`${label}: no report from the sandbox`); continue; }
        const failed = after.filter(r => !r.pass);
        for (const f of failed) (main.failed ||= []).push({ slug: w.slug, n: step.n, hint: +f.name, error: f.error });
        for (const f of failed) problems.push(`${label}: check fails on the next step's code — ${step.hints[+f.name].text.slice(0, 90)} [${f.error || 'false'}]`);
        const before = await run(page, own, editable(step, own), step.hints, w.mocks);
        if (before && before.every(r => r.pass) && !step.passesAtStart) problems.push(`${label}: every check already passes on the step's own starting code`);
        steps++; checks += step.hints.length;
      }
      await page.close();
    };
    await Promise.all(Array.from({ length: PARALLEL }, worker));
  } finally {
    await browser?.close();
    server.close();
  }
  if (process.env.WORKSHOP_JSON) fs.writeFileSync(process.env.WORKSHOP_JSON, JSON.stringify(main.failed || [], null, 1));
  if (problems.length) {
    const shown = process.env.WORKSHOP_REPORT ? problems : problems.slice(0, 40);
    console.error(shown.join('\n') + (shown.length < problems.length ? `\n… and ${problems.length - shown.length} more (WORKSHOP_REPORT=1 shows all)` : ''));
  }
  assert(steps > 0, 'no workshop steps found');
  assert.equal(problems.length, 0, `${problems.length} workshop check problem(s)`);
  console.log(`Workshops: ${workshops.length} workshops, ${steps} steps, ${checks} checks pass on each step's finished code and not all on its start${skipped ? `; ${skipped} offline steps skipped` : ''}.`);
}

main().catch(error => { console.error(error.message || error); process.exit(1); });
