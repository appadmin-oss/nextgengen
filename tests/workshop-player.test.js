#!/usr/bin/env node
/* ============================================================================
   THE WORKSHOP PLAYER, inside its Coding lesson (/learn/lesson/<unitId>/build/<n>),
   end to end against the real PHP backend, in a real browser. Owner: the NGG owner.
   Version date: 12 Dec 2026.

     · A workshop is part of the lesson it fits (tools/lesson-builds.json): This week's
       "Build something" names the next one and opens it inside its lesson, with the
       way back to the lesson. Old addresses (/learn/workshop/<slug>) move there.
     · A step opens in the real code editor (vendor/ngg-editor/ngg-editor.js —
       CodeMirror 6), with the step's lines highlighted.
     · A wrong answer gets one hint; after two tries "Show me" shows the
       finished lines — and does not type them in.
     · The right answer passes in the learner's own sandbox, the server
       records the step, and the next step is offered.
     · Emmet works (ul>li*2 + Tab), and what a script prints reaches the
       Console panel.
     · If the editor cannot load, a plain text box still lets them work.
     · On a phone nothing overflows sideways.

   Run:  node tests/workshop-player.test.js
   ========================================================================== */
'use strict';

const { execSync, spawn } = require('child_process');
const { waitForServer, waitForBoot } = require('./_serve');
const fs = require('fs');
const path = require('path');
const os = require('os');

const ROOT = path.resolve(__dirname, '..');
const PORT = process.env.WS_PORT || '8297';
const BASE = 'http://127.0.0.1:' + PORT;
const CFG = path.join(ROOT, 'api', 'config.php');
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'ngg-wsp-'));
const DB = path.join(TMP, 'ngg.db');
const CAFE = 'learn-basic-css-by-building-a-cafe-menu';   // the first web workshop since the Cat Photo App was left out
const GALLERY = 'learn-css-flexbox-by-building-a-photo-gallery';
const RPG = 'learn-basic-javascript-by-building-a-role-playing-game';

let _seq = 0;
function php(snippet, extra = []) {
  const code = `<?php $GLOBALS['CONFIG']=require ${JSON.stringify(CFG)};`
    + ['response', 'db', 'util'].concat(extra).map(f => `require ${JSON.stringify(ROOT + '/api/_lib/' + f + '.php')};`).join('')
    + `db_conn();\n` + snippet;
  const f = path.join(TMP, `s${++_seq}.php`);
  fs.writeFileSync(f, code);
  try { return execSync('php ' + JSON.stringify(f), { cwd: ROOT }).toString().trim(); }
  catch (e) { throw new Error('PHP failed: ' + String(e.stdout || '').slice(0, 600) + String(e.stderr || '').slice(0, 600)); }
}
/* The shipped Coding lessons that hold the workshops used here, exactly as the seed has them, stored the way an
   import stores them. [[unitId, week, position], …] */
const LESSONS = list => `$all = json_decode(file_get_contents(${JSON.stringify(path.join(ROOT, 'api', '_lib', 'seeds', 'curriculum-practical-coding-2026.json'))}), true)['lessons'];`
  + `foreach (json_decode(${JSON.stringify(JSON.stringify(list))}, true) as [$id, $w, $pos]) {`
  + ` $L = array_values(array_filter($all, fn($x) => (int)$x['week'] === $w && (int)$x['position'] === $pos))[0];`
  + ` $v = curriculum_validate($L + ['status' => 'published'], true); if (empty($v['ok'])) { fwrite(STDERR, json_encode($v)); exit(1); }`
  + ` db_insert('curriculum_units', $v['unit'] + ['unitId' => $id, 'source' => 'seed', 'createdBy' => 'system', 'createdAt' => now_iso(), 'updatedAt' => now_iso(), 'version' => 1, 'publishedAt' => now_iso()]); }`;
