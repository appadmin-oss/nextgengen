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
    server = spawn('php', ['-S', '127.0.0.1:' + PORT, '-t', ROOT], { cwd: ROOT, detached: true, stdio: 'ignore', env: Object.assign({}, process.env, { PHP_CLI_SERVER_WORKERS: '4' }) });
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
    const side = () => p.$$eval('.ui-side .ui-nav .ui-nav-a', a => a.filter(x => x.offsetParent).map(x => x.textContent.trim()).join('|'));
    const sideOn = () => p.$$eval('.ui-side .ui-nav-a[aria-current="page"]', a => a.filter(x => x.offsetParent).map(x => x.textContent.trim()));
    const sideClick = l => p.locator('.ui-side .ui-nav-a').filter({ hasText: new RegExp('^' + l + '$') }).filter({ visible: true }).first().click();
    const at = re => p.waitForFunction(r => new RegExp(r).test(location.pathname), re.source, { timeout: 150000 });

    // ── The registry agrees with itself: every tab's address belongs to its own place and lights its own tab ──
    await p.goto(BASE + '/dashboard', { waitUntil: 'domcontentloaded' }); await waitForBoot(p);
    await p.waitForSelector('.ui-side', { timeout: 60000 });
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
    await sideClick('Learn'); await at(/^\/learn$/); await p.waitForSelector('.ngg-frame-body .ln2-host', { timeout: 60000 });
    chk('Learn opens without reloading the page', await p.evaluate(() => window.__noReload === 1));
    chk('Learn draws the same five places, Learn lit', (await side()) === FIVE && JSON.stringify(await sideOn()) === '["Learn"]', (await side()) + ' / ' + JSON.stringify(await sideOn()));
    chk('Learn\'s own sidebar is not drawn (one menu, not two)', await p.$$eval('.ln2-host aside.side', a => a.every(x => !x.offsetParent)));
    await snap('2-member-learn-lessons', 2500);
    chk('Learn\'s tabs are Lessons, Homework, Review, Labs & tools, Notes', (await p.$$eval('.ui-tabs [role=tab]', a => a.map(x => x.textContent.trim()).join('|'))) === 'Lessons|Homework|Review|Labs & tools|Notes');

    // ── The study tools are Learn's tab, inside the same frame ──
    await p.click('.ui-tabs [role=tab]:has-text("Labs & tools")'); await at(/^\/study\/labs/); await p.waitForSelector('.ngg-frame-body .stt-app', { timeout: 60000 });
    chk('the Labs open inside the member shell, without a reload', await p.evaluate(() => window.__noReload === 1) && JSON.stringify(await sideOn()) === '["Learn"]');
    chk('…and the study tools\' "← My NGG" header is not drawn', await p.$$eval('.stt-top', a => a.every(x => !x.offsetParent)));

    // ── School: its five tabs; the Report tab is a portal screen, still the same menu ──
    await sideClick('School'); await at(/^\/learn\/school$/); await p.waitForSelector('.ui-tabs[aria-label="School"]', { timeout: 60000 });
    chk('School shows its five tabs', (await p.$$eval('.ui-tabs [role=tab]', a => a.map(x => x.textContent.trim()).join('|'))) === 'Study hour|Curriculum|My school|My plan|Report');
    await p.click('.ui-tabs [role=tab]:has-text("Report")'); await at(/^\/dashboard\/results$/);
    await p.waitForFunction(() => [...document.querySelectorAll('.ui-side .ui-nav-a[aria-current="page"]')].some(x => x.textContent.trim() === 'School'), null, { timeout: 60000 });
    chk('the school report is in School, in the portal, without a reload', await p.evaluate(() => window.__noReload === 1)
      && /Report/.test(await p.innerText('.ui-tabs[aria-label="School"] [aria-selected="true"]')));

    // ── Club and Me ──
    await sideClick('Club'); await at(/^\/dashboard\/saturday$/);
    chk('Club opens on Saturday', JSON.stringify(await sideOn()) === '["Club"]');
    await sideClick('Me'); await at(/^\/dashboard\/growth$/);
    chk('Me opens on Progress', JSON.stringify(await sideOn()) === '["Me"]' && /Progress/.test(await p.innerText('.ui-tabs[aria-label="Me"] [aria-selected="true"]')));

    // ── Back goes back, across apps ──
    await p.goBack(); await at(/^\/dashboard\/saturday$/); await p.goBack(); await at(/^\/dashboard\/results$/);
    await p.goBack(); await at(/^\/learn\/school$/); await p.waitForSelector('.ngg-frame-body .ln2-host', { timeout: 60000 });
    chk('the browser\'s Back moves through the places, across apps, without a reload', await p.evaluate(() => window.__noReload === 1) && JSON.stringify(await sideOn()) === '["School"]');

    // ── A tab's own pages: never a third row of tabs (NGG-UI §2.2); they are links on the tab's page, and the path names them ──
    await p.goto(BASE + '/dashboard/help', { waitUntil: 'domcontentloaded' }); await p.waitForSelector('.mem-root .ui-page h1', { timeout: 150000 });
    const helpT = await p.innerText('.mem-root .ui-page');
    chk('Me → Help links to its pages, Ask NGG and My requests, inside the page', /Ask NGG/.test(helpT) && /My requests/.test(helpT) && (await p.$$('.mem-root .ui-page .ui-tabs')).length === 1);
    await p.evaluate(() => { window.__noReload = 1; });
    await p.click('.mem-root .ui-page .ui-row:has-text("My requests")'); await at(/^\/dashboard\/records$/);
    chk('…and My requests opens with Help still the lit tab, the path reading Me › Help › My requests', /Help/.test(await p.innerText('.ui-tabs[aria-label="Me"] [aria-selected="true"]'))
      && (await p.innerText('.ui-crumbs')).replace(/\s+/g, ' ').trim() === 'Me Help My requests');
    await p.click('.ui-tabs[aria-label="Me"] [role=tab]:has-text("Genius ID")'); await at(/^\/dashboard\/me$/); await p.waitForSelector('.mem-root .ui-page h1', { timeout: 30000 });
    chk('Genius ID links to Money for a member who handles money', /My account/.test(await p.innerText('.mem-root .ui-page')));
    chk('no page of the portal draws a second row of tabs', (await p.$$('.mem-root .ui-page .ui-tabs')).length === 1 && (await p.$$('.ui-apphead')).length === 0);
    const every = await p.evaluate(() => NGG_MEMBER_PLACES.flatMap(pl => pl.tabs.flatMap(t => [t[1]].concat((t[3] || []).map(x => x[1])))));
    chk('every screen the old menu had is in the new one (money, Ask NGG, requests, Community, Design Studio)', ['/dashboard/account', '/dashboard/support', '/dashboard/records', '/community', '/studio/design'].every(x => every.includes(x)));
    chk('moving through the pages did not reload the page', await p.evaluate(() => window.__noReload === 1));

    // ── One Today: the study hour is on it, and the other apps' homes are not called Today ──
    /* Today (arena, 27 Dec 2026): the study hour is the Now card from 2pm, and a row that is never ranked away before. */
    await p.goto(BASE + '/dashboard', { waitUntil: 'domcontentloaded' });
    await p.waitForFunction(() => /study hour/i.test((document.querySelector('.mem-root .ui-page') || {}).innerText || ''), null, { timeout: 150000 });
    const inCard = /study hour/i.test(await p.innerText('.mem-root .td-now').catch(() => ''));
    const sh = inCard ? await p.innerText('.mem-root .td-now') : await p.innerText('.mem-root ul[aria-label="Also today"] li:has-text("tudy hour")');
    chk('Today shows today\'s study hour, as the next step or a row (with the week\'s count when it is the card)', /study hour/i.test(sh) && (!inCard || /hours done this week/.test(sh)), sh.slice(0, 200));
    await p.evaluate(() => { window.__noReload = 1; });
    await p.click(inCard ? '.mem-root .td-now .ui-btn.is-primary' : '.mem-root ul[aria-label="Also today"] .ui-row:has-text("tudy hour")'); await at(/^\/learn\/school$/);
    chk('…and its button opens School → Study hour without a reload', await p.evaluate(() => window.__noReload === 1) && /Study hour/.test(await p.innerText('.ui-tabs [aria-selected="true"]')));
    chk('Learn\'s landing page is called Lessons, not a second "This week" home', await p.evaluate(() => { const L = NGG_MEMBER_PLACES.find(x => x.id === 'learn'); return L.tabs[0][0] === 'Lessons'; })
      && await (async () => { await sideClick('Learn'); await at(/^\/learn$/); await p.waitForSelector('.ngg-frame-body .ln2-host h1', { timeout: 60000 }); return (await p.innerText('.ngg-frame-body .ln2-host h1')).trim() === 'Lessons'; })());
    await p.click('.ui-tabs [role=tab]:has-text("Labs & tools")'); await at(/^\/study\/labs/); await p.waitForSelector('.ngg-frame-body .stt-tabs', { timeout: 60000 });
    const stt = await p.$$eval('.stt-tabs .stt-tab', a => a.map(x => x.innerText.trim()).join('|'));
    chk('the study tools\' own home is Focus, last, inside the shell (one Today)', stt === 'Labs|Tools|Focus', stt);

    // ── Learn holds its revision: flashcards and the quiz are Review's pages, the summariser is Notes' ──
    await p.goto(BASE + '/learn/review', { waitUntil: 'domcontentloaded' }); await p.waitForSelector('.ui-apphead nav.ui-choice', { timeout: 150000 });
    chk('Review\'s pages are Practise, Flashcards and Quiz me', (await p.$$eval('.ui-apphead .ui-chip', a => a.map(x => x.textContent.trim()).join('|'))) === 'Practise|Flashcards|Quiz me');
    await p.evaluate(() => { window.__noReload = 1; });
    await p.click('.ui-apphead .ui-chip:has-text("Flashcards")'); await at(/^\/study\/revise$/);
    await p.waitForSelector('.ngg-frame-body .stt-app', { timeout: 60000 });
    chk('…Flashcards open in the study tools, Review still the lit tab, without a reload',
      await p.evaluate(() => window.__noReload === 1) && /Review/.test(await p.innerText('.ui-tabs [aria-selected="true"]')) && /Flashcards/.test(await p.innerText('.ui-apphead .ui-chip[aria-current="page"]')));
    chk('…and the study tools draw no second row of tabs over them', (await p.$$('.ngg-frame-body .stt-tabs')).length === 0 && (await p.$$('.ngg-frame-body .stt-subtabs')).length === 0);
    await p.goto(BASE + '/study/cards', { waitUntil: 'domcontentloaded' }); await p.waitForSelector('.ui-apphead nav.ui-choice', { timeout: 150000 });
    await snap('3-member-learn-review-flashcards');
    chk('an old flashcards address lands on Review → Flashcards', /Flashcards/.test(await p.innerText('.ui-apphead .ui-chip[aria-current="page"]')));
    await p.goto(BASE + '/learn/notes', { waitUntil: 'domcontentloaded' }); await p.waitForSelector('.ui-apphead nav.ui-choice', { timeout: 150000 });
    chk('Notes holds Summarise notes as its own page', (await p.$$eval('.ui-apphead .ui-chip', a => a.map(x => x.textContent.trim()).join('|'))) === 'My notes|Summarise notes');
    await p.click('.ui-tabs [role=tab]:has-text("Labs & tools")'); await at(/^\/study\/labs/); await p.waitForSelector('.ngg-frame-body .stt-tabs', { timeout: 60000 });
    chk('the study tools\' own tabs inside Learn are Labs, Tools and Focus (Revise lives in Review)', (await p.$$eval('.stt-tabs .stt-tab', a => a.map(x => x.innerText.trim()).join('|'))) === 'Labs|Tools|Focus');
    await p.goto(BASE + '/learn/labs', { waitUntil: 'domcontentloaded' }); await at(/^\/study\/labs/);
    chk('/learn/labs is the Labs\' one address: it opens them', true);

    // ── The Journal stays its own app (owner, 23 Dec 2026): Me → Journal is the portal's page, Write opens the app ──
    await p.goto(BASE + '/dashboard/journal', { waitUntil: 'domcontentloaded' }); await waitForBoot(p);
    await p.waitForSelector('a[href="/journal/?write=1"]', { timeout: 150000 });
    chk('Me → Journal is the portal\'s own page: no second row, no frame', (await p.$$('.ui-apphead .ui-chip')).length === 0 && !(await p.$('iframe')));
    chk('…and its Write link opens the Journal app itself', !!(await p.$('a[href="/journal/?write=1"]')));

    // ── One Week: Learn's old timetable address forwards to it, and Back does not bounce ──
    await p.goto(BASE + '/learn/notes', { waitUntil: 'domcontentloaded' }); await p.waitForSelector('.ngg-frame-body .ln2-host', { timeout: 150000 });
    await p.evaluate(() => { history.pushState({}, '', '/learn/timetable'); dispatchEvent(new PopStateEvent('popstate')); });
    await at(/^\/dashboard\/timetable$/);
    await p.waitForFunction(() => [...document.querySelectorAll('.ui-side .ui-nav-a[aria-current="page"]')].some(x => x.textContent.trim() === 'Today'), null, { timeout: 60000 });
    await snap('6-member-today-week');
    chk('/learn/timetable opens Week, under Today', /Week/.test(await p.innerText('.ui-tabs[aria-label="Today"] [aria-selected="true"]')));
    await p.goBack(); await at(/^\/learn\/notes$/);
    chk('…and Back goes to where the child was, not to the old address', true);

    // ── A phone: the five-tab bar, no sidebar, no second bar, nothing sideways ──
    await p.setViewportSize({ width: 390, height: 844 });
    await p.goto(BASE + '/learn', { waitUntil: 'domcontentloaded' }); await p.waitForSelector('.ngg-frame-body .ln2-host', { timeout: 150000 });
    const bar = await p.$$eval('.ui-tabbar', n => n.filter(x => x.getClientRects().length && getComputedStyle(x).display !== 'none').map(x => [...x.querySelectorAll('.ui-tab-a > span:not(.ui-dot)')].map(l => l.textContent).join('|')));
    chk('on a phone, Learn has the same five-tab bar as the portal', bar.length === 1 && bar[0] === FIVE, JSON.stringify(bar));
    chk('…no sidebar, and Learn\'s own phone bar and back link are not drawn', await p.evaluate(() => [...document.querySelectorAll('.ui-side, .ln2-host nav[aria-label="Main"], .ln2-host a[aria-label="Back to My NGG"]')].every(x => !x.offsetParent)));
    chk('no sideways scroll at phone width', await p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1));
    await p.goto(BASE + '/dashboard', { waitUntil: 'domcontentloaded' }); await p.waitForSelector('.mem-root .ui-tabbar', { timeout: 150000 });
    const pbar = await p.$$eval('.mem-root .ui-tabbar .ui-tab-a > span:not(.ui-dot)', a => a.map(x => x.textContent).join('|'));
    await snap('7-member-phone-today');
    chk('the portal\'s phone bar is the same five (no "Missions", no "Mentor")', pbar === FIVE, pbar);

    // ── The shared pages, signed in: the member's own frame, not the visitors' top menu (owner, 27 Dec 2026) ──
    await p.setViewportSize({ width: 1280, height: 900 });
    for (const [path, place, crumb] of [['/policies', 'Me', 'Help'], ['/shop', 'Me', ''], ['/community', 'Club', 'Projects'], ['/mentors', '', 'The mentors'], ['/blog', '', '']]) {
      await p.goto(BASE + path, { waitUntil: 'domcontentloaded' });
      await p.waitForSelector('.ui-app .ngg-frame-body', { timeout: 150000 });
      const f = await p.evaluate(() => ({
        topnav: [...document.querySelectorAll('.topnav, .footer')].filter(x => x.getClientRects().length).length,
        lit: [...document.querySelectorAll('.ui-side .ui-nav-a[aria-current="page"]')].map(x => x.textContent.trim()).join('|'),
        crumbs: (document.querySelector('.ui-crumbs') || {}).textContent || '',
        back: [...document.querySelectorAll('.pol-back')].length,
      }));
      chk(path + ' signed in: inside the member frame, no visitors\' menu or footer, ' + (place ? place + ' lit' : 'no place lit'),
        f.topnav === 0 && f.lit === place && (!crumb || f.crumbs.includes(crumb)) && f.back === 0, JSON.stringify(f));
    }
    await snap('8-member-policies');

    chk('no page errors', errs.length === 0, errs.join(' | '));
  } catch (e) { failed++; console.error('  ✗ FAIL: ' + (e && e.stack || e)); }
  finally { try { if (browser) await browser.close(); } catch (_) {} cleanup(); }
  console.log(`\n${failed ? '❌' : '✅'} member shell: ${passed} passed, ${failed} failed`);
  process.exit(failed ? 1 : 0);
})();
