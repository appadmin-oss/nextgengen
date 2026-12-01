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

// Exercise the same member-facing controls with trusted browser input. DOM checks
// inside the iframe cannot simulate sequential Tab travel or keyboard focus cues.
async function openProject(page, base, week, position) {
  const lesson = lessons.find(l => l.course === 'Coding' && l.week === week && l.position === position);
  assert(lesson, `Missing Coding project ${week}.${position}`);
  await run(page, base, lesson.make.solution, [], lesson.title);
  const frame = page.frameLocator('iframe');
  const fits = await frame.locator('html').evaluate(el => el.scrollWidth <= el.clientWidth);
  assert(fits, lesson.title + ' fits across the phone without horizontal scrolling');
  return frame;
}

async function verifyWeekThreeProjects(page, base) {
  const desk = await openProject(page, base, 3, 1);
  await desk.getByText('Ticket code', { exact: true }).tap();
  await page.keyboard.type('007');
  assert.equal(await desk.getByLabel('Ticket code').inputValue(), '007');
  await desk.getByText(/Seats \(1 to 4\)/).tap();
  const seats = desk.getByRole('spinbutton');
  assert(await seats.evaluate(el => el === document.activeElement), 'Seat label focuses its number box');
  for (const [value, status] of [['', 'Try again'], ['0', 'Try again'], ['1', 'Allowed'],
    ['1.5', 'Try again'], ['4', 'Allowed'], ['5', 'Try again']]) {
    await seats.fill(value);
    await desk.getByRole('button', { name: 'Check seats' }).tap();
    assert.equal(await desk.getByRole('status').innerText(), status, 'Seat count ' + value);
  }

  const clubs = await openProject(page, base, 3, 2);
  for (const [day, other] of [['Saturday', 'Sunday'], ['Sunday', 'Saturday'], ['Saturday', 'Sunday']]) {
    await clubs.getByText(day, { exact: true }).filter({ has: clubs.getByRole('radio') }).tap();
    assert(await clubs.getByRole('radio', { name: day }).isChecked(), day + ' selected');
    assert.equal(await clubs.getByRole('radio', { name: other }).isChecked(), false, other + ' cleared');
  }
  const sunday = clubs.getByRole('row').filter({ has: clubs.getByRole('rowheader', { name: 'Sunday' }) });
  assert.deepEqual(await sunday.getByRole('cell').allInnerTexts(), ['Studio', 'Hall']);

  const card = await openProject(page, base, 3, 3);
  const link = card.getByRole('link', { name: 'Find room' });
  const summary = card.locator('summary');
  const clue = card.getByText('Bring a shaker.');
  // The outer test host contains only the sandbox, so the first Tab enters the project.
  async function expectKeyboardFocus(control) {
    assert(await control.evaluate(el => el.matches(':focus-visible') && el === document.activeElement),
      'The intended control has keyboard focus');
    // These projects use the native browser outline. Custom indicators can be
    // checked separately if the reference design later changes.
    assert(await control.evaluate(el => {
      const style = getComputedStyle(el);
      return parseFloat(style.outlineWidth) > 0 && !['none', 'hidden'].includes(style.outlineStyle);
    }), 'The native focus outline is drawn');
  }
  await page.keyboard.press('Tab');
  await expectKeyboardFocus(link);
  await page.keyboard.press('Tab');
  await expectKeyboardFocus(summary);
  assert.equal(await clue.isVisible(), false);
  await page.keyboard.press('Enter');
  assert(await clue.isVisible(), 'Enter opens the packing clue');
  await page.keyboard.press('Space');
  assert.equal(await clue.isVisible(), false, 'Space closes the packing clue');
  await page.keyboard.press('Shift+Tab');
  await expectKeyboardFocus(link);
  await page.keyboard.press('Enter');
  assert.equal(await card.locator(':target').innerText(), 'Room 4');
  console.log('Week 3 ticket desk, day picker and keyboard rehearsal journeys passed.');
}

async function verifyWeekFourProjects(page, base) {
  const desk = await openProject(page, base, 4, 1);
  for (const [shortcut, fact] of [['Opening hours', 'Saturday at 10 am'], ['Repair services', 'bag straps']]) {
    await desk.getByRole('link', { name: shortcut }).tap();
    const actual = await desk.locator(':target').innerText();
    assert(actual.includes(fact), shortcut + ' leads the visitor to ' + fact);
  }

  const board = await openProject(page, base, 4, 2);
  const outcome = await board.locator('#board').evaluate(el => {
    const note = document.createElement('div');
    note.textContent = 'Changed: beans pickup';
    note.className = 'delivery';
    el.prepend(note);
    const appearance = () => [getComputedStyle(note).color, getComputedStyle(note).fontWeight];
    const original = appearance();
    note.classList.add('updated');
    const marked = appearance();
    note.classList.remove('updated');
    return { original, marked, restored: appearance() };
  });
  assert.deepEqual(outcome.marked, ['rgb(0, 0, 128)', '700']);
  assert.notDeepEqual(outcome.original, outcome.marked);
  assert.deepEqual(outcome.restored, outcome.original);

  const books = await openProject(page, base, 4, 3);
  await books.locator('.card p').evaluate(p => {
    p.append(' If someone else is collecting, meet them beside the blue door.');
  });
  for (const width of [320, 360]) {
    await page.locator('iframe').evaluate((frame, px) => { frame.width = String(px); }, width);
    const size = await books.locator('.card').evaluate(card => {
      const text = card.querySelector('p');
      const range = document.createRange();
      range.selectNodeContents(text);
      const lines = [...range.getClientRects()];
      const bounds = card.getBoundingClientRect();
      return {
        viewport: innerWidth,
        pageWidth: document.documentElement.scrollWidth,
        wrapped: lines.length > 1,
        visible: text.scrollHeight <= text.clientHeight + 1 && lines.every(line =>
          line.left >= bounds.left - 1 && line.right <= bounds.right + 1 &&
          line.top >= bounds.top - 1 && line.bottom <= bounds.bottom + 1),
      };
    });
    assert.equal(size.viewport, width);
    assert(size.pageWidth <= width, 'Page fits at ' + width);
    assert(size.wrapped && size.visible, 'Complete collection instruction wraps at ' + width);
  }
  console.log('Week 4 visitor routes, changing notice classes and card reflow at 320/360 px passed.');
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
    const page = await browser.newPage({ viewport: { width: 360, height: 640 }, hasTouch: true });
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
    await verifyWeekThreeProjects(page, base);
    await verifyWeekFourProjects(page, base);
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
