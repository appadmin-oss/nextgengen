#!/usr/bin/env node
/* ============================================================================
   THE NGG PROJECT PLAYER, inside its Coding lesson (/learn/lesson/<unitId>/build/<mission>),
   end to end against the real PHP backend, in a real browser. Owner: the NGG owner.
   Version date: 12 Dec 2026.

     · A project is part of the lesson it fits (tools/lesson-builds.json): the lesson links
       its "Build it", the build opens inside the lesson, and its way back is the lesson.
       The old addresses (/learn/workshops, /learn/project/<slug>/<n>) move there.
     · A mission shows every principle that makes an answer right, each with WHY.
     · Check on the starting code: the broken principles are marked, each saying
       what the checker saw; the think questions come one at a time.
     · A right answer — and a DIFFERENT right answer in the next mission — passes.
     · An unprincipled answer fails on the principle it breaks, and only that.
     · Finishing needs the learner's own reasons (12+ words, checked by the server),
       and the server keeps their reasons and code.
     · The next mission starts from the learner's own code, not a model answer;
       a mission whose previous one is not done is locked.
     · A JavaScript-only project shows the Console as its output.
     · On a phone nothing overflows sideways. No page errors anywhere.

   tests/ngg-projects.test.js proves the checks themselves (every right answer
   passes, every unprincipled one fails for its reason); this test proves the player.

   Run:  node tests/ngg-project-player.test.js
   ========================================================================== */
'use strict';

const { execSync, spawn } = require('child_process');
const { waitForServer, waitForBoot } = require('./_serve');
const fs = require('fs');
const path = require('path');
const os = require('os');

const ROOT = path.resolve(__dirname, '..');
const PORT = process.env.NPJ_PORT || '8298';
const BASE = 'http://127.0.0.1:' + PORT;
const CFG = path.join(ROOT, 'api', 'config.php');
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'ngg-npj-'));
const DB = path.join(TMP, 'ngg.db');
const NB = require('../tools/ngg-projects/notice-board.js');
const SP = require('../tools/ngg-projects/savings-planner.js');
const WHY = 'I gave the board one clear heading with our class name, so anyone who opens it knows at once whose board it is and who it is for.';

/* The shipped Coding lessons that hold the builds used here, exactly as the seed has them, stored the way an
   import stores them. [[unitId, week, position], …] */
const LESSONS = list => `$all = json_decode(file_get_contents(${JSON.stringify(path.join(ROOT, 'api', '_lib', 'seeds', 'curriculum-practical-coding-2026.json'))}), true)['lessons'];`
  + `foreach (json_decode(${JSON.stringify(JSON.stringify(list))}, true) as [$id, $w, $pos]) {`
  + ` $L = array_values(array_filter($all, fn($x) => (int)$x['week'] === $w && (int)$x['position'] === $pos))[0];`
  + ` $v = curriculum_validate($L + ['status' => 'published'], true); if (empty($v['ok'])) { fwrite(STDERR, json_encode($v)); exit(1); }`
  + ` db_insert('curriculum_units', $v['unit'] + ['unitId' => $id, 'source' => 'seed', 'createdBy' => 'system', 'createdAt' => now_iso(), 'updatedAt' => now_iso(), 'version' => 1, 'publishedAt' => now_iso()]); }`;

let _seq = 0;
function php(snippet, extra = []) {
  const code = `<?php ini_set('display_errors', '1'); $GLOBALS['CONFIG']=require ${JSON.stringify(CFG)};`
    + ['response', 'db', 'util'].concat(extra).map(f => `require ${JSON.stringify(ROOT + '/api/_lib/' + f + '.php')};`).join('')
    + `db_conn();\n` + snippet;
  const f = path.join(TMP, `s${++_seq}.php`);
  fs.writeFileSync(f, code);
  try { return execSync('php ' + JSON.stringify(f), { cwd: ROOT }).toString().trim(); }
  catch (e) { throw new Error('PHP failed: ' + String(e.stdout || '').slice(0, 600) + String(e.stderr || '').slice(0, 600)); }
}
function loadChromium() {
  for (const m of [process.env.PLAYWRIGHT_MODULE, 'playwright-core', 'playwright'].filter(Boolean)) { try { return require(m).chromium; } catch (_) {} }
  return null;
}

