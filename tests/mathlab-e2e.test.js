#!/usr/bin/env node
/* ============================================================================
   Maths Lab, end to end, on the PRODUCTION build against the real backend.

   Owner, 5 Nov 2026: "the site is not working". The fixture-based shots
   (tests/mathlab-shot.js) render components with stubbed data, and they had
   all passed while the real Lab drew its question player OUTSIDE the .mlb
   wrapper — so no token resolved and the options, Check and Leave had no
   borders or colour. This walks what a child does — the placement gate, the
   map, every step of a lesson, practice, the result — on dist/ with a real
   SQLite database and a real session, at desktop and phone widths, and fails
   on any page error, any failed API call, a player drawn without the Lab's
   styling, or a lesson that can be skipped.

   Writes dist/api/config.php for the run and removes it after; refuses to
   run if one exists.   Run:  node build.js && node tests/mathlab-e2e.test.js
   Out: tests/screens/mathlab-e2e/
   ========================================================================== */
'use strict';
const { execFileSync, spawn } = require('child_process');
const fs = require('fs'), path = require('path'), os = require('os');
const { waitForServer } = require('./_serve');

const ROOT = path.resolve(__dirname, '..'), WEB = path.join(ROOT, 'dist');
const PORT = process.env.MLE2E_PORT || '8331', BASE = 'http://127.0.0.1:' + PORT;
const CFG = path.join(WEB, 'api', 'config.php');
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'ngg-mle2e-'));
const DB = path.join(TMP, 'ngg.db');
const OUT = path.join(ROOT, 'tests', 'screens', 'mathlab-e2e');

let seq = 0, server, browser, pass = 0, fail = 0;
function chk(label, ok, extra) { if (ok) { pass++; console.log('  ✓ ' + label); } else { fail++; console.log('  ✗ FAIL: ' + label + (extra ? ' — ' + extra : '')); } }
function php(snippet) {
  const code = `<?php $GLOBALS['CONFIG']=require ${JSON.stringify(CFG)}; require ${JSON.stringify(WEB + '/api/_lib/bootstrap.php')}; db_conn();\n` + snippet;
  const f = path.join(TMP, `s${++seq}.php`); fs.writeFileSync(f, code);
  return execFileSync('php', [f], { cwd: WEB }).toString().trim();
}
function loadChromium() {
  for (const m of [process.env.PLAYWRIGHT_MODULE, 'playwright-core', 'playwright'].filter(Boolean)) { try { return require(m).chromium; } catch (_) {} }
  return null;
}
function cleanup() {
  try { if (server) process.kill(-server.pid); } catch (_) {}
  try { fs.unlinkSync(CFG); } catch (_) {}
  try { fs.rmSync(TMP, { recursive: true, force: true }); } catch (_) {}
}

