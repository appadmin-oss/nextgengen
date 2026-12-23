#!/usr/bin/env node
/* ============================================================================
   The member shell (src/modules/shell/ngg-shell.jsx; docs/design/PORTAL-STRUCTURE.md), end to end: a real PHP
   server and a real member session, moving the way a child does.

     · One registry: every tab's address maps back to its own place; old addresses land on their place.
     · The portal, Learn and the study tools draw the SAME five places (Today · Learn · School · Club · Me),
       one of them current, and an app's own sidebar or header is not drawn beside it.
     · Moving between them never reloads the page (a marker on window survives), and Back works across apps.
     · On a phone: the same five-tab bar everywhere, no second bar, nothing sideways.

   Run:  node tests/member-shell.test.js
   ========================================================================== */
'use strict';
const { execSync, spawn } = require('child_process');
const { waitForServer, waitForBoot } = require('./_serve');
const fs = require('fs'), path = require('path'), os = require('os');

const ROOT = path.resolve(__dirname, '..');
const PORT = process.env.SHELL_PORT || '8396';
const BASE = 'http://127.0.0.1:' + PORT;
const CFG = path.join(ROOT, 'api', 'config.php');
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'ngg-shell-'));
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
  if (!chromium) { console.log('⏭  member shell: skipped (playwright not installed)'); process.exit(0); }
  if (fs.existsSync(CFG)) { console.error('api/config.php already exists — refusing to overwrite. Move it aside and re-run.'); process.exit(2); }
  fs.writeFileSync(CFG, `<?php return [
    'db' => ['dsn' => '', 'sqlite_path' => ${JSON.stringify(DB)}],
    'mail' => ['from_name' => 'NGG', 'from_email' => 'no-reply@example.org', 'reply_to' => '', 'smtp' => ['host' => '']],
    'app_origin' => ${JSON.stringify(BASE)}, 'cookie_secret' => 'shell_e2e_secret_places_0123456789abcd',
    'cookie_secure' => false, 'cookie_name' => 'ngg_sess', 'cookie_domain' => '', 'cookie_samesite' => 'Lax',
    'cache_dir' => ${JSON.stringify(path.join(TMP, 'cache'))}, 'rate_limits' => ['default' => ['max' => 100000, 'window' => 60]], 'cache_ttl' => ['default' => 0],
    'session_ttl' => 604800, 'kiosk_ttl' => 43200, 'session_idle' => ['admin' => 1800, 'member' => 43200, 'kiosk' => 43200], 'webcron' => ['enabled' => false], 'ai' => ['enabled' => false], 'debug' => false,
  ];\n`);
  try {
    php(`$now = now_iso(); db_insert('members', ['memberId' => 'NGG-SH-1', 'fullName' => 'Tobi Adeyemi', 'email' => 'tobi@example.org', 'type' => 'NGG', 'status' => 'active', 'role' => 'member', 'centre' => 'Egbeda', 'dob' => '2012-03-01', 'createdAt' => $now, 'updatedAt' => $now]);
         setting_set('study_hours', ['weekdays' => [1,2,3,4,5], 'weekdayMinutes' => 30, 'quietFrom' => '23:59', 'quietTo' => '00:00', 'defaultWeekday' => '00:30', 'defaultWeekend' => '00:30'], 'test'); echo 'ok';`);
    server = spawn('php', ['-S', '127.0.0.1:' + PORT, '-t', ROOT], { cwd: ROOT, detached: true, stdio: 'ignore' });
    await waitForServer(BASE);
    browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || require('./_responsive-probe').chromiumPath(require('fs')) });
    /* SHOT_DIR=… takes screenshots for people to look at (at 2x), at the moments below; off by default. */
    const SHOT_DIR = process.env.SHOT_DIR || '';
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 }, deviceScaleFactor: SHOT_DIR ? 2 : 1 });
    const snap = async (name, pause) => { if (!SHOT_DIR) return; await p.waitForTimeout(pause || 1200); await p.screenshot({ path: require('path').join(SHOT_DIR, name + '.png') }); };
    const tok = php(`echo session_issue(db_row("SELECT * FROM members WHERE memberId = 'NGG-SH-1'"), false);`);
    await ctx.addCookies([{ name: 'ngg_sess', value: tok, domain: '127.0.0.1', path: '/', httpOnly: true }, { name: 'ngg_csrf', value: 'e2e-csrf-token-0123456789', domain: '127.0.0.1', path: '/' }]);
    const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(String(e).slice(0, 200)));
    const FIVE = 'Today|Learn|School|Club|Me';
    const side = () => p.$$eval('.mpc-side .mpc-nav .mpc-item', a => a.filter(x => x.offsetParent).map(x => x.getAttribute('title')).join('|'));
    const sideOn = () => p.$$eval('.mpc-side .mpc-item[aria-current="page"]', a => a.filter(x => x.offsetParent).map(x => x.getAttribute('title')));
    const sideClick = l => p.locator('.mpc-side .mpc-item[title="' + l + '"]').filter({ visible: true }).first().click();
    const at = re => p.waitForFunction(r => new RegExp(r).test(location.pathname), re.source, { timeout: 60000 });

    // ── The registry agrees with itself: every tab's address belongs to its own place and lights its own tab ──
    await p.goto(BASE + '/dashboard', { waitUntil: 'domcontentloaded' }); await waitForBoot(p);
    await p.waitForSelector('.mpc-side', { timeout: 60000 });
    const reg = await p.evaluate(() => NGG_MEMBER_PLACES.flatMap(pl => pl.tabs.map(t => { const h = nggMemberPlace(t[1]); return h.place.id === pl.id && h.tab === t[1] ? '' : t[1]; })).filter(Boolean));
    await p.waitForTimeout(1500); await snap('1-member-today');
    chk('every tab address maps back to its own place and tab', reg.length === 0, reg.join(', '));
    const old = await p.evaluate(() => [['/learn/hour', 'school'], ['/learn/plan', 'school'], ['/learn/curriculum', 'school'], ['/learn/lesson/U1', 'learn'], ['/study/lab/learn/MC-049', 'learn'], ['/dashboard/more', 'me'], ['/dashboard/records', 'me'], ['/learn/timetable', 'today'], ['/community', 'club']]
      .filter(([a, id]) => nggMemberPlace(a).place.id !== id).map(x => x[0]));
    chk('old and deep addresses land on the right place', old.length === 0, old.join(', '));
    chk('every place has at most five tabs, and there are five places', await p.evaluate(() => NGG_MEMBER_PLACES.length === 5 && NGG_MEMBER_PLACES.every(pl => pl.tabs.length <= 5)));

    // ── The portal draws the five places, Today lit ──
    chk('the portal\'s sidebar is the five places', (await side()) === FIVE, await side());
    chk('…with Today as the one current place', JSON.stringify(await sideOn()) === '["Today"]', JSON.stringify(await sideOn()));
    await p.evaluate(() => { window.__noReload = 1; });

    // ── Learn: the same menu, no page load ──
    await sideClick('Learn'); await at(/^\/learn$/); await p.waitForSelector('.ngg-frame .ln2-host', { timeout: 60000 });
    chk('Learn opens without reloading the page', await p.evaluate(() => window.__noReload === 1));
    chk('Learn draws the same five places, Learn lit', (await side()) === FIVE && JSON.stringify(await sideOn()) === '["Learn"]', (await side()) + ' / ' + JSON.stringify(await sideOn()));
    chk('Learn\'s own sidebar is not drawn (one menu, not two)', await p.$$eval('.ln2-host aside.side', a => a.every(x => !x.offsetParent)));
    await snap('2-member-learn-lessons', 2500);
    chk('Learn\'s tabs are Lessons, Homework, Review, Labs & tools, Notes', (await p.$$eval('.ngg-ptab', a => a.map(x => x.textContent.trim()).join('|'))) === 'Lessons|Homework|Review|Labs & tools|Notes');

    // ── The study tools are Learn's tab, inside the same frame ──
    await p.click('.ngg-ptab:has-text("Labs & tools")'); await at(/^\/study\/labs/); await p.waitForSelector('.ngg-frame .stt-app', { timeout: 60000 });
    chk('the Labs open inside the member shell, without a reload', await p.evaluate(() => window.__noReload === 1) && JSON.stringify(await sideOn()) === '["Learn"]');
    chk('…and the study tools\' "← My NGG" header is not drawn', await p.$$eval('.stt-top', a => a.every(x => !x.offsetParent)));

    // ── School: its five tabs; the Report tab is a portal screen, still the same menu ──
    await sideClick('School'); await at(/^\/learn\/school$/); await p.waitForSelector('.ngg-ptabs[aria-label="School"]', { timeout: 60000 });
    chk('School shows its five tabs', (await p.$$eval('.ngg-ptab', a => a.map(x => x.textContent.trim()).join('|'))) === 'Study hour|Curriculum|My school|My plan|Report');
    await p.click('.ngg-ptab:has-text("Report")'); await at(/^\/dashboard\/results$/);
    await p.waitForFunction(() => [...document.querySelectorAll('.mpc-side .mpc-item[aria-current="page"]')].some(x => x.title === 'School'), null, { timeout: 60000 });
    chk('the school report is in School, in the portal, without a reload', await p.evaluate(() => window.__noReload === 1)
      && /Report/.test(await p.innerText('nav[aria-label="School"] [aria-current="true"]')));

    // ── Club and Me ──
    await sideClick('Club'); await at(/^\/dashboard\/saturday$/);
    chk('Club opens on Saturday', JSON.stringify(await sideOn()) === '["Club"]');
    await sideClick('Me'); await at(/^\/dashboard\/growth$/);
    chk('Me opens on Progress', JSON.stringify(await sideOn()) === '["Me"]' && /Progress/.test(await p.innerText('nav[aria-label="Me"] [aria-current="true"]')));

    // ── Back goes back, across apps ──
    await p.goBack(); await at(/^\/dashboard\/saturday$/); await p.goBack(); await at(/^\/dashboard\/results$/);
    await p.goBack(); await at(/^\/learn\/school$/); await p.waitForSelector('.ngg-frame .ln2-host', { timeout: 60000 });
    chk('the browser\'s Back moves through the places, across apps, without a reload', await p.evaluate(() => window.__noReload === 1) && JSON.stringify(await sideOn()) === '["School"]');

    // ── A tab's own pages: a second row, only while the tab is open, and nothing that was in the menu goes missing ──
    await p.goto(BASE + '/dashboard/help', { waitUntil: 'domcontentloaded' }); await p.waitForSelector('.m9-app .ngg-psubs', { timeout: 60000 });
    chk('Me → Help shows its pages: Help, Ask NGG, My requests', (await p.$$eval('.ngg-psub', a => a.map(x => x.textContent.trim()).join('|'))) === 'Help|Ask NGG|My requests');
    await p.evaluate(() => { window.__noReload = 1; });
    await p.click('.ngg-psub:has-text("My requests")'); await at(/^\/dashboard\/records$/);
    chk('…and My requests opens with Help still the lit tab', /Help/.test(await p.innerText('nav[aria-label="Me"] [aria-current="true"]')) && /My requests/.test(await p.innerText('.ngg-psub.is-on')));
    await p.click('nav[aria-label="Me"] button:has-text("Genius ID")'); await at(/^\/dashboard\/me$/); await p.waitForSelector('.ngg-psubs', { timeout: 30000 });
    chk('Genius ID has Money as its own page for a member who handles money', (await p.$$eval('.ngg-psub', a => a.map(x => x.textContent.trim()).join('|'))) === 'Profile & ID card|Money');
    await p.click('nav[aria-label="Me"] button:has-text("Progress")'); await at(/^\/dashboard\/growth$/);
    chk('a tab without pages has no second row', (await p.$$('.ngg-psubs')).length === 0);
    const every = await p.evaluate(() => NGG_MEMBER_PLACES.flatMap(pl => pl.tabs.flatMap(t => [t[1]].concat((t[3] || []).map(x => x[1])))));
    chk('every screen the old menu had is in the new one (money, Ask NGG, requests, Community, Design Studio)', ['/dashboard/account', '/dashboard/support', '/dashboard/records', '/community', '/studio/design'].every(x => every.includes(x)));
    chk('moving through the pages did not reload the page', await p.evaluate(() => window.__noReload === 1));

    // ── One Today: the study hour is on it, and the other apps' homes are not called Today ──
    await p.goto(BASE + '/dashboard', { waitUntil: 'domcontentloaded' }); await p.waitForSelector('section.m9sh:not(.is-wait)', { timeout: 60000 });
    const sh = await p.innerText('section.m9sh');
    chk('Today shows today\'s study hour, with the week\'s count', /Study hour/.test(sh) && /hours done this week/.test(sh), sh.slice(0, 200));
    await p.evaluate(() => { window.__noReload = 1; });
    await p.click('section.m9sh .m9sh-btn'); await at(/^\/learn\/school$/);
    chk('…and its button opens School → Study hour without a reload', await p.evaluate(() => window.__noReload === 1) && /Study hour/.test(await p.innerText('.ngg-ptab.is-on')));
    chk('Learn\'s landing page is called Lessons, not a second "This week" home', await p.evaluate(() => { const L = NGG_MEMBER_PLACES.find(x => x.id === 'learn'); return L.tabs[0][0] === 'Lessons'; })
      && await (async () => { await sideClick('Learn'); await at(/^\/learn$/); await p.waitForSelector('.ngg-frame .ln2-host h1', { timeout: 60000 }); return (await p.innerText('.ngg-frame .ln2-host h1')).trim() === 'Lessons'; })());
    await p.click('.ngg-ptab:has-text("Labs & tools")'); await at(/^\/study\/labs/); await p.waitForSelector('.ngg-frame .stt-tabs', { timeout: 60000 });
    const stt = await p.$$eval('.stt-tabs .stt-tab', a => a.map(x => x.innerText.trim()).join('|'));
    chk('the study tools\' own home is Focus, last, inside the shell (one Today)', stt === 'Labs|Tools|Focus', stt);

    // ── Learn holds its revision: flashcards and the quiz are Review's pages, the summariser is Notes' ──
    await p.goto(BASE + '/learn/review', { waitUntil: 'domcontentloaded' }); await p.waitForSelector('.ngg-frame .ngg-psubs', { timeout: 60000 });
    chk('Review\'s pages are Practise, Flashcards and Quiz me', (await p.$$eval('.ngg-psub', a => a.map(x => x.textContent.trim()).join('|'))) === 'Practise|Flashcards|Quiz me');
    await p.evaluate(() => { window.__noReload = 1; });
    await p.click('.ngg-psub:has-text("Flashcards")'); await at(/^\/study\/revise$/);
    await p.waitForSelector('.ngg-frame .stt-app', { timeout: 60000 });
    chk('…Flashcards open in the study tools, Review still the lit tab, without a reload',
      await p.evaluate(() => window.__noReload === 1) && /Review/.test(await p.innerText('.ngg-ptab.is-on')) && /Flashcards/.test(await p.innerText('.ngg-psub.is-on')));
    chk('…and the study tools draw no second row of tabs over them', (await p.$$('.ngg-frame .stt-tabs')).length === 0 && (await p.$$('.ngg-frame .stt-subtabs')).length === 0);
    await p.goto(BASE + '/study/cards', { waitUntil: 'domcontentloaded' }); await p.waitForSelector('.ngg-frame .ngg-psubs', { timeout: 60000 });
    await snap('3-member-learn-review-flashcards');
    chk('an old flashcards address lands on Review → Flashcards', /Flashcards/.test(await p.innerText('.ngg-psub.is-on')));
    await p.goto(BASE + '/learn/notes', { waitUntil: 'domcontentloaded' }); await p.waitForSelector('.ngg-frame .ngg-psubs', { timeout: 60000 });
    chk('Notes holds Summarise notes as its own page', (await p.$$eval('.ngg-psub', a => a.map(x => x.textContent.trim()).join('|'))) === 'My notes|Summarise notes');
    await p.click('.ngg-ptab:has-text("Labs & tools")'); await at(/^\/study\/labs/); await p.waitForSelector('.ngg-frame .stt-tabs', { timeout: 60000 });
    chk('the study tools\' own tabs inside Learn are Labs, Tools and Focus (Revise lives in Review)', (await p.$$eval('.stt-tabs .stt-tab', a => a.map(x => x.innerText.trim()).join('|'))) === 'Labs|Tools|Focus');
    await p.goto(BASE + '/learn/labs', { waitUntil: 'domcontentloaded' }); await at(/^\/study\/labs/);
    chk('/learn/labs is the Labs\' one address: it opens them', true);

    // ── The Journal is Me → Journal (PORTAL-STRUCTURE.md step 5): its pages in the shell, the app in a frame ──
    await p.goto(BASE + '/dashboard/journal', { waitUntil: 'domcontentloaded' }); await waitForBoot(p);
    await p.waitForSelector('.ngg-psub', { timeout: 60000 });
    chk('Me → Journal has its pages in the shell: Entries, Journey, Write, Goals', (await p.$$eval('.ngg-psub', a => a.map(x => x.textContent.trim()).join('|'))) === 'Entries|Journey|Write|Goals');
    await p.evaluate(() => localStorage.setItem('ngg_aj_onb', '1'));   // the Journal's first-run welcome, already seen
    const loadsJ = await p.evaluate(() => (window.__jMark = 1));
    await p.click('.ngg-psub:has-text("Journey")'); await at(/^\/dashboard\/journal\/journey$/);
    const jf = await (await p.waitForSelector('iframe.m9-jframe-f', { timeout: 30000 })).contentFrame();
    await jf.waitForSelector('.aj-app', { timeout: 60000 });
    await snap('4-member-me-journal-journey', 2500);
    chk('Journey draws the Journal app inside the shell, with no page load', /Journey/.test(await p.innerText('.ngg-psub.is-on')) && await p.evaluate(() => window.__jMark) === loadsJ && !!(await p.$('.mpc-side')), await p.innerText('.ngg-psub.is-on').catch(e => String(e)));
    chk('…embedded: no menu of its own, no "My NGG" link back, no install prompt', !!(await jf.$('.aj-app.is-embed')) && await jf.evaluate(() => document.querySelectorAll('.aj-nav, .aj-rail, .aj-back-ngg').length === 0));
    chk('…and the help button is still on screen (the safeguarding door)', await jf.evaluate(() => { const b = document.querySelector('.aj-help-fab'); const r = b && b.getBoundingClientRect(); return !!r && r.width > 0 && r.bottom <= innerHeight && getComputedStyle(b).visibility !== 'hidden'; }));
    const frameEl = await p.$('iframe.m9-jframe-f');
    await p.click('.ngg-psub:has-text("Write")'); await at(/^\/dashboard\/journal\/write$/);
    await jf.waitForSelector('text=Today\'s reflection', { timeout: 30000 });
    await snap('5-member-me-journal-write', 2000);
    chk('Write opens the writer in the same frame — moved, not reloaded', await p.evaluate(f => f === document.querySelector('iframe.m9-jframe-f'), frameEl));
    await p.click('.ngg-psub:has-text("Goals")'); await at(/^\/dashboard\/journal\/goals$/);
    await jf.waitForSelector('.aj-head-center:has-text("GOALS")', { timeout: 30000 });
    await jf.click('button[aria-label="Back"]'); await at(/^\/dashboard\/journal\/journey$/);
    chk('a move inside the Journal moves the shell\'s page with it (Goals → Back lands on Journey)', /Journey/.test(await p.innerText('.ngg-psub.is-on')));
    await p.click('.ngg-psub:has-text("Entries")'); await at(/^\/dashboard\/journal$/);
    chk('Entries is the portal\'s own page again, with no frame', !(await p.$('iframe.m9-jframe-f')));

    // ── One Week: Learn's old timetable address forwards to it, and Back does not bounce ──
    await p.goto(BASE + '/learn/notes', { waitUntil: 'domcontentloaded' }); await p.waitForSelector('.ngg-frame .ln2-host', { timeout: 60000 });
    await p.evaluate(() => { history.pushState({}, '', '/learn/timetable'); dispatchEvent(new PopStateEvent('popstate')); });
    await at(/^\/dashboard\/timetable$/);
    await p.waitForFunction(() => [...document.querySelectorAll('.mpc-side .mpc-item[aria-current="page"]')].some(x => x.title === 'Today'), null, { timeout: 60000 });
    await snap('6-member-today-week');
    chk('/learn/timetable opens Week, under Today', /Week/.test(await p.innerText('nav[aria-label="Today"] [aria-current="true"]')));
    await p.goBack(); await at(/^\/learn\/notes$/);
    chk('…and Back goes to where the child was, not to the old address', true);

    // ── A phone: the five-tab bar, no sidebar, no second bar, nothing sideways ──
    await p.setViewportSize({ width: 390, height: 844 });
    await p.goto(BASE + '/learn', { waitUntil: 'domcontentloaded' }); await p.waitForSelector('.ngg-frame .ln2-host', { timeout: 60000 });
    const bar = await p.$$eval('.mpc-tabs', n => n.filter(x => x.offsetParent).map(x => [...x.querySelectorAll('.mpc-tab-l')].map(l => l.textContent).join('|')));
    chk('on a phone, Learn has the same five-tab bar as the portal', bar.length === 1 && bar[0] === FIVE, JSON.stringify(bar));
    chk('…no sidebar, and Learn\'s own phone bar and back link are not drawn', await p.evaluate(() => [...document.querySelectorAll('.mpc-side, .ln2-host nav[aria-label="Main"], .ln2-host a[aria-label="Back to My NGG"]')].every(x => !x.offsetParent)));
    chk('no sideways scroll at phone width', await p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1));
    await p.goto(BASE + '/dashboard', { waitUntil: 'domcontentloaded' }); await p.waitForSelector('.mpc-tabs', { timeout: 60000 });
    const pbar = await p.$$eval('.mpc-tabs .mpc-tab-l', a => a.map(x => x.textContent).join('|'));
    await snap('7-member-phone-today');
    chk('the portal\'s phone bar is the same five (no "Missions", no "Mentor")', pbar === FIVE, pbar);

    chk('no page errors', errs.length === 0, errs.join(' | '));
  } catch (e) { failed++; console.error('  ✗ FAIL: ' + (e && e.stack || e)); }
  finally { try { if (browser) await browser.close(); } catch (_) {} cleanup(); }
  console.log(`\n${failed ? '❌' : '✅'} member shell: ${passed} passed, ${failed} failed`);
  process.exit(failed ? 1 : 0);
})();
