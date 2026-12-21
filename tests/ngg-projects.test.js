/* NGG's own projects (tools/ngg-projects/ → assets/projects/): every check is principled, and the solution can vary.
   Owner: the NGG owner. Version date: 12 Dec 2026.

   For each mission of each project, in NGG's own sandbox (assets/sandbox/code-sandbox.html, 'ngg-page') with the
   kits the player sends (workshop-kit.js + project-kit.js):
     · the files the mission starts from do NOT pass every check (or it would be done before it began);
     · EVERY one of its right answers passes EVERY check — at least two, written differently, so no check can
       quietly demand one particular way of doing it;
     · every wrong attempt fails the principle it is meant to break, and the message says something;
     · every principle fails on at least one of those (the start or a wrong attempt), so none can be empty.

     node tests/ngg-projects.test.js              every project
     node tests/ngg-projects.test.js change       only projects whose slug contains "change" */
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');
const { chromium } = require('playwright-core');
const { waitForServer } = require('./_serve');
const B = require('../tools/ngg-projects/build.js');

const root = path.join(__dirname, '..');
const sandboxPath = '/assets/sandbox/code-sandbox.html';
const kit = fs.readFileSync(path.join(root, 'assets/sandbox/workshop-kit.js'), 'utf8') + '\n;'
  + fs.readFileSync(path.join(root, 'assets/sandbox/project-kit.js'), 'utf8');
const only = process.argv[2] || '';

async function run(page, files, principles) {
  return page.evaluate(({ sandboxPath, files, tests, kit }) => new Promise(resolve => {
    document.body.innerHTML = '';
    const frame = document.createElement('iframe');
    frame.sandbox = 'allow-scripts allow-forms allow-modals';
    frame.src = sandboxPath;
    const done = setTimeout(() => resolve(null), 30000);
    window.onmessage = event => {
      if (event.source !== frame.contentWindow) return;
      if (event.data?.type === 'ngg-ready') frame.contentWindow.postMessage({ type: 'ngg-page', files, tests, kit, timeout: 6000 }, '*');
      if (event.data?.type === 'ngg-tests') { clearTimeout(done); resolve(event.data.results); }
    };
    document.body.append(frame);
  }), { sandboxPath, files, tests: principles.map(pr => ({ name: pr.id, js: B.checkJs(pr) })), kit });
}

async function main() {
  const projects = B.load(only);
  const server = http.createServer((request, response) => {
    response.setHeader('Content-Type', 'text/html; charset=utf-8');
    response.end(request.url === sandboxPath ? fs.readFileSync(path.join(root, sandboxPath), 'utf8') : '<!doctype html><meta charset="utf-8"><body>');
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const base = `http://127.0.0.1:${server.address().port}`;
  const problems = [];
  let missions = 0, runs = 0;
  let browser;
  try {
    await waitForServer(base);
    const exe = require('./_responsive-probe').chromiumPath(fs);
    browser = await chromium.launch(exe ? { headless: true, executablePath: exe } : { headless: true });
    const jobs = [];
    projects.forEach(p => p.missions.forEach((m, i) => jobs.push({ p, m, i })));
    let at = 0;
    const worker = async () => {
      const page = await browser.newPage();
      await page.goto(base);
      while (at < jobs.length) {
        const { p, m, i } = jobs[at++];
        const label = `${p.slug} mission ${i + 1}`;
        const failedSomewhere = new Set();
        const start = await run(page, B.startOf(p, i), m.principles); runs++;
        if (!start) problems.push(`${label}: no report on the starting files`);
        else if (start.every(r => r.pass)) problems.push(`${label}: every check already passes on the starting files`);
        else start.filter(r => !r.pass).forEach(r => failedSomewhere.add(r.name));
        for (const [k, sol] of m.solutions.entries()) {
          const res = await run(page, sol, m.principles); runs++;
          if (!res) { problems.push(`${label}: no report on right answer ${k + 1}`); continue; }
          res.filter(r => !r.pass).forEach(r => problems.push(`${label}: right answer ${k + 1} fails "${r.name}" — ${r.error}`));
        }
        for (const w of m.wrong) {
          const res = await run(page, w.files, m.principles); runs++;
          if (!res) { problems.push(`${label}: no report on wrong attempt "${w.note}"`); continue; }
          const hit = res.find(r => r.name === w.fails);
          if (!hit || hit.pass) problems.push(`${label}: wrong attempt "${w.note}" passes "${w.fails}"`);
          else if (!hit.error || hit.error.length < 15) problems.push(`${label}: wrong attempt "${w.note}" fails "${w.fails}" without saying what was seen`);
          res.filter(r => !r.pass).forEach(r => failedSomewhere.add(r.name));
          if (process.env.PROJECT_REPORT && hit && !hit.pass) console.log(`  ${label} · ${w.note}: ${hit.error}`);
        }
        m.principles.forEach(pr => { if (!failedSomewhere.has(pr.id)) problems.push(`${label}: principle "${pr.id}" never fails — on the start or any wrong attempt`); });
        missions++;
      }
      await page.close();
    };
    await Promise.all(Array.from({ length: 4 }, worker));
  } finally {
    await browser?.close();
    server.close();
  }
  if (problems.length) console.error(problems.join('\n'));
  assert(missions > 0, 'no project missions found');
  assert.equal(problems.length, 0, `${problems.length} project check problem(s)`);
  console.log(`NGG projects: ${projects.length} projects, ${missions} missions, ${runs} sandbox runs — every right answer passes, every unprincipled one fails for its reason.`);
}

main().catch(error => { console.error(error.message || error); process.exit(1); });