async function journey(who, W, H, tag) {
  const tok = php(`echo session_issue(db_row("SELECT * FROM members WHERE memberId = '${who}'"), false);`);
  const ctx = await browser.newContext({ viewport: { width: W, height: H } });
  await ctx.addCookies([{ name: 'ngg_sess', value: tok, domain: '127.0.0.1', path: '/', httpOnly: true },
                        { name: 'ngg_csrf', value: 'e2e-csrf-token-0123456789', domain: '127.0.0.1', path: '/' }]);
  const p = await ctx.newPage(), log = [];
  p.on('pageerror', e => log.push('page error: ' + e.message));
  p.on('response', r => { if (r.url().includes('/api/') && r.status() >= 400) log.push('HTTP ' + r.status() + ' ' + r.url().replace(BASE, '')); });
  const shot = n => p.screenshot({ path: path.join(OUT, tag + '-' + n + '.png') });
  const text = () => p.evaluate(() => document.body.innerText);

  await p.goto(BASE + '/study/lab', { waitUntil: 'domcontentloaded' });
  const homeOk = await p.waitForSelector('.mlb-hero', { timeout: 60000 }).then(() => true, () => false);
  chk(tag + ': the Lab home opens for a member', homeOk);
  await shot('home');

  // The placement gate: skill questions only, never a "why is line N true?" proof question.
  await p.click('.mlb-go');
  await p.waitForSelector('.mlb-q', { timeout: 30000 }).catch(() => {});
  const stems = [], counters = [];
  for (let k = 0; k < 16; k++) {
    if (!(await p.locator('.mlb-q').count())) break;
    stems.push(await p.locator('.mlb-stem').first().innerText());
    counters.push(((await p.locator('.mlb-qn').first().innerText()).match(/at most \d+/) || [''])[0]);
    if (k === 0) {
      const st = await p.evaluate(() => { const o = document.querySelector('.mlb-opt, .mlb-in'), b = document.querySelector('.mlb-q .mlb-go');
        const cs = o && getComputedStyle(o), cb = b && getComputedStyle(b);
        return { border: cs ? parseFloat(cs.borderTopWidth) : 0, btnBg: cb ? cb.backgroundColor : '', inMlb: !!(o && o.closest('.mlb')) }; });
      chk(tag + ': the question player is drawn with the Lab\'s styling (inside .mlb, bordered answers, a filled button)',
        st.inMlb && st.border > 0 && st.btnBg && st.btnBg !== 'rgba(0, 0, 0, 0)', JSON.stringify(st));
      await shot('gate');
    }
    if (await p.locator('.mlb-opt').count()) {
      if (k === 0) { await p.locator('.mlb-stem').first().click(); await p.keyboard.press('2');
        chk(tag + ': a number key picks an answer (2 → the second option)', await p.locator('.mlb-opt').nth(1).getAttribute('aria-checked') === 'true'); }
      await p.locator('.mlb-opt').first().click();
    } else { const ins = p.locator('.mlb-in:not([disabled])'); const n = await ins.count(); for (let j = 0; j < n; j++) await ins.nth(j).fill('1'); }
    const b = p.locator('.mlb-q .mlb-actions .mlb-go'); if (await b.count() && await b.isEnabled()) await b.click(); else break;
    await p.waitForTimeout(400);
  }
  chk(tag + ': the placement gate asks skill questions, not proof questions (' + stems.length + ')', stems.length > 0 && !stems.some(s => /Why it works|Why is line/.test(s)), stems.filter(s => /Why/.test(s))[0]);
  chk(tag + ': placement is one test of at most 15 questions whose ceiling never changes (' + stems.length + ' asked)', stems.length >= 1 && stems.length <= 15 && new Set(counters).size === 1 && /at most 15/.test(counters[0] || ''), counters.join(' | '));
  chk(tag + ': placement ends on a result with the score once', await p.locator('.mlb-res-ring').count() === 1);

  // The map: one stage open, the next lesson marked.
  await p.goto(BASE + '/study/lab/map', { waitUntil: 'domcontentloaded' });
  const mapOk = await p.waitForSelector('.mlb-path', { timeout: 60000 }).then(() => true, () => false);
  await p.waitForTimeout(400);
  const mp = { paths: await p.locator('.mlb-path').count(), now: await p.locator('.mlb-path .mlb-node.is-now').count() };
  chk(tag + ': the map opens with exactly one stage\'s path and one current lesson', mapOk && mp.paths === 1 && mp.now === 1, JSON.stringify(mp));
  await shot('map');

  // The map's sections: opening another stage closes yours; closing it brings yours back, in view.
  const other = p.locator('.mlb-unit:not(.is-open) .mlb-unit-tog').nth(1);
  if (await other.count()) {
    await other.click(); await p.waitForTimeout(500);
    const mid = { paths: await p.locator('.mlb-path').count(), back: await p.locator('.mlb-backstage').count(), focusOpen: await p.locator('.mlb-unit.is-focus.is-open').count() };
    await p.locator('.mlb-unit.is-open .mlb-unit-tog').click(); await p.waitForTimeout(600);
    const after = { paths: await p.locator('.mlb-path').count(), focusOpen: await p.locator('.mlb-unit.is-focus.is-open').count(),
      inView: await p.evaluate(() => { const r = document.querySelector('.mlb-unit.is-focus').getBoundingClientRect(); return r.top > -5 && r.top < window.innerHeight; }) };
    chk(tag + ': opening another stage shows it alone with a way back; closing it brings your own stage back, in view',
      mid.paths === 1 && mid.back === 1 && mid.focusOpen === 0 && after.paths === 1 && after.focusOpen === 1 && after.inView, JSON.stringify({ mid, after }));
  }

  // Courses: a course you cannot take yet is locked and says why; enrolling shows that it worked.
  await p.goto(BASE + '/study/lab/courses', { waitUntil: 'domcontentloaded' });
  await p.waitForSelector('.mlb-course', { timeout: 60000 });
  const locked = p.locator('.mlb-course.is-locked');
  chk(tag + ': a course beyond the learner is locked, with the reason and no Enrol button',
    await locked.count() >= 1 && /Opens at Stage \d+/.test(await locked.first().innerText()) && !(await locked.first().locator('.mlb-go').count()));
  const open1 = p.locator('.mlb-course:not(.is-locked):not(.is-enrolled) .mlb-go').first();
  if (await open1.count()) {
    await open1.click();
    const done = await p.waitForSelector('.mlb-course.is-enrolled', { timeout: 15000 }).then(() => true, () => false);
    chk(tag + ': enrolling shows it worked — the course says Enrolled and Continue names the next topic',
      done && /Enrolled/i.test(await p.locator('.mlb-course.is-enrolled').first().innerText()) && /Continue/.test(await p.locator('.mlb-course.is-enrolled .mlb-go').first().innerText()));
  }
  {
    const first = await p.locator('.mlb-course').first().innerText();
    chk(tag + ': every course shows what it holds: its stages in order, by name, with progress',
      await p.locator('.mlb-course').first().locator('.mlb-cpath li').count() >= 1 && /Stage \d+ · /.test(first) && /of \d+ topics/.test(first));
    if (await p.locator('.mlb-course.is-enrolled').count())
      chk(tag + ': an enrolled course says how close the next certificate is', /to go for your Stage \d+ certificate|boss for your certificate/.test(await p.locator('.mlb-course.is-enrolled').first().innerText()));
  }
  await shot('courses');

  // The Daily Olympiad Problem: Home invites it; the page gives a free hint, three tries, then the worked solution.
  await p.goto(BASE + '/study/lab', { waitUntil: 'domcontentloaded' });
  const dcard = await p.waitForSelector('.mlb-dailycard', { timeout: 60000 }).then(() => true, () => false);
  chk(tag + ': Home shows the Daily Olympiad Problem card', dcard);
  await p.locator('.mlb-dailycard button').click();
  await p.waitForSelector('.mlb-daily .mlb-stem', { timeout: 30000 });
  if (!(await p.locator('.mlb-daily .mlb-fb.is-ok, .mlb-daily details').count())) {
    await p.locator('.mlb-daily .mlb-link').click();
    chk(tag + ': the daily problem’s hint opens for free', await p.locator('.mlb-daily .mlb-hint').count() === 1);
    for (let k = 0; k < 3; k++) {
      if (!(await p.locator('.mlb-daily .mlb-go').count())) break;
      if (await p.locator('.mlb-daily .mlb-opt:not([disabled])').count()) await p.locator('.mlb-daily .mlb-opt:not([disabled])').first().click();
      else { const ins = p.locator('.mlb-daily .mlb-in:not([disabled])'); const n = await ins.count(); for (let j = 0; j < n; j++) await ins.nth(j).fill('987654'); }
      const go = p.locator('.mlb-daily .mlb-go'); if (!(await go.isEnabled())) break;
      await go.click(); await p.waitForTimeout(700);
    }
  }
  const dt = await p.locator('.mlb-daily').innerText();
  chk(tag + ': the daily problem ends with its answer and a worked solution, and says a new one comes tomorrow',
    await p.locator('.mlb-daily details .mlb-steps li').count() >= 1 && /Answer:/.test(dt) && /tomorrow/.test(dt), dt.slice(0, 200));
  await shot('daily');

  // The path, Duolingo's way: the sticky header names the stage and opens its Guidebook (key ideas + worked examples).
  await p.goto(BASE + '/study/lab/map', { waitUntil: 'domcontentloaded' });
  await p.waitForSelector('.mlb-unit.is-open .mlb-guidebtn', { timeout: 60000 });
  const ph = await p.locator('.mlb-unit.is-open .mlb-unit-h').innerText();
  const gl = await p.locator('.mlb-unit.is-open .mlb-guidebtn').getAttribute('aria-label');
  const sticky = await p.locator('.mlb-unit.is-open .mlb-unit-h').evaluate(e => getComputedStyle(e).position);
  chk(tag + ': the open stage’s banner names the stage, sticks to the top, and carries a Guidebook button', /Stage \d+/.test(ph) && /Guidebook for Stage \d+/.test(gl || '') && sticky === 'sticky', ph + ' | ' + gl + ' | ' + sticky);
  chk(tag + ': the open stage shows its chest and its mini review on the path', await p.locator('.mlb-path .mlb-chest').count() === 1 && await p.locator('.mlb-path .is-mini .mlb-node').count() === 1);
  await p.locator('.mlb-unit.is-open .mlb-guidebtn').click();
  await p.waitForSelector('.mlb-guide-item', { timeout: 30000 });
  await p.locator('.mlb-guide-ex summary').first().click();
  chk(tag + ': the Guidebook lists the stage’s ten topics, each with a worked example that opens',
    await p.locator('.mlb-guide-item').count() === 10 && await p.locator('.mlb-guide-ex[open] .mlb-steps li').count() >= 1 && /\/study\/lab\/guide\/\d+$/.test(p.url()));
  await shot('guide');
  await p.locator('.mlb-guidehead .mlb-back').click();
  chk(tag + ': closing the Guidebook returns to the map', await p.waitForSelector('.mlb-unit.is-open .mlb-guidebtn', { timeout: 30000 }).then(() => true, () => false));

  // Exam practice: a JAMB-style paper runs on a clock, letters its options A–E, lets a question be left, and reports by area.
  await p.goto(BASE + '/study/lab/exams', { waitUntil: 'domcontentloaded' });
  await p.waitForSelector('.mlb-paper', { timeout: 60000 });
  chk(tag + ': the Exams page offers a JAMB-style and an SAT-style paper, the Standard exam\'s objective and theory papers, and the promotion exams', await p.locator('.mlb-paper').count() === 4
    && /Paper 1/.test(await p.locator('.mlb-main').innerText()) && /Paper 2/.test(await p.locator('.mlb-main').innerText())
    && await p.locator('.mlb-promo-list li').count() === 5 && /Promotion exams/i.test(await p.locator('.mlb-promos').innerText()));
  await p.locator('.mlb-promos').scrollIntoViewIfNeeded().catch(() => {}); await shot('exams');
  await p.locator('.mlb-paper.is-jamb .mlb-go').click();
  await p.waitForSelector('.mlb-clock', { timeout: 30000 });
  const clk = await p.locator('.mlb-clock').innerText();
  chk(tag + ': the paper shows its clock (40 minutes) and letters its options A–E',
    /^\s*(39|40):\d\d/.test(clk) && (await p.locator('.mlb-opt-l').allInnerTexts()).join('') === 'ABCDE'.slice(0, await p.locator('.mlb-opt').count()), clk);
  /* The exam hall: a navigator of every question, answers changed until hand-in, a flag, and a hand-in that names what is left. */
  const hallStatus = async () => (await p.locator('.mlb-hall-nav [role="status"]').innerText()).trim();
  const settle = async re => { for (let k = 0; k < 40 && !re.test(await hallStatus()); k++) await p.waitForTimeout(150); return hallStatus(); };
  chk(tag + ': the paper has a navigator of all 40 questions', await p.locator('.mlb-hall-q').count() === 40);
  await p.locator('.mlb-opt').nth(0).click();
  chk(tag + ': choosing an answer saves it at once (1 of 40 answered), nothing said about right or wrong', /^1 of 40 answered/.test(await settle(/^1 of 40/)) && await p.locator('.mlb-fb').count() === 0);
  await p.locator('.mlb-hall-acts .mlb-go:has-text("Next")').click();
  await p.locator('.mlb-opt').nth(1).click(); await settle(/^2 of 40/);
  await p.locator('.mlb-opt').nth(1).click();
  chk(tag + ': pressing the chosen answer again rubs it out (back to 1 of 40)', /^1 of 40 answered/.test(await settle(/^1 of 40/)));
  await p.locator('.mlb-hall-acts .mlb-chipb').click();
  chk(tag + ': a question can be flagged to come back to, and the navigator says so',
    await p.locator('.mlb-hall-acts .mlb-chipb').getAttribute('aria-pressed') === 'true' && /flagged/.test(await p.locator('.mlb-hall-q').nth(1).getAttribute('aria-label')) && /1 flagged/.test(await hallStatus()));
  await p.locator('.mlb-hall-q').nth(0).click();
  chk(tag + ': going back keeps the answer given', await p.locator('.mlb-opt').nth(0).getAttribute('aria-checked') === 'true');
  await p.locator('.mlb-opt').nth(2).click(); await p.waitForTimeout(400);
  chk(tag + ': …and the answer can be changed (still 1 answered)', await p.locator('.mlb-opt').nth(2).getAttribute('aria-checked') === 'true' && /^1 of 40 answered/.test(await settle(/^1 of 40/)));
  await p.locator('.mlb-handin').click();
  await p.waitForSelector('.mlb-hall-confirm', { timeout: 10000 });
  const conf = await p.locator('.mlb-hall-confirm').innerText();
  chk(tag + ': handing in asks first, naming the unanswered and the flagged', /39 unanswered/.test(conf) && /1 flagged/.test(conf), conf.slice(0, 160));
  await p.locator('.mlb-hall-confirm .mlb-go').click();
  await p.waitForSelector('.mlb-exrep', { timeout: 30000 });
  const rep = await p.locator('.mlb-exrep').innerText();
  chk(tag + ': handing in shows the score out of 100, how many were answered, and the score by area', /out of 100/.test(rep) && /1 of 40 answered/.test(rep) && await p.locator('.mlb-exareas li').count() >= 3, rep.slice(0, 160));
  await shot('exam');

  // A lesson: no skip, every step worked, then practice.
  /* Placement may (rightly) infer counting is known from what came after it; the lesson walk needs a
     topic this learner has NOT been given, so it is put back to untouched first. */
  php(`db_exec("UPDATE mlab_state SET state = 'none', studiedAt = '', attempts = 0 WHERE memberId = '${who}' AND comp = 'MC-001'");`);
  await p.goto(BASE + '/study/lab/learn/MC-001', { waitUntil: 'domcontentloaded' });
  await p.waitForSelector('.mlb-lesson-foot', { timeout: 60000 });
  /* The argument is there to read, not a gate (owner, 13 Nov 2026): Continue is open on "Why it works".
     The lesson still cannot be skipped — the worked example is a step that has to be worked. */
  if (await p.locator('.mlb-why').count()) {
    await p.waitForTimeout(300);
    chk(tag + ': "Why it works" can be read or passed — it no longer holds the lesson shut', await p.locator('.mlb-lesson-foot .mlb-go').isEnabled());
    await p.locator('.mlb-lesson-foot .mlb-go').click(); await p.waitForTimeout(300);
  }
  chk(tag + ': a lesson cannot be skipped (Continue shut on a step that must be worked, no skip link)',
    await p.locator('.mlb-lesson-foot .mlb-go').isDisabled() && !/skip/i.test(await p.locator('.mlb-learn').innerText()));
  await shot('lesson');
  for (let k = 0; k < 10; k++) {
    if (await p.locator('.mlb-status').count()) break;
    // Remember it (tools/lab-remember): step through the pictures to the cover-and-recall screen.
    for (let g = 0; g < 6 && await p.locator('.mlb-rem .mlb-go:not(.is-done)').count(); g++) { await p.locator('.mlb-rem .mlb-go:not(.is-done)').click(); await p.waitForTimeout(150); }
    if (await p.locator('.mlb-ex .mlb-sl-in').count()) { await p.locator('.mlb-ex .mlb-sl-in').first().focus(); await p.keyboard.press('ArrowRight'); }
    while (await p.locator('.mlb-why .mlb-actions .stt-btn').count()) await p.locator('.mlb-why .mlb-actions .stt-btn').click();
    while (await p.locator('.mlb-lesson-body .stt-btn:has-text("Show the next line")').count()) await p.locator('.mlb-lesson-body .stt-btn:has-text("Show the next line")').click();
    await p.waitForTimeout(250);
    const c = p.locator('.mlb-lesson-foot .mlb-go'); if (await c.count() && await c.isEnabled()) await c.click();
    await p.waitForTimeout(300);
  }
  const practise = p.locator('.mlb-status .mlb-go');
  await p.waitForFunction(() => { const b = document.querySelector('.mlb-status .mlb-go'); return b && !b.disabled; }, null, { timeout: 15000 }).catch(() => {});
  chk(tag + ': studying every step reaches Practise, and the server lets practice start', await practise.isEnabled());
  await practise.click();
  const playing = await p.waitForSelector('.mlb-q', { timeout: 15000 }).then(() => true, () => false);
  chk(tag + ': practice starts', playing);
  /* Answer whatever kind each question is (random forms): choice, typed, a pair of boxes, or an
     order exercise (already holds a value). Only an enabled box is typed into. */
  const answer = async () => {
    if (await p.locator('.mlb-opt:not([disabled])').count()) return p.locator('.mlb-opt:not([disabled])').nth(1).click();
    const ins = p.locator('.mlb-in:not([disabled])'); const n = await ins.count();
    for (let j = 0; j < n; j++) await ins.nth(j).fill('7');
  };
  for (let k = 0; k < 12; k++) {
    if (!(await p.locator('.mlb-q').count())) break;
    await answer();
    const b = p.locator('.mlb-q .mlb-actions .mlb-go').first(); if (await b.count() && await b.isEnabled()) await b.click(); else break;
    await p.waitForTimeout(500);
    if (k === 0) {
      await shot('feedback');
      const fbt = (await p.locator('.mlb-fb .mlb-fb-h').innerText().catch(() => '')).trim();
      chk(tag + ': each answer gets words that name it (praise or a lift), never a bare verdict', fbt.length > 8 && !/^(Right!|Not quite\.)$/.test(fbt), fbt);
    }
    const nx = p.locator('.mlb-q .mlb-actions .mlb-go:has-text("Next question"), .mlb-q .mlb-actions .mlb-go:has-text("See how you did")').first();
    if (await nx.count()) { await nx.click(); await p.waitForTimeout(400); }
  }
  const res = await text();
  chk(tag + ': practice ends on a result: the score once, what to do next, the mistakes first',
    await p.locator('.mlb-res-ring').count() === 1 && /right/.test(res) && /(Learn from these|Every answer was right)/.test(res));
  chk(tag + ': the result celebrates like Duolingo: a headline, and tiles for XP and accuracy with a word', /(Perfect!|complete!|passed!|Good effort!|Keep going!)/.test(res)
    && await p.locator('.mlb-tiles li').count() >= 2 && /Total XP/.test(res) && /(Flawless|Amazing|Great|Getting there|Building up)/.test(res));
  await shot('result');
  // Leaving the result goes back to the topic — on its Practise step, not step 1 again.
  await p.locator('.mlb-result .mlb-actions button').filter({ hasText: /Back to the topic|Continue/ }).first().click();
  const back = await p.waitForSelector('.mlb-status', { timeout: 20000 }).then(() => true, () => false);
  chk(tag + ': after practice, the topic reopens on its Practise step (it has been studied)', back && await p.locator('.mlb-stepbar li.is-on').innerText().then(t => /Practise/.test(t), () => false));
  chk(tag + ': no page error and no failed API call on the whole journey', log.length === 0, log.slice(0, 3).join(' | '));
  await ctx.close();
}

