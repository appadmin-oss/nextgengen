#!/usr/bin/env node
/* ============================================================================
   The Member Handbook (/handbook), end to end: real PHP server, real screens.

   The figures on it are the settings', read when the page opens: a family sees
   today's fees and fines, a fine changed by staff is on the page at the next
   read, and the two editions (at a centre, NGG Online) each show only their own
   rules, chosen in the address so a shared link says which.

   Run:  node tests/handbook.test.js
   ========================================================================== */
'use strict';

const { execSync, spawn } = require('child_process');
const { waitForServer, waitForBoot } = require('./_serve');
const fs = require('fs');
const path = require('path');
const os = require('os');

const ROOT = path.resolve(__dirname, '..');
const PORT = process.env.HB_PORT || '8297';
const BASE = 'http://127.0.0.1:' + PORT;
const CFG = path.join(ROOT, 'api', 'config.php');
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'ngg-hb-'));
const DB = path.join(TMP, 'ngg.db');
const SHOTS = path.join(ROOT, 'tests', 'screens', 'handbook');

let _seq = 0;
function php(snippet) {
  const code = `<?php $GLOBALS['CONFIG']=require ${JSON.stringify(CFG)};require ${JSON.stringify(ROOT + '/api/_lib/bootstrap.php')};db_conn();\n` + snippet;
  const f = path.join(TMP, `s${++_seq}.php`);
  fs.writeFileSync(f, code);
  return execSync('php ' + JSON.stringify(f), { cwd: ROOT }).toString().trim();
}
function loadChromium() {
  for (const m of [process.env.PLAYWRIGHT_MODULE, 'playwright', 'playwright-core'].filter(Boolean)) { try { return require(m).chromium; } catch (_) {} }
  return null;
}
let server, browser;
function cleanup() {
  try { if (server) process.kill(-server.pid); } catch (_) { try { server && server.kill(); } catch (_) {} }
  try { fs.unlinkSync(CFG); } catch (_) {}
  try { fs.rmSync(TMP, { recursive: true, force: true }); } catch (_) {}
}
let passed = 0, failed = 0;
const chk = (m, cond) => { if (cond) { passed++; console.log('  ✓ ' + m); } else { failed++; console.error('  ✗ FAIL: ' + m); } };

