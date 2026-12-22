#!/usr/bin/env node
/* ============================================================================
   Study hours (/learn/hour · domain/study-hours.php), end to end: real PHP
   server, a real member session, driven the way a child would.

     · First visit asks the CHILD for their class when the record has none, then
       offers each subject's national-curriculum topics (NERDC) for that class,
       with "something else" typed; saves the topics and the times.
     · Starting the hour shows the COLD RECALL first; the answer key never
       reaches the page.
     · Pasting is blocked and said so; a recall too short is sent back with
       what they wrote kept; a real answer is marked and the meters move.
     · Stopping early is honest: the hour is saved as started, not counted.

   Completing a whole hour needs the server's clock to pass, so that path is
   pinned in api/tests/run.php with a controlled clock.

   Run:  node tests/study-hours.test.js
   ========================================================================== */
'use strict';
const { execSync, spawn } = require('child_process');
const { waitForServer, waitForBoot } = require('./_serve');
const fs = require('fs'), path = require('path'), os = require('os');

const ROOT = path.resolve(__dirname, '..');
const PORT = process.env.SHR_PORT || '8391';
const BASE = 'http://127.0.0.1:' + PORT;
const CFG = path.join(ROOT, 'api', 'config.php');
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'ngg-shr-'));
const DB = path.join(TMP, 'ngg.db');
let _seq = 0;
function php(snippet) {
  const f = path.join(TMP, `s${++_seq}.php`);
  fs.writeFileSync(f, `<?php $GLOBALS['CONFIG']=require ${JSON.stringify(CFG)}; require ${JSON.stringify(ROOT + '/api/_lib/bootstrap.php')};\n` + snippet);
  return execSync('php ' + JSON.stringify(f), { cwd: ROOT }).toString().trim();
}
function loadChromium() { for (const m of [process.env.PLAYWRIGHT_MODULE, 'playwright', 'playwright-core'].filter(Boolean)) { try { return require(m).chromium; } catch (_) {} } return null; }
let passed = 0, failed = 0;
const chk = (m, c, extra) => { if (c) { passed++; console.log('  ✓ ' + m); } else { failed++; console.error('  ✗ FAIL: ' + m + (extra ? ' — ' + extra : '')); } };
let server, browser;
function cleanup() { try { if (server) process.kill(-server.pid); } catch (_) {} try { fs.unlinkSync(CFG); } catch (_) {} try { fs.rmSync(TMP, { recursive: true, force: true }); } catch (_) {} }
const sleep = ms => new Promise(r => setTimeout(r, ms));