let server, browser, passed = 0, failed = 0;
const chk = (m, c) => { if (c) { passed++; console.log('  ✓ ' + m); } else { failed++; console.error('  ✗ FAIL: ' + m); } };
function cleanup() {
  try { if (server) process.kill(-server.pid); } catch (_) {}
  try { fs.unlinkSync(CFG); } catch (_) {}
  try { fs.rmSync(TMP, { recursive: true, force: true }); } catch (_) {}
}

(async () => {
  const chromium = loadChromium();
  if (!chromium) { console.log('⏭  project player: skipped (playwright not installed)'); process.exit(0); }
  if (fs.existsSync(CFG)) { console.error('api/config.php already exists — refusing to overwrite.'); process.exit(2); }
  fs.writeFileSync(CFG, `<?php return [
    'db' => ['dsn' => '', 'sqlite_path' => ${JSON.stringify(DB)}],
    'mail' => ['from_name' => 'NGG', 'from_email' => 'no-reply@example.org', 'reply_to' => '', 'smtp' => ['host' => '']],
    'app_origin' => ${JSON.stringify(BASE)},
    'cookie_secret' => 'project_player_test_secret_0123456789',
    'cookie_secure' => false, 'cookie_name' => 'ngg_sess', 'cookie_domain' => '', 'cookie_samesite' => 'Lax',
    'cache_dir' => ${JSON.stringify(path.join(TMP, 'cache'))},
    'rate_limits' => ['default' => ['max' => 100000, 'window' => 60]], 'cache_ttl' => ['default' => 0],
    'session_ttl' => 604800, 'kiosk_ttl' => 43200, 'session_idle' => ['admin' => 1800, 'member' => 43200, 'kiosk' => 43200],
    'webcron' => ['enabled' => false], 'ai' => ['enabled' => false], 'debug' => false,
    'seed_bundled_curriculum' => false,
  ];\n`);
  try {
    php(`db_migrate(db_conn());`
      + `db_insert('members', ['memberId'=>'NGG-NPJ-M1','fullName'=>'Ada Thinker','email'=>'npj-m1@example.org','type'=>'NGG','status'=>'active','role'=>'member','track'=>'Coding','courses'=>json_encode(['Coding']),'centre'=>'Egbeda','createdAt'=>now_iso(),'updatedAt'=>now_iso()]);`
      + LESSONS([['NPJ-U1', 1, 2], ['NPJ-U2', 12, 3]]),
      ['bootstrap']);
    server = spawn('php', ['-S', '127.0.0.1:' + PORT, '-t', ROOT], { cwd: ROOT, detached: true, stdio: 'ignore' });
    await waitForServer(BASE);
    const d = fs.existsSync('/opt/pw-browsers') && fs.readdirSync('/opt/pw-browsers').find(x => /^chromium-\d+$/.test(x));
    browser = await chromium.launch(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : d ? { executablePath: require('./_responsive-probe').chromiumPath(fs) } : {});
    const token = php(`echo session_issue(db_row("SELECT * FROM members WHERE memberId = 'NGG-NPJ-M1'"), false);`, ['session']);
    const errs = [];
    const open = async (at, opts = {}) => {
      const ctx = await browser.newContext({ viewport: opts.phone ? { width: 390, height: 844 } : { width: 1280, height: 900 } });
      await ctx.addCookies([{ name: 'ngg_sess', value: token, domain: '127.0.0.1', path: '/', httpOnly: true },
                            { name: 'ngg_csrf', value: 'e2e-csrf-token-0123456789', domain: '127.0.0.1', path: '/' }]);
      const p = await ctx.newPage();
      p.on('pageerror', e => errs.push(String(e).slice(0, 200)));
      p.on('console', m => { if (m.type() === 'error' && !/favicon|Failed to load resource|\[BABEL\]|net::ERR_FAILED/.test(m.text())) errs.push('console: ' + m.text().slice(0, 200)); });
      await p.goto(BASE + at, { waitUntil: 'domcontentloaded' });
      await waitForBoot(p);
      await p.waitForSelector('.lrn-app', { timeout: 60000 });
      return p;
    };
    const shot = async (pg, n) => { if (process.env.WS_SHOTS) await pg.screenshot({ path: path.join(process.env.WS_SHOTS, n + '.png'), fullPage: true }); };
    const setCode = async (pg, text) => {
      await pg.click('.ws-cm .cm-content');
      await pg.keyboard.press('Control+A');
      await pg.keyboard.insertText(text);
    };
    const editorText = pg => pg.evaluate(() => Array.from(document.querySelectorAll('.ws-cm .cm-line')).map(l => l.textContent).join('\n'));
    // Every file of an answer, typed into its own tab.
    const setFiles = async (pg, files) => {
      for (const [name, text] of Object.entries(files)) {
        if (await pg.$('.ws-tab')) { await pg.click(`.ws-tab:has-text("${name}")`); await pg.waitForSelector('.ws-cm .cm-editor', { timeout: 15000 }); }
        await setCode(pg, text);
      }
    };
    const check = async pg => {
      await pg.click('.ws-acts .lp-btn:has-text("Check my work")');
      await pg.waitForSelector('.npj-rule.is-ok, .npj-rule.is-no, .lp-fb.is-no', { timeout: 40000 });
      await pg.waitForFunction(() => !document.querySelector('.ws-check[disabled]'), null, { timeout: 40000 });
    };
    const state = () => { try { return (JSON.parse(php(`echo (string)(db_row("SELECT stateValue FROM member_state WHERE memberId = 'NGG-NPJ-M1' AND stateKey = 'learn.projects'")['stateValue'] ?? '{}');`)) || {}); } catch (_) { return {}; } };
    const waitState = async (pg, ok) => { let s = state(); for (let i = 0; i < 30 && !ok(s); i++) { await pg.waitForTimeout(250); s = state(); } return s; };

    console.log('the project is part of its lesson');
    const H = await open('/learn/lesson/NPJ-U1');
    await H.waitForSelector('.lp-build-chip', { timeout: 60000 });
    chk('the lesson links its build under its title: "Build it: Our Notice Board"', /Build it:\s*Our Notice Board/.test(await H.innerText('.lp-build-chip'))
      && (await H.getAttribute('.lp-build-chip', 'href')) === '/learn/lesson/NPJ-U1/build');
    await shot(H, 'lesson-build-link');
    await H.click('.lp-build-chip');
    await H.waitForFunction(() => location.pathname === '/learn/lesson/NPJ-U1/build/1', null, { timeout: 30000 });
    await H.waitForSelector('.ws-top', { timeout: 60000 });
    chk('…which opens the project inside the lesson, at the first mission not done', /Our Notice Board/.test(await H.innerText('.ws-top')));
    chk('…its way back is the lesson, and the frame still names the lesson',
      (await H.getAttribute('.ws-back', 'href')) === '/learn/lesson/NPJ-U1' && /Back to the lesson/.test(await H.innerText('.ws-back'))
      && /Build it/.test(await H.innerText('.lrn-app')));
    await H.goBack();
    await H.waitForFunction(() => location.pathname === '/learn/lesson/NPJ-U1', null, { timeout: 15000 });
    chk('…and Back returns to the lesson, not to a redirect', true);
    await H.goto(BASE + '/learn/workshops', { waitUntil: 'domcontentloaded' }); await waitForBoot(H);
    await H.waitForFunction(() => location.pathname === '/learn/courses', null, { timeout: 30000 });
    chk('the old list page is gone: /learn/workshops moves to My courses', true);
    await H.goto(BASE + '/learn/project/notice-board/1', { waitUntil: 'domcontentloaded' }); await waitForBoot(H);
    await H.waitForFunction(() => location.pathname === '/learn/lesson/NPJ-U1/build/1', null, { timeout: 30000 });
    chk('an old project address moves to the lesson that holds it, at the same mission', true);
    await H.goto(BASE + '/learn/project/exam-clash/1', { waitUntil: 'domcontentloaded' }); await waitForBoot(H);
    await H.waitForSelector('.lrn-empty', { timeout: 30000 });
    chk('…a build in a lesson they do not have says so, and points to their courses', /part of a Coding lesson/.test(await H.innerText('.lrn-empty')) && /\/learn\/project\/exam-clash/.test(H.url()));
    await H.goto(BASE + '/learn/more', { waitUntil: 'domcontentloaded' }); await waitForBoot(H);
    await H.waitForSelector('.ln2-more', { timeout: 30000 });
    chk('More no longer lists a separate builds page', !/workshop|project/i.test(await H.innerText('.ln2-more')));
    await H.context().close();

    console.log('mission 1: principles, not one answer');
    const m1 = NB.missions[0];
    const P = await open('/learn/lesson/NPJ-U1/build');
    await P.waitForFunction(() => /\/build\/1$/.test(location.pathname), null, { timeout: 30000 });
    await P.waitForSelector('.ws-cm .cm-editor', { timeout: 60000 });
    chk('/learn/lesson/<id>/build with no mission opens the first one not done: mission 1', /Mission/.test(await P.innerText('.ws-top')) && new RegExp(m1.title).test(await P.innerText('#npj-h')));
    chk('…every principle is listed, each with why it matters', (await P.$$('.npj-rule')).length === m1.principles.length
      && (await P.$$eval('.npj-why', els => els.every(e => e.textContent.trim().length >= 40))));
    chk('…in the real code editor, starting from the mission\'s own starting code', (await editorText(P)) === m1.files['index.html']);
    chk('…a Notice Board title in the tab', /Our Notice Board/.test(await P.title()));
    chk('…no reasons box before the work holds', (await P.$$('#npj-reason-in')).length === 0);
    await check(P);
    const no = (await P.$$('.npj-rule.is-no')).length;
    chk('Check on the starting code: the broken principles are marked, each saying what the checker saw',
      no >= 1 && (await P.$$('.npj-rule.is-no .npj-saw')).length === no && /principles hold/.test(await P.innerText('.lp-fb.is-no')));
    await P.click('.npj-think .lp-link');
    chk('Stuck? One think question at a time', (await P.$$('.npj-think-q li')).length === 1 && /Another question/.test(await P.innerText('.npj-think .lp-link')));
    await shot(P, 'project-mission-1-failing');

    // An unprincipled answer fails on the principle it breaks.
    const bad = m1.wrong[0], badName = m1.principles.find(p => p.id === bad.fails).name;
    await setFiles(P, bad.files);
    await check(P);
    const badRow = await P.$(`.npj-rule:has(b:text-is(${JSON.stringify(badName)}))`);
    chk(`an unprincipled answer ("${bad.note}") fails on "${badName}"`, badRow && /is-no/.test(await badRow.getAttribute('class')));

    await setFiles(P, m1.solutions[0]);
    await check(P);
    chk('a right answer: every principle holds', (await P.$$('.npj-rule.is-ok')).length === m1.principles.length && /Every principle holds/.test(await P.innerText('.npj-holds')));
    chk('…and the reasons box opens, with focus in it', await P.evaluate(() => document.activeElement && document.activeElement.id === 'npj-reason-in'));
    chk('…asking the mission\'s own question', (await P.innerText('.npj-reason-q')) === m1.reason);
    await P.fill('#npj-reason-in', 'Because it looks nice.');
    await P.click('.npj-reason .lp-btn:has-text("Finish mission 1")');
    chk('too few words: not finished, and it says how many are needed', /at least 12 words/.test(await P.innerText('.npj-reason')) && (state()['notice-board'] || {}).p !== '1');
    await P.fill('#npj-reason-in', WHY);
    await P.click('.npj-reason .lp-btn:has-text("Finish mission 1")');
    await P.waitForSelector('.npj-reason a.lp-btn:has-text("Mission 2")', { timeout: 30000 });
    const s1 = await waitState(P, s => (s['notice-board'] || {}).p === '1');
    chk('with reasons, mission 1 is finished: the server keeps it, their reasons and their code',
      (s1['notice-board'] || {}).p === '1' && s1['notice-board'].r['1'] === WHY && s1['notice-board'].c['1']['index.html'] === m1.solutions[0]['index.html']);
    chk('…the mission dot turns done, and Mission 2 has focus', (await P.$$('.npj-dots li.is-ok')).length === 1
      && await P.evaluate(() => document.activeElement && /Mission 2/.test(document.activeElement.textContent)));
    await shot(P, 'project-mission-1-done');

    console.log('mission 2: your own code carries on, and a different right answer passes');
    await P.click('.npj-reason a.lp-btn:has-text("Mission 2")');
    await P.waitForFunction(() => location.pathname === '/learn/lesson/NPJ-U1/build/2', null, { timeout: 15000 });
    await P.waitForSelector('.ws-cm .cm-editor', { timeout: 30000 });
    await P.waitForTimeout(300);
    chk('mission 2 starts from THEIR code for mission 1, and says so', (await editorText(P)) === m1.solutions[0]['index.html'] && /your own code/.test(await P.innerText('.npj-brief')));
    const m2 = NB.missions[1];
    await setFiles(P, m2.solutions[1]);
    await check(P);
    chk('a different right answer (not the first model) passes mission 2', (await P.$$('.npj-rule.is-ok')).length === m2.principles.length);
    await P.context().close();

    console.log('order, and a JavaScript project');
    const L = await open('/learn/lesson/NPJ-U1/build/4');
    await L.waitForSelector('.npj-locked', { timeout: 60000 });
    chk('a mission whose previous one is not done is locked, with a way to the open one', /builds on mission 3/.test(await L.innerText('.npj-locked')) && /Go to mission 2/.test(await L.innerText('.npj-locked')));
    await L.context().close();

    const sm = SP.missions[0];
    const J = await open('/learn/lesson/NPJ-U2/build/1');
    await J.waitForSelector('.ws-cm .cm-editor', { timeout: 60000 });
    chk('a JavaScript-only project shows the Console, not an empty page', await J.isVisible('.ws-console') && (await J.$$('.ws-pane:has-text("Your page")')).length === 0);
    const jbad = sm.wrong[0], jName = sm.principles.find(p => p.id === jbad.fails).name;
    await setCode(J, jbad.files['script.js'] + '\nconsole.log(weeksToSave(1000, 100, 300));');
    await J.waitForFunction(() => /\d/.test((document.querySelector('.ws-console') || {}).innerText || ''), null, { timeout: 20000 }).catch(() => {});
    chk('…what their script prints shows there', /\d/.test(await J.innerText('.ws-console')));
    await check(J);
    const jRow = await J.$(`.npj-rule:has(b:text-is(${JSON.stringify(jName)}))`);
    chk(`…an unprincipled function ("${jbad.note}") fails on "${jName}", saying what it saw`, jRow && /is-no/.test(await jRow.getAttribute('class')) && (await jRow.innerText()).length > 60);
    await setCode(J, sm.solutions[1]['script.js']);
    await check(J);
    chk('…and a right one passes every principle', (await J.$$('.npj-rule.is-ok')).length === sm.principles.length);
    await shot(J, 'project-js');
    await J.context().close();

    console.log('on a phone');
    const M = await open('/learn/lesson/NPJ-U1/build/1', { phone: true });
    await M.waitForSelector('.ws-cm .cm-editor', { timeout: 60000 });
    await M.waitForTimeout(500);
    chk('nothing overflows sideways at 390px', (await M.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)) <= 1);
    chk('the principles and the Check button are in reach', await M.isVisible('.npj-rules') && await M.isVisible('.ws-acts .lp-btn:has-text("Check my work")'));
    await shot(M, 'project-phone');
    await M.context().close();

    chk('no page errors anywhere', errs.length === 0);
    if (errs.length) console.error(errs.slice(0, 5).join('\n'));
  } catch (e) {
    failed++; console.error('  ✗ harness error: ' + (e && e.stack || e));
  } finally {
    try { browser && await browser.close(); } catch (_) {}
    cleanup();
    console.log(`\n${failed ? '❌ FAIL' : '✅ PASS'}: ${passed} passed, ${failed} failed (project player)`);
    process.exit(failed ? 1 : 0);
  }
})();
