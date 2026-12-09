const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { chromium } = require('playwright-core');
const { waitForServer } = require('./_serve');

const root = path.join(__dirname, '..');
const seedDir = path.join(root, 'api/_lib/seeds');
const lessons = fs.readdirSync(seedDir).filter(name => /^curriculum-.*\.json$/.test(name))
  .flatMap(name => JSON.parse(fs.readFileSync(path.join(seedDir, name), 'utf8')).lessons ?? [])
  .filter(lesson => lesson.schema === 2);
const sandboxPath = '/assets/sandbox/code-sandbox.html';

/* What the preview itself must offer a member's page, whatever lesson it runs. Both were missing until the
   Coding course reached them, and both failed the same way: a member's correct code did nothing. A sandbox
   without allow-forms drops a form submission BEFORE its submit event, so no handler ever ran; and an opaque
   origin throws on localStorage. The page must also stay put when a form is submitted without preventDefault:
   form-action 'none' blocks the navigation, which would otherwise replace the preview with a fresh sandbox page.
   That replacement is what this counts — a second `ngg-ready` — since the replaced page can no longer report.
   The press happens after load, as a member's does: a navigation started DURING load aborts the load even when
   the policy then blocks it, which is a fact about browsers, not about this page. */
async function verifySandboxPlatform(page, base) {
  await page.goto(base);
  const result = await page.evaluate(({ sandboxPath }) => new Promise(resolve => {
    const frame = document.createElement('iframe');
    frame.sandbox = 'allow-scripts allow-forms';
    frame.src = sandboxPath;
    let readies = 0;
    let report = null;
    window.addEventListener('message', event => {
      if (event.source !== frame.contentWindow) return;
      if (event.data?.type === 'ngg-ready' && ++readies === 1) {
        frame.contentWindow.postMessage({ type: 'ngg-run', css: '', js: '', html:
          '<form id="f"><input name="v" value="Ada"><button>Save</button></form>'
          + '<script>let fired = 0; document.getElementById("f").addEventListener("submit", () => { fired++; });'
          + 'localStorage.setItem("k", 42);'
          + 'addEventListener("load", () => { document.getElementById("f").requestSubmit();'
          + 'setTimeout(() => parent.postMessage({ type: "platform", fired, storage: localStorage.getItem("k") === "42" && localStorage.length === 1 && localStorage.getItem("none") === null }, "*"), 400); });'
          + '<\/script>' }, '*');
      }
      if (event.data?.type === 'platform') report = event.data;
    });
    document.body.append(frame);
    setTimeout(() => resolve({ readies, report }), 1500);
  }), { sandboxPath });
  // A navigated preview either loads a fresh sandbox page (a second ready) or never reports at all.
  assert(result.readies === 1 && result.report, 'sandbox: a submitted form navigated the preview away (form-action)');
  assert.equal(result.report.fired, 1, 'sandbox: a form submit event fires (allow-forms)');
  assert(result.report.storage, 'sandbox: localStorage works for one run');
  console.log('Sandbox platform: form submit events, a submission that goes nowhere, and one-run storage passed.');
}

/* The pocket libraries (code-sandbox.html): a page names one as a real page loads a library, and the preview puts
   the library's text there before writing the page — after what it needs, never twice. Two of these three tags ask for
   the database (mongoose needs it), so a second copy would redeclare ObjectId: a SyntaxError, which the console would
   carry. An unknown name must say so in words. tests/sandbox-pocket.test.js holds what each library does. */
