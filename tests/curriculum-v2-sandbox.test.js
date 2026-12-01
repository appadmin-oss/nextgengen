const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');
const { chromium } = require('playwright-core');
const { waitForServer } = require('./_serve');

const root = path.join(__dirname, '..');
const seedDir = path.join(root, 'api/_lib/seeds');
const lessons = fs.readdirSync(seedDir).filter(name => /^curriculum-.*\.json$/.test(name))
  .flatMap(name => JSON.parse(fs.readFileSync(path.join(seedDir, name), 'utf8')).lessons ?? [])
  .filter(lesson => lesson.schema === 2);
const sandboxPath = '/assets/sandbox/code-sandbox.html';

async function run(page, base, html, tests, label) {
  await page.goto(base);
  return page.evaluate(({ sandboxPath, html, tests, label }) => new Promise((resolve, reject) => {
    const frame = document.createElement('iframe');
    frame.width = '360';
    frame.title = 'Member preview';
    frame.sandbox = 'allow-scripts';
    frame.src = sandboxPath;
    const timeout = setTimeout(() => {
      window.removeEventListener('message', receive);
      reject(new Error(label + ': code sandbox did not return its results'));
    }, 5000);
    function receive(event) {
      if (event.source !== frame.contentWindow) return;
      if (event.data?.type === 'ngg-ready') {
        const script = `const results = [${tests.map(({ js }) => `() => (${js})`).join(',')}]
          .map(test => { try { return Boolean(test()); } catch (_) { return false; } });
          parent.postMessage({ type: 'curriculum-results', results }, '*');`;
        frame.contentWindow.postMessage({ type: 'ngg-run', html, js: script }, '*');
      }
      if (event.data?.type === 'ngg-console' && event.data.level === 'error') {
        clearTimeout(timeout);
        window.removeEventListener('message', receive);
        reject(new Error(label + ': ' + event.data.text));
      }
      if (event.data?.type === 'curriculum-results') {
        clearTimeout(timeout);
        window.removeEventListener('message', receive);
        resolve(event.data.results);
      }
    }
    window.addEventListener('message', receive);
    document.body.append(frame);
  }), { sandboxPath, html, tests, label });
}

async function main() {
  const server = http.createServer((request, response) => {
    response.setHeader('Content-Type', 'text/html; charset=utf-8');
    response.end(request.url === sandboxPath
      ? fs.readFileSync(path.join(root, sandboxPath), 'utf8')
      : '<!doctype html><meta charset="utf-8"><body>');
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const base = `http://127.0.0.1:${server.address().port}`;
  let browser;
  try {
    await waitForServer(base);
    browser = await chromium.launch({ headless: true });
    const page = await browser.newPage({ viewport: { width: 360, height: 640 } });
    let checked = 0;
    let examplesChecked = 0;
    for (const lesson of lessons) {
      const tasks = lesson.steps.filter(step => ['fix', 'modify'].includes(step.type));
      if (lesson.make.kind === 'sandbox') tasks.push({ ...lesson.make, type: 'make', code: lesson.make.starter });
      for (const task of tasks) {
        const label = `${lesson.course} ${lesson.week}.${lesson.position} ${task.type}`;
        const before = await run(page, base, task.code, task.tests, label + " starter");
        assert(before.includes(false), `${label}: starter passes all checks`);
        const after = await run(page, base, task.solution, task.tests, label + " solution");
        assert.equal(after.length, task.tests.length, `${label}: result count`);
        for (const [index, passed] of after.entries()) {
          assert(passed, `${label}: solution fails ${task.tests[index].name}`);
        }
        for (const example of task.examples ?? []) {
          const results = await run(page, base, example.html, task.tests, label + ' ' + example.name);
          const failed = task.tests.filter((_, index) => !results[index]).map(test => test.name);
          assert.deepEqual(failed, example.expectedFailures, label + ': ' + example.name);
          examplesChecked++;
        }
        checked++;
      }
    }
    assert(checked > 0, 'No curriculum sandbox tasks found');
    console.log(`At 360 px: ${checked} starters failed at least one check, ${checked} solutions passed every check. ${examplesChecked} additional examples matched their expected results.`);
  } finally {
    await browser?.close();
    server.close();
  }
}

main().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
