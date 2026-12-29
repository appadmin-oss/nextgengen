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
    /* NAVIGATION-STACKS.md (owner, 27 Dec 2026): the open place is `.is-open`; the open PAGE is the one aria-current
       link (the place itself when on its home, else the page nested under it). */
    const sideOn = () => p.$$eval('.ui-side .ui-nav-a.is-open', a => a.filter(x => x.offsetParent).map(x => x.textContent.trim()));
    const subs = () => p.$$eval('.ui-side .ui-nav-sub .ui-nav-s', a => a.filter(x => x.offsetParent).map(x => x.textContent.trim()).join('|'));
    const subOn = () => p.$$eval('.ui-side .ui-nav-s[aria-current="page"]', a => a.filter(x => x.offsetParent).map(x => x.textContent.trim()).join('|'));
    const backL = () => p.$$eval('.ui-top .ui-back', a => a.filter(x => x.offsetParent).map(x => x.textContent.trim()).join('|'));
    const tabRows = () => p.$$eval('.ui-tabs', a => a.filter(x => x.offsetParent).map(x => x.getAttribute('aria-label') + ':' + [...x.querySelectorAll('[role=tab]')].map(t => t.textContent.trim()).join('|')));
    const sideClick = l => p.locator('.ui-side .ui-nav-a').filter({ hasText: new RegExp('^' + l + '$') }).filter({ visible: true }).first().click();
    const subClick = l => p.locator('.ui-side .ui-nav-s').filter({ hasText: new RegExp('^' + l + '$') }).filter({ visible: true }).first().click();
    const at = re => p.waitForFunction(r => new RegExp(r).test(location.pathname), re.source, { timeout: 150000 });

    // ── The registry agrees with itself ──
    await p.goto(BASE + '/dashboard', { waitUntil: 'domcontentloaded' }); await waitForBoot(p);
    await p.waitForSelector('.ui-side', { timeout: 60000 });
    const reg = await p.evaluate(() => NGG_MEMBER_PLACES.flatMap(pl => pl.tabs.flatMap(t => {
      const bad = [], h = nggMemberPlace(t[1]); if (h.place.id !== pl.id || h.tab !== t[1]) bad.push(t[1]);
      for (const x of t[3] || []) { const g = nggMemberPlace(x[1]); if (g.place.id !== pl.id || g.tab !== t[1] || g.sub !== x[1]) bad.push(x[1]); }
      return bad; })));
    await p.waitForTimeout(1500); await snap('1-member-today');
    chk('every page and segment address maps back to its own place, page and segment', reg.length === 0, reg.join(', '));
    const old = await p.evaluate(() => [['/learn/hour', 'school'], ['/learn/plan', 'school'], ['/learn/curriculum', 'school'], ['/learn/lesson/U1', 'learn'], ['/study/lab/learn/MC-049', 'learn'], ['/dashboard/more', 'me'], ['/dashboard/records', 'me'], ['/learn/timetable', 'today'], ['/community', 'club'], ['/study/typing', 'learn'], ['/study/calc', 'learn']]
      .filter(([a, id]) => nggMemberPlace(a).place.id !== id).map(x => x[0]));
    chk('old and deep addresses land on the right place', old.length === 0, old.join(', '));
    chk('five places; segments only where declared, never more than three; no address in two places', await p.evaluate(() => {
      const all = NGG_MEMBER_PLACES.flatMap(pl => pl.tabs.map(t => t[1]));
      return NGG_MEMBER_PLACES.length === 5 && NGG_MEMBER_PLACES.every(pl => pl.tabs.every(t => !t[3] || t[3].length <= 3)) && new Set(all).size === all.length; }));

    // ── Today: its home, with Today | Week as the one segmented control ──
    chk('the sidebar is the five places', (await side()) === FIVE, await side());
    chk('…Today open, on its home: no back link', JSON.stringify(await sideOn()) === '["Today"]' && (await backL()) === '', JSON.stringify(await sideOn()));
    chk('Today | Week is the one segmented control, and there is no other tab row', JSON.stringify(await tabRows()) === '["Today:Today|Week"]', JSON.stringify(await tabRows()));
    await p.evaluate(() => { window.__noReload = 1; });

    // ── Learn: its home lists its pages in the sidebar; no tab row ──
    await sideClick('Learn'); await at(/^\/learn$/); await p.waitForSelector('.ngg-frame-body .ln2-host', { timeout: 60000 });
    chk('Learn opens without reloading the page, Learn open', await p.evaluate(() => window.__noReload === 1) && JSON.stringify(await sideOn()) === '["Learn"]');
    chk('Learn\'s own sidebar is not drawn (one menu, not two)', await p.$$eval('.ln2-host aside.side', a => a.every(x => !x.offsetParent)));
    await snap('2-member-learn-lessons', 2500);
    chk('Learn\'s pages are nested under it: Homework, Review, Notes, Labs, Typing course, Maths & words, Focus timer', (await subs()) === 'Homework|Review|Notes|Labs|Typing course|Maths & words|Focus timer', await subs());
    chk('…its home has no tab row and no back link', (await tabRows()).length === 0 && (await backL()) === '', JSON.stringify(await tabRows()));

    // ── Typing is one step from Learn, a page with one way back ──
    await subClick('Typing course'); await at(/^\/study\/tools\/typing$/); await p.waitForSelector('.ngg-frame-body .typ-next, .ngg-frame-body .ui-state', { timeout: 60000 });
    await snap('2b-member-typing', 1500);
    chk('Typing course opens as a page of Learn, without a reload: "‹ Learn" to go back, its own name marked in the sidebar',
      await p.evaluate(() => window.__noReload === 1) && (await backL()) === 'Learn' && (await subOn()) === 'Typing course' && JSON.stringify(await sideOn()) === '["Learn"]', (await backL()) + ' / ' + (await subOn()));
    chk('…called Typing course, with no tool rows or chips over it', /Typing course/.test(await p.innerText('.stt-panel-h')) && (await p.$$('.ngg-frame-body .stt-tabs, .ngg-frame-body .stt-subtabs')).length === 0);
    chk('…and the study tools\' "← My NGG" header is not drawn', await p.$$eval('.stt-top', a => a.every(x => !x.offsetParent)));
    await p.click('.ui-top .ui-back'); await at(/^\/learn$/);
    chk('"‹ Learn" goes to Learn\'s home, without a reload', await p.evaluate(() => window.__noReload === 1));
    await subClick('Maths & words'); await at(/^\/study\/tools$/); await p.waitForSelector('.ngg-frame-body .stt-subtabs', { timeout: 60000 });
    chk('Maths & words keeps its own tools as one control in the page (typing is not among them)', (await p.$$eval('.stt-subtabs .stt-chip', a => a.map(x => x.textContent.trim()).join('|'))) === 'Calculator|Graphs|Number bases|Dictionary');

    // ── School: its home, its pages; the Report is a portal page, same menu ──
    await sideClick('School'); await at(/^\/learn\/school$/); await p.waitForSelector('.ngg-frame-body .ln2-host', { timeout: 60000 });
    chk('School opens on Study hour, its pages nested: Curriculum, My school, My plan, Report', (await subs()) === 'Curriculum|My school|My plan|Report' && (await backL()) === '', await subs());
    await subClick('Report'); await at(/^\/dashboard\/results$/);
    await p.waitForSelector('.mem-root .ui-top .ui-back', { timeout: 60000 });
    chk('the school report is a page of School, in the portal, without a reload: "‹ School"', await p.evaluate(() => window.__noReload === 1)
      && (await backL()) === 'School' && (await subOn()) === 'Report' && JSON.stringify(await sideOn()) === '["School"]', (await backL()) + ' / ' + (await subOn()));

    // ── Club and Me ──
    await sideClick('Club'); await at(/^\/dashboard\/saturday$/);
    chk('Club opens on Saturday', JSON.stringify(await sideOn()) === '["Club"]' && (await backL()) === '');
    await sideClick('Me'); await at(/^\/dashboard\/me$/);
    chk('Me opens on the profile, its pages nested (structure C)', JSON.stringify(await sideOn()) === '["Me"]' && /Achievements\|My record\|My work\|Goals\|Journal/.test(await subs()), await subs());

    // ── Back goes back, across apps ──
    await p.goBack(); await at(/^\/dashboard\/saturday$/); await p.goBack(); await at(/^\/dashboard\/results$/);
    await p.goBack(); await at(/^\/learn\/school$/); await p.waitForSelector('.ngg-frame-body .ln2-host', { timeout: 60000 });
    chk('the browser\'s Back moves through the places, across apps, without a reload', await p.evaluate(() => window.__noReload === 1) && JSON.stringify(await sideOn()) === '["School"]');

    // ── Help: Ask NGG and My requests are pages of Help (rows on it), not a segmented control; each says "‹ Help" ──
    await p.goto(BASE + '/dashboard/help', { waitUntil: 'domcontentloaded' }); await p.waitForSelector('.mem-root .ui-page h1', { timeout: 150000 });
    chk('Me → Help: "‹ Me", and no segmented control (its pages are rows on it, never both)', (await backL()) === 'Me' && JSON.stringify(await tabRows()) === '[]', JSON.stringify(await tabRows()));
    await p.evaluate(() => { window.__noReload = 1; });
    await p.click('.mem-root .ui-page .ui-row:has-text("My requests")'); await at(/^\/dashboard\/records$/);
    chk('…My requests opens as a page of Help: "‹ Help", and Help still the marked page', (await backL()) === 'Help' && (await subOn()) === 'Help', (await backL()) + ' / ' + (await subOn()));
    const every = await p.evaluate(() => ['/dashboard/account', '/dashboard/support', '/dashboard/records', '/community', '/studio/design', '/study/tools/typing'].map(x => [x, nggMemberPlace(x)]).filter(([x, r]) => r.outside || !r.tab).map(([x]) => x));
    chk('every screen the old menu had still has a place (money, Ask NGG, requests, Community, Design Studio, typing)', every.length === 0, JSON.stringify(every));
    chk('moving through the pages did not reload the page', await p.evaluate(() => window.__noReload === 1));

    // ── One Today: the study hour is on it ──
    /* Today (arena, 27 Dec 2026): the study hour is the Now card from 2pm, and a row that is never ranked away before. */
    await p.goto(BASE + '/dashboard', { waitUntil: 'domcontentloaded' });
    await p.waitForFunction(() => /study hour/i.test((document.querySelector('.mem-root .ui-page') || {}).innerText || ''), null, { timeout: 150000 });
    const inCard = /study hour/i.test(await p.innerText('.mem-root .td-now').catch(() => ''));
    const sh = inCard ? await p.innerText('.mem-root .td-now') : await p.innerText('.mem-root ul[aria-label="Also today"] li:has-text("tudy hour")');
    chk('Today shows today\'s study hour, as the next step or a row (with the week\'s count when it is the card)', /study hour/i.test(sh) && (!inCard || /hours done this week/.test(sh)), sh.slice(0, 200));
    await p.evaluate(() => { window.__noReload = 1; });
    await p.click(inCard ? '.mem-root .td-now .ui-btn.is-primary' : '.mem-root ul[aria-label="Also today"] .ui-row:has-text("tudy hour")'); await at(/^\/learn\/school$/);
    chk('…and its button opens School → Study hour without a reload', await p.evaluate(() => window.__noReload === 1) && JSON.stringify(await sideOn()) === '["School"]');
    chk('Learn\'s landing page is called Lessons, not a second "This week" home', await p.evaluate(() => { const L = NGG_MEMBER_PLACES.find(x => x.id === 'learn'); return L.tabs[0][0] === 'Lessons'; })
      && await (async () => { await sideClick('Learn'); await at(/^\/learn$/); await p.waitForSelector('.ngg-frame-body .ln2-host h1', { timeout: 60000 }); return (await p.innerText('.ngg-frame-body .ln2-host h1')).trim() === 'Lessons'; })());

    // ── Review and Notes: views of the same thing, so segments; the study tools draw nothing over them ──
    await p.goto(BASE + '/learn/review', { waitUntil: 'domcontentloaded' }); await p.waitForSelector('.ui-apphead .ui-tabs', { timeout: 150000 });
    chk('Review is "‹ Learn" with Practise | Flashcards | Quiz me', (await backL()) === 'Learn' && JSON.stringify(await tabRows()) === '["Review:Practise|Flashcards|Quiz me"]', JSON.stringify(await tabRows()));
    await p.evaluate(() => { window.__noReload = 1; });
    await p.click('.ui-apphead .ui-tabs [role=tab]:has-text("Flashcards")'); await at(/^\/study\/revise$/);
    await p.waitForSelector('.ngg-frame-body .stt-app', { timeout: 60000 });
    chk('…Flashcards open in the study tools, its segment selected, Review the marked page, without a reload',
      await p.evaluate(() => window.__noReload === 1) && /Flashcards/.test(await p.innerText('.ui-apphead .ui-tabs [aria-selected="true"]')) && (await subOn()) === 'Review');
    chk('…and the study tools draw no row of their own over them', (await p.$$('.ngg-frame-body .stt-tabs')).length === 0 && (await p.$$('.ngg-frame-body .stt-subtabs')).length === 0);
    await p.goto(BASE + '/study/cards', { waitUntil: 'domcontentloaded' }); await p.waitForSelector('.ui-apphead .ui-tabs', { timeout: 150000 });
    await snap('3-member-learn-review-flashcards');
    chk('an old flashcards address lands on Review → Flashcards', /Flashcards/.test(await p.innerText('.ui-apphead .ui-tabs [aria-selected="true"]')));
    await p.goto(BASE + '/learn/notes', { waitUntil: 'domcontentloaded' }); await p.waitForSelector('.ui-apphead .ui-tabs', { timeout: 150000 });
    chk('Notes is My notes | Summarise', JSON.stringify(await tabRows()) === '["Notes:My notes|Summarise"]', JSON.stringify(await tabRows()));
    await p.goto(BASE + '/learn/labs', { waitUntil: 'domcontentloaded' }); await at(/^\/study\/labs/);
    chk('/learn/labs is the Labs\' one address: it opens them', true);

    // ── The Journal stays its own app (owner, 23 Dec 2026): Me → Journal is the portal's page, Write opens the app ──
    await p.goto(BASE + '/dashboard/journal', { waitUntil: 'domcontentloaded' }); await waitForBoot(p);
    await p.waitForSelector('a[href="/journal/?write=1"]', { timeout: 150000 });
    chk('Me → Journal is the portal\'s own page: no tab row, no frame', (await tabRows()).length === 0 && !(await p.$('iframe')));
    chk('…and its Write link opens the Journal app itself', !!(await p.$('a[href="/journal/?write=1"]')));

    // ── One Week: Learn's old timetable address forwards to it, and Back does not bounce ──
    await p.goto(BASE + '/learn/notes', { waitUntil: 'domcontentloaded' }); await p.waitForSelector('.ngg-frame-body .ln2-host', { timeout: 150000 });
    await p.evaluate(() => { history.pushState({}, '', '/learn/timetable'); dispatchEvent(new PopStateEvent('popstate')); });
    await at(/^\/dashboard\/timetable$/);
    await p.waitForFunction(() => [...document.querySelectorAll('.ui-side .ui-nav-a.is-open')].some(x => x.textContent.trim() === 'Today'), null, { timeout: 60000 });
    await snap('6-member-today-week');
    chk('/learn/timetable opens Week, under Today', /Week/.test(await p.innerText('.ui-tabs[aria-label="Today"] [aria-selected="true"]')));
    await p.goBack(); await at(/^\/learn\/notes$/);
    chk('…and Back goes to where the child was, not to the old address', true);

    // ── A phone: the five-tab bar; a place's home lists its pages; a page has "‹ Place" ──
    await p.setViewportSize({ width: 390, height: 844 });
    await p.goto(BASE + '/learn', { waitUntil: 'domcontentloaded' }); await p.waitForSelector('.ngg-frame-body .ln2-host', { timeout: 150000 });
    const bar = await p.$$eval('.ui-tabbar', n => n.filter(x => x.getClientRects().length && getComputedStyle(x).display !== 'none').map(x => [...x.querySelectorAll('.ui-tab-a > span:not(.ui-dot)')].map(l => l.textContent).join('|')));
    chk('on a phone, Learn has the same five-tab bar as the portal', bar.length === 1 && bar[0] === FIVE, JSON.stringify(bar));
    chk('…no sidebar, and Learn\'s own phone bar and back link are not drawn', await p.evaluate(() => [...document.querySelectorAll('.ui-side, .ln2-host nav[aria-label="Main"], .ln2-host a[aria-label="Back to My NGG"]')].every(x => !x.offsetParent)));
    const idx = await p.$$eval('.ngg-index .ui-row b', a => a.filter(x => x.offsetParent).map(x => x.textContent.trim()).join('|'));
    await snap('7a-member-phone-learn', 1500);
    chk('…Learn\'s home lists its pages, Typing course among them', /Homework\|Review\|Notes\|Labs\|Typing course\|Maths & words\|Focus timer/.test(idx), idx);
    await p.click('.ngg-index .ui-row:has-text("Typing course")'); await at(/^\/study\/tools\/typing$/);
    await p.waitForSelector('.ui-top .ui-back', { timeout: 60000 });
    chk('…a tap opens it with "‹ Learn" at the top', (await backL()) === 'Learn');
    // A lesson is a page below Learn's home: "‹ Learn", never Learn's list of pages drawn above it.
    await p.evaluate(() => nggGo('/learn/lesson/U1')); await at(/^\/learn\/lesson\/U1$/); await p.waitForTimeout(1500);
    chk('…a lesson has "‹ Learn" and no "In Learn" list above it', (await backL()) === 'Learn' && await p.evaluate(() => ![...document.querySelectorAll('.ngg-index')].some(x => x.offsetParent)));
    await p.evaluate(() => nggGo('/study/tools/typing')); await at(/^\/study\/tools\/typing$/);
    await snap('7b-member-phone-typing', 1500);
    chk('no sideways scroll at phone width', await p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1));
    await p.goto(BASE + '/dashboard', { waitUntil: 'domcontentloaded' }); await p.waitForSelector('.mem-root .ui-tabbar', { timeout: 150000 });
    const pbar = await p.$$eval('.mem-root .ui-tabbar .ui-tab-a > span:not(.ui-dot)', a => a.map(x => x.textContent).join('|'));
    await snap('7-member-phone-today');
    chk('the portal\'s phone bar is the same five (no "Missions", no "Mentor")', pbar === FIVE, pbar);
    await p.goto(BASE + '/dashboard/saturday', { waitUntil: 'domcontentloaded' }); await p.waitForSelector('.mem-root .ngg-index', { timeout: 150000 });
    await snap('7c-member-phone-club', 1500);
    chk('Club\'s home on a phone lists Mentor, Reflect, Projects & ideas, NGG Community', /Mentor\|Reflect\|Projects & ideas\|NGG Community/.test(await p.$$eval('.ngg-index .ui-row b', a => a.filter(x => x.offsetParent).map(x => x.textContent.trim()).join('|'))));

    // ── The shared pages, signed in: the member's own frame, not the visitors' top menu (owner, 27 Dec 2026) ──
    await p.setViewportSize({ width: 1280, height: 900 });
    for (const [path, place, crumb] of [['/policies', 'Me', 'Help'], ['/shop', 'Me', ''], ['/community', 'Club', 'NGG Community']]) {
      await p.goto(BASE + path, { waitUntil: 'domcontentloaded' });
      await p.waitForSelector('.ui-app .ngg-frame-body', { timeout: 150000 });
      const f = await p.evaluate(() => ({
        topnav: [...document.querySelectorAll('.ssc-app, .topnav, .footer')].filter(x => x.getClientRects().length).length,
        lit: [...document.querySelectorAll('.ui-side .ui-nav-a.is-open')].map(x => x.textContent.trim()).join('|'),
        crumbs: [...document.querySelectorAll('.ui-side .ui-nav-s[aria-current="page"]')].map(x => x.textContent.trim()).join('|'),
        back: [...document.querySelectorAll('.pol-back')].length,
      }));
      chk(path + ' signed in: inside the member frame, no visitors\' menu or footer, ' + (place ? place + ' lit' : 'no place lit'),
        f.topnav === 0 && f.lit === place && (!crumb || f.crumbs.includes(crumb)) && f.back === 0, JSON.stringify(f));
    }
    await snap('8-member-policies');
    /* A public page in none of the five places keeps the public layout (never a marketing page inside the app frame),
       with one bar back to My NGG, and the blog is "Stories": "Journal" is only the member's own (owner, 27 Dec 2026). */
    for (const path of ['/blog', '/mentors']) {
      await p.goto(BASE + path, { waitUntil: 'domcontentloaded' });
      await p.waitForSelector('.ngg-backbar a', { timeout: 150000 });
      const f = await p.evaluate(() => ({ frame: !!document.querySelector('.ui-app'), topnav: !!document.querySelector('.ssc-hd-wrap'), title: document.title }));
      chk(path + ' signed in: the public page as it is, not inside the member frame, with "Back to My NGG" above it', !f.frame && f.topnav, JSON.stringify(f));
      if (path === '/blog') chk('the blog is called Stories, not "The Journal"', /^Stories/.test(f.title) && !/THE JOURNAL/i.test(await p.innerText('main')), f.title);
    }
    await snap('9-member-stories');
    await p.evaluate(() => { window.__noReload = 1; });
    await p.click('.ngg-backbar a'); await at(/^\/dashboard$/);
    const home = await p.waitForSelector('.ui-app', { timeout: 60000 }).then(() => true, () => false);
    chk('"Back to My NGG" goes to Today without a page load', home && await p.evaluate(() => window.__noReload === 1));

    chk('no page errors', errs.length === 0, errs.join(' | '));
  } catch (e) { failed++; console.error('  ✗ FAIL: ' + (e && e.stack || e)); }
  finally { try { if (browser) await browser.close(); } catch (_) {} cleanup(); }
  console.log(`\n${failed ? '❌' : '✅'} member shell: ${passed} passed, ${failed} failed`);
  process.exit(failed ? 1 : 0);
})();