async function verifyPocketTags(page, base) {
  await page.goto(base);
  const result = await page.evaluate(({ sandboxPath }) => new Promise(resolve => {
    const frame = document.createElement('iframe');
    frame.sandbox = 'allow-scripts allow-forms';
    frame.src = sandboxPath;
    const errors = [];
    let report = null;
    window.addEventListener('message', event => {
      if (event.source !== frame.contentWindow) return;
      if (event.data?.type === 'ngg-ready') {
        frame.contentWindow.postMessage({ type: 'ngg-run', css: '', js: '', html:
          '<script src="pocket:mongoose"></script>\n<script src=\'pocket:db\'></script><SCRIPT SRC="pocket:nope"></SCRIPT><script src="pocket:server"></script>'
          + '<script>let got = null; mongoose.connect("mongodb://localhost/club");'
          + 'const Member = mongoose.model("Member", new mongoose.Schema({ name: { type: String, required: true } }));'
          + 'const app = express(); app.get("/m", async (req, res) => res.json(await Member.find().lean()));'
          + 'document.addEventListener("DOMContentLoaded", () => { Member.create({ name: "Ada" }).then(() => request(app, "GET /m")).then(r => { got = r.json(); }); });'
          + 'addEventListener("load", () => parent.postMessage({ type: "pocket", got, oid: typeof ObjectId, client: typeof MongoClient }, "*"));'
          + '<\/script>' }, '*');
      }
      if (event.data?.type === 'ngg-console' && event.data.level === 'error') errors.push(event.data.text);
      if (event.data?.type === 'pocket') report = event.data;
    });
    document.body.append(frame);
    setTimeout(() => resolve({ errors, report }), 1500);
  }), { sandboxPath });
  assert(result.report, 'sandbox: a page using the pocket libraries ran to its load event');
  assert.equal(result.report.oid, 'function', 'sandbox: pocket:mongoose brings the database it needs');
  assert.deepEqual(result.report.got?.map(m => m.name), ['Ada'], 'sandbox: an async route reads what Mongoose saved');
  assert.equal(result.errors.length, 1, 'sandbox: only the unknown library is an error, so no library was loaded twice: ' + result.errors.join(' | '));
  assert.match(result.errors[0], /no pocket library called "nope"/, 'sandbox: an unknown pocket library is named in the console');
  console.log('Sandbox pocket libraries: loaded by name, dependencies first, never twice, an unknown name reported.');
}