/* The Physics Lab (owner, 6 Nov 2026): the same engine at /study/physics. The tab is there, the map
   is the Physics map (its own bands, no Maths topic), it offers no exam papers, a lesson's explorer
   asks for a prediction before it opens and says whether it held, and a session started here is a
   Physics session the server marks as Physics. Nothing about it touches the member's Maths. */
async function physics(who, W, H, tag) {
  const tok = php(`echo session_issue(db_row("SELECT * FROM members WHERE memberId = '${who}'"), false);`);
  const ctx = await browser.newContext({ viewport: { width: W, height: H } });
  await ctx.addCookies([{ name: 'ngg_sess', value: tok, domain: '127.0.0.1', path: '/', httpOnly: true },
                        { name: 'ngg_csrf', value: 'e2e-csrf-token-0123456789', domain: '127.0.0.1', path: '/' }]);
  const p = await ctx.newPage(), log = [];
  p.on('pageerror', e => log.push('page error: ' + e.message));
  p.on('response', r => { if (r.url().includes('/api/') && r.status() >= 400) log.push('HTTP ' + r.status() + ' ' + r.url().replace(BASE, '')); });
  const shot = n => p.screenshot({ path: path.join(OUT, tag + '-physics-' + n + '.png') });
  await p.goto(BASE + '/study/physics', { waitUntil: 'domcontentloaded' });
  const ok = await p.waitForSelector('.mlb.is-physics .mlb-hero', { timeout: 60000 }).then(() => true, () => false);
  chk(tag + ': /study/physics opens the Physics Lab under the Labs tab, titled as itself, with its own Exams tab',
    ok && (await p.locator('.stt-tab.is-on').innerText()).trim() === 'Labs' && /Physics Lab/.test(await p.locator('.stt-h2').innerText()) && await p.locator('.mlb-navb:has-text("Exams")').count() === 1);
  chk(tag + ': Physics Home offers its own placement first ("Find your level")', /Find your level/.test(await p.locator('.mlb-main').innerText()));
  await shot('home');
  await p.goto(BASE + '/study/physics/map', { waitUntil: 'domcontentloaded' });
  await p.waitForSelector('.mlb-unit.is-open', { timeout: 60000 });
  const mapText = await p.locator('.mlb-main').innerText();
  chk(tag + ': the Physics map draws the Physics road: its bands, its nine stages, no Maths stage', /Electricity and the atom/.test(mapText) && /Heat, Waves and Light/.test(mapText) && !/Number Consciousness/.test(mapText)
    && await p.locator('.mlb-unit').count() === 9);
  await shot('map');
  await p.goto(BASE + '/study/physics/exams', { waitUntil: 'domcontentloaded' });
  await p.waitForSelector('.mlb-paper', { timeout: 60000 }).catch(() => {});
  { const t = await p.locator('.mlb-main').innerText();
    chk(tag + ': the Physics Exams page offers the Physics paper and the Standard exam, no other Lab\u2019s', await p.locator('.mlb-paper').count() === 2 && /Timed Physics paper/.test(t) && /Standard exam/.test(t) && !/JAMB|SAT|English paper/.test(t)); }
  await p.goto(BASE + '/study/physics/learn/PH-001', { waitUntil: 'domcontentloaded' });
  await p.waitForSelector('.mlb-lesson-foot', { timeout: 60000 });
  let remSeen = false, remImg = false, remCover = false;
  for (let k = 0; k < 12; k++) {
    if (await p.locator('.mlb-status').count()) break;
    if (await p.locator('.phy-predict-o:not([disabled])').count()) await p.locator('.phy-predict-o:not([disabled])').first().click();
    if (await p.locator('.mlb-ex .mlb-sl-in').count()) { await p.locator('.mlb-ex .mlb-sl-in').first().focus(); await p.keyboard.press('ArrowRight'); }
    else if (await p.locator('.mlb-ex .phy-seg-b:not(.is-on)').count()) await p.locator('.mlb-ex .phy-seg-b:not(.is-on)').first().click();
    while (await p.locator('.mlb-lesson-body .stt-btn:has-text("Show the next line")').count()) await p.locator('.mlb-lesson-body .stt-btn:has-text("Show the next line")').click();
    /* Remember it (tools/lab-remember/physics.py): step through the pictures, cover them, say it. */
    if (await p.locator('.mlb-rem').count()) {
      remSeen = true;
      await p.waitForFunction(() => { const i = document.querySelector('.mlb-rem-img'); return i && i.complete && i.naturalWidth > 0; }, null, { timeout: 15000 }).catch(() => {});
      remImg = remImg || await p.evaluate(() => { const i = document.querySelector('.mlb-rem-img'); return !!(i && i.naturalWidth > 0 && i.alt); });
      for (let g = 0; g < 6 && await p.locator('.mlb-rem .mlb-go:not(.is-done)').count(); g++) {
        await p.locator('.mlb-rem .mlb-go:not(.is-done)').click();
        if (await p.locator('.mlb-rem-cover').count()) remCover = true;
      }
    }
    await p.waitForTimeout(250);
    const c = p.locator('.mlb-lesson-foot .mlb-go'); if (await c.count() && await c.isEnabled()) await c.click();
    await p.waitForTimeout(300);
  }
  await p.waitForFunction(() => { const b = document.querySelector('.mlb-status .mlb-go'); return b && !b.disabled; }, null, { timeout: 15000 }).catch(() => {});
  const practise = p.locator('.mlb-status .mlb-go');
  chk(tag + ': a Physics lesson is studied step by step and opens practice', await practise.count() > 0 && await practise.isEnabled());
  chk(tag + ': a Physics lesson has a Remember-it picture sequence, its pictures load with alt text, and it ends by covering them to recall',
    remSeen && remImg && remCover);
  if (await practise.count()) await practise.click();
  const playing = await p.waitForSelector('.mlb-q', { timeout: 15000 }).then(() => true, () => false);
  chk(tag + ': Physics practice starts', playing);
  await shot('practice');
  const sess = JSON.parse(php(`echo json_encode(db_row("SELECT lab, items FROM mlab_sessions WHERE memberId = '${who}' ORDER BY startedAt DESC LIMIT 1"));`) || '{}');
  chk(tag + ': the session is recorded as a Physics session of Physics topics', sess.lab === 'physics' && /PH-001/.test(sess.items || ''), sess.lab);
  chk(tag + ': nothing in the Physics journey errors', log.length === 0, log.slice(0, 3).join(' | '));
  await ctx.close();
}
/* The English Lab (owner, 6 Nov 2026): the third Lab, at /study/english, on the same engine. Home and
   the map are English (eight stages, no Maths or Physics stage), it offers its own timed paper, a lesson
   opens practice, and a practice question is ANSWERED in the browser — a typed word through the new
   `text` kind (a text keyboard, no autocorrect) or a choice — and the server marks it right. */
