#!/usr/bin/env node
/* ============================================================================
   NGG Online's attendance standard and the check after a live class (domain/online-standard.php), end to end:
   a real PHP server, an online member who joined a class that has ended, and the member portal's Saturday screen.

     · The month is shown against the standard (3 of every 4 classes).
     · The class just taken is waiting as a class check; it opens, asks its questions, and is marked when sent —
       with AI off, by plain rules.
     · The answer is stored, and the check leaves the list.

   Run:  node tests/online-standard-ui.test.js        SHOT_DIR=… also saves screenshots.
   ========================================================================== */
'use strict';
const { execSync, spawn } = require('child_process');
const { waitForServer, waitForBoot } = require('./_serve');
const fs = require('fs'), path = require('path'), os = require('os');

const ROOT = path.resolve(__dirname, '..');
const PORT = process.env.OSUI_PORT || '8398';
const BASE = 'http://127.0.0.1:' + PORT;
const CFG = path.join(ROOT, 'api', 'config.php');
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'ngg-osui-'));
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

(async () => {
  const chromium = loadChromium();
  if (!chromium) { console.log('⏭  online standard UI: skipped (playwright not installed)'); process.exit(0); }
  if (fs.existsSync(CFG)) { console.error('api/config.php already exists — refusing to overwrite. Move it aside and re-run.'); process.exit(2); }
  fs.writeFileSync(CFG, `<?php return [
    'db' => ['dsn' => '', 'sqlite_path' => ${JSON.stringify(DB)}],
    'mail' => ['from_name' => 'NGG', 'from_email' => 'no-reply@example.org', 'reply_to' => '', 'smtp' => ['host' => '']],
    'app_origin' => ${JSON.stringify(BASE)}, 'cookie_secret' => 'osui_e2e_secret_standard_0123456789abcd',
    'cookie_secure' => false, 'cookie_name' => 'ngg_sess', 'cookie_domain' => '', 'cookie_samesite' => 'Lax',
    'cache_dir' => ${JSON.stringify(path.join(TMP, 'cache'))}, 'rate_limits' => ['default' => ['max' => 100000, 'window' => 60]], 'cache_ttl' => ['default' => 0],
    'session_ttl' => 604800, 'kiosk_ttl' => 43200, 'session_idle' => ['admin' => 1800, 'member' => 43200, 'kiosk' => 43200], 'webcron' => ['enabled' => false], 'ai' => ['enabled' => false], 'debug' => false,
  ];\n`);
  try {
    // A class that began three hours ago and ran an hour; the member joined it five minutes in.
    const info = JSON.parse(php(`db_migrate(db_conn()); setting_set('fees', ['enabled' => false], 't');
      $t = time() - 3 * 3600; $L = online_lagos($t); $now = now_iso();
      db_insert('members', ['memberId' => 'NGG-OS-1', 'fullName' => 'Amara Okafor', 'email' => 'amara@example.org', 'type' => 'NGG', 'status' => 'active', 'role' => 'member',
        'centre' => online_centre_name(), 'dob' => '2013-04-04', 'createdAt' => gmdate('Y-m-d\\TH:i:s\\Z', time() - 40 * 86400), 'updatedAt' => $now]);
      db_insert('online_classes', ['classId' => 'OCL-OS-1', 'title' => 'Robotics live', 'course' => '', 'day' => $L->format('l'), 'startTime' => $L->format('H:i'), 'minutes' => 60,
        'url' => 'https://meet.jit.si/NGG-Test-os', 'startsOn' => $L->format('Y-m-d'), 'status' => 'active', 'createdAt' => $now]);
      db_insert('online_class_joins', ['classId' => 'OCL-OS-1', 'memberId' => 'NGG-OS-1', 'sessionDate' => $L->format('Y-m-d'), 'joinedAt' => gmdate('Y-m-d\\TH:i:s\\Z', $t + 300)]);
      echo json_encode(['centre' => online_centre_name(), 'date' => $L->format('Y-m-d')]);`));
    chk('the database has the NGG Online centre', !!info.centre, JSON.stringify(info));
    server = spawn('php', ['-S', '127.0.0.1:' + PORT, '-t', ROOT], { cwd: ROOT, detached: true, stdio: 'ignore' });
    await waitForServer(BASE);
    browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || require('./_responsive-probe').chromiumPath(require('fs')) });
    const SHOT_DIR = process.env.SHOT_DIR || '';
    const tok = php(`echo session_issue(db_row("SELECT * FROM members WHERE memberId = 'NGG-OS-1'"), false);`);
    for (const vp of [{ w: 390, h: 844, n: 'phone' }, { w: 1280, h: 900, n: 'desk' }]) {
      console.log(`\n── ${vp.n} (${vp.w}px) ──`);
      if (vp.n === 'desk') php(`db_exec("DELETE FROM online_class_checks WHERE memberId = 'NGG-OS-1'"); echo 1;`);
      const ctx = await browser.newContext({ viewport: { width: vp.w, height: vp.h }, deviceScaleFactor: SHOT_DIR ? 2 : 1, hasTouch: vp.w < 900, isMobile: vp.w < 900 });
      await ctx.addCookies([{ name: 'ngg_sess', value: tok, domain: '127.0.0.1', path: '/', httpOnly: true }, { name: 'ngg_csrf', value: 'e2e-csrf-token-0123456789', domain: '127.0.0.1', path: '/' }]);
      const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(String(e).slice(0, 300)));
      await p.goto(BASE + '/dashboard/saturday', { waitUntil: 'domcontentloaded' }); await waitForBoot(p);
      await p.waitForSelector('.mem-root .ui-app h1', { timeout: 90000 });
      const row = p.locator('.ui-list[aria-label="Class checks to answer"] .ui-row').first();
      const got = await row.waitFor({ timeout: 30000 }).then(() => true, () => false);
      const txt = await p.evaluate(() => document.querySelector('.mem-root').innerText);
      chk(vp.n + ': the month is shown against the standard of 3 in 4', /1 of 1 live classes this month/.test(txt) && /at least 3 of every 4 classes/.test(txt));
      chk(vp.n + ': an online member gets no centre day: no formation timetable, no days at the centre, no term count',
        !/The day\b|Days at the centre|Attended this term/.test(txt) && /Your live classes/.test(txt), txt.slice(0, 300));
      chk(vp.n + ': the class just taken waits as a class check', got && /Robotics live/.test(await row.innerText().catch(() => '')));
      if (SHOT_DIR) await p.screenshot({ path: path.join(SHOT_DIR, vp.n + '-saturday.png'), fullPage: true });
      await row.click();
      const form = p.locator('form[aria-label^="Class check"]');
      await form.waitFor({ timeout: 15000 });
      const send = form.locator('button:has-text("Send my answers")');
      chk(vp.n + ': it asks its questions, and Send waits until each is answered', (await form.locator('textarea').count()) === 2 && await send.isDisabled());
      const areas = form.locator('textarea');
      await areas.nth(0).fill('We learned that a robot follows a loop of sense, think and act, and that sensors turn light into numbers.');
      await areas.nth(1).fill('I want to understand servo motors better because ours kept jittering when we turned them.');
      if (SHOT_DIR) await p.screenshot({ path: path.join(SHOT_DIR, vp.n + '-check.png'), fullPage: true });
      await send.click();
      const score = await p.waitForFunction(() => /Your score/.test(document.querySelector('.mem-root').innerText), null, { timeout: 15000 }).then(() => true, () => false);
      const out = await p.evaluate(() => document.querySelector('.mem-root').innerText);
      chk(vp.n + ': sent, it is marked at once without AI: full marks for real answers', score && /100%/.test(out), out.slice(0, 200));
      if (SHOT_DIR) await p.screenshot({ path: path.join(SHOT_DIR, vp.n + '-score.png'), fullPage: true });
      const row2 = JSON.parse(php(`echo json_encode(db_row("SELECT pct, attended FROM online_class_checks WHERE memberId = 'NGG-OS-1'"));`));
      chk(vp.n + ': the answer is stored, as attended', row2 && Number(row2.pct) === 100 && Number(row2.attended) === 1);
      await p.locator('button:has-text("Back to class checks")').click();
      const empty = await p.waitForFunction(() => /No class check waiting/.test(document.querySelector('.mem-root').innerText), null, { timeout: 15000 }).then(() => true, () => false);
      chk(vp.n + ': and it leaves the list', empty);
      chk(vp.n + ': nothing sideways', await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
      chk(vp.n + ': no page errors', !errs.length, errs[0]);
      await ctx.close();
    }
  } catch (e) { failed++; console.error('  ✗ FAIL: ' + (e && e.stack || e)); }
  finally { try { if (browser) await browser.close(); } catch (_) {} cleanup(); }
  console.log(`\nonline standard UI: ${passed} passed, ${failed} failed`);
  process.exit(failed ? 1 : 0);
})();