async function run(page, base, html, tests, label) {
  await page.goto(base);
  return page.evaluate(({ sandboxPath, html, tests, label }) => new Promise((resolve, reject) => {
    const frame = document.createElement('iframe');
    frame.width = '360';
    frame.title = 'Member preview';
    frame.sandbox = 'allow-scripts allow-forms';
    frame.src = sandboxPath;
    const timeout = setTimeout(() => {
      window.removeEventListener('message', receive);
      reject(new Error(label + ': code sandbox did not return its results'));
    }, 5000);
    function receive(event) {
      if (event.source !== frame.contentWindow) return;
      if (event.data?.type === 'ngg-ready') {
        /* The tests run once the page has LOADED, as the Learn engine runs them (code-sandbox.html, `ngg-test`).
           Run inline while the document was still being written, the layout checks (a link's client rects, a card
           against its shelf) read a page that had not settled, and a different lesson failed on each busy run.
           Load is not enough either: a sandboxed frame can be throttled until it is first drawn, and until then
           innerText and getClientRects() describe an unrendered page (about one run in two hundred failed so). Two
           animation frames after load means the checks measure a page that has been painted. */
        const script = `window.addEventListener('load', () => requestAnimationFrame(() => requestAnimationFrame(() => {
          const results = [${tests.map(({ js }) => `() => (${js})`).join(',')}]
            .map(test => { try { return Boolean(test()); } catch (_) { return false; } });
          parent.postMessage({ type: 'curriculum-results', results }, '*');
        })));`;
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

async function verifyWidthBench(page) {
  const lesson = lessons.find(l => l.course === 'Coding' && l.week === 5 && l.position === 2);
  const relative = 'tech/css-box-bench.html';
  assert(lesson.body.includes('(media:' + relative + ')'), 'Width bench is reachable from the lesson');
  const gifRequests = [];
  const recordGif = request => {
    if (request.url().endsWith('.gif')) gifRequests.push(request.url());
  };
  page.on('request', recordGif);
  try {
    await page.goto(pathToFileURL(path.join(root, 'assets/learn-media', relative)).href);
    const measure = page.getByRole('button', { name: 'Measure my ticket' });
    const replay = page.getByRole('button', { name: 'Replay 0–12 px' });
    const step = page.getByRole('button', { name: 'Next padding value' });
    for (const [rule, outside, inside] of [['content-box', 208, 180], ['border-box', 180, 152]]) {
      await page.getByLabel('Sizing rule').selectOption(rule);
      await page.getByLabel('Your predicted outside width (px)').fill('200');
      await measure.press('Enter');
      assert((await page.getByRole('status').innerText()).includes('Compare your prediction'));
      assert.equal(await page.locator('#reading').innerText(), 'Outside ' + outside + ' px · content ' + inside + ' px');
      await page.getByLabel('Your predicted outside width (px)').fill(String(outside));
      await measure.press('Enter');
      assert((await page.getByRole('status').innerText()).includes('Your prediction matches'));
      assert.equal(gifRequests.filter(url => url.endsWith('/css-' + rule + '.gif')).length, 0, 'No autoplay or preload');
      await replay.press('Enter');
      const movie = page.locator('#movie');
      await movie.evaluate(img => img.decode());
      assert((await movie.getAttribute('src')).endsWith(rule + '.gif'));
      await page.getByRole('button', { name: 'Hide replay' }).press('Enter');
      assert(await movie.isHidden());
    }
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await replay.waitFor({ state: 'hidden' });
    await page.setViewportSize({ width: 320, height: 640 });
    const count = gifRequests.length;
    for (const padding of [0, 4, 8, 12]) {
      await step.press('Enter');
      assert.equal(await page.locator('#reading').innerText(), 'Outside 180 px · content ' + (176 - 2*padding) + ' px');
    }
    assert.equal(gifRequests.length, count, 'Manual steps load no animation');
    assert(await page.locator('html').evaluate(el => el.scrollWidth <= el.clientWidth));
    await page.getByLabel('Padding on each side').selectOption('8');
    assert(await step.isHidden());
    assert.equal(await page.getByRole('status', { includeHidden: true }).textContent(), '');
    console.log('Width bench: both sizing rules, feedback, opt-in GIFs and reduced-motion keyboard steps passed.');
  } finally {
    page.off('request', recordGif);
  }
}

async function verifyInkCheck(page) {
  const relative = 'tech/css-ink-check.html';
  const lesson = lessons.find(l => l.course === 'Coding' && l.week === 5 && l.position === 3);
  assert(lesson.body.includes('(media:' + relative + ')'));
  await page.goto(pathToFileURL(path.join(root, 'assets/learn-media', relative)).href);
  for (const [ink, ground, prediction, ratio, explanation] of [
    ['#777', '#fff', 'pass', '4.48', 'below 4.5'],
    ['#555555', '#ffffff', 'pass', '7.46', 'meets the target'],
    ['#fff', '#000', 'pass', '21.00', 'meets the target'],
    ['#aBc', '#AABBCC', 'fail', '1.00', 'below 4.5']
  ]) {
    await page.getByLabel('Text ink').fill(ink);
    await page.getByLabel('Background').fill(ground);
    assert.equal(await page.getByRole('status', { includeHidden: true }).textContent(), '');
    await page.getByLabel('Your prediction').selectOption(prediction);
    await page.getByRole('button').press('Enter');
    const report = await page.getByRole('status').innerText();
    assert(report.includes(ratio) && report.includes(explanation), report);
  }
  await page.getByLabel('Text ink').fill('#nope');
  assert(await page.locator('#sample').isHidden());
  assert.equal(await page.getByRole('status', { includeHidden: true }).textContent(), '');
  console.log('Ink check: threshold, reversed colours, equal colours and invalid input passed.');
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
    // The suites' Chromium resolver: Playwright's default path is not where every machine has its browser.
    const exe = require('./_responsive-probe').chromiumPath(fs);
    browser = await chromium.launch(exe ? { headless: true, executablePath: exe } : { headless: true });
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
    await verifyWidthBench(page);
    await verifyInkCheck(page);
    await verifySandboxPlatform(page, base);
    await verifyPocketTags(page, base);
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