async function english(who, W, H, tag) {
  const tok = php(`echo session_issue(db_row("SELECT * FROM members WHERE memberId = '${who}'"), false);`);
  const ctx = await browser.newContext({ viewport: { width: W, height: H } });
  await ctx.addCookies([{ name: 'ngg_sess', value: tok, domain: '127.0.0.1', path: '/', httpOnly: true },
                        { name: 'ngg_csrf', value: 'e2e-csrf-token-0123456789', domain: '127.0.0.1', path: '/' }]);
  const p = await ctx.newPage(), log = [];
  p.on('pageerror', e => log.push('page error: ' + e.message));
  p.on('response', r => { if (r.url().includes('/api/') && r.status() >= 400) log.push('HTTP ' + r.status() + ' ' + r.url().replace(BASE, '')); });
  const shot = n => p.screenshot({ path: path.join(OUT, tag + '-english-' + n + '.png') });
  await p.goto(BASE + '/study/english', { waitUntil: 'domcontentloaded' });
  const ok = await p.waitForSelector('.mlb.is-english .mlb-hero', { timeout: 60000 }).then(() => true, () => false);
  chk(tag + ': /study/english opens the English Lab under the Labs tab, titled as itself, with its own Exams tab',
    ok && (await p.locator('.stt-tab.is-on').innerText()).trim() === 'Labs' && /English Lab/.test(await p.locator('.stt-h2').innerText()) && await p.locator('.mlb-navb:has-text("Exams")').count() === 1);
  chk(tag + ': English Home offers its own placement first ("Find your level")', /Find your level/.test(await p.locator('.mlb-main').innerText()));
  await shot('home');
  await p.goto(BASE + '/study/english/map', { waitUntil: 'domcontentloaded' });
  await p.waitForSelector('.mlb-unit.is-open', { timeout: 60000 });
  const mapText = await p.locator('.mlb-main').innerText();
  chk(tag + ': the English map draws the English road: eight stages, its own bands, no other Lab’s stage',
    /The Sounds of English/.test(mapText) && /Writing Well/.test(mapText) && !/Measurement and Matter|Number Consciousness/.test(mapText) && /The Senior Paper/.test(mapText) && await p.locator('.mlb-unit').count() === 8);
  await shot('map');
  await p.goto(BASE + '/study/english/exams', { waitUntil: 'domcontentloaded' });
  await p.waitForSelector('.mlb-paper', { timeout: 60000 }).catch(() => {});
  { const t = await p.locator('.mlb-main').innerText();
    chk(tag + ': the English Exams page offers the English paper and the Standard exam, no other Lab\u2019s', await p.locator('.mlb-paper').count() === 2 && /Timed English paper/.test(t) && /Standard exam/.test(t) && !/JAMB|SAT|Physics paper/.test(t)); }
  await p.goto(BASE + '/study/english/learn/EN-001', { waitUntil: 'domcontentloaded' });
  await p.waitForSelector('.mlb-lesson-foot', { timeout: 60000 });
  let remSeen = false, remImg = false, remCover = false;
  chk(tag + ': the first English topic teaches a rule before practice', await p.locator('.mlb-why-judge').count() === 1 && await p.locator('.mlb-lesson-foot .mlb-go').isDisabled());
  for (let k = 0; k < 12; k++) {
    if (await p.locator('.mlb-status').count()) break;
    for (let g = 0; g < 20 && await p.locator('.mlb-why .mlb-actions .stt-btn').count(); g++) await p.locator('.mlb-why .mlb-actions .stt-btn').first().click();
    while (await p.locator('.mlb-lesson-body .stt-btn:has-text("Show the next line")').count()) await p.locator('.mlb-lesson-body .stt-btn:has-text("Show the next line")').click();
    /* Remember it: a picture sequence the learner steps through, then covers and recalls (tools/lab-remember). */
    if (await p.locator('.mlb-rem').count()) {
      remSeen = true;
      await p.waitForFunction(() => { const i = document.querySelector('.mlb-rem-img'); return i && i.complete && i.naturalWidth > 0; }, null, { timeout: 15000 }).catch(() => {});
      remImg = remImg || await p.evaluate(() => { const i = document.querySelector('.mlb-rem-img'); return !!(i && i.naturalWidth > 0 && i.alt); });
      for (let g = 0; g < 6 && await p.locator('.mlb-rem .mlb-go:not(.is-done)').count(); g++) {
        await p.locator('.mlb-rem .mlb-go:not(.is-done)').click();
        if (await p.locator('.mlb-rem-cover').count()) remCover = true;
      }
    }
    await p.waitForTimeout(250);
    const c = p.locator('.mlb-lesson-foot .mlb-go'); if (await c.count() && await c.isEnabled()) await c.click();
    await p.waitForTimeout(300);
  }
  await p.waitForFunction(() => { const b = document.querySelector('.mlb-status .mlb-go'); return b && !b.disabled; }, null, { timeout: 15000 }).catch(() => {});
  const practise = p.locator('.mlb-status .mlb-go');
  chk(tag + ': an English lesson is studied step by step and opens practice', await practise.count() > 0 && await practise.isEnabled());
  chk(tag + ': an English lesson has a Remember-it picture sequence, its pictures load with alt text, and it ends by covering them to recall',
    remSeen && remImg && remCover);
  if (await practise.count()) await practise.click();
  const playing = await p.waitForSelector('.mlb-q', { timeout: 15000 }).then(() => true, () => false);
  chk(tag + ': English practice starts', playing);
  // Answer the question on screen with the right answer, as a learner would, and let the server mark it.
  const q = JSON.parse(php(`$r = db_row("SELECT items FROM mlab_sessions WHERE memberId = '${who}' ORDER BY startedAt DESC LIMIT 1");
    $x = json_decode($r['items'], true)[0]; $it = mlb_item($x['c'], (int)$x['f'], (int)$x['s']); echo json_encode(['kind' => $it['kind'], 'key' => $it['key'], 'c' => $x['c'], 'case' => !empty($it['case'])]);`) || '{}');
  if (q.kind === 'text') {
    const box = p.locator('.mlb-q .mlb-in');
    chk(tag + ': a typed English answer opens a text keyboard with autocorrect and spell-check off', await box.getAttribute('inputmode') === 'text' && await box.getAttribute('autocorrect') === 'off' && await box.getAttribute('spellcheck') === 'false');
    // Spaces are never the skill; capitals are only where the item says so (the capital-letters topics).
    await box.fill(' ' + (q.case ? String(q.key) : String(q.key).toUpperCase()) + ' ');
  } else if (q.kind === 'mcq' || q.kind === 'error') await p.locator('.mlb-q .mlb-opt').nth(Number(q.key)).click();
  await p.locator('.mlb-q .mlb-go:has-text("Check"), .mlb-actions .mlb-go:has-text("Check")').first().click();
  const marked = await p.waitForSelector('.mlb-fb.is-ok', { timeout: 15000 }).then(() => true, () => false);
  chk(tag + ': the right answer to an English question (' + q.c + ', ' + q.kind + ') is marked right in the browser', marked || q.kind === 'order', q.kind);
  await shot('practice');
  const sess = JSON.parse(php(`echo json_encode(db_row("SELECT lab, items FROM mlab_sessions WHERE memberId = '${who}' ORDER BY startedAt DESC LIMIT 1"));`) || '{}');
  chk(tag + ': the session is recorded as an English session of English topics', sess.lab === 'english' && /EN-001/.test(sess.items || ''), sess.lab);
  chk(tag + ': nothing in the English journey errors', log.length === 0, log.slice(0, 3).join(' | '));
  await ctx.close();
}
/* English teaching (owner, 6 Nov 2026: "real effective learning. Grammar … Speaking … Articulation"):
   a grammar lesson opens with The rule as a contrast (✓ green, ✗ struck through red) and must be read
   through; a sound lesson has Hear and say — how to make the sound, eight listening rounds that unlock
   only after the word is played, and a Speak button. No voice key here, so the device fallback runs. */