(async () => {
  const chromium = loadChromium();
  if (!chromium) { console.log('⏭  handbook: skipped (playwright not installed)'); process.exit(0); }
  if (fs.existsSync(CFG)) { console.error('api/config.php already exists — refusing to overwrite. Move it aside and re-run.'); process.exit(2); }
  fs.writeFileSync(CFG, `<?php return [
    'db' => ['dsn' => '', 'sqlite_path' => ${JSON.stringify(DB)}],
    'mail' => ['from_name' => 'NGG', 'from_email' => 'no-reply@example.org', 'reply_to' => 'next@afrovanguard.org.ng', 'smtp' => ['host' => ''], 'test_sink' => ${JSON.stringify(path.join(TMP, 'mails.jsonl'))}],
    'app_origin' => ${JSON.stringify(BASE)},
    'cookie_secret' => 'hb_test_secret_0123456789abcdefghijk',
    'cookie_secure' => false, 'cookie_name' => 'ngg_sess', 'cookie_domain' => '', 'cookie_samesite' => 'Lax',
    'cache_dir' => ${JSON.stringify(path.join(TMP, 'cache'))},
    'rate_limits' => ['default' => ['max' => 100000, 'window' => 60]],
    'cache_ttl' => ['default' => 0],
    'session_ttl' => 604800, 'kiosk_ttl' => 43200,
    'session_idle' => ['admin' => 1800, 'member' => 43200, 'kiosk' => 43200],
    'webcron' => ['enabled' => false], 'ai' => ['enabled' => false], 'debug' => false,
  ];\n`);
  try {
    php(`db_migrate(db_conn());
      fees_settings_save(['enabled' => true, 'membershipFee' => 12000, 'monthlyDues' => 2000, 'onlineMonthly' => 15000], 'test');
      $P = policy_settings(); $P['member']['enabled'] = true; $P['member']['lateBands'] = [['from' => '09:30', 'fine' => 500, 'jumps' => 3]]; $P['member']['reviewFrom'] = '10:00';
      policy_settings_save($P, 'test');`);
    server = spawn('php', ['-S', '127.0.0.1:' + PORT, '-t', ROOT, path.join(ROOT, '_router.php')], { cwd: ROOT, detached: true, stdio: 'ignore' });
    await waitForServer(BASE);
    const d = fs.existsSync('/opt/pw-browsers') && fs.readdirSync('/opt/pw-browsers').find(x => /^chromium-\d+$/.test(x));
    browser = await chromium.launch(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : d ? { executablePath: require('./_responsive-probe').chromiumPath(require('fs')) } : {});
    fs.mkdirSync(SHOTS, { recursive: true });

    const phone = await (await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true })).newPage();
    const errs = []; phone.on('pageerror', e => errs.push(String(e).slice(0, 200)));
    await phone.goto(BASE + '/handbook', { waitUntil: 'domcontentloaded' });
    await waitForBoot(phone);
    const up = await phone.waitForSelector('.hb-facts', { timeout: 60000 }).then(() => true, () => false);
    const body = up ? await phone.innerText('.pol-doc') : '';
    chk('the centre edition opens with today\'s fees, read from the settings', up && /₦12,000/.test(body) && /₦2,000 a month/.test(body));
    chk('lateness is the rulebook\'s: from 9:30 am until 10:00 am, the fine and the exercise', /Arriving from 9:30 am until 10:00 am: a ₦500 fine and 3 frog jumps/.test(body));
    chk('it says when it was last updated and that families are emailed about changes', /Updated \d{1,2} \w+ \d{4}/.test(body) && /we email you/i.test(body));
    chk('the courses, the levels and the values are there', /G · Grand Member/.test(body) && /Accountability/.test(body));
    await phone.waitForFunction(() => { const b = document.getElementById('ngg-boot'); return !b || getComputedStyle(b).opacity === '0' || b.classList.contains('gone'); }, null, { timeout: 15000 }).catch(() => {});
    await phone.screenshot({ path: path.join(SHOTS, 'phone-centre.png') });

    await phone.click('.hb-tabs button:has-text("NGG Online")');
    const online = await phone.waitForFunction(() => /₦15,000 a month/.test(document.querySelector('.pol-doc').innerText), null, { timeout: 20000 }).then(() => true, () => false);
    const ob = await phone.innerText('.pol-doc');
    chk('NGG Online shows the online fee and none of the centre\'s penalties, and the address says so', online && !/frog jumps/.test(ob) && /edition=online/.test(phone.url())
      && await phone.getAttribute('.hb-tabs button:has-text("NGG Online")', 'aria-pressed') === 'true');
    await phone.screenshot({ path: path.join(SHOTS, 'phone-online.png') });

    php(`$P = policy_settings(); $P['member']['lateBands'][0]['fine'] = 800; policy_settings_save($P, 'test');`);
    await phone.goto(BASE + '/handbook', { waitUntil: 'domcontentloaded' });
    await waitForBoot(phone);
    chk('a fine staff change is on the page at the next read', await phone.waitForFunction(() => /a ₦800 fine/.test((document.querySelector('.pol-doc') || {}).innerText || ''), null, { timeout: 30000 }).then(() => true, () => false));

    const desk = await (await browser.newContext({ viewport: { width: 1280, height: 900 }, deviceScaleFactor: 1 })).newPage();
    desk.on('pageerror', e => errs.push(String(e).slice(0, 200)));
    await desk.goto(BASE + '/handbook', { waitUntil: 'domcontentloaded' });
    await waitForBoot(desk);
    chk('on a wide screen the contents run down the side', await desk.waitForSelector('.pol-toc a[href="#hb-penalties"]', { timeout: 60000 }).then(() => true, () => false));
    await desk.waitForFunction(() => { const b = document.getElementById('ngg-boot'); return !b || getComputedStyle(b).opacity === '0' || b.classList.contains('gone'); }, null, { timeout: 15000 }).catch(() => {});
    await desk.screenshot({ path: path.join(SHOTS, 'desktop-centre.png') });
    chk('no page errors', errs.length === 0);
    if (errs.length) console.error(errs.join('\n'));
  } catch (e) {
    failed++; console.error('  ✗ FAIL: threw — ' + (e && e.stack || e));
  } finally {
    try { await browser && browser.close(); } catch (_) {}
    cleanup();
  }
  console.log(`\nhandbook: ${passed} passed, ${failed} failed`);
  process.exit(failed ? 1 : 0);
})();
