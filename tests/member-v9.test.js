#!/usr/bin/env node
/* ============================================================================
   Member Portal v9, end to end (docs/design/portals/member-portal-v9.dc.html):
   an NGG member at /dashboard gets the v9 portal on their real records, and
   every write lands where staff will read it — the check-in, the mentor
   thread, the relationship check, self-scores, "Who I'm becoming" (on the
   mentor's timeline), a lesson's check, an opportunity bookmark, a request to
   the desk and a safeguarding concern. The Control Room adds an opportunity
   and the member sees it. Classic stays one query string away.

   Run:  node tests/member-v9.test.js     (MP9_SHOTS=dir for screenshots)
   ========================================================================== */
'use strict';

const { execSync, spawn } = require('child_process');
const { waitForServer, waitForBoot } = require('./_serve');
const fs = require('fs');
const path = require('path');
const os = require('os');

const ROOT = path.resolve(__dirname, '..');
const PORT = process.env.MP9_PORT || '8317';
const BASE = 'http://127.0.0.1:' + PORT;
const CFG = path.join(ROOT, 'api', 'config.php');
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'ngg-mp9-'));
const DB = path.join(TMP, 'ngg.db');

let seq = 0;
function php(snippet) {
  const code = `<?php $GLOBALS['CONFIG']=require ${JSON.stringify(CFG)}; require ${JSON.stringify(ROOT + '/api/_lib/bootstrap.php')}; db_conn();\n` + snippet;
  const f = path.join(TMP, `s${++seq}.php`);
  fs.writeFileSync(f, code);
  try { return execSync('php -d display_errors=1 -d error_reporting=-1 ' + JSON.stringify(f), { cwd: ROOT, stdio: ['ignore', 'pipe', 'pipe'] }).toString().trim(); }
  catch (e) { throw new Error('php failed (' + e.status + '): ' + String(e.stdout || '') + String(e.stderr || '')); }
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
async function as(memberId, admin, viewport) {
  const token = php(`echo session_issue(db_row("SELECT * FROM members WHERE memberId = '${memberId}'"), ${admin ? 'true' : 'false'});`);
  const ctx = await browser.newContext({ viewport: viewport || { width: 1280, height: 1000 } });
  await ctx.addCookies([{ name: 'ngg_sess', value: token, domain: '127.0.0.1', path: '/', httpOnly: true },
                        { name: 'ngg_csrf', value: 'e2e-csrf-token-0123456789', domain: '127.0.0.1', path: '/' }]);
  const pg = await ctx.newPage();
  pg.errs = [];
  pg.on('pageerror', e => pg.errs.push(String(e).slice(0, 300)));
  pg.on('console', m => { if (m.type() === 'error' && /Warning: Cannot update|Maximum update depth|is not a function|undefined/.test(m.text())) pg.errs.push('console: ' + m.text().slice(0, 300)); });
  return pg;
}

(async () => {
  const chromium = loadChromium();
  if (!chromium) { console.log('⏭  member v9: skipped (playwright not installed)'); process.exit(0); }
  if (fs.existsSync(CFG)) { console.error('api/config.php exists — move it aside to run this suite.'); process.exit(1); }
  fs.writeFileSync(CFG, `<?php return [
    'db' => ['dsn' => '', 'sqlite_path' => ${JSON.stringify(DB)}],
    'mail' => ['from_name' => 'NGG', 'from_email' => 'no-reply@example.org', 'reply_to' => 'next@afrovanguard.org.ng', 'smtp' => ['host' => '']],
    'app_origin' => ${JSON.stringify(BASE)},
    'cookie_secret' => 'mp9_e2e_secret_portal_x_0123456789abc',
    'cookie_secure' => false, 'cookie_name' => 'ngg_sess', 'cookie_domain' => '', 'cookie_samesite' => 'Lax',
    'cache_dir' => ${JSON.stringify(path.join(TMP, 'cache'))},
    'maps' => ['offline' => true],
    'rate_limits' => ['default' => ['max' => 100000, 'window' => 60]], 'cache_ttl' => ['default' => 0],
    'session_ttl' => 604800, 'kiosk_ttl' => 43200, 'session_idle' => ['admin' => 1800, 'member' => 43200, 'kiosk' => 43200],
    /* The bundled curricula seed themselves on first boot. This suite
       counts what IT writes, so it declines them (docs/SETUP.md). */
    'seed_bundled_curriculum' => false,
    'webcron' => ['enabled' => false], 'ai' => ['enabled' => false], 'debug' => false,
  ];\n`);
  try {
    php(`
      $now = now_iso(); $ago = fn($d) => gmdate('Y-m-d\\TH:i:s\\Z', time() - $d * 86400);
      $mk = function ($id, $name, $role = 'member', $extra = []) use ($now) { db_insert('members', $extra + ['memberId' => $id, 'fullName' => $name, 'email' => strtolower(str_replace(' ', '.', $name)) . '@mv.example',
        'type' => 'NGG', 'status' => 'active', 'role' => $role, 'centre' => 'Egbeda', 'createdAt' => $now, 'updatedAt' => $now]); };
      db_insert('centres', ['centreId' => 'C-EG', 'name' => 'Egbeda', 'code' => 'EGB', 'status' => 'active', 'programmes' => 'ngg', 'slug' => 'egbeda', 'createdAt' => $now]);
      $mk('NGG-MV-ADM', 'Ade Admin', 'super_admin');
      $mk('NGG-MV-K1', 'Tolu Adebayo', 'member', ['track' => 'TECH', 'courses' => json_encode(['Coding']), 'dob' => gmdate('Y-m-d', strtotime('-14 years -2 months')), 'school' => 'Egbeda High', 'displayId' => '026-014', 'phone' => '08031234567', 'joinDate' => gmdate('Y-m-d', strtotime('-365 days'))]);
      $mk('NGG-MV-K2', 'Kemi Okafor', 'member', ['track' => 'TECH', 'courses' => json_encode(['Coding']), 'dob' => gmdate('Y-m-d', strtotime('-11 years -3 months')), 'school' => 'Egbeda Primary', 'displayId' => '026-015']);
      $mk('NGG-MV-K3', 'Bayo Lowercase', 'member', ['type' => 'ngg', 'track' => 'TECH', 'dob' => gmdate('Y-m-d', strtotime('-15 years'))]);
      $mk('NGG-MV-MEN', 'Ngozi Eke');
      db_insert('mentors', ['mentorId' => 'MEN-MV-1', 'fullName' => 'Ngozi Eke', 'email' => 'ngozi.eke@mv.example', 'status' => 'active', 'centre' => 'Egbeda', 'tracks' => 'Coding',
        'programme' => 'ngg', 'memberId' => 'NGG-MV-MEN', 'checkedAt' => $now, 'maxMentees' => 8, 'createdAt' => $now]);
      foreach (array_merge(ms_required_modules(), academy_orientation_ids('mentor')) as $mod) db_insert('mentor_academy', ['mentorId' => 'MEN-MV-1', 'moduleId' => $mod, 'score' => 100, 'passedAt' => $now]);
      db_insert('mentor_policy', ['mentorId' => 'MEN-MV-1', 'policyVersion' => MS_POLICY_VERSION, 'signedName' => 'x', 'acceptedAt' => $now]);
      $a = backend_dispatch('admin.ms.match.approve', ['requesterId' => 'NGG-MV-ADM', 'memberId' => 'NGG-MV-K1', 'mentorIds' => ['MEN-MV-1']]);
      backend_dispatch('admin.ms.match.choose', ['requesterId' => 'NGG-MV-ADM', 'matchId' => $a['matchId'], 'mentorId' => 'MEN-MV-1', 'chosenBy' => 'mentee']);
      db_exec("UPDATE mentor_matches SET startedAt = ? WHERE memberId = 'NGG-MV-K1'", [gmdate('Y-m-d', time() - 95 * 86400)]);
      db_exec("UPDATE mentor_assignments SET startedAt = ? WHERE memberId = 'NGG-MV-K1'", [$ago(95)]);
      if (!db_row("SELECT 1 FROM mentor_assignments WHERE memberId = 'NGG-MV-K1' AND status = 'active'")) db_insert('mentor_assignments', ['mentorId' => 'MEN-MV-1', 'memberId' => 'NGG-MV-K1', 'status' => 'active', 'startedAt' => $ago(95)]);
      db_insert('mentor_messages', ['threadId' => 'chat:NGG-MV-K1', 'kind' => 'Reply', 'subjectId' => 'NGG-MV-K1', 'fromId' => 'NGG-MV-MEN', 'fromName' => 'Ngozi Eke', 'toId' => 'NGG-MV-K1', 'body' => 'Well done leading the team on Saturday.', 'createdAt' => $ago(1)]);
      $m0 = gmdate('Y-m'); $m1 = gmdate('Y-m', strtotime('first day of last month'));
      db_insert('mentor_scorecards', ['subjectId' => 'NGG-MV-K1', 'month' => $m1, 'scores' => '6,5,6,4,5,6,5,6,7,4', 'total' => 54, 'byKind' => 'mentor', 'mentorId' => 'MEN-MV-1', 'centre' => 'Egbeda', 'createdAt' => $now, 'updatedAt' => $now]);
      db_insert('mentor_scorecards', ['subjectId' => 'NGG-MV-K1', 'month' => $m0, 'scores' => '7,6,6,4,6,7,6,7,8,5', 'total' => 62, 'byKind' => 'mentor', 'mentorId' => 'MEN-MV-1', 'centre' => 'Egbeda', 'createdAt' => $now, 'updatedAt' => $now]);
      setting_set('curriculum', ['startDate' => gmdate('Y-m-d', time() - 14 * 86400)]);
      for ($w = 1; $w <= 3; $w++) {
        db_insert('curriculum_units', ['unitId' => "CU-MV-$w", 'course' => 'Coding', 'level' => '', 'week' => $w, 'position' => 1, 'title' => "Web pages, part $w", 'body' => "Pages are built from tags. Week $w.", 'objectives' => '["What a tag is"]', 'status' => 'published', 'version' => 1, 'passMark' => 50, 'createdAt' => $now]);
        db_insert('curriculum_checks', ['checkId' => "CHK-MV000$w", 'unitId' => "CU-MV-$w", 'kind' => 'mcq', 'prompt' => "Which tag makes the biggest heading? ($w)", 'options' => json_encode(['<p>', '<h1>', '<img>']), 'answer' => '1', 'points' => 1, 'position' => 1]);
      }
      setting_set('opportunities', [
        ['oppId' => 'OPP-FIT', 'title' => 'Girls in Tech Saturday bootcamp', 'org' => 'Lagos Tech Hub', 'type' => 'Training', 'closesOn' => gmdate('Y-m-d', time() + 20 * 86400), 'why' => 'You are learning to code', 'ageMin' => 12, 'ageMax' => 17, 'status' => 'active'],
        ['oppId' => 'OPP-OLD', 'title' => 'Internship for school leavers', 'org' => 'A bank', 'type' => 'Internship', 'closesOn' => '', 'why' => '', 'ageMin' => 17, 'ageMax' => 0, 'status' => 'active'],
        ['oppId' => 'OPP-SHUT', 'title' => 'Closed competition', 'org' => 'NGG', 'type' => 'Competition', 'closesOn' => '2020-01-01', 'why' => '', 'ageMin' => 0, 'ageMax' => 0, 'status' => 'active'],
      ]);
      db_insert('notifications', ['notifId' => 'N-MV-1', 'memberId' => 'NGG-MV-K1', 'kind' => 'mentor', 'title' => 'Ngozi replied to you', 'body' => '', 'linkPage' => 'mentor', 'readAt' => '', 'createdAt' => $now]);
      db_insert('notifications', ['notifId' => 'N-MV-BC', 'memberId' => '*', 'kind' => 'announcement', 'title' => 'Parents’ evening is on Friday', 'body' => 'Bring a guardian; the hall opens at five.', 'linkPage' => 'events', 'readAt' => '', 'createdAt' => gmdate('Y-m-d\\TH:i:s\\Z', time() - 90000), 'audience' => '']);
      for ($i = 0; $i < 9; $i++) db_insert('notifications', ['notifId' => 'N-MV-L' . $i, 'memberId' => 'NGG-MV-K1', 'kind' => 'system', 'title' => '12:30 · Break · Interact positively, build relationships and practise responsible communal behaviour ' . $i, 'body' => 'Division 1 · Creative & Performing Arts · Division 2 · Media & Content Strategy · Division 3 · Technology & Applied Engineering', 'linkPage' => '', 'readAt' => '', 'createdAt' => gmdate('Y-m-d\\TH:i:s\\Z', time() - 864000 - $i * 60)]);
      echo 'ok';`);
    server = spawn('php', ['-S', '127.0.0.1:' + PORT, '-t', ROOT], { cwd: ROOT, detached: true, stdio: 'ignore' });
    await waitForServer(BASE);
    const d = fs.existsSync('/opt/pw-browsers') && fs.readdirSync('/opt/pw-browsers').find(x => /^chromium-\d+$/.test(x));
    browser = await chromium.launch(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : d ? { executablePath: require('./_responsive-probe').chromiumPath(require('fs')) } : {});
    const q = sql => JSON.parse(php(`echo json_encode(${sql});`));
    const shot = (pg, n) => pg.screenshot({ path: (process.env.MP9_SHOTS || TMP) + '/' + n + '.png' });
    const main = pg => pg.innerText('main');
    const settle = pg => pg.waitForFunction(() => !document.querySelector('.m9x-load'), null, { timeout: 30000 }).catch(() => {});
    /* The member shell (src/modules/shell/ngg-shell.jsx): five places, each with its tabs, and a tab's own pages as
       a second row. A screen is reached the way a child reaches it: the place, then the tab, then the page. */
    const NAVMAP = { Mentor: ['Club', 'Mentor'], Progress: ['Me'], Learn: ['Learn', 'Homework'], Opportunities: ['Club', 'Opportunities'], Help: ['Me', 'Help'], 'My Genius ID': ['Me', 'Genius ID'] };
    const nav = async (pg, area, page) => {
      const [place, tab] = NAVMAP[area] || [area];
      await pg.click('aside nav button:has-text("' + place + '")'); await settle(pg);
      if (tab) await pg.locator('main nav button:has-text("' + tab + '"), a.ngg-ptab:has-text("' + tab + '")').first().click();
      if (page) { await pg.waitForSelector('.ngg-psubs', { timeout: 20000 }); await pg.click('.ngg-psub:has-text("' + page + '")'); }
      await settle(pg);
    };

    // ── Today ──
    // The week's mission (portals v10): one for every programme week, so the card has something real to show
    // whatever week the member is in. Its words must come from here — never the design's sample ("Ada").
    php(`for ($w = 1; $w <= 12; $w++) { if (!db_row("SELECT 1 FROM anchor_missions WHERE week = ?", [$w])) db_insert('anchor_missions', ['missionId' => 'MV-T-' . $w, 'week' => $w, 'orderIndex' => 0, 'title' => 'Interview a neighbour', 'prompt' => 'Ask them one thing they wish they had learnt at your age.', 'proof' => 'text', 'xp' => 40, 'type' => 'Reflect', 'estimatedMin' => 15, 'isActive' => 1]); }`);
    const mb = await as('NGG-MV-K1', false);
    await mb.goto(BASE + '/dashboard', { waitUntil: 'domcontentloaded' });
    await waitForBoot(mb);
    await mb.waitForSelector('.m9-app main', { timeout: 60000 }).catch(async e => { console.error('DEBUG', mb.errs.join('\n'), (await mb.innerText('body')).slice(0, 800)); throw e; });
    /* Every member's desktop Home is the v10 board (owner, 3 Dec 2026: "the dashboard design was not updated").
       This member is 14+, and 14+ used to keep the v9 Today; the board is drawn for everyone until the older
       bands have boards of their own. */
    await mb.waitForFunction(() => /Hi Tolu!/.test(document.body.innerText), null, { timeout: 30000 });
    const today = await main(mb);
    chk('Today (14+): the v10 board — greeting by name, the four counts, the week’s mission, lessons, mood and mentor', await mb.isVisible('.mp10a-app')
      && ['Streak', 'XP', 'Missions', 'Badges', 'This week’s mission', 'Keep learning', 'How are you today?', 'Saturday at the centre', 'My mentor'].every(x => today.includes(x)));
    chk('Today (14+): the old v9 banner is gone', !(await mb.isVisible('.m9x-hero')) && !/Good (morning|afternoon|evening), Tolu/.test(today));
    chk('/dashboard opens the Member Portal for an NGG member, by name', /Tolu/.test(today));
    const mis = await mb.innerText('section[aria-label="This week’s mission"]').catch(() => '');
    const titles = q(`array_column(db_all("SELECT title FROM anchor_missions"), "title")`);
    chk('Today: "This week’s mission" shows a real mission of this week, with a big Start button', /This week’s mission/.test(mis) && titles.some(t => mis.includes(t)) && /Start mission/.test(mis));
    chk('Today: no sample copy from the design reaches a child (no "Ada", no "first job")', !/\bAda\b|first job/.test(today));
    chk('Today: a year to the day with NGG is celebrated, and the welcome line names the tenure', await mb.isVisible('.m9x-celebrate:has-text("One year with NGG")') && /· One year with NGG/.test(await mb.innerText('.m9x-welcome')));
    await mb.click('.m9x-celebrate-x');
    chk('Today: putting the celebration away keeps it away', await mb.waitForSelector('.m9x-celebrate', { state: 'detached', timeout: 5000 }).then(() => true, () => false)
      && /true/.test(q(`db_row("SELECT stateValue FROM member_state WHERE memberId = 'NGG-MV-K1' AND stateKey = 'mp9.celebrated.tenure-y1'")['stateValue'] ?? ''`)));
    // A child's Today is not a statement: the account card is there only when something is owed. This
    // member owes nothing, so Today carries no "To pay now" — the account lives under Money.
    chk('Today: no account card when nothing is owed', !/To pay now/.test(today));
    // The page must not contradict itself: open Getting-started steps mean there IS something to do.
    const startOpen = await mb.evaluate(() => document.querySelectorAll('.m9x-start-i:not(.is-done)').length);
    chk('Today: never "Nothing waiting" while Getting started still has open steps', !startOpen || (!/Nothing waiting for you/.test(today) && !/all caught up/i.test(today.split(/To do/i)[1] || '')));
    const firstOpen = await mb.evaluate(() => { const i = document.querySelector('.m9x-start-i:not(.is-done) b'); return i ? i.innerText : ''; });
    chk('Today: an open step is listed once, not repeated in the banner and To do', !firstOpen || today.split(firstOpen).length - 1 === 1);
    // One streak on the screen: the Streak count, in days or "Not yet" — never a second, different number.
    const streaks = await mb.evaluate(() => (document.querySelector('main').innerText.match(/(\d+)-day streak|Streak\s*\n?\s*(\d+ days?|Not yet)/g) || []));
    chk('Today: one streak, read once (' + streaks.join(' / ') + ')', streaks.length === 1);
    /* The member shell (22 Dec 2026): the sidebar is the five places — Today, Learn, School, Club, Me — then the
       profile card, the same in the portal, Learn and the study tools. My Genius ID and Help are tabs of Me. */
    const side = await mb.evaluate(() => { const a = document.querySelector('aside[aria-label="My NGG"]'); return a ? { t: a.innerText, places: [...a.querySelectorAll('nav[aria-label="Sections"] button')].map(b => b.getAttribute('title')), you: [...a.querySelectorAll('nav[aria-label="You"] button')].map(b => b.getAttribute('aria-label')) } : null; });
    chk('Sidebar: the five places and nothing else (no "Your apps", no second Help)', !!side && side.places.join('|') === 'Today|Learn|School|Club|Me' && side.you.length === 0
      && !/Your apps|Anchor Journal|Get help/.test(side.t), JSON.stringify(side));
    // Below a 1240px portal the sidebar folds to a 76px rail: icons only, and every button keeps its name.
    await mb.setViewportSize({ width: 1100, height: 1000 }); await mb.waitForTimeout(150);
    const rail = await mb.evaluate(() => { const a = document.querySelector('aside[aria-label="My NGG"]'), bs = [...a.querySelectorAll('button')];
      return { w: Math.round(a.getBoundingClientRect().width), labels: [...a.querySelectorAll('.mpc-lbl')].filter(l => l.getClientRects().length).length, named: bs.every(b => (b.getAttribute('aria-label') || '').trim().length > 0) }; });
    chk('Sidebar: under 1240px it folds to a 76px rail of icons, every button still named (' + JSON.stringify(rail) + ')', rail.w === 76 && rail.labels === 0 && rail.named);
    await mb.setViewportSize({ width: 1280, height: 1000 }); await mb.waitForTimeout(150);
    chk('Top bar: one bell on the screen, and one search', await mb.evaluate(() => document.querySelectorAll('.m9-app button[aria-label="Notifications"]').length === 1 && document.querySelectorAll('.mpc-top .mpc-search').length === 1));
    chk('Today: the mentor card names the member’s mentor', /Ngozi|Coach Eke|Eke/.test(await mb.innerText('section[aria-label="My mentor"]').catch(() => '')));
    await shot(mb, 'today');
    await mb.click('main [role="group"][aria-label="How are you today?"] button:has-text("Okay")');
    await mb.waitForTimeout(1200);
    chk('Today: the wellbeing answer is this week’s check-in', q(`db_row("SELECT wellbeing FROM member_checkins WHERE memberId = 'NGG-MV-K1'")['wellbeing'] ?? ''`) === 'Okay');

    // ── Notifications: actions, per-person read, dismiss + undo, no overlap ──
    await mb.click('button[aria-label="Notifications"]:visible');
    await mb.waitForSelector('.m9n-panel .m9n-item', { timeout: 15000 });
    const geo = await mb.evaluate(() => {
      const items = Array.from(document.querySelectorAll('.m9n-item')).map(li => li.getBoundingClientRect());
      const list = document.querySelector('.m9n-list');
      const btn = document.querySelector('.m9n-act');
      return { overlap: items.some((r, i) => i && r.top < items[i - 1].bottom - 0.5), sideways: list.scrollWidth > list.clientWidth + 1,
               scrolls: list.scrollHeight > list.clientHeight, font: btn ? getComputedStyle(btn).fontFamily : '', panelFont: getComputedStyle(document.querySelector('.m9n-panel')).fontFamily };
    });
    chk('Notifications: long items stack without overlapping', !geo.overlap);
    chk('Notifications: the list scrolls up and down only, never sideways', geo.scrolls && !geo.sideways);
    chk('Notifications: buttons use the portal’s font, not the system one', /Source Sans 3/.test(geo.font) && /Source Sans 3/.test(geo.panelFont));
    const ptxt = await mb.innerText('.m9n-panel');
    chk('Notifications: grouped by day, with a named action', /Today/.test(ptxt) && /Earlier/.test(ptxt) && /Open the chat/.test(ptxt));
    await mb.click('.m9n-item:has-text("Parents’ evening") button[aria-label^="Dismiss"]');
    chk('Notifications: dismissing offers undo', /Removed/.test(await mb.innerText('.m9n-panel')));
    await mb.waitForTimeout(800);
    chk('Notifications: a dismissed broadcast is gone for this member only', q(`db_row("SELECT dismissedAt FROM notification_state WHERE memberId = 'NGG-MV-K1' AND notifId = 'N-MV-BC'")['dismissedAt'] ?? ''`) !== ''
      && q(`(int)db_row("SELECT COUNT(*) c FROM notification_state WHERE notifId = 'N-MV-BC' AND memberId <> 'NGG-MV-K1'")['c']`) === 0);
    await mb.click('.m9n-undo button:has-text("Undo")');
    await mb.waitForTimeout(800);
    chk('Notifications: undo brings it back', /Parents’ evening/.test(await mb.innerText('.m9n-panel')) && q(`db_row("SELECT dismissedAt FROM notification_state WHERE memberId = 'NGG-MV-K1' AND notifId = 'N-MV-BC'")['dismissedAt'] ?? 'x'`) === '');
    await mb.keyboard.press('Escape');
    chk('Notifications: Escape closes the panel and returns focus to the bell', !(await mb.isVisible('.m9n-panel')) && await mb.evaluate(() => (document.activeElement || {}).getAttribute && document.activeElement.getAttribute('aria-label') === 'Notifications'));
    await mb.click('button[aria-label="Notifications"]:visible');
    await mb.click('.m9n-item:has-text("Ngozi replied") .m9n-act');
    await mb.waitForTimeout(1200);
    chk('Notifications: the action marks it read', q(`array_values(array_filter(backend_dispatch('member.notifications', ['memberId' => 'NGG-MV-K1'])['notifications'], fn($n) => $n['notifId'] === 'N-MV-1'))[0]['readAt'] ?? ''`) !== '');
    chk('Notifications: and opens where it points (the mentor chat)', !(await mb.isVisible('.m9n-panel')) && /Coach Eke|Mentor/i.test(await mb.innerText('main')) && await mb.isVisible('main [aria-label="Message"]'));
    await shot(mb, 'notifications');
    await mb.click('aside nav button:has-text("Home")').catch(() => {}); await settle(mb);

    // ── My mentor ──
    await nav(mb, 'Mentor');
    await mb.fill('main [aria-label="Message"]', 'Can we practise my talk on Saturday?');
    await mb.click('main button[aria-label="Send"]');
    await mb.waitForFunction(() => /Can we practise my talk/.test(document.querySelector('main').innerText), null, { timeout: 15000 }).catch(() => {});
    chk('Mentor: a message lands in the mentor thread', q(`(int)db_row("SELECT COUNT(*) c FROM mentor_messages WHERE threadId = 'chat:NGG-MV-K1' AND fromId = 'NGG-MV-K1'")['c']`) >= 1);
    await shot(mb, 'mentor');
    await mb.click('main [role="tab"]:has-text("Sessions")');
    await mb.click('main button[aria-pressed]:has-text("My goal")');
    // A child addresses their mentor by title and surname (staff_public_name), never by first name.
    chk('Mentor: the mentor is “Coach Eke” on the child’s screen, never “Ngozi”', /Coach Eke/.test(await mb.innerText('main')) && !/Ngozi/.test(await mb.innerText('main')));
    await mb.click('main button:has-text("Send to Coach Eke")');
    await mb.waitForTimeout(1200);
    chk('Mentor: “Prepare for Saturday” sends the topics to the mentor', q(`(int)db_row("SELECT COUNT(*) c FROM mentor_messages WHERE threadId = 'chat:NGG-MV-K1' AND body LIKE 'Before Saturday%'")['c']`) === 1);
    await mb.click('main [role="tab"]:has-text("How it")');
    for (const b of await mb.$$('main [role="radiogroup"] button:has-text("Yes")')) await b.click();
    await mb.click('main button:has-text("Send to NGG")');
    await mb.waitForTimeout(1200);
    chk('Mentor: the relationship check is the child’s side, four answers', q(`db_row("SELECT answers FROM mentor_rel_checks WHERE subjectId = 'NGG-MV-K1' AND side = 'child'")['answers'] ?? ''`) === '[5,5,5,5]');

    // ── My growth ──
    await nav(mb, 'Progress');
    await mb.waitForFunction(() => /My Leadership Index/.test(document.querySelector('main').innerText), null, { timeout: 20000 });
    await mb.click('main [role="tab"]:has-text("My view")');
    const growTxt = await main(mb);
    chk('Growth: every row of the scorecard is named (the skills arrive as [name, hint] pairs)', /Communication/.test(growTxt) && /Speaks and listens clearly/.test(growTxt) && /Multiplication/.test(growTxt));
    await mb.click('main button[aria-label^="Raise"]');
    await mb.click('main button:has-text("Save my scores"), main button:has-text("Update my scores")');
    await mb.waitForTimeout(1200);
    chk('Growth: the member’s own scores are saved as their self-score', !!q(`db_row("SELECT scores FROM mentor_scorecards WHERE subjectId = 'NGG-MV-K1' AND byKind = 'member'")`));
    await shot(mb, 'growth');
    // The mentor's Saturday evaluation reaches the member: criteria, strength, next step — never the ratings.
    chk('Growth: before any evaluation, the card says when one will come', await mb.isVisible('.m9x-ev') && /evaluates you after each Saturday/.test(await mb.innerText('.m9x-ev')));
    php(`db_insert('mentor_reviews', ['subjectId' => 'NGG-MV-K1', 'period' => '2026-W42', 'mentorId' => 'NGG-MV-M1', 'answers' => '{}', 'evalJson' => json_encode(['date' => '2026-10-17', 'by' => 'Ngozi', 'strength' => 'Led the huddle calmly', 'next' => 'Hand the assignment in at check-in',
      'criteria' => ['punctuality' => 'Strong', 'assignment' => 'Not yet', 'participation' => 'Demonstrated', 'respect' => 'Strong', 'teamwork' => 'Demonstrated', 'courage' => 'Emerging', 'initiative' => 'Emerging', 'reflection' => 'Demonstrated'], 'staffNote' => 'SECRET-STAFF-NOTE'])]);`);
    // Loaded once a visit, so a fresh visit picks it up.
    await mb.reload({ waitUntil: 'domcontentloaded' }); await waitForBoot(mb); await mb.waitForSelector('.m9-app main', { timeout: 60000 }); await nav(mb, 'Progress');
    await mb.waitForFunction(() => /Led the huddle calmly/.test((document.querySelector('.m9x-ev') || {}).innerText || ''), null, { timeout: 20000 });
    const evT = await mb.innerText('.m9x-ev');
    chk('Growth: the evaluation shows each criterion, the strength and the next step', /Punctuality/.test(evT) && /Strong/.test(evT) && /Hand the assignment in/.test(evT));
    chk('Growth: and never the mentor\'s staff note', !/SECRET-STAFF-NOTE/.test(evT));
    await mb.click('main [role="tab"]:has-text("This week")');
    await mb.fill('main textarea[placeholder^="e.g. builds"], main textarea[placeholder^="e.g. is brave"]', 'builds apps that help my community');
    await mb.fill('main input[aria-label="Step 1"]', 'Finish the loops lesson');
    await mb.click('main article button:has-text("Save")');
    await mb.waitForTimeout(1200);
    const mentee = q(`backend_dispatch('member.mentor.mentee', ['requesterId' => 'NGG-MV-MEN', 'subjectId' => 'NGG-MV-K1'])`);
    if (!mentee.ok) console.error('mentee view:', JSON.stringify(mentee).slice(0, 300));
    chk('Growth: “Who I’m becoming” is saved and shows on the mentor’s timeline', /builds apps that help my community/.test(JSON.stringify(mentee.timeline || [])));
    await mb.click('main [role="tab"]:has-text("Wellness")');
    await mb.fill('main input[aria-label="A line for the record"]', 'Built my first page with a heading today.');
    await mb.click('main button:has-text("Save"):near(input[aria-label="A line for the record"])');
    await mb.waitForTimeout(1200);
    chk('Growth: a line for the record is a journal entry shared with the mentor', q(`(int)db_row("SELECT COUNT(*) c FROM journal WHERE memberId = 'NGG-MV-K1' AND visibility = 'mentor' AND body LIKE 'Built my first page%'")['c']`) === 1);

    // ── Learn: the portal hands the lesson over to the Learn app ──
    /* A lesson used to be a sheet over this portal: no address, nothing to
       send somebody, and Back closing it instead of going back. It is a
       PLACE now, at /learn/lesson/<id>, and the answering of it belongs to
       that app's own suite (tests/learn-app.test.js). What the portal still
       owes is the handoff — so that is what this pins, rather than driving a
       sheet that no longer exists. */
    await nav(mb, 'Learn');
    await mb.waitForFunction(() => /Web pages, part/.test(document.querySelector('main').innerText), null, { timeout: 20000 }).catch(async e => { console.error('DEBUG', mb.errs && mb.errs.join('\n'), (await mb.innerText('main')).slice(0, 1200)); throw e; });
    await mb.click('main button:has-text("Web pages, part")');
    await mb.waitForFunction(() => /^\/learn\/lesson\//.test(location.pathname), null, { timeout: 20000 });
    await waitForBoot(mb);
    await mb.waitForSelector('.lrn-lesson', { timeout: 60000 });
    chk('Learn: a lesson opens the Learn app AT that lesson, not a sheet over the portal',
      /^\/learn\/lesson\/CU-MV-\d+$/.test(new URL(mb.url()).pathname) && /Web pages, part/.test(await mb.innerText('.lrn-lesson')));
    await shot(mb, 'lesson');

    // ── Opportunities ──
    /* Back out of the Learn app to the portal. It is a real navigation now,
       not an overlay closing, so the portal boots again. */
    await mb.goBack({ waitUntil: 'domcontentloaded' });
    await waitForBoot(mb);
    await mb.waitForSelector('.m9-app main', { timeout: 60000 });
    await nav(mb, 'Opportunities');
    await mb.waitForFunction(() => /Girls in Tech/.test(document.querySelector('main').innerText), null, { timeout: 20000 });
    const opp = await main(mb);
    chk('Opportunities: only the open ones that fit a 14-year-old', /Girls in Tech/.test(opp) && !/school leavers/.test(opp) && !/Closed competition/.test(opp));
    await mb.click('main article button[aria-pressed]');
    await mb.waitForTimeout(900);
    chk('Opportunities: Save is the member’s own bookmark', /OPP-FIT/.test(q(`db_row("SELECT stateValue FROM member_state WHERE memberId = 'NGG-MV-K1' AND stateKey = 'mp9.opps'")['stateValue'] ?? ''`)));

    // ── Records: a request to the desk ──
    await nav(mb, 'Help', 'My requests');
    await mb.click('main button[aria-pressed]:has-text("Correct my details")');
    await mb.fill('main label:has-text("What needs changing") input', 'My school is now Egbeda Grammar.');
    await mb.click('main button:has-text("Send")');
    await mb.waitForTimeout(1200);
    chk('Records: a request reaches the desk', q(`(int)db_row("SELECT COUNT(*) c FROM member_requests WHERE memberId = 'NGG-MV-K1' AND kind = 'details'")['c']`) === 1);

    // ── Help: a concern ──
    await nav(mb, 'Help');
    await mb.click('main button[aria-pressed]:has-text("Someone is bullying me")');
    await mb.fill('main textarea', 'Two older boys keep taking my lunch at the gate.');
    await mb.click('main button:has-text("Send privately")');
    await mb.waitForFunction(() => /Your reference is/.test(document.querySelector('main').innerText), null, { timeout: 20000 }).catch(() => {});
    chk('Help: a concern is a safeguarding case, with its reference on screen', q(`(int)db_row("SELECT COUNT(*) c FROM safeguarding_cases WHERE reporterId = 'NGG-MV-K1'")['c']`) === 1 && /Your reference is \S+/.test(await main(mb)));
    await shot(mb, 'help');

    // ── Me: the gate pass ──
    await nav(mb, 'My Genius ID');
    await mb.click('main button:has-text("Show at the gate")');
    await mb.waitForSelector('[role="dialog"] img[alt="Your gate pass QR code"]', { timeout: 20000 }).catch(() => {});
    chk('Me: the gate pass is the member’s real QR', await mb.isVisible('[role="dialog"] img[alt="Your gate pass QR code"]'));
    await mb.keyboard.press('Escape');

    // ── Phone width ──
    const ph = await as('NGG-MV-K1', false, { width: 390, height: 844 });
    await ph.goto(BASE + '/dashboard', { waitUntil: 'domcontentloaded' });
    await waitForBoot(ph);
    await ph.waitForSelector('.m9-app nav[aria-label="My NGG"]', { timeout: 60000 });
    const fit = await ph.evaluate(() => { const n = document.querySelector('.m9-app nav[aria-label="My NGG"]'); const r = n.getBoundingClientRect();
      const css = [...document.styleSheets].some(sh => { try { return [...sh.cssRules].some(x => /100dvh/.test(x.cssText) && /m9-e375159/.test(x.cssText)); } catch (_) { return false; } });
      return { bottom: Math.round(r.bottom), vh: innerHeight, scroll: document.scrollingElement.scrollHeight, dvh: css }; });
    chk('Phone: the bottom bar sits fully on screen, and nothing pushes the page past it', fit.bottom <= fit.vh && fit.scroll <= fit.vh + 1);
    chk('Phone: the frame is the visible height (dvh), so a browser address bar cannot push the bar off screen', fit.dvh);
    chk('Phone: the bottom tab bar replaces the sidebar', await ph.isVisible('.m9-app nav[aria-label="My NGG"]') && !(await ph.isVisible('.m9-app aside')));
    /* Home on a phone (mp10-phone-home.jsx), a 14-year-old: ONE hero task with one button first, then the four
       shortcuts and today's goals — the Duolingo method the owner asked for — and nothing of v9's Today twice. */
    await ph.waitForSelector('.mph-hero', { timeout: 30000 }).catch(() => {});
    const pho = await ph.evaluate(() => { const m = document.querySelector('main'); const t = m.innerText;
      const order = ['.mph-greet', '.mph-hero', '.mph-shorts'].map(q => { const e = m.querySelector(q); return e ? e.getBoundingClientRect().top : -1; });
      return { t, order, heroBtns: document.querySelectorAll('.mph-hero button').length, shorts: [...document.querySelectorAll('.mph-short')].map(b => b.innerText.trim()), h1: document.querySelectorAll('main h1').length }; });
    chk('Phone home (14): greeting, then one hero task with ONE button, then the shortcuts', pho.order.every(x => x >= 0) && pho.order[0] < pho.order[1] && pho.order[1] < pho.order[2] && pho.heroBtns === 1 && pho.h1 === 1, JSON.stringify(pho.order));
    chk('Phone home (14): the 14–15 shortcuts and today’s goals, read from the record', pho.shorts.join('|') === 'Study tools|Journal|Mentor|Timetable' && /Today’s goals/.test(pho.t) && /Earn 40 XP in Learn/.test(pho.t) && /Write in your journal/.test(pho.t), pho.shorts.join('|'));
    chk('Phone home: v9’s Today is not drawn under it (no second greeting)', !/Good (morning|afternoon|evening), \S+[\s\S]*Good (morning|afternoon|evening),/.test(pho.t));
    await shot(ph, 'phone-today');
    // Progress on a phone: the stat tiles two by two, and each skill a name, a number and one bar.
    await ph.goto(BASE + '/dashboard/growth', { waitUntil: 'domcontentloaded' }); await waitForBoot(ph);
    await ph.waitForSelector('.mpg-skill', { timeout: 30000 }).catch(() => {});
    const pg = await ph.evaluate(() => ({ tiles: document.querySelectorAll('.mpg-tile').length, skills: document.querySelectorAll('.mpg-skill').length,
      over: document.querySelector('.mpg') ? document.querySelector('.mpg').scrollWidth > document.querySelector('.mpg').clientWidth + 1 : true }));
    chk('Progress (phone): four stat tiles and one row per skill, nothing wider than the screen', pg.tiles === 4 && pg.skills >= 5 && !pg.over, JSON.stringify(pg));
    // The place's tabs (Me: Progress, Badges, Journal, Genius ID, Help) are ONE row that scrolls sideways, never
    // two rows on a phone (owner, 2 Dec 2026).
    const at = await ph.evaluate(() => { const n = document.querySelector('.m9-app nav[aria-label="Me"]'); if (!n) return null;
      const tops = [...n.querySelectorAll('button')].map(b => Math.round(b.getBoundingClientRect().top));
      return { n: tops.length, rows: new Set(tops).size, scrolls: getComputedStyle(n).overflowX === 'auto' }; });
    chk('Progress (phone): the area tabs are one row that scrolls sideways', !!at && at.n >= 3 && at.rows === 1 && at.scrolls, JSON.stringify(at));
    await shot(ph, 'phone-growth');
    chk('no page errors (member)', mb.errs.length === 0 && ph.errs.length === 0);
    if (mb.errs.length || ph.errs.length) console.error(mb.errs.concat(ph.errs).join('\n'));

    // ── Age: an 11-year-old gets the simple view, and can switch it ──
    const kid = await as('NGG-MV-K2', false);
    await kid.goto(BASE + '/dashboard', { waitUntil: 'domcontentloaded' });
    await waitForBoot(kid);
    // From 9 to 13, Today is the v10 board (portals redesign) on the child's own record.
    await kid.waitForFunction(() => /This week’s mission/.test((document.querySelector('main') || {}).innerText || ''), null, { timeout: 60000 }).catch(() => {});
    // The sidebar: the five places, the same for every member.
    const kidNav = await kid.evaluate(() => [...document.querySelectorAll('aside nav')].map(n => n.innerText).join('\n')).catch(() => '');
    const kidToday = await kid.innerText('main');
    const kidFirst = q(`db_row("SELECT fullName FROM members WHERE memberId = 'NGG-MV-K2'")['fullName'] ?? ''`).split(' ')[0];
    chk('v10 Today for an 11-year-old: the board, greeting them by name, with the week’s mission, lessons, mood and mentor', new RegExp('Hi ' + kidFirst + '!').test(kidToday)
      && ['This week’s mission', 'Keep learning', 'Courage dare', 'How are you today?', 'Saturday at the centre', 'My mentor', 'Streak', 'Missions', 'Badges'].every(x => kidToday.includes(x)));
    await shot(kid, 'kid-today');
    // …and the same 11-year-old on a phone: the 9–13 phone board — the mission as the hero, the week as a path, daily quests.
    const kidPh = await as('NGG-MV-K2', false, { width: 390, height: 844 });
    await kidPh.goto(BASE + '/dashboard', { waitUntil: 'domcontentloaded' }); await waitForBoot(kidPh);
    await kidPh.waitForSelector('.mph-hero', { timeout: 60000 }).catch(() => {});
    const kp = await kidPh.evaluate(() => ({ t: document.querySelector('main').innerText, nodes: document.querySelectorAll('.mph-path .mph-node').length,
      shorts: [...document.querySelectorAll('.mph-short')].map(b => b.innerText.trim()), hero: (document.querySelector('.mph-hero') || {}).innerText || '' }));
    chk('Phone home (11): “Hi <name>!”, the week’s mission as the hero, and its button', new RegExp('Hi ' + kidFirst + '!').test(kp.t) && /TODAY’S MISSION|Today’s mission/i.test(kp.hero) && /Start mission|Try it again|See my missions/.test(kp.hero), kp.hero.slice(0, 160));
    chk('Phone home (11): the week as a path ending in the next level, and the daily quests', kp.nodes >= 2 && /This week/.test(kp.t) && /Level \d|Vanguard/.test(kp.t) && /Daily quests/.test(kp.t) && /Resets at midnight/.test(kp.t));
    chk('Phone home (11): the 9–13 shortcuts', kp.shorts.join('|') === 'Journal|Courage dare|Ask the Helper|Genius ID', kp.shorts.join('|'));
    await shot(kidPh, 'kid-phone-today');
    chk('no page errors (11, phone)', kidPh.errs.length === 0, kidPh.errs.join(' | '));
    const sample = kidToday.match(/\bAda\b|Aunty Tolu|first job|Igi kan|Points this week/);
    chk('v10 Today: no sample copy from the design (no “Ada”, “Aunty Tolu”, “first job”, proverb)' + (sample ? ' — found “' + sample[0] + '” in: ' + kidToday.slice(Math.max(0, sample.index - 80), sample.index + 80).replace(/\s+/g, ' ') : ''), !sample);
    chk('v10 Today: nothing twice — the old Today blocks and the second greeting are gone', (kidToday.match(/How are you/g) || []).length === 1 && !/Good (morning|afternoon|evening),/.test(kidToday));
    // One menu for every member (portals v10): the simple view has the SAME places as the full
    // view, so a child who moves up never relearns where anything is — only plainer words inside.
    chk('Simple view: the same five places as everybody (Today, Learn, School, Club, Me), no Money or Account', ['Today', 'Learn', 'School', 'Club', 'Me'].every(l => kidNav.includes(l)) && !/Money|Account|Grow\b/.test(kidNav));
    await kid.click('main a:has-text("See all")'); await settle(kid);
    chk('v10 Today: “See all” opens Learn', /\/dashboard\/learn/.test(kid.url()));
    chk('Simple view: a big button opens its page, with plain tab names', /My lessons/.test(await kid.innerText('main nav').catch(() => '')));
    // For a child, Genius ID is one page — their profile, in plain words — so it has no second row.
    await kid.click('aside nav button:has-text("Me")'); await settle(kid);
    await kid.click('main nav button:has-text("My profile")'); await settle(kid);
    chk('Simple view: the profile tab is in plain words, with no second row (no Money for a child)', (await kid.$$('.ngg-psubs')).length === 0);
    chk('Profile: the view switch says which view is on', (await kid.getAttribute('.m9x-view-opt:has-text("Simple")', 'aria-pressed')) === 'true');
    await kid.click('.m9x-view-opt:has-text("Full")');
    // One menu for both views now: what changes is the wording inside it ("My profile" → "Profile & ID card").
    await kid.waitForFunction(() => /Profile & ID card/.test((document.querySelector('.ngg-psubs') || {}).innerText || ''), null, { timeout: 10000 }).catch(() => {});
    await kid.waitForTimeout(400);
    chk('Profile: switching to Full is the member’s own choice, saved', q(`db_row("SELECT stateValue FROM member_state WHERE memberId = 'NGG-MV-K2' AND stateKey = 'mp9.view'")['stateValue'] ?? ''`).replace(/"/g, '') === 'full' && /Profile & ID card/.test(await kid.innerText('.ngg-psubs')));
    chk('Full view by default from 13: a 14-year-old sees no big buttons', !(await mb.isVisible('.m9x-kid')));
    await shot(kid, 'kid-profile');

    // ── The photo is changed by asking: the child sends one, the desk decides ──
    await kid.click('button:has-text("Edit profile")');
    await kid.waitForSelector('input[aria-label="Choose the photo you want"]', { timeout: 15000 });
    // A blurred photo is refused before it is sent, in words a child can act on (the photo quality gate).
    const { testPhoto } = require('./_photo');
    await kid.setInputFiles('input[aria-label="Choose the photo you want"]', await testPhoto(kid, { blur: 4, name: 'me.jpg' }));
    chk('Photo: a blurred photo is refused before it is sent, saying why', await kid.waitForFunction(() => /blurry/i.test(document.body.innerText), null, { timeout: 15000 }).then(() => true, () => false)
      && !(await kid.$('img[alt="The photo you chose"]')));
    await kid.setInputFiles('input[aria-label="Choose the photo you want"]', await testPhoto(kid, { name: 'me.jpg' }));
    await kid.waitForSelector('img[alt="The photo you chose"]', { timeout: 15000 });
    await kid.fill('input[aria-label="Why you want to change it"]', 'My old one is from last year');
    await kid.waitForFunction(() => { const b = [...document.querySelectorAll('button')].find(x => /Send to the desk/.test(x.textContent)); return b && !b.disabled; }, null, { timeout: 30000 });
    await kid.click('button:has-text("Send to the desk")');
    await kid.waitForSelector('text=Waiting for the desk', { timeout: 15000 }).catch(() => {});
    chk('Photo: the child’s new photo goes to the desk as an ask, with their reason', q(`db_row("SELECT reason FROM photo_change_requests WHERE subjectId = 'NGG-MV-K2' AND status = 'pending'")['reason'] ?? ''`) === 'My old one is from last year');
    chk('Photo: …and nothing on their record changes yet', q(`db_row("SELECT photoUrl FROM members WHERE memberId = 'NGG-MV-K2'")['photoUrl'] ?? ''`) === '');
    chk('Photo: the sheet says it is waiting, and offers to withdraw', await kid.isVisible('text=Waiting for the desk') && await kid.isVisible('button:has-text("Withdraw")'));
    await shot(kid, 'kid-photo-ask');
    chk('no page errors (11-year-old)', kid.errs.length === 0);
    if (kid.errs.length) console.error(kid.errs.join('\n'));

    // ── An account whose type is not spelled exactly "NGG" is still a member ──
    const lc = await as('NGG-MV-K3', false);
    await lc.goto(BASE + '/dashboard', { waitUntil: 'domcontentloaded' }); await waitForBoot(lc);
    await lc.waitForSelector('.m9-app main', { timeout: 60000 }).catch(() => {});
    chk('Type "ngg" (any case) opens the new portal, as the server counts it', await lc.isVisible('.m9-app main'));

    // ── Classic stays reachable ──
    await mb.goto(BASE + '/dashboard?classic=1', { waitUntil: 'domcontentloaded' });
    await waitForBoot(mb);   // a dev boot is ~60s; a bare 60s selector wait was a coin flip
    await mb.waitForSelector('.page.dashboard', { timeout: 60000 }).catch(() => {});
    chk('?classic=1 still opens the older dashboard, with the site header', await mb.isVisible('.page.dashboard'));

    // ── Control Room: an admin adds an opportunity, the member sees it ──
    const ad = await as('NGG-MV-ADM', true);
    await ad.goto(BASE + '/control/learning/opps', { waitUntil: 'domcontentloaded' });
    await waitForBoot(ad);
    await ad.waitForSelector('button:has-text("Add an opportunity")', { timeout: 60000 });
    await ad.click('button:has-text("Add an opportunity")');
    await ad.fill('[role="dialog"] input >> nth=0', 'Young Speakers competition');
    await ad.click('[role="dialog"] button:has-text("Add")');
    await ad.waitForTimeout(1500);
    chk('Control Room: an opportunity added there is offered to the member', (q(`member_opps(['memberId' => 'NGG-MV-K1'])['items']`) || []).some(o => o.title === 'Young Speakers competition'));
    await shot(ad, 'control-opps');

    // ── The desk approves the child's photo from the Inbox ──
    await ad.goto(BASE + '/control/inbox/photos', { waitUntil: 'domcontentloaded' });
    await waitForBoot(ad);
    await ad.waitForSelector('text=Asks to change their photo', { timeout: 60000 }).catch(() => {});
    await ad.click('text=Asks to change their photo').catch(() => {});
    await ad.waitForSelector('figcaption:has-text("Asked for")', { timeout: 15000 }).catch(() => {});
    chk('Inbox: the ask shows the photo now beside the one asked for', await ad.isVisible('figcaption:has-text("Asked for")') && await ad.isVisible('figcaption:has-text("Now")'));
    await shot(ad, 'control-photo-ask');
    await ad.click('.cr-ib-pane button:has-text("Approve")').catch(() => ad.click('button:has-text("Approve")'));
    await ad.waitForTimeout(1500);
    chk('Inbox: approved, the photo the child sent is on their record', q(`db_row("SELECT photoUrl FROM members WHERE memberId = 'NGG-MV-K2'")['photoUrl'] ?? ''`) !== ''
      && q(`db_row("SELECT status FROM photo_change_requests WHERE subjectId = 'NGG-MV-K2' ORDER BY id DESC LIMIT 1")['status'] ?? ''`) === 'approved');
    chk('no page errors (admin)', ad.errs.length === 0);
    /* MP9_AUDIT=dir: every area and every sub-tab, whole pages, desktop and phone — what a child sees. */
    if (process.env.MP9_AUDIT) {
      for (const [vw, vh, tag] of [[1280, 2600, 'd'], [390, 2600, 'p']]) {
        const au = await as('NGG-MV-K1', false, { width: vw, height: vh });
        await au.goto(BASE + '/dashboard', { waitUntil: 'domcontentloaded' }); await waitForBoot(au);
        await au.waitForSelector('.m9-app main', { timeout: 60000 }); await settle(au);
        const areas = await au.evaluate(t => Array.from(document.querySelectorAll(t === 'd' ? '.m9-app aside nav button' : '.m9-app nav[aria-label="My NGG"] button')).map(b => b.innerText.trim()).filter(Boolean).filter(l => !/Journal$|^Labs$|^Community$/.test(l)), tag);
        for (const area of areas) {
          const sel = (tag === 'd' ? '.m9-app aside nav button' : '.m9-app nav[aria-label="My NGG"] button') + ':has-text("' + area + '")';
          await au.click(sel).catch(() => {}); await settle(au); await au.waitForTimeout(600);
          const tabs = await au.evaluate(() => Array.from(document.querySelectorAll('main nav button')).map(b => b.innerText.trim()).filter(Boolean));
          await au.screenshot({ path: process.env.MP9_AUDIT + '/' + tag + '-' + area.replace(/\W+/g, '_') + '.png', timeout: 8000, animations: 'disabled' }).catch(() => {});
          fs.appendFileSync(process.env.MP9_AUDIT + '/areas.txt', tag + ' ' + area + ' :: tabs ' + JSON.stringify(tabs) + '\n');
          for (const tb of tabs.slice(1).filter(t => !/↗/.test(t))) {
            await au.click('main nav button:has-text("' + tb + '")').catch(() => {}); await settle(au); await au.waitForTimeout(500);
            await au.screenshot({ path: process.env.MP9_AUDIT + '/' + tag + '-' + area.replace(/\W+/g, '_') + '-' + tb.replace(/\W+/g, '_') + '.png', timeout: 8000, animations: 'disabled' }).catch(e => fs.appendFileSync(process.env.MP9_AUDIT + '/areas.txt', 'shot failed ' + tag + ' ' + area + '/' + tb + '\n'));
          }
        }
        fs.appendFileSync(process.env.MP9_AUDIT + '/areas.txt', tag + ' errors ' + JSON.stringify(au.errs) + '\n');
      }
    }
    if (ad.errs.length) console.error(ad.errs.join('\n'));
  } catch (e) {
    failed++;
    console.error('  ✗ FAIL: ' + (e && e.stack || e));
  } finally {
    try { browser && await browser.close(); } catch (_) {}
    cleanup();
  }
  console.log('\n' + (failed ? `❌ FAIL: ${passed} passed, ${failed} failed (member v9)` : `✅ PASS: ${passed} passed, 0 failed (member v9)`));
  process.exit(failed ? 1 : 0);
})();