async function englishTeach(who) {
  php(`lab_use('english'); foreach (array_merge(mlb_stages()[1]['comps'], mlb_stages()[2]['comps']) as $c) mlb_set_state('${who}', $c, ['state' => 'mastered']);`);
  const tok = php(`echo session_issue(db_row("SELECT * FROM members WHERE memberId = '${who}'"), false);`);
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
  await ctx.addCookies([{ name: 'ngg_sess', value: tok, domain: '127.0.0.1', path: '/', httpOnly: true },
                        { name: 'ngg_csrf', value: 'e2e-csrf-token-0123456789', domain: '127.0.0.1', path: '/' }]);
  const p = await ctx.newPage(), log = [];
  p.on('pageerror', e => log.push('page error: ' + e.message));
  p.on('response', r => { if (r.url().includes('/api/') && r.status() >= 400 && !/mathslab\.php/.test(r.url())) log.push('HTTP ' + r.status() + ' ' + r.url().replace(BASE, '')); });
  const clips = [];
  p.on('response', r => { if (r.url().includes('/assets/audio/english/')) clips.push(r.status()); });
  await p.goto(BASE + '/study/english/learn/EN-031', { waitUntil: 'domcontentloaded' });
  await p.waitForSelector('.mlb-why', { timeout: 60000 }).catch(() => {});
  chk('english: a grammar lesson opens with The rule', /The rule/.test(await p.locator('.mlb-why .mlb-h3').innerText().catch(() => '')) && await p.locator('.mlb-lesson-foot .mlb-go').isDisabled());
  // Right or wrong? — each marked example is judged before its verdict and reason are shown.
  const firstTest = await p.locator('.mlb-why-test').innerText().catch(() => '');
  chk('english: the rule lesson asks "Right or wrong?" with the sentence shown WITHOUT its ✓/✗', await p.locator('.mlb-why-judge .mlb-judge-ok').count() === 1 && firstTest !== '' && !/^[✓✗]/.test(firstTest));
  for (let g = 0; g < 20 && await p.locator('.mlb-why .mlb-actions .stt-btn').count(); g++) {
    await p.locator('.mlb-why .mlb-actions .stt-btn').first().click();
    if (g === 0) chk('english: a judgement gets an immediate verdict', /Yes —|Not quite —/.test(await p.locator('.mlb-why-fb').innerText().catch(() => '')));
  }
  chk('english: the rule lesson ends with how many examples were judged correctly', /You judged \d+ of \d+ correctly/.test(await p.locator('.mlb-why-score').innerText().catch(() => '')));
  await p.waitForFunction(() => { const b = document.querySelector('.mlb-lesson-foot .mlb-go'); return b && !b.disabled; }, null, { timeout: 10000 }).catch(() => {});
  chk('english: the rule is a contrast — right examples marked right, the slip struck through — and Continue opens once it is read',
    await p.locator('.mlb-why-steps.is-contrast li.is-ok').count() >= 2 && await p.locator('.mlb-why-steps.is-contrast li.is-no').count() >= 1 && await p.locator('.mlb-lesson-foot .mlb-go').isEnabled());
  await p.screenshot({ path: path.join(OUT, 'english-rule.png'), fullPage: true });
  await p.goto(BASE + '/study/english/learn/EN-021', { waitUntil: 'domcontentloaded' });
  // Sound topics teach their rule first now (Right or wrong?), then Hear and say.
  await p.waitForSelector('.mlb-why, .eng-speak', { timeout: 60000 }).catch(() => {});
  if (await p.locator('.mlb-why').count()) {
    for (let g = 0; g < 20 && await p.locator('.mlb-why .mlb-actions .stt-btn').count(); g++) await p.locator('.mlb-why .mlb-actions .stt-btn').first().click();
    await p.waitForFunction(() => { const b = document.querySelector('.mlb-lesson-foot .mlb-go'); return b && !b.disabled; }, null, { timeout: 10000 }).catch(() => {});
    await p.locator('.mlb-lesson-foot .mlb-go').click();
  }
  await p.waitForSelector('.eng-speak', { timeout: 60000 }).catch(() => {});
  chk('english: a sound lesson has Hear and say, with how to make each sound', await p.locator('.eng-how-i').count() >= 2 && await p.locator('.eng-hear').count() === 1 && await p.locator('.eng-say .mlb-go:has-text("Speak")').count() === 1);
  // The privacy notice is where the microphone is (AI audit F6): it names Spitch, and offers a way that sends nothing.
  const pn = await p.locator('.eng-say .eng-privacy').innerText().catch(() => '');
  if (await p.locator('.eng-privacy .mlb-link').count()) await p.locator('.eng-privacy .mlb-link').click();
  chk('english: Speak says it sends the recording to Spitch, and "Record and compare on this device" keeps it local',
    /Spitch/.test(pn) && /stays on this device/.test(await p.locator('.eng-say .eng-privacy').innerText().catch(() => '')), pn);
  chk('english: the answer buttons stay shut until the word has been played', await p.locator('.eng-choice').first().isDisabled());
  for (let k = 0; k < 8; k++) {
    await p.locator('.eng-hear .eng-hear-play .mlb-go').click();
    await p.waitForFunction(() => { const b = document.querySelector('.eng-choice'); return b && !b.disabled; }, null, { timeout: 15000 });
    await p.locator('.eng-choice').first().click();
    await p.locator('.eng-hear .mlb-fb .mlb-go').click();
  }
  chk('english: eight listening rounds end with a score', /of 8 right/.test(await p.locator('.eng-hear').innerText()));
  chk('english: the voice is the RECORDED clip — the listening rounds fetched recorded MP3s and every one loaded', clips.length >= 8 && clips.every(c => c === 200 || c === 206 || c === 304), clips.slice(0, 8).join(','));
  // Hear and write: dictation, marked word by word.
  chk('english: Hear and write keeps the box shut until the sentence has been played', await p.locator('.eng-write-in').isDisabled());
  await p.locator('.eng-write .eng-hear-play .mlb-go').click();
  await p.waitForFunction(() => { const i = document.querySelector('.eng-write-in'); return i && !i.disabled; }, null, { timeout: 15000 });
  await p.locator('.eng-write-in').fill('the');
  await p.locator('.eng-write form .mlb-go').click();
  chk('english: dictation marks every word of the sentence, right and wrong', /words right|Every word right/.test(await p.locator('.eng-write .mlb-fb').innerText().catch(() => '')) && await p.locator('.eng-write .eng-w').count() >= 3);
  await p.screenshot({ path: path.join(OUT, 'english-hear-say.png'), fullPage: true });
  chk('english: nothing in the teaching steps errors', log.length === 0, log.slice(0, 3).join(' | '));
  await ctx.close();
}
/* A Physics lesson's explorer asks for the prediction FIRST (predict–observe–explain), in a browser. */
async function physicsPredict(who) {
  // PH-004 rests on PH-001…003: this learner already knows them.
  php(`foreach (['PH-001','PH-002','PH-003'] as $c) mlb_set_state('${who}', $c, ['state' => 'mastered']);`);
  const tok = php(`echo session_issue(db_row("SELECT * FROM members WHERE memberId = '${who}'"), false);`);
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  await ctx.addCookies([{ name: 'ngg_sess', value: tok, domain: '127.0.0.1', path: '/', httpOnly: true }, { name: 'ngg_csrf', value: 'e2e-csrf-token-0123456789', domain: '127.0.0.1', path: '/' }]);
  const p = await ctx.newPage();
  await p.goto(BASE + '/study/physics/learn/PH-004', { waitUntil: 'domcontentloaded' });
  await p.waitForSelector('.phy-predict-o', { timeout: 60000 });
  const before = await p.locator('.mlb-explore .mlb-ex').count();
  await p.locator('.phy-predict-o').first().click();
  await p.locator('.mlb-ex .phy-seg-b:not(.is-on)').first().click();
  await p.waitForTimeout(300);
  chk('physics: the explorer stays shut until a prediction is made, then opens, and after a try says whether the prediction held',
    before === 0 && await p.locator('.mlb-explore .mlb-ex').count() === 1 && await p.locator('.phy-predict-v').count() === 1);
  await p.screenshot({ path: path.join(OUT, 'physics-predict.png') });
  await ctx.close();
}