(async () => {
  const chromium = loadChromium();
  if (!chromium) { console.log('⏭  study hours: skipped (playwright not installed)'); process.exit(0); }
  if (fs.existsSync(CFG)) { console.error('api/config.php already exists — refusing to overwrite. Move it aside and re-run.'); process.exit(2); }
  fs.writeFileSync(CFG, `<?php return [
    'db' => ['dsn' => '', 'sqlite_path' => ${JSON.stringify(DB)}],
    'mail' => ['from_name' => 'NGG', 'from_email' => 'no-reply@example.org', 'reply_to' => '', 'smtp' => ['host' => '']],
    'app_origin' => ${JSON.stringify(BASE)}, 'cookie_secret' => 'shr_e2e_secret_hours_0123456789abcdefg',
    'cookie_secure' => false, 'cookie_name' => 'ngg_sess', 'cookie_domain' => '', 'cookie_samesite' => 'Lax',
    'cache_dir' => ${JSON.stringify(path.join(TMP, 'cache'))}, 'rate_limits' => ['default' => ['max' => 100000, 'window' => 60]], 'cache_ttl' => ['default' => 0],
    'session_ttl' => 604800, 'kiosk_ttl' => 43200, 'session_idle' => ['admin' => 1800, 'member' => 43200, 'kiosk' => 43200], 'webcron' => ['enabled' => false], 'ai' => ['enabled' => false], 'debug' => false,
  ];\n`);
  try {
    // Every day owed and quiet hours of one minute, so the test runs whatever the hour or the weekday.
    php(`$now = now_iso(); db_insert('members', ['memberId' => 'NGG-SHR-1', 'fullName' => 'Tobi Adeyemi', 'email' => 'tobi@example.org', 'type' => 'NGG', 'status' => 'active', 'role' => 'member', 'centre' => 'Egbeda', 'createdAt' => $now, 'updatedAt' => $now]);
         setting_set('study_hours', ['weekdays' => [1,2,3,4,5], 'weekdayMinutes' => 30, 'quietFrom' => '23:59', 'quietTo' => '00:00', 'defaultWeekday' => '00:30', 'defaultWeekend' => '00:30'], 'test'); echo 'ok';`);
    server = spawn('php', ['-S', '127.0.0.1:' + PORT, '-t', ROOT], { cwd: ROOT, detached: true, stdio: 'ignore' });
    await waitForServer(BASE);
    browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || require('./_responsive-probe').chromiumPath(require('fs')) });
    const ctx = await browser.newContext({ viewport: { width: 1100, height: 900 } });
    const tok = php(`echo session_issue(db_row("SELECT * FROM members WHERE memberId = 'NGG-SHR-1'"), false);`);
    await ctx.addCookies([{ name: 'ngg_sess', value: tok, domain: '127.0.0.1', path: '/', httpOnly: true }, { name: 'ngg_csrf', value: 'e2e-csrf-token-0123456789', domain: '127.0.0.1', path: '/' }]);
    const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(String(e).slice(0, 200)));
    const bodies = []; p.on('response', async r => { if (r.url().includes('/member/study-hours.php')) { try { bodies.push(await r.text()); } catch (_) {} } });

    // ── First visit: the child says their class (the record has none), then picks this week's topics ──
    await p.goto(BASE + '/learn/hour', { waitUntil: 'domcontentloaded' }); await waitForBoot(p);
    await p.waitForSelector('h1.lrn-lesson-title', { timeout: 60000 });
    chk('a record with no class asks the child for it first', /Which class are you in/.test(await p.innerText('h1.lrn-lesson-title')));
    await p.selectOption('.lrn-hour-time select', 'JSS 1');
    await p.click('button[type=submit]:has-text("Save my class")');
    await p.waitForFunction(() => /Set up your study hours/.test((document.querySelector('h1.lrn-lesson-title') || {}).textContent || ''), null, { timeout: 15000 });
    chk('then the setup names the class and where it came from', /Class: JSS 1 · from your profile/.test(await p.innerText('.lrn-hour-class')));
    const rows = await p.$$('.lrn-hour-row');
    const sels0 = await rows[0].$$('select');
    const subj0 = await sels0[0].evaluate(s => s.value);
    const topicOpts = sels0[1] ? await sels0[1].evaluate(s => Array.from(s.options).map(o => o.textContent)) : [];
    chk('each subject offers its class\'s national-curriculum topics, in order, with a suggested one', subj0 === 'Mathematics'
        && topicOpts.some(o => /^\d+\. Fractions$/.test(o)) && topicOpts.some(o => /school is about here/.test(o)) && /Something else/.test(topicOpts[topicOpts.length - 1]), topicOpts.slice(0, 6).join(' | '));
    await sels0[1].selectOption(String(topicOpts.findIndex(o => /^\d+\. Fractions$/.test(o))));
    await (await rows[1].$$('select'))[1].selectOption('-1');
    await (await (await p.$$('.lrn-hour-row'))[1].$('input')).fill('Reading for meaning');
    await p.click('button[type=submit]:has-text("Save")');
    await p.waitForSelector('#lh-topics', { timeout: 15000 });
    chk('a picked topic and a typed one are both saved and shown', /Fractions/.test(await p.innerText('.lrn-hour-topics')) && /Reading for meaning/.test(await p.innerText('.lrn-hour-topics')));
    chk('with no AI the child is told how marking works', /without AI/.test(await p.innerText('body')));
    const today = await p.innerText('body'); chk('today\'s hour is waiting, not started', /Not started/i.test(await p.innerText('.lrn-hour-today').catch(() => '')), today.slice(0, 400));

    // ── The hour: cold recall first ──
    await p.click('button:has-text("Start my study hour")');
    await p.waitForSelector('.lrn-hour-q textarea', { timeout: 30000 });
    const q1 = await p.innerText('.lrn-hour-q'); chk('the hour opens on the cold recall of this week\'s lesson', /from memory/i.test(q1) && /Fractions/.test(q1), q1.slice(0, 300));

    await p.evaluate(() => { const ta = document.querySelector('.lrn-hour-q textarea'); const dt = new DataTransfer(); dt.setData('text/plain', 'copied from somewhere else entirely'); ta.dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true })); });
    await p.waitForSelector('.lrn-hour-flag', { timeout: 5000 });
    chk('pasting is blocked and the child is told why', /Pasting is off/.test(await p.innerText('.lrn-hour-flag')) && (await p.inputValue('.lrn-hour-q textarea')) === '');

    await sleep(4500);
    await p.type('.lrn-hour-q textarea', 'fractions are parts', { delay: 10 });
    await p.click('button:has-text("Check")');
    await p.waitForFunction(() => /at least/.test((document.querySelector('.lrn-hour-flag') || {}).innerText || ''), null, { timeout: 15000 });
    chk('a recall too short is sent back, and what they wrote is kept', /fractions are parts/.test(await p.inputValue('.lrn-hour-q textarea')));

    await p.type('.lrn-hour-q textarea', ' of a whole. To add them you make the bottoms the same first and then add the tops, and 0.5 is one half.', { delay: 25 });
    await sleep(30000);   // ~27 words: the server refuses a long answer faster than a person types (about 60 a minute)
    await p.click('button:has-text("Check")');
    await p.waitForSelector('.lrn-hour-res', { timeout: 30000 });
    const res = await p.innerText('.lrn-hour-res');
    chk('a typed recall is marked and scored', /recall \d+%/i.test(res), res.slice(0, 160));
    chk('the meters show the answer counted', /Recall \d+%/.test(await p.innerText('.lrn-hour-meters')) && /1 of \d+ answers/.test(await p.innerText('.lrn-hour-meters')));
    await p.click('.lrn-hour-res button:has-text("Next")');
    await p.waitForSelector('.lrn-hour-q', { timeout: 15000 });
    chk('the next item follows: typed, or a Lab question\'s own choices (never a radio quiz)', (await p.$$('.lrn-hour-q input[type=radio]')).length === 0
        && ((await p.$('#lh-ans')) !== null || (await p.$$('.lrn-hour-choice')).length >= 2));
    const items = bodies.map(b => { try { return JSON.parse(b); } catch (_) { return {}; } }).map(j => j.item).filter(Boolean);
    chk('no answer key ever reached the page', items.length >= 2 && items.every(i => !('key' in i) && !('accept' in i) && !('why' in i)) && bodies.every(b => !/"accept"\s*:/.test(b)), String(items.length));

    // ── Stopping early is honest ──
    await p.click('button:has-text("Stop for now")');
    await p.waitForSelector('#lh-today', { timeout: 15000 });
    const early = await p.innerText('.lrn-hour-today');
    chk('stopping early saves it as started, and it does not count', /Started, not finished/i.test(early) && /more minutes of answering/i.test(early), early.slice(0, 300));
    const row = JSON.parse(php(`echo json_encode(db_row("SELECT status, attempts, recallScore FROM study_hours_log WHERE memberId = 'NGG-SHR-1'"));`));
    chk('the server holds the same verdict', row.status === 'partial' && Number(row.attempts) === 1 && Number(row.recallScore) >= 0, JSON.stringify(row));

    // ── Phone width ──
    await p.setViewportSize({ width: 390, height: 844 });
    await p.goto(BASE + '/learn/hour', { waitUntil: 'domcontentloaded' }); await p.waitForSelector('#lh-today', { timeout: 60000 });
    chk('no sideways scroll at phone width', await p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1));
    chk('no page errors', errs.length === 0, errs.join(' | '));
  } catch (e) { failed++; console.error('  ✗ FAIL: ' + (e && e.stack || e)); }
  finally { try { if (browser) await browser.close(); } catch (_) {} cleanup(); }
  console.log(`\n${failed ? '❌' : '✅'} study hours: ${passed} passed, ${failed} failed`);
  process.exit(failed ? 1 : 0);
})();
