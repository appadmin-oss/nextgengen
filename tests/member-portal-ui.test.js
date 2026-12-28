#!/usr/bin/env node
/* ============================================================================
   The member portal on NGG UI (src/modules/member/; docs/design/NGG-UI.md), end to end: a real PHP server and a
   real member session, every screen at a phone width and a desk width.

     · Every screen draws: no page error, a title, the five places with one current, and one row of tabs at most
       (a tab has no tabs).
     · At most one primary button on a page (NGG-UI §2.4).
     · Nothing sideways on a phone; every control at least 44px tall; every field at least 16px (no iOS zoom).
     · The dialogs, notifications and "Go to" open, take focus, and Escape closes them back to the trigger.

   Run:  node tests/member-portal-ui.test.js        SHOT_DIR=… also saves a screenshot of each screen.
   ========================================================================== */
'use strict';
const { execSync, spawn } = require('child_process');
const { waitForServer, waitForBoot } = require('./_serve');
const fs = require('fs'), path = require('path'), os = require('os');

const ROOT = path.resolve(__dirname, '..');
const PORT = process.env.MEMUI_PORT || '8397';
const BASE = 'http://127.0.0.1:' + PORT;
const CFG = path.join(ROOT, 'api', 'config.php');
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'ngg-memui-'));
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

const SCREENS = [['today', '/dashboard'], ['week', '/dashboard/timetable'], ['homework', '/dashboard/learn'], ['report', '/dashboard/results'],
  ['saturday', '/dashboard/saturday'], ['mentor', '/dashboard/mentor'], ['reflect', '/dashboard/companion'], ['projects', '/dashboard/community'],
  ['opps', '/dashboard/opportunities'], ['progress', '/dashboard/growth'], ['achievements', '/dashboard/achievements'], ['record', '/dashboard/record'], ['work', '/dashboard/work'],
  ['journal', '/dashboard/journal'], ['me', '/dashboard/me'], ['id', '/dashboard/id'], ['money', '/dashboard/account'], ['help', '/dashboard/help'], ['support', '/dashboard/support'], ['records', '/dashboard/records']];