/* Stuck → "Work through one with Guide": nine misses on MC-012 already, the tenth opens the stuck card;
   Guide gives a FRESH question with no answer on screen, climbs a rung per press, and ends on one to try
   alone. AI is off in this config, so every Guide line is the rung's own words. */
async function mathsWalk(who) {
  php(`foreach (mlb_comp('MC-012')['needs'] as $n) mlb_set_state('${who}', $n, ['state' => 'known', 'p' => 0.95]);
    mlb_set_state('${who}', 'MC-012', ['state' => 'learning', 'studiedAt' => now_iso(), 'p' => 0.2]);
    lab_use('maths'); $its = []; $rs = [];
    for ($k = 0; $k < 9; $k++) { $its[] = ['c' => 'MC-012', 'f' => $k % 2, 's' => 1000 + $k]; $rs[$k] = ['a' => '1', 'ok' => false, 'ms' => 4000, 'hints' => 0]; }
    db_insert('mlab_sessions', ['sessionId' => 'e2e-stuck-1', 'memberId' => '${who}', 'lab' => 'maths', 'mode' => 'practice', 'ref' => 'MC-012', 'items' => json_encode($its), 'resp' => json_encode($rs),
      'startedAt' => gmdate('Y-m-d\\TH:i:s\\Z', time() - 3600), 'finishedAt' => gmdate('Y-m-d\\TH:i:s\\Z', time() - 3000)]);`);
  const tok = php(`echo session_issue(db_row("SELECT * FROM members WHERE memberId = '${who}'"), false);`);
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
  await ctx.addCookies([{ name: 'ngg_sess', value: tok, domain: '127.0.0.1', path: '/', httpOnly: true }, { name: 'ngg_csrf', value: 'e2e-csrf-token-0123456789', domain: '127.0.0.1', path: '/' }]);
  const p = await ctx.newPage(), log = [];
  p.on('pageerror', e => log.push('page error: ' + e.message));
  p.on('response', r => { if (r.url().includes('/api/') && r.status() >= 400) log.push('HTTP ' + r.status() + ' ' + r.url().replace(BASE, '')); });
  await p.goto(BASE + '/study/lab/learn/MC-012', { waitUntil: 'domcontentloaded' });
  await p.waitForSelector('button.mlb-go:has-text("Practise")', { timeout: 60000 });
  await p.locator('button.mlb-go:has-text("Practise")').first().click();
  await p.waitForSelector('.mlb-q', { timeout: 30000 });
  /* A picked option can happen to be right, and a right answer does not open the card; answer until a
     miss does (two right still leave no three in a row in the last ten). */
  let missed = '', stuck = false;
  for (let k = 0; k < 3 && !stuck; k++) {
    missed = await p.locator('.mlb-stem').first().innerText();
    if (await p.locator('.mlb-opt').count()) await p.locator('.mlb-opt').nth(k % await p.locator('.mlb-opt').count()).click();
    else { const ins = p.locator('.mlb-in:not([disabled])'); for (let j = 0; j < await ins.count(); j++) await ins.nth(j).fill('123456789'); }
    await p.locator('.mlb-q .mlb-actions .mlb-go').click();
    await p.waitForSelector('.mlb-fb', { timeout: 15000 });
    stuck = await p.locator('.mlb-stuck').count() > 0;
    if (!stuck) { await p.locator('.mlb-q .mlb-actions .mlb-go').click(); await p.waitForSelector('.mlb-q .mlb-actions .mlb-go:has-text("Check")', { timeout: 15000 }); }
  }
  chk('walk: the tenth miss with no three-in-a-row opens the stuck card, with Guide as one way on', stuck && await p.locator('.mlb-stuck button:has-text("Work through one with Guide")').count() === 1);
  if (stuck) {
    await p.locator('.mlb-stuck button:has-text("Work through one with Guide")').click();
    await p.waitForSelector('.mlb-walk .mlb-walk-guide', { timeout: 15000 });
    const focused = await p.evaluate(() => !!(document.activeElement && document.activeElement.closest('.mlb-walk')));
    const fresh = await p.locator('.mlb-walk .mlb-stem').innerText(), first = await p.locator('.mlb-walk-guide').first().innerText();
    chk('walk: Guide brings a fresh question, opens with the hint, and shows no answer or working', fresh !== missed && /Start here/.test(first) && !(await p.locator('.mlb-walk details').count()), fresh + ' | ' + first);
    for (let k = 0; k < 8 && !(await p.locator('.mlb-walk details').count()); k++) {
      const n = await p.locator('.mlb-walk-guide').count();
      await p.locator('.mlb-walk-ask button[type=submit]').click();
      await p.waitForFunction(m => document.querySelectorAll('.mlb-walk-guide').length > m, n, { timeout: 15000 });
    }
    const end = { worked: await p.locator('.mlb-walk details').count(), alone: await p.locator('.mlb-walk button:has-text("Now try one on your own")').count(), turns: await p.locator('.mlb-walk-guide').count() };
    chk('walk: each press climbs one rung, ending on the whole working and one to try alone', end.worked === 1 && end.alone === 1 && end.turns >= 2, JSON.stringify(end));
    await p.screenshot({ path: path.join(OUT, 'walk-phone.png'), fullPage: true });
    const st = php(`echo json_encode(mlb_states('${who}')['MC-012'] ?? []);`);
    const eb = await p.locator('.mlb-walk .mlb-eyebrow').innerText(), m = eb.match(/step (\d+) of (\d+)/);
    chk('walk: focus moves to the fresh question, the counter counts every rung, and the guided question did not move the topic\'s mastery',
      focused && m && m[1] === m[2] && Number(m[2]) === end.turns && JSON.parse(st).attempts <= 3, eb + ' ' + st);
    await p.locator('.mlb-walk button:has-text("Now try one on your own")').click();
    chk('walk: "Now try one on your own" starts a fresh practice question', await p.waitForSelector('.mlb-q .mlb-actions .mlb-go:has-text("Check")', { timeout: 30000 }).then(() => true, () => false) && !(await p.locator('.mlb-walk').count()));
  }
  chk('walk: no page errors and no failed API calls', !log.length, log.join(' | '));
  await ctx.close();
}