function loadChromium() {
  for (const m of [process.env.PLAYWRIGHT_MODULE, 'playwright-core', 'playwright'].filter(Boolean)) { try { return require(m).chromium; } catch (_) {} }
  return null;
}
const wsJson = slug => JSON.parse(fs.readFileSync(path.join(ROOT, 'assets', 'workshops', slug + '.json'), 'utf8'));
const filesOf = (w, refs) => Object.fromEntries(Object.entries(refs || {}).map(([k, v]) => [k, w.blobs[v]]));

let server, browser, passed = 0, failed = 0;
const chk = (m, c) => { if (c) { passed++; console.log('  ✓ ' + m); } else { failed++; console.error('  ✗ FAIL: ' + m); } };
function cleanup() {
  try { if (server) process.kill(-server.pid); } catch (_) {}
  try { fs.unlinkSync(CFG); } catch (_) {}
  try { fs.rmSync(TMP, { recursive: true, force: true }); } catch (_) {}
}

(async () => {
  const chromium = loadChromium();
  if (!chromium) { console.log('⏭  workshop player: skipped (playwright not installed)'); process.exit(0); }
  if (fs.existsSync(CFG)) { console.error('api/config.php already exists — refusing to overwrite.'); process.exit(2); }
  fs.writeFileSync(CFG, `<?php return [
    'db' => ['dsn' => '', 'sqlite_path' => ${JSON.stringify(DB)}],
    'mail' => ['from_name' => 'NGG', 'from_email' => 'no-reply@example.org', 'reply_to' => '', 'smtp' => ['host' => '']],
    'app_origin' => ${JSON.stringify(BASE)},
    'cookie_secret' => 'workshop_player_test_secret_0123456789',
    'cookie_secure' => false, 'cookie_name' => 'ngg_sess', 'cookie_domain' => '', 'cookie_samesite' => 'Lax',
    'cache_dir' => ${JSON.stringify(path.join(TMP, 'cache'))},
    'rate_limits' => ['default' => ['max' => 100000, 'window' => 60]], 'cache_ttl' => ['default' => 0],
    'session_ttl' => 604800, 'kiosk_ttl' => 43200, 'session_idle' => ['admin' => 1800, 'member' => 43200, 'kiosk' => 43200],
    'webcron' => ['enabled' => false], 'ai' => ['enabled' => false], 'debug' => false,
    'seed_bundled_curriculum' => false,
  ];\n`);
  try {
    php(`db_migrate(db_conn());`
      + `db_insert('members', ['memberId'=>'NGG-WSP-M1','fullName'=>'Tobi Builder','email'=>'wsp-m1@example.org','type'=>'NGG','status'=>'active','role'=>'member','track'=>'Coding','courses'=>json_encode(['Coding']),'centre'=>'Egbeda','createdAt'=>now_iso(),'updatedAt'=>now_iso()]);`
      // Café Menu is in lesson 4.2, Photo Gallery in 6.2, the Role-Playing Game in 11.1 (tools/lesson-builds.json).
      + LESSONS([['WSU-CAFE', 4, 2], ['WSU-GAL', 6, 2], ['WSU-RPG', 11, 1]]),
      ['bootstrap']);
    server = spawn('php', ['-S', '127.0.0.1:' + PORT, '-t', ROOT], { cwd: ROOT, detached: true, stdio: 'ignore' });
    await waitForServer(BASE);
    const d = fs.existsSync('/opt/pw-browsers') && fs.readdirSync('/opt/pw-browsers').find(x => /^chromium-\d+$/.test(x));
    browser = await chromium.launch(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : d ? { executablePath: require('./_responsive-probe').chromiumPath(fs) } : {});
    const token = php(`echo session_issue(db_row("SELECT * FROM members WHERE memberId = 'NGG-WSP-M1'"), false);`, ['session']);
    const errs = [];
    const open = async (at, opts = {}) => {
      const ctx = await browser.newContext({ viewport: opts.phone ? { width: 390, height: 844 } : { width: 1280, height: 900 } });
      await ctx.addCookies([{ name: 'ngg_sess', value: token, domain: '127.0.0.1', path: '/', httpOnly: true },
                            { name: 'ngg_csrf', value: 'e2e-csrf-token-0123456789', domain: '127.0.0.1', path: '/' }]);
      if (opts.noEditor) await ctx.route('**/vendor/ngg-editor/ngg-editor.js*', r => r.abort());
      const p = await ctx.newPage();
      // The console step's own deliberate error (in the learner's sandbox) is the point of that step, not a fault.
      p.on('pageerror', e => { if (!/notAFunction/.test(String(e))) errs.push(String(e).slice(0, 200)); });
      p.on('console', m => { if (m.type() === 'error' && !/favicon|Failed to load resource|\[BABEL\]|net::ERR_FAILED/.test(m.text())) errs.push('console: ' + m.text().slice(0, 200)); });
      await p.goto(BASE + at, { waitUntil: 'domcontentloaded' });
      await waitForBoot(p);
      await p.waitForSelector('.lrn-app', { timeout: 60000 });
      return p;
    };
    const shot = async (pg, n) => { if (process.env.WS_SHOTS) await pg.screenshot({ path: path.join(process.env.WS_SHOTS, n + '.png'), fullPage: true }); };
    // The editor's whole text, replaced the way a paste would: one input, no auto-closing of tags on the way.
    const setCode = async (pg, text) => {
      await pg.click('.ws-cm .cm-content');
      await pg.keyboard.press('Control+A');
      await pg.keyboard.insertText(text);
    };
    const editorText = pg => pg.evaluate(() => Array.from(document.querySelectorAll('.ws-cm .cm-line')).map(l => l.textContent).join('\n'));

    console.log('finding the workshops: inside their lessons');
    const H = await open('/learn');
    await H.waitForSelector('section[aria-label="Build something"]', { timeout: 60000 });
    const card = await H.innerText('section[aria-label="Build something"]');
    chk('This week\'s "Build something" names their next build and the lesson it is part of: the Café Menu',
      /Café Menu/.test(card) && /part of the lesson/.test(card) && !/cat photo/i.test(card));
    await H.click('section[aria-label="Build something"] a.ln2x-btn');
    await H.waitForFunction(() => location.pathname === '/learn/lesson/WSU-CAFE/build/1', null, { timeout: 60000 });
    await H.waitForSelector('.ws-top', { timeout: 60000 });
    chk('…which opens the workshop inside its lesson, at step 1, and names it', /Café Menu/.test(await H.innerText('.ws-top')) && /Step 1 of/.test(await H.innerText('.ws-top')));
    chk('…its way back is the lesson', (await H.getAttribute('.ws-back', 'href')) === '/learn/lesson/WSU-CAFE' && /Back to the lesson/.test(await H.innerText('.ws-back')));
    chk('…credited to freeCodeCamp, with the licence', /freeCodeCamp/.test(await H.innerText('.ws-credit')) && /CC BY-SA 4\.0/.test(await H.innerText('.ws-credit')));
    await shot(H, 'workshop-in-lesson');
    await H.goto(BASE + '/learn/lesson/WSU-GAL', { waitUntil: 'domcontentloaded' }); await waitForBoot(H);
    await H.waitForSelector('.lp-build-chip', { timeout: 60000 });
    chk('a lesson shows its own build under its title: the Flexbox lesson\'s Photo Gallery', /Build it:\s*Photo Gallery/.test(await H.innerText('.lp-build-chip')));
    await H.goto(BASE + '/learn/course/coding', { waitUntil: 'domcontentloaded' }); await waitForBoot(H);
    await H.waitForSelector('.lrn-card', { timeout: 60000 });
    chk('…and the course page says which lessons have a build', (await H.$$('.lrn-card:has-text("with a build")')).length === 3);
    await H.goto(BASE + '/learn/workshop/' + GALLERY + '/3', { waitUntil: 'domcontentloaded' }); await waitForBoot(H);
    await H.waitForFunction(() => location.pathname === '/learn/lesson/WSU-GAL/build/3', null, { timeout: 30000 });
    chk('an old workshop address moves to the lesson that holds it, at the same step', true);
    await H.context().close();

    console.log('a step, in the real editor');
    const cafe = wsJson(CAFE);
    const P = await open('/learn/lesson/WSU-CAFE/build/1');
    await P.waitForSelector('.ws-cm .cm-editor', { timeout: 60000 });
    chk('step 1 opens in the code editor (CodeMirror), not a text box', (await P.$$('.ws-editor')).length === 0 && (await P.$$('.ws-cm .cm-content[contenteditable="true"]')).length === 1);
    chk('step 1 stands on its own (NGG\'s wording), and nothing on it — not even folded-away original words — points to the Cat Photo App',
      /same basic structure/.test(await P.innerText('.ws-brief')) && !/Cat Photo/.test(await P.evaluate(() => document.querySelector('.ws-brief').textContent))
      && (await P.$$('.ws-orig')).length === 0 && /Café Menu/.test(await P.title()));
    chk('…code inside bold words shows as code, never as backticks', !/`/.test(await P.innerText('.ws-brief')));
    chk('…its text is the step\'s starting code', (await editorText(P)) === filesOf(cafe, cafe.steps[0].files)['index.html']);
    chk('…the step\'s line is highlighted, and the brief says so', (await P.$$('.cm-ngg-region')).length === 1 && /highlighted lines/.test(await P.innerText('.ws-where')));
    await P.waitForFunction(() => { const f = document.querySelector('.ws-preview'); return f && /code-sandbox/.test(f.src); }, null, { timeout: 15000 });
    chk('the page is shown beside the code', true);
    await shot(P, 'workshop-step-1');

    await P.click('.ws-acts .lp-btn:has-text("Check")');
    await P.waitForSelector('.lp-fb.is-no', { timeout: 30000 });
    chk('Check on the starting code: "Not yet", and one hint in words', /Not yet/.test(await P.innerText('.lp-fb.is-no')) && /DOCTYPE/.test(await P.innerText('.lp-fb.is-no')) && (await P.$$('.lp-fb.is-no li')).length === 0);
    chk('…"Show me" waits until they have tried twice', (await P.$$('.ws-peek button')).length === 0);
    await P.click('.ws-cm .cm-content'); await P.keyboard.press('Control+Enter');
    await P.waitForSelector('.ws-peek button', { timeout: 30000 });
    chk('Ctrl+Enter in the editor checks too; after two tries "Show me" is offered', true);
    await P.click('.ws-peek button');
    const peek = await P.innerText('.ws-peek-code');
    chk('"Show me" shows the finished lines…', /<!DOCTYPE html>/.test(peek) && /<html lang="en">/.test(peek));
    chk('…and does not type them in for them', !/DOCTYPE/.test(await editorText(P)));

    await setCode(P, filesOf(cafe, cafe.steps[1].files)['index.html']);
    await P.click('.ws-acts .lp-btn:has-text("Check")');
    await P.waitForSelector('.ws-done', { timeout: 30000 });
    chk('the right answer passes, in their own sandbox', /Step 1 done/.test(await P.innerText('.ws-done')));
    chk('…and the next step is offered, with focus on it', await P.evaluate(() => document.activeElement && /Next step/.test(document.activeElement.textContent)));
    const passedBits = () => { try { return ((JSON.parse(php(`echo (string)(db_row("SELECT stateValue FROM member_state WHERE memberId = 'NGG-WSP-M1' AND stateKey = 'learn.workshops'")['stateValue'] ?? '{}');`)) || {})[CAFE] || {}).p || ''; } catch (_) { return ''; } };
    let bits = passedBits();
    for (let i = 0; i < 20 && bits !== '1'; i++) { await P.waitForTimeout(250); bits = passedBits(); }
    chk('…the server records step 1 as passed', bits === '1');
    await P.click('.ws-done a.lp-btn');
    await P.waitForFunction(() => /\/2$/.test(location.pathname), null, { timeout: 15000 });
    await P.waitForSelector('.ws-cm .cm-editor', { timeout: 30000 });
    chk('Next step opens step 2 in the editor', /Step 2/.test(await P.innerText('#ws-step-h')));
    // Step 1 of the Café Menu starts from an empty file; step 2 starts from real HTML, so the colouring shows there.
    chk('…the HTML is coloured as code (tags are their own spans)', (await P.$$('.ws-cm .cm-line span')).length > 3);
    await P.goto(BASE + '/learn/lesson/WSU-CAFE/build', { waitUntil: 'domcontentloaded' }); await waitForBoot(P);
    await P.waitForFunction(() => /\/2$/.test(location.pathname), null, { timeout: 30000 }).catch(() => {});
    await P.waitForSelector('.ws-cm .cm-editor', { timeout: 30000 });
    chk('the lesson\'s "Build it" with no step opens where they left off: step 2', /\/2$/.test(new URL(P.url()).pathname) && /Step 2/.test(await P.innerText('#ws-step-h')));

    console.log('real tools: Emmet and the console');
    await setCode(P, '<main>\n</main>');
    await P.click('.ws-cm .cm-line >> nth=0');
    await P.keyboard.press('End');
    await P.keyboard.press('Enter');
    await P.keyboard.type('ul>li*2');
    await P.keyboard.press('Tab');
    const em = await editorText(P);
    chk('Emmet: ul>li*2 then Tab becomes a list with two items', /<ul>\s*<li><\/li>\s*<li><\/li>\s*<\/ul>/.test(em));
    if (!/<ul>/.test(em)) console.error(em);
    await P.context().close();

    const rpg = wsJson(RPG);
    const at = rpg.steps.findIndex(s => s.files['script.js']) + 1;
    const R = await open('/learn/lesson/WSU-RPG/build/' + at);
    await R.waitForSelector('.ws-cm .cm-editor', { timeout: 60000 });
    await R.click('.ws-tab:has-text("script.js")');
    await R.waitForSelector('.ws-cm .cm-editor', { timeout: 15000 });
    await setCode(R, 'console.log("hello from Tobi");\nnotAFunction();');
    await R.click('.ws-pane:has-text("Console")');
    await R.waitForFunction(() => /hello from Tobi/.test((document.querySelector('.ws-console') || {}).innerText || ''), null, { timeout: 20000 }).catch(() => {});
    const con = await R.innerText('.ws-console').catch(() => '');
    chk('the Console shows what the script printed', /hello from Tobi/.test(con));
    chk('…and the error, marked as one', (await R.$$('.ws-log.is-error')).length >= 1 && /notAFunction/.test(con));
    await shot(R, 'workshop-console');
    await R.context().close();

    console.log('the live sandbox policy (.htaccess), applied by the browser');
    /* php -S never reads .htaccess, so the policy the live site sends with the sandbox is applied here by hand —
       read from .htaccess itself, so this checks the real rule, not a copy of it. */
    const ht = fs.readFileSync(path.join(ROOT, '.htaccess'), 'utf8');
    const block = ht.slice(ht.indexOf('<Files "code-sandbox.html">'), ht.indexOf('</Files>', ht.indexOf('<Files "code-sandbox.html">')));
    const csp = (block.match(/Content-Security-Policy "([^"]+)"/) || [])[1] || '';
    const refp = (block.match(/Referrer-Policy "([^"]+)"/) || [])[1] || '';
    chk('the sandbox policy still allows no network but cdn.freecodecamp.org images, and sends no referrer',
      /default-src 'none'/.test(csp) && /img-src data: blob: https:\/\/cdn\.freecodecamp\.org;/.test(csp) && !/connect-src/.test(csp) && refp === 'no-referrer');
    const Q = await (async () => {
      const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
      await ctx.addCookies([{ name: 'ngg_sess', value: token, domain: '127.0.0.1', path: '/', httpOnly: true },
                            { name: 'ngg_csrf', value: 'e2e-csrf-token-0123456789', domain: '127.0.0.1', path: '/' }]);
      await ctx.route('**/assets/sandbox/code-sandbox.html*', r => r.fulfill({ status: 200, contentType: 'text/html; charset=utf-8',
        headers: { 'Content-Security-Policy': csp, 'Referrer-Policy': refp }, body: fs.readFileSync(path.join(ROOT, 'assets', 'sandbox', 'code-sandbox.html')) }));
      const p = await ctx.newPage();
      await p.goto(BASE + '/learn/lesson/WSU-GAL/build/7', { waitUntil: 'domcontentloaded' }); await waitForBoot(p);
      return p;
    })();
    await Q.waitForSelector('.ws-cm .cm-editor', { timeout: 60000 });
    const sandboxFrame = async () => { for (let i = 0; i < 60; i++) { const f = Q.frames().find(fr => /code-sandbox/.test(fr.url()) && fr !== Q.mainFrame()); if (f && await f.$('img').catch(() => null)) return f; await Q.waitForTimeout(250); } return null; };
    const sf = await sandboxFrame();
    const loaded = sf ? await sf.waitForFunction(() => { const i = document.querySelector('img'); return i && i.complete && i.naturalWidth > 0; }, null, { timeout: 20000 }).then(() => true).catch(() => false) : false;
    chk('under the live policy, the photo gallery\'s picture shows in the preview', loaded);
    const blocked = sf ? await sf.evaluate(() => fetch('https://cdn.freecodecamp.org/curriculum/news-author-page/authors.json').then(() => 'fetched', () => 'blocked')) : '';
    chk('…while a script still cannot fetch anything, even from that host', blocked === 'blocked');
    await Q.context().close();

    console.log('when the editor cannot load');
    const F = await open('/learn/lesson/WSU-CAFE/build/1', { noEditor: true });
    await F.waitForSelector('textarea.ws-editor', { timeout: 60000 });
    await F.waitForTimeout(800);
    chk('a plain text box takes its place, with the same code', (await F.$$('.ws-cm')).length === 0 && (await F.inputValue('textarea.ws-editor')) === filesOf(cafe, cafe.steps[0].files)['index.html']);
    await F.fill('textarea.ws-editor', filesOf(cafe, cafe.steps[1].files)['index.html']);
    await F.click('.ws-acts .lp-btn:has-text("Check")');
    await F.waitForSelector('.ws-done', { timeout: 30000 });
    chk('…and the step can still be passed', true);
    await F.context().close();

    console.log('on a phone');
    const M = await open('/learn/lesson/WSU-CAFE/build/1', { phone: true });
    await M.waitForSelector('.ws-cm .cm-editor', { timeout: 60000 });
    await M.waitForTimeout(500);
    const over = await M.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    chk('nothing overflows sideways at 390px', over <= 1);
    chk('a phone shows the code first, with a switch to the page', await M.isVisible('.ws-cm') && !(await M.isVisible('.ws-preview')));
    await M.click('.ws-sw:has-text("Your page")');
    chk('…which shows the page instead of the code, and Check stays in reach', await M.isVisible('.ws-preview') && !(await M.isVisible('.ws-cm')) && await M.isVisible('.ws-acts .lp-btn:has-text("Check")'));
    await M.click('.ws-sw:has-text("Code")');
    await shot(M, 'workshop-phone');
    await M.context().close();

    chk('no page errors anywhere', errs.length === 0);
    if (errs.length) console.error(errs.slice(0, 5).join('\n'));
  } catch (e) {
    failed++; console.error('  ✗ harness error: ' + (e && e.stack || e));
  } finally {
    try { browser && await browser.close(); } catch (_) {}
    cleanup();
    console.log(`\n${failed ? '❌ FAIL' : '✅ PASS'}: ${passed} passed, ${failed} failed (workshop player)`);
    process.exit(failed ? 1 : 0);
  }
})();