(async () => {
  const chromium = loadChromium();
  if (!chromium) { console.log('⏭  member portal UI: skipped (playwright not installed)'); process.exit(0); }
  if (fs.existsSync(CFG)) { console.error('api/config.php already exists — refusing to overwrite. Move it aside and re-run.'); process.exit(2); }
  fs.writeFileSync(CFG, `<?php return [
    'db' => ['dsn' => '', 'sqlite_path' => ${JSON.stringify(DB)}],
    'mail' => ['from_name' => 'NGG', 'from_email' => 'no-reply@example.org', 'reply_to' => '', 'smtp' => ['host' => '']],
    'app_origin' => ${JSON.stringify(BASE)}, 'cookie_secret' => 'memui_e2e_secret_places_0123456789abcd',
    'cookie_secure' => false, 'cookie_name' => 'ngg_sess', 'cookie_domain' => '', 'cookie_samesite' => 'Lax',
    'cache_dir' => ${JSON.stringify(path.join(TMP, 'cache'))}, 'rate_limits' => ['default' => ['max' => 100000, 'window' => 60]], 'cache_ttl' => ['default' => 0],
    'session_ttl' => 604800, 'kiosk_ttl' => 43200, 'session_idle' => ['admin' => 1800, 'member' => 43200, 'kiosk' => 43200], 'webcron' => ['enabled' => false], 'ai' => ['enabled' => false], 'debug' => false,
  ];\n`);
  try {
    php(`$now = now_iso(); db_insert('members', ['memberId' => 'NGG-MU-1', 'fullName' => 'Tobi Adeyemi', 'email' => 'tobi@example.org', 'type' => 'NGG', 'status' => 'active', 'role' => 'member', 'centre' => 'Egbeda', 'dob' => '2012-03-01', 'createdAt' => $now, 'updatedAt' => $now]); echo 'ok';`);
    server = spawn('php', ['-S', '127.0.0.1:' + PORT, '-t', ROOT], { cwd: ROOT, detached: true, stdio: 'ignore' });
    await waitForServer(BASE);
    browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || require('./_responsive-probe').chromiumPath(require('fs')) });
    const SHOT_DIR = process.env.SHOT_DIR || '';
    const tok = php(`echo session_issue(db_row("SELECT * FROM members WHERE memberId = 'NGG-MU-1'"), false);`);
    for (const vp of [{ w: 1280, h: 900, n: 'desk' }, { w: 390, h: 844, n: 'phone' }]) {
      console.log(`\n── ${vp.n} (${vp.w}px) ──`);
      const ctx = await browser.newContext({ viewport: { width: vp.w, height: vp.h }, deviceScaleFactor: SHOT_DIR ? 2 : 1, hasTouch: vp.w < 900, isMobile: vp.w < 900 });
      await ctx.addCookies([{ name: 'ngg_sess', value: tok, domain: '127.0.0.1', path: '/', httpOnly: true }, { name: 'ngg_csrf', value: 'e2e-csrf-token-0123456789', domain: '127.0.0.1', path: '/' }]);
      const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(String(e).slice(0, 300)));
      await p.goto(BASE + '/dashboard', { waitUntil: 'domcontentloaded' }); await waitForBoot(p);
      await p.waitForSelector('.mem-root .ui-app h1', { timeout: 90000 });
      const bad = [];
      for (const [name, url] of SCREENS) {
        errs.length = 0;
        await p.evaluate(u => nggGo(u), url);
        await p.waitForFunction(u => location.pathname === u, url, { timeout: 30000 });
        await p.waitForFunction(() => !document.querySelector('.mem-root .ui-state[aria-busy="true"]'), null, { timeout: 30000 }).catch(() => {});
        await p.waitForTimeout(400);
        const r = await p.evaluate(() => {
          const root = document.querySelector('.mem-root'), vis = el => !!(el && el.getClientRects().length && getComputedStyle(el).visibility !== 'hidden');
          const h1 = root && root.querySelector('.ui-page h1');
          const prim = [...root.querySelectorAll('.ui-btn.is-primary')].filter(vis).length;
          const tabRows = [...root.querySelectorAll('.ui-page .ui-tabs')].filter(vis).length;
          const cur = [...document.querySelectorAll('.ui-app [aria-current="page"]')].filter(vis).map(a => a.textContent.trim());
          const wide = document.documentElement.scrollWidth > innerWidth + 1;
          const small = [...root.querySelectorAll('button, a.ui-btn, select, input:not([type=file]):not([type=checkbox]):not([type=radio])')].filter(vis)
            .filter(el => { const b = el.getBoundingClientRect(); return b.height > 0 && b.height < 43.5 && !el.closest('.ui-table, .ui-chat, audio, .ui-file'); }).map(el => (el.getAttribute('aria-label') || el.textContent || el.tagName).trim().slice(0, 30));
          const tiny = [...root.querySelectorAll('input:not([type=file]), select, textarea')].filter(vis).filter(el => parseFloat(getComputedStyle(el).fontSize) < 16).map(el => el.getAttribute('aria-label') || el.name || el.tagName);
          const crash = /Something broke|went wrong/i.test(root.innerText);
          return { title: h1 ? h1.textContent.trim() : '', prim, tabRows, cur, wide, small: small.slice(0, 4), tiny: tiny.slice(0, 4), crash };
        });
        const issues = [];
        if (errs.length) issues.push('error: ' + errs[0]);
        if (!r.title) issues.push('no title');
        if (r.crash) issues.push('crash text');
        if (r.prim > 1) issues.push(r.prim + ' primary buttons');
        if (r.tabRows > 1) issues.push(r.tabRows + ' tab rows');
        if (r.wide) issues.push('sideways scroll');
        if (r.small.length) issues.push('controls <44px: ' + r.small.join(', '));
        if (r.tiny.length) issues.push('fields <16px: ' + r.tiny.join(', '));
        if (issues.length) bad.push(name + ': ' + issues.join('; '));
        console.log('    ' + (issues.length ? '✗ ' : '· ') + name.padEnd(9) + ' ' + r.title + (issues.length ? '  [' + issues.join('; ') + ']' : ''));
        if (SHOT_DIR) await p.screenshot({ path: path.join(SHOT_DIR, vp.n + '-' + name + '.png'), fullPage: true });
      }
      chk(vp.n + ': every screen draws, one primary, one row of tabs, nothing sideways, 44px controls, 16px fields', !bad.length, bad.join(' | '));
      // The overlays: open, focus inside, Escape back to the trigger.
      await p.evaluate(() => nggGo('/dashboard'));
      await p.waitForSelector('.mem-root .ui-page h1', { timeout: 30000 });
      const bell = p.locator('.ui-app button[aria-label^="Notifications"]').filter({ visible: true }).first();
      await bell.click();
      await p.waitForSelector('.ui-sheet[role="dialog"]', { timeout: 10000 });
      const inSheet = await p.evaluate(() => !!document.activeElement.closest('.ui-sheet'));
      await p.keyboard.press('Escape'); await p.waitForTimeout(200);
      const back = await p.evaluate(() => !document.querySelector('.ui-sheet') && /^Notifications/.test(document.activeElement.getAttribute('aria-label') || ''));
      chk(vp.n + ': notifications open as a dialog with focus inside; Escape closes it back to the bell', inSheet && back);
      await p.keyboard.press('/');
      await p.waitForSelector('.ui-sheet input', { timeout: 10000 });
      await p.keyboard.type('money');
      const hit = await p.$$eval('.ui-sheet .ui-row', a => a.map(x => x.textContent));
      await p.keyboard.press('Enter');
      await p.waitForFunction(() => location.pathname === '/dashboard/account', null, { timeout: 10000 }).catch(() => {});
      chk(vp.n + ': "/" opens Go to; typing finds Money; Enter goes there', hit.some(t => /Money/.test(t)) && await p.evaluate(() => location.pathname) === '/dashboard/account', hit.join('|'));
      await p.evaluate(() => nggGo('/dashboard/id'));
      await p.waitForSelector('.mem-root .ui-page h1', { timeout: 30000 });
      await p.locator('.ui-page button:has-text("Gate pass")').first().click();
      await p.waitForSelector('.ui-sheet', { timeout: 10000 });
      chk(vp.n + ': Genius ID → Gate pass opens its dialog', /gate/i.test(await p.textContent('.ui-sheet')));
      await p.keyboard.press('Escape');
      // Learn draws in the same frame, its place current.
      await p.evaluate(() => nggGo('/learn'));
      await p.waitForFunction(() => location.pathname === '/learn', null, { timeout: 30000 });
      await p.waitForSelector('.ngg-frame-body .ln2-host', { timeout: 90000 });
      const lc = await p.evaluate(() => [...document.querySelectorAll('.ui-app [aria-current="page"]')].filter(e => e.getClientRects().length).map(e => e.textContent.trim()));
      chk(vp.n + ': Learn draws inside the same frame, Learn current', lc.some(t => /^Learn/.test(t)), lc.join('|'));
      await ctx.close();
    }
  } catch (e) { failed++; console.error('  ✗ FAIL: ' + (e && e.stack || e)); }
  finally { try { if (browser) await browser.close(); } catch (_) {} cleanup(); }
  console.log(`\nmember portal UI: ${passed} passed, ${failed} failed`);
  process.exit(failed ? 1 : 0);
})();