/* Explain it back (labs-explain.php): a known topic offers a fresh question with its answer; the learner's own
   explanation is checked by code — refused with tips when thin, kept and shown back when it is real. */
/* After a failed promotion exam: the review, not a wait; after a long break: the welcome-back check first. */
async function gates(who) {
  php(`foreach (mlb_stages() as $n => $row) if ($n <= 4) foreach ($row['comps'] as $c) if (mlb_available($c)) mlb_set_state('${who}', $c, ['state' => 'mastered', 'p' => 0.95, 'studiedAt' => now_iso(), 'masteredAt' => now_iso(), 'nextReview' => gmdate('Y-m-d', time() + 30 * 86400)]);
       mlb_track_set('${who}', ['climbStage' => 5, 'climbDone' => 1]); mlb_profile('${who}');
       db_exec("UPDATE mlab_profile SET lastDay = ? WHERE memberId = '${who}'", [gmdate('Y-m-d', time() - 20 * 86400)]);`);
  const tok = php(`echo session_issue(db_row("SELECT * FROM members WHERE memberId = '${who}'"), false);`);
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
  await ctx.addCookies([{ name: 'ngg_sess', value: tok, domain: '127.0.0.1', path: '/', httpOnly: true },
                        { name: 'ngg_csrf', value: 'e2e-csrf-token-0123456789', domain: '127.0.0.1', path: '/' }]);
  const p = await ctx.newPage(), log = [];
  p.on('pageerror', e => log.push('page error: ' + e.message));
  p.on('response', r => { if (r.url().includes('/api/') && r.status() >= 400) log.push('HTTP ' + r.status() + ' ' + r.url().replace(BASE, '')); });
  await p.goto(BASE + '/study/lab', { waitUntil: 'domcontentloaded' });
  await p.waitForSelector('.mlb-home', { timeout: 60000 });
  const home = await p.locator('.mlb-home').innerText();
  chk('welcome back: after 20 days away Home leads with the welcome-back check', /Welcome back/.test(home) && /20 days/.test(home) && await p.locator('.mlb-home .mlb-go', { hasText: 'Start the check' }).count() > 0, home.slice(0, 200));
  await p.locator('.mlb-home .mlb-go', { hasText: 'Start the check' }).first().click();
  const play = await p.waitForSelector('.mlb-play[data-mode="mini"] .mlb-q', { timeout: 20000 }).then(() => true, () => false);
  chk('welcome back: the check starts (a short mini test on what they knew)', play);
  // Hand it straight back over the API: the screen side of the gate is what this journey is for.
  php(`$s = db_row("SELECT * FROM mlab_sessions WHERE memberId = '${who}' AND ref = 'back' ORDER BY startedAt DESC LIMIT 1"); mlb_finish(['memberId' => '${who}', 'sessionId' => $s['sessionId']]);
       $d = array_column(mlb_promo_papers(), null, 'id')['promo-junior']; $comps = array_slice(mlb_promo_below($d), 0, 3);
       mlb_ms_set('${who}', mlb_promo_key('junior', 'promoFails'), '1'); mlb_ms_set('${who}', mlb_promo_key('junior', 'promoMiss'), json_encode(['comps' => $comps, 'at' => now_iso()]));`);
  await p.goto(BASE + '/study/lab/exams', { waitUntil: 'domcontentloaded' });
  await p.waitForSelector('.mlb-promo-list', { timeout: 60000 });
  const li = p.locator('.mlb-promo-list li.is-review');
  const txt = await li.innerText().catch(() => '');
  chk('promotion review: after a failed promotion exam the exams screen says a short review comes first, names its topics and says which try is next — no waiting',
    /short review/.test(txt) && /Topics:/.test(txt) && /try 2 of 3/.test(txt) && !/Opens again/.test(txt), txt.slice(0, 240));
  await li.locator('.mlb-go', { hasText: 'Start the review' }).click();
  const rv = await p.waitForSelector('.mlb-play[data-mode="mini"] .mlb-q', { timeout: 20000 }).then(() => true, () => false);
  chk('promotion review: "Start the review" opens it', rv);
  chk('gates: no page errors and no failed requests', !log.length, log.join(' | '));
  await ctx.close();
}

async function explainBack(who) {
  php(`mlb_set_state('${who}', 'MC-001', ['state' => 'mastered', 'p' => 0.95, 'studiedAt' => now_iso(), 'masteredAt' => now_iso()]);`);
  const tok = php(`echo session_issue(db_row("SELECT * FROM members WHERE memberId = '${who}'"), false);`);
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
  await ctx.addCookies([{ name: 'ngg_sess', value: tok, domain: '127.0.0.1', path: '/', httpOnly: true },
                        { name: 'ngg_csrf', value: 'e2e-csrf-token-0123456789', domain: '127.0.0.1', path: '/' }]);
  const p = await ctx.newPage(), log = [];
  // The phone's lesson footer is sticky: centre a button before pressing it, as a thumb would scroll to it.
  const xbPress = async sel => { await p.locator(sel).evaluate(el => el.scrollIntoView({ block: 'center' })); await p.locator(sel).click(); };
  p.on('pageerror', e => log.push('page error: ' + e.message));
  p.on('response', r => { if (r.url().includes('/api/') && r.status() >= 400) log.push('HTTP ' + r.status() + ' ' + r.url().replace(BASE, '')); });
  await p.goto(BASE + '/study/lab/learn/MC-001', { waitUntil: 'domcontentloaded' });
  await p.waitForSelector('.mlb-stepbar', { timeout: 60000 });
  await p.locator('.mlb-stepbar li').last().locator('button').click();
  const card = await p.waitForSelector('.mlb-xb', { timeout: 15000 }).then(() => true, () => false);
  chk('explain back: a known topic offers "Explain it back" on its Practise step', card);
  if (!card) { await ctx.close(); return; }
  await p.locator('.mlb-xb .stt-btn').click();
  await p.waitForSelector('.mlb-xb-t', { timeout: 15000 });
  const q = await p.locator('.mlb-xb').innerText();
  chk('explain back: the question comes with its answer and no worked steps', /Answer:/.test(q) && !(await p.locator('.mlb-xb .mlb-steps').count()));
  await p.locator('.mlb-xb-t').dispatchEvent('paste');
  chk('explain back: pasting is blocked and the learner is told why', /Pasting is off here/.test(await p.locator('.mlb-xb').innerText()));
  // The guard's toast says it too; let it go before pressing anything under it.
  await p.mouse.move(5, 5);   // a toast under the pointer waits (Sonner pauses on hover)
  await p.waitForFunction(() => !document.querySelector('[data-sonner-toast]'), null, { timeout: 20000 }).catch(() => {});
  await p.locator('.mlb-xb-t').fill('I just know it.');
  chk('explain back: the check stays shut until it is long enough', await p.locator('.mlb-xb .mlb-go').isDisabled());
  await p.locator('.mlb-xb-t').fill(Array(8).fill('it is easy and simple to do').join(' '));
  await xbPress('.mlb-xb .mlb-go');
  const tips = await p.waitForSelector('.mlb-xb-tips li', { timeout: 15000 }).then(() => true, () => false);
  chk('explain back: a thin explanation is not accepted, and says what to add', tips);
  // A real one, written over time (the server times it from when the question was given).
  const good = php(`$r = db_row("SELECT * FROM lab_explains WHERE memberId = '${who}' ORDER BY id DESC LIMIT 1"); db_exec('UPDATE lab_explains SET startedTs = ? WHERE id = ?', [time() - 900, $r['id']]);
    $it = mlb_item('MC-001', (int)$r['form'], (int)$r['seed']); $nums = labx_numbers((string)$it['stem']); $terms = labx_terms(mlb_comp('MC-001'), $it);
    echo 'The question says: ' . labx_plain((string)$it['stem']) . ' First I look at what it gives me: ' . implode(' and ', array_slice($nums ?: ['the facts'], 0, 3)) . '. The idea here is about ' . implode(', ', array_slice($terms, 0, 3)) . ', so I start from that. I work carefully because each step depends on the one before it, which means a slip early on spoils everything after. Then I check my result so I know the answer makes sense.';`);
  await p.locator('.mlb-xb-t').fill(good);
  await xbPress('.mlb-xb .mlb-go');
  const kept = await p.waitForSelector('.mlb-xb-mine', { timeout: 15000 }).then(() => true, () => false);
  chk('explain back: a real explanation is accepted and shown back in the learner\'s own words', kept && (await p.locator('.mlb-xb-mine').innerText()).trim() === good.trim());
  await p.reload({ waitUntil: 'domcontentloaded' });
  await p.waitForSelector('.mlb-stepbar', { timeout: 60000 });
  await p.locator('.mlb-stepbar li').last().locator('button').click();
  chk('explain back: after a reload the topic still shows what they taught', await p.waitForSelector('.mlb-xb-mine', { timeout: 15000 }).then(() => true, () => false));
  chk('explain back: no page errors and no failed API calls', !log.length, log.join(' | '));
  await ctx.close();
}

(async () => {
  const chromium = loadChromium();
  if (!chromium) { console.log('⏭  maths lab e2e: skipped (playwright not installed)'); process.exit(0); }
  if (fs.existsSync(CFG)) { console.error('dist/api/config.php already exists — refusing to overwrite.'); process.exit(2); }
  if (!fs.existsSync(path.join(WEB, 'index.html'))) { console.error('no dist/ — run node build.js first'); process.exit(2); }
  fs.mkdirSync(OUT, { recursive: true });
  fs.writeFileSync(CFG, `<?php return ['db' => ['dsn' => '', 'sqlite_path' => ${JSON.stringify(DB)}],
    'mail' => ['from_name' => 'NGG', 'from_email' => 'no-reply@example.org', 'smtp' => ['host' => '']],
    'app_origin' => ${JSON.stringify(BASE)}, 'cookie_secret' => 'maths_lab_e2e_secret_0123456789abcdef',
    'cookie_secure' => false, 'cookie_name' => 'ngg_sess', 'cookie_domain' => '', 'cookie_samesite' => 'Lax',
    'cache_dir' => ${JSON.stringify(path.join(TMP, 'cache'))}, 'rate_limits' => ['default' => ['max' => 100000, 'window' => 60]], 'cache_ttl' => ['default' => 0],
    'session_ttl' => 604800, 'kiosk_ttl' => 43200, 'session_idle' => ['admin' => 1800, 'member' => 43200, 'kiosk' => 43200],
    'webcron' => ['enabled' => false], 'ai' => ['enabled' => false], 'debug' => false, 'seed_bundled_curriculum' => false];\n`);
  try {
    php(`db_migrate(db_conn());
      foreach (['NGG-E2E-1' => 'Tobi Adewale', 'NGG-E2E-2' => 'Kemi Bello', 'NGG-E2E-3' => 'Sade Okoro', 'NGG-E2E-4' => 'Femi Ayo'] as $id => $n)
        db_insert('members', ['memberId'=>$id,'fullName'=>$n,'email'=>strtolower(explode(' ', $n)[0]).'@example.org','type'=>'NGG','status'=>'active','role'=>'member','centre'=>'Egbeda','createdAt'=>now_iso(),'updatedAt'=>now_iso()]);`);
    server = spawn('php', ['-S', '127.0.0.1:' + PORT, '-t', WEB], { cwd: WEB, detached: true, stdio: 'ignore' });
    await waitForServer(BASE);
    const d = fs.existsSync('/opt/pw-browsers') && fs.readdirSync('/opt/pw-browsers').find(x => /^chromium-\d+$/.test(x));
    // Newer Playwright images ship chrome-linux64/; older ones chrome-linux/. Take whichever is there.
    const exe = d && ['chrome-linux64', 'chrome-linux'].map(x => '/opt/pw-browsers/' + d + '/' + x + '/chrome').find(f => fs.existsSync(f));
    browser = await chromium.launch(exe ? { executablePath: exe } : {});
    console.log('Maths Lab, end to end (production build, real backend):');
    await journey('NGG-E2E-1', 1280, 900, 'desktop');
    await journey('NGG-E2E-2', 390, 844, 'phone');
    console.log('Physics Lab, end to end:');
    await physics('NGG-E2E-1', 1280, 900, 'desktop');
    await physics('NGG-E2E-2', 390, 844, 'phone');
    await physicsPredict('NGG-E2E-1');
    await mathsWalk('NGG-E2E-3');
    await explainBack('NGG-E2E-3');
    await gates('NGG-E2E-4');
    console.log('English Lab, end to end:');
    await english('NGG-E2E-1', 1280, 900, 'desktop');
    await english('NGG-E2E-2', 390, 844, 'phone');
    await englishTeach('NGG-E2E-2');
  } catch (e) { fail++; console.error('  ✗ FAIL: ' + (e && e.stack || e));
    try { const pg = browser && browser.contexts()[0] && browser.contexts()[0].pages()[0]; if (pg) await pg.screenshot({ path: path.join(OUT, 'failure.png'), fullPage: true }); } catch (_) {} }
  finally { if (browser) await browser.close(); cleanup(); }
  console.log((fail ? '\n❌ FAIL: ' : '\n✅ PASS: ') + pass + ' passed, ' + fail + ' failed (maths lab e2e)');
  process.exit(fail ? 1 : 0);
})();
