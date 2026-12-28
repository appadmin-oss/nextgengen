#!/usr/bin/env node
/* ============================================================================
   The member portal, end to end (src/modules/member/ on NGG UI; docs/design/NGG-UI.md): an NGG member at
   /dashboard gets the portal on their real records, and every write lands where staff will read it — the
   check-in, the mentor thread, the relationship check, self-scores, "Future me" (on the mentor's timeline), a
   journal line, an opportunity bookmark, a request to the desk, a safeguarding concern and a photo ask. The
   Control Room adds an opportunity and the member sees it. Classic stays one query string away.
   (Was tests/member-v9.test.js; the behaviours are the same, the markup is the kit's.)

   Run:  node tests/member-portal.test.js     (MP9_SHOTS=dir for screenshots)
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
function location_is(u, p) { return new URL(u).pathname === p; }
const chk = (m, c, extra) => { if (c) { passed++; console.log('  ✓ ' + m); } else { failed++; console.error('  ✗ FAIL: ' + m + (extra ? ' — ' + extra : '')); } };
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
  if (!chromium) { console.log('⏭  member portal: skipped (playwright not installed)'); process.exit(0); }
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
    const shot = (pg, n) => pg.screenshot({ path: (process.env.MP9_SHOTS || TMP) + '/' + n + '.png', fullPage: true });
    /* The rebuilt portal (src/modules/member/; NGG UI): the page is .ui-page, the places are the frame's, a dialog
       is .ui-sheet. A screen is reached the way a child reaches it — a place, then a tab — or by its address. */
    const main = pg => pg.innerText('.mem-root .ui-page');
    /* The weekly check-in: in the Now card, or a row that brings it there. */
    const checkIn = async (pg, mood) => {
      if (!await pg.$('.td-now [role="radiogroup"]')) await pg.click('.ui-page ul[aria-label="Also today"] .ui-row:has-text("How is your week going")');
      await pg.click('.td-now [role="radiogroup"] button:has-text("' + mood + '")');
      await pg.click('.td-now .ui-btn:has-text("Send my answer")');
      await pg.waitForTimeout(1200);
    };
    const settle = pg => pg.waitForFunction(() => !document.querySelector('.mem-root .ui-state[aria-busy="true"]'), null, { timeout: 30000 }).catch(() => {});
    const go = async (pg, path) => { await pg.evaluate(u => nggGo(u), path); await pg.waitForFunction(u => location.pathname === u, path, { timeout: 20000 }); await settle(pg); await pg.waitForTimeout(300); };
    const place = (pg, label) => pg.locator('.ui-app [href]:has-text("' + label + '"), .ui-app button:has-text("' + label + '")').filter({ visible: true }).first().click();
    const tab = (pg, label) => pg.locator('.ui-page .ui-tabs :is(a,button):has-text("' + label + '")').first().click();
    const boot = async pg => { await pg.goto(BASE + '/dashboard', { waitUntil: 'domcontentloaded' }); await waitForBoot(pg);
      await pg.waitForSelector('.mem-root .ui-page h1', { timeout: 90000 }).catch(async e => { console.error('DEBUG', pg.errs.join('\n'), (await pg.innerText('body')).slice(0, 800)); throw e; });
      await settle(pg); };

    // ── Today ──
    // The week's mission: one for every programme week, so Today has something real to show whatever the week.
    // …and a term that covers today, whatever today is: between terms (e.g. 24 December) the server rightly says
    // week 0 and there is no mission, which made this suite pass or fail by the calendar.
    php(`ensure_year((int)gmdate('Y')); if (!db_row("SELECT 1 FROM sessions WHERE sessionId = 'MV-TERM'")) db_insert('sessions', ['sessionId' => 'MV-TERM', 'code' => 'MVTERM', 'year' => (int)gmdate('Y'), 'name' => 'Test term', 'startDate' => gmdate('Y-m-d', time() - 14 * 86400), 'endDate' => gmdate('Y-m-d', time() + 60 * 86400), 'isActive' => 1]);`);
    // Its words must come from the record — never a design's sample ("Ada").
    php(`for ($w = 1; $w <= 12; $w++) { if (!db_row("SELECT 1 FROM anchor_missions WHERE week = ?", [$w])) db_insert('anchor_missions', ['missionId' => 'MV-T-' . $w, 'week' => $w, 'orderIndex' => 0, 'title' => 'Interview a neighbour', 'prompt' => 'Ask them one thing they wish they had learnt at your age.', 'proof' => 'text', 'xp' => 20]); } echo 'ok';`);
    const mb = await as('NGG-MV-K1', false);
    await boot(mb);
    await mb.waitForSelector('.mem-root .td-now', { timeout: 30000 }).catch(() => {});
    await mb.waitForTimeout(1500);   // the study hour answers; the card may move up to it
    const today = await main(mb);
    /* Today (arena, 27 Dec 2026): ONE next-step card with the screen's one filled button, then at most three rows. */
    chk('Today: the first thing is one next-step card, with the one filled button inside it, then at most three rows',
      await mb.evaluate(() => { const pg = document.querySelector('.mem-root .ui-page'), now = pg.querySelector('.td-now');
        const prim = [...pg.querySelectorAll('.ui-btn.is-primary')].filter(b => b.getClientRects().length);
        const rows = pg.querySelectorAll('ul[aria-label="Also today"] > li').length;
        return !!now && prim.length === 1 && now.contains(prim[0]) && rows <= 3; }));
    chk('/dashboard opens the member portal for an NGG member, greeting them by name', /Good (morning|afternoon|evening), Tolu/.test(await mb.innerText('.ui-page h1')));
    chk('Today: the one frame — five places, Today current, and Today · Week as the tabs', await mb.evaluate(() => {
      const places = [...document.querySelectorAll('.ui-app nav')].find(n => n.getClientRects().length && /Today/.test(n.innerText) && /Club/.test(n.innerText));
      const tabs = [...document.querySelectorAll('.ui-page .ui-tabs a, .ui-page .ui-tabs button')].map(a => a.textContent.trim());
      return !!places && tabs.join('|') === 'Today|Week'; }));
    const titles = q(`array_column(db_all("SELECT title FROM anchor_missions"), "title")`);
    /* The mission is the card on Thursday and Friday and a row otherwise; with three rows taken it lives in Club → Saturday. */
    let missionAt = today;
    if (!titles.some(t => today.includes(t))) { await mb.goto(BASE + '/dashboard/saturday', { waitUntil: 'domcontentloaded' }); await waitForBoot(mb); await mb.waitForTimeout(2500);
      missionAt = await main(mb); await mb.goto(BASE + '/dashboard', { waitUntil: 'domcontentloaded' }); await waitForBoot(mb); await mb.waitForSelector('.mem-root .td-now', { timeout: 30000 }).catch(() => {}); }
    chk('Today: "This week’s mission" is a real mission of this week, on Today or one tap away in Saturday', titles.some(t => missionAt.includes(t)) && /mission/i.test(missionAt), (today.match(/[^\n]*\n?[^\n]*mission[\s\S]{0,300}/i) || [today.slice(-700)])[0].replace(/\n+/g, ' | ') + ' || titles: ' + titles.join(', '));
    chk('Today: no sample copy from a design reaches a child (no "Ada", no "first job")', !/\bAda\b|first job|Aunty Tolu/.test(today));
    chk('Today: a year to the day with NGG is celebrated, and the lead names the tenure', /One year with NGG/.test(today));
    await mb.click('.ui-notice button:has-text("Put it away")');
    await mb.waitForTimeout(800);
    chk('Today: putting the celebration away keeps it away', !/Put it away/.test(await main(mb))
      && /true/.test(q(`db_row("SELECT stateValue FROM member_state WHERE memberId = 'NGG-MV-K1' AND stateKey = 'mp9.celebrated.tenure-y1'")['stateValue'] ?? ''`)));
    chk('Today: no account notice when nothing is owed', !/to pay/i.test(today));
    chk('Today: never "Nothing waiting" while Getting started still has open steps', !/Getting started/.test(today) || !/Nothing waiting for you|all caught up/i.test(today));
    chk('Today: at most one primary button', await mb.evaluate(() => [...document.querySelectorAll('.mem-root .ui-btn.is-primary')].filter(b => b.getClientRects().length).length <= 1));
    chk('Today: a mentor is named only by their public name, never their own', !/Ngozi/.test(today));
    chk('Top bar: one bell and one search', await mb.evaluate(() => [...document.querySelectorAll('.ui-app button[aria-label^="Notifications"]')].filter(b => b.getClientRects().length).length === 1
      && [...document.querySelectorAll('.ui-app button[aria-label^="Go to a page"]')].filter(b => b.getClientRects().length).length === 1));
    await shot(mb, 'today');
    await checkIn(mb, 'Okay');
    chk('Today: the wellbeing answer is this week’s check-in', q(`db_row("SELECT wellbeing FROM member_checkins WHERE memberId = 'NGG-MV-K1'")['wellbeing'] ?? ''`) === 'Okay');

    // ── Notifications: per-person read, dismiss + undo, Escape back to the bell ──
    await mb.locator('.ui-app button[aria-label^="Notifications"]').filter({ visible: true }).first().click();
    await mb.waitForSelector('.ui-sheet .ui-row', { timeout: 15000 });
    const ntxt = await mb.innerText('.ui-sheet');
    chk('Notifications: grouped by day, the long ones listed', /Today/.test(ntxt) && /Parents’ evening/.test(ntxt) && /Ngozi replied|replied/.test(ntxt));
    chk('Notifications: nothing wider than the dialog', await mb.evaluate(() => { const s = document.querySelector('.ui-sheet'); return s.scrollWidth <= s.clientWidth + 1; }));
    await mb.click('.ui-sheet li:has-text("Parents’ evening") button[aria-label="Remove"]');
    await mb.waitForTimeout(900);
    chk('Notifications: a dismissed broadcast is gone for this member only', !/Parents’ evening/.test(await mb.innerText('.ui-sheet'))
      && q(`db_row("SELECT dismissedAt FROM notification_state WHERE memberId = 'NGG-MV-K1' AND notifId = 'N-MV-BC'")['dismissedAt'] ?? ''`) !== ''
      && q(`(int)db_row("SELECT COUNT(*) c FROM notification_state WHERE notifId = 'N-MV-BC' AND memberId <> 'NGG-MV-K1'")['c']`) === 0);
    await mb.locator('[data-sonner-toast] button:has-text("Undo")').first().click().catch(() => {});
    await mb.waitForTimeout(900);
    chk('Notifications: undo brings it back', /Parents’ evening/.test(await mb.innerText('.ui-sheet')) && q(`db_row("SELECT dismissedAt FROM notification_state WHERE memberId = 'NGG-MV-K1' AND notifId = 'N-MV-BC'")['dismissedAt'] ?? 'x'`) === '');
    await mb.keyboard.press('Escape'); await mb.waitForTimeout(200);
    chk('Notifications: Escape closes the dialog and returns focus to the bell', !(await mb.isVisible('.ui-sheet')) && await mb.evaluate(() => /^Notifications/.test((document.activeElement || {}).getAttribute ? document.activeElement.getAttribute('aria-label') || '' : '')));
    await mb.locator('.ui-app button[aria-label^="Notifications"]').filter({ visible: true }).first().click();
    await mb.click('.ui-sheet .ui-row:has-text("replied")');
    await mb.waitForTimeout(1200);
    chk('Notifications: opening one marks it read', q(`array_values(array_filter(backend_dispatch('member.notifications', ['memberId' => 'NGG-MV-K1'])['notifications'], fn($n) => $n['notifId'] === 'N-MV-1'))[0]['readAt'] ?? ''`) !== '');
    chk('Notifications: …and goes where it points (the mentor chat)', !(await mb.isVisible('.ui-sheet')) && location_is(await mb.url(), '/dashboard/mentor'));

    // ── Club → Mentor ──
    await go(mb, '/dashboard/mentor');
    await mb.fill('.ui-compose textarea', 'Can we practise my talk on Saturday?');
    await mb.click('.ui-compose button:has-text("Send")');
    await mb.waitForFunction(() => /Can we practise my talk/.test(document.querySelector('.ui-chat').innerText), null, { timeout: 15000 }).catch(() => {});
    chk('Mentor: a message lands in the mentor thread, and on screen', q(`(int)db_row("SELECT COUNT(*) c FROM mentor_messages WHERE threadId = 'chat:NGG-MV-K1' AND fromId = 'NGG-MV-K1'")['c']`) >= 1
      && /Can we practise my talk/.test(await mb.innerText('.ui-chat')));
    chk('Mentor: the mentor is “Coach Eke” on the child’s screen, never “Ngozi”', /Coach Eke/.test(await main(mb)) && !/Ngozi/.test(await main(mb)));
    await shot(mb, 'mentor');
    await mb.click('.ui-page [aria-label="Things to talk about"] button:has-text("My goal")');
    await mb.click('.ui-page button:has-text("Send to Coach Eke")');
    await mb.waitForTimeout(1200);
    chk('Mentor: “Before Saturday” sends the topics to the mentor', q(`(int)db_row("SELECT COUNT(*) c FROM mentor_messages WHERE threadId = 'chat:NGG-MV-K1' AND body LIKE 'Before Saturday%'")['c']`) === 1);
    for (const b of await mb.$$('.ui-page .ui-ask [role="radiogroup"] button:has-text("Yes")')) await b.click();
    await mb.click('.ui-page section:has-text("How it’s going") button:has-text("Send")');
    await mb.waitForTimeout(1200);
    chk('Mentor: the relationship check is the child’s side, four answers, each under its question', q(`db_row("SELECT answers FROM mentor_rel_checks WHERE subjectId = 'NGG-MV-K1' AND side = 'child'")['answers'] ?? ''`) === '[5,5,5,5]');

    // ── Me → Progress ──
    await go(mb, '/dashboard/growth');
    await mb.click('.ui-page [aria-label="Whose view"] button:has-text("My view")');
    const growTxt = await main(mb);
    chk('Progress: every skill is named, with its hint', /Communication/.test(growTxt) && /Speaks and listens clearly/.test(growTxt) && /Multiplication/.test(growTxt));
    await mb.click('.ui-page button[aria-label^="Raise"]');
    await mb.click('.ui-page button:has-text("Save my scores"), .ui-page button:has-text("Update my scores")');
    await mb.waitForTimeout(1200);
    chk('Progress: the member’s own scores are saved as their self-score', !!q(`db_row("SELECT scores FROM mentor_scorecards WHERE subjectId = 'NGG-MV-K1' AND byKind = 'member'")`));
    chk('Progress: before any evaluation, it says when one will come', /evaluates you after each Saturday/.test(await main(mb)));
    php(`db_insert('mentor_reviews', ['subjectId' => 'NGG-MV-K1', 'period' => '2026-W42', 'mentorId' => 'NGG-MV-M1', 'answers' => '{}', 'evalJson' => json_encode(['date' => '2026-10-17', 'by' => 'Ngozi', 'strength' => 'Led the huddle calmly', 'next' => 'Hand the assignment in on time',
      'criteria' => ['punctuality' => 'Strong', 'assignment' => 'Not yet', 'participation' => 'Demonstrated', 'respect' => 'Strong', 'teamwork' => 'Demonstrated', 'courage' => 'Emerging', 'initiative' => 'Emerging', 'reflection' => 'Demonstrated'], 'staffNote' => 'SECRET-STAFF-NOTE']), 'createdAt' => now_iso()]); echo 'ok';`);
    await boot(mb); await go(mb, '/dashboard/growth');
    await mb.waitForFunction(() => /Led the huddle calmly/.test(document.querySelector('.ui-page').innerText), null, { timeout: 20000 }).catch(() => {});
    const evT = await main(mb);
    chk('Progress: the evaluation shows each criterion, the strength and the next step', /Punctuality/.test(evT) && /Strong/.test(evT) && /Hand the assignment in/.test(evT));
    chk('Progress: …and never the mentor’s staff note', !/SECRET-STAFF-NOTE/.test(evT));
    await mb.fill('.ui-page textarea[placeholder^="e.g. builds"], .ui-page textarea[placeholder^="e.g. is brave"]', 'builds apps that help my community');
    await mb.fill('.ui-page input[placeholder^="e.g. Finish"]', 'Finish the loops lesson');
    await mb.click('.ui-page section:has-text("Future me") button:has-text("Save")');
    await mb.waitForTimeout(1200);
    const mentee = q(`backend_dispatch('member.mentor.mentee', ['requesterId' => 'NGG-MV-MEN', 'subjectId' => 'NGG-MV-K1'])`);
    chk('Progress: “Future me” is saved and shows on the mentor’s timeline', /builds apps that help my community/.test(JSON.stringify(mentee.timeline || [])));
    await shot(mb, 'progress');

    // ── Me → Journal: one line, shared with the mentor ──
    await go(mb, '/dashboard/journal');
    await mb.fill('.ui-page input[aria-describedby], .ui-page section:has-text("One line about today") input', 'Built my first page with a heading today.');
    await mb.click('.ui-page section:has-text("One line about today") button:has-text("Save it")');
    await mb.waitForTimeout(1200);
    chk('Journal: one line about today is a journal entry shared with the mentor', q(`(int)db_row("SELECT COUNT(*) c FROM journal WHERE memberId = 'NGG-MV-K1' AND body LIKE 'Built my first page%'")['c']`) === 1);
    chk('Journal: writing opens the Journal app, its own app', /\/journal\/\?write=1/.test(await mb.getAttribute('.ui-page a:has-text("Write in my journal")', 'href') || ''));

    // ── Learn → Homework: a lesson opens the Learn app at that lesson ──
    await go(mb, '/dashboard/learn');
    await mb.waitForFunction(() => /Web pages, part/.test(document.querySelector('.ui-page').innerText), null, { timeout: 20000 });
    await mb.click('.ui-page .ui-row:has-text("Web pages, part")');
    await mb.waitForFunction(() => /^\/learn\/lesson\//.test(location.pathname), null, { timeout: 20000 });
    await mb.waitForSelector('.lrn-lesson', { timeout: 90000 });
    chk('Learn: a lesson opens the Learn app AT that lesson, in the same frame, without a page load', /^\/learn\/lesson\/CU-MV-\d+$/.test(new URL(mb.url()).pathname)
      && /Web pages, part/.test(await mb.innerText('.lrn-lesson')) && await mb.isVisible('.ui-app'));
    await mb.goBack(); await mb.waitForSelector('.mem-root .ui-page h1', { timeout: 60000 }); await settle(mb);

    // ── Club → Opportunities ──
    await go(mb, '/dashboard/opportunities');
    await mb.waitForFunction(() => /Girls in Tech/.test(document.querySelector('.ui-page').innerText), null, { timeout: 20000 });
    const opp = await main(mb);
    chk('Opportunities: only the open ones that fit a 14-year-old', /Girls in Tech/.test(opp) && !/school leavers/.test(opp) && !/Closed competition/.test(opp));
    await mb.click('.ui-page li:has-text("Girls in Tech") button[aria-label="Save"]');
    await mb.waitForTimeout(900);
    chk('Opportunities: Save is the member’s own bookmark', /OPP-FIT/.test(q(`db_row("SELECT stateValue FROM member_state WHERE memberId = 'NGG-MV-K1' AND stateKey = 'mp9.opps'")['stateValue'] ?? ''`)));

    // ── Me → Help → My requests ──
    await go(mb, '/dashboard/help');
    await mb.click('.ui-page .ui-row:has-text("My requests")');
    await mb.waitForFunction(() => location.pathname === '/dashboard/records', null, { timeout: 15000 });
    chk('My requests: reached from Help, and the path names it (Me › Help › My requests)', /My requests/.test(await mb.innerText('.ui-app header, .ui-app .ui-crumbs').catch(() => '')) || /My requests/.test(await mb.innerText('.ui-app')));
    await settle(mb);
    await mb.click('.ui-page [role="radiogroup"] button:has-text("Correct my details")');
    await mb.fill('.ui-page .ui-field:has-text("What needs changing") :is(input,textarea)', 'My school is now Egbeda Grammar.');
    await mb.click('.ui-page button:has-text("Send to the desk")');
    await mb.waitForTimeout(1200);
    chk('My requests: a request reaches the desk', q(`(int)db_row("SELECT COUNT(*) c FROM member_requests WHERE memberId = 'NGG-MV-K1' AND kind = 'details'")['c']`) === 1);

    // ── Me → Help: a concern ──
    await go(mb, '/dashboard/help');
    await mb.click('.ui-page [role="radiogroup"] button:has-text("Someone is bullying me")');
    await mb.fill('.ui-page textarea', 'Two older boys keep taking my lunch at the gate.');
    await mb.click('.ui-page button:has-text("Send it privately")');
    await mb.waitForFunction(() => /Your reference is/.test(document.querySelector('.ui-page').innerText), null, { timeout: 20000 }).catch(() => {});
    chk('Help: a concern is a safeguarding case, with its reference on screen', q(`(int)db_row("SELECT COUNT(*) c FROM safeguarding_cases WHERE reporterId = 'NGG-MV-K1'")['c']`) === 1 && /Your reference is \S+/.test(await main(mb)));
    await shot(mb, 'help');

    // ── Me → Genius ID: the gate pass ──
    await go(mb, '/dashboard/id');
    await mb.click('.ui-page button:has-text("Gate pass")');
    await mb.waitForSelector('.ui-sheet img[alt="My gate pass code"]', { timeout: 20000 }).catch(() => {});
    chk('Genius ID: the gate pass is the member’s real QR', await mb.isVisible('.ui-sheet img[alt="My gate pass code"]'));
    await mb.keyboard.press('Escape');

    // ── Phone width: the same frame, a bottom bar instead of the sidebar ──
    const ph = await as('NGG-MV-K1', false, { width: 390, height: 844 });
    await boot(ph);
    const fit = await ph.evaluate(() => { const bars = [...document.querySelectorAll('.ui-app nav')].filter(n => n.getClientRects().length && /Today/.test(n.innerText) && /Me/.test(n.innerText));
      const bar = bars[bars.length - 1], r = bar ? bar.getBoundingClientRect() : null;
      return { bar: !!bar, bottom: r ? Math.round(r.bottom) : 0, vh: innerHeight, side: [...document.querySelectorAll('.ui-app aside')].some(a => a.getClientRects().length && a.getBoundingClientRect().width > 0),
        wide: document.documentElement.scrollWidth > innerWidth + 1, h1: document.querySelectorAll('.ui-page h1').length }; });
    chk('Phone: the bottom bar is on screen, the sidebar is gone, nothing sideways, one heading', fit.bar && fit.bottom <= fit.vh && !fit.side && !fit.wide && fit.h1 === 1, JSON.stringify(fit));
    await go(ph, '/dashboard/growth');
    const at = await ph.evaluate(() => { const n = document.querySelector('.ui-page .ui-tabs'); if (!n) return null;
      const tops = [...n.querySelectorAll('a, button')].map(b => Math.round(b.getBoundingClientRect().top));
      return { n: tops.length, rows: new Set(tops).size, wide: document.documentElement.scrollWidth > innerWidth + 1 }; });
    /* NAVIGATION-STACKS.md: a page has no tab row; it has "‹ Place" at the top, and the place's home lists its pages. */
    const pb = await ph.evaluate(() => { const b = [...document.querySelectorAll('.ui-top .ui-back')].find(x => x.getClientRects().length);
      return { back: b ? b.textContent.trim() : '', tabs: [...document.querySelectorAll('.ui-page .ui-tabs')].filter(x => x.getClientRects().length).length, wide: document.documentElement.scrollWidth > innerWidth + 1 }; });
    chk('Phone: a page (Progress) has "‹ Me" at the top and no tab row, and nothing scrolls sideways', !at && pb.back === 'Me' && pb.tabs === 0 && !pb.wide, JSON.stringify(pb));
    await go(ph, '/dashboard/me');
    const meIdx = await ph.$$eval('.ngg-index .ui-row b', a => a.filter(x => x.getClientRects().length).map(x => x.textContent.trim()).join('|'));
    chk('Phone: Me\'s home lists its pages (' + meIdx + ')', /Achievements\|My record\|My work\|Goals\|Journal/.test(meIdx) && /Genius ID/.test(meIdx) && /Help/.test(meIdx));
    await go(ph, '/dashboard/growth');
    await shot(ph, 'phone-progress');
    chk('no page errors (member)', mb.errs.length === 0 && ph.errs.length === 0, mb.errs.concat(ph.errs).join(' | '));

    // ── Age: an 11-year-old gets plain words in the same places, and can switch ──
    const kid = await as('NGG-MV-K2', false);
    await boot(kid);
    const kidFirst = q(`db_row("SELECT fullName FROM members WHERE memberId = 'NGG-MV-K2'")['fullName'] ?? ''`).split(' ')[0];
    const kidToday = await main(kid);
    chk('Simple view: Today greets them by name, with one next step', new RegExp(kidFirst).test(await kid.innerText('.ui-page h1')) && !!(await kid.$('.td-now')));
    const kidPlaces = await kid.evaluate(() => [...document.querySelectorAll('.ui-app nav')].filter(n => n.getClientRects().length).map(n => n.innerText).join('\n'));
    chk('Simple view: the same five places as everybody, no Money', ['Today', 'Learn', 'School', 'Club', 'Me'].every(l => kidPlaces.includes(l)) && !/Money|Account/.test(kidPlaces));
    chk('Simple view: no sample copy and nothing twice', !/\bAda\b|Aunty Tolu|first job|Igi kan/.test(kidToday) && (kidToday.match(/How is your week/g) || []).length <= 1);
    await go(kid, '/dashboard/id');
    const kidTabs = await kid.evaluate(() => [...document.querySelectorAll('.ui-side .ui-nav-s, .ngg-index .ui-row b')].filter(x => x.getClientRects().length).map(a => a.textContent.trim()).join('|'));
    chk('Simple view: Me’s pages are in plain words (' + kidTabs + ')', /My goals/.test(kidTabs) && /My medals/.test(kidTabs));
    chk('Simple view: no Money for a child on Genius ID', !/My account/.test(await main(kid)));
    chk('Profile: the switch says which words are on', (await kid.getAttribute('.ui-page [aria-label="Words"] button:has-text("Plain words")', 'aria-checked')) === 'true');
    await kid.click('.ui-page [aria-label="Words"] button:has-text("Full words")');
    await kid.waitForTimeout(800);
    chk('Profile: switching to full words is the member’s own choice, saved', q(`db_row("SELECT stateValue FROM member_state WHERE memberId = 'NGG-MV-K2' AND stateKey = 'mp9.view'")['stateValue'] ?? ''`).replace(/"/g, '') === 'full');
    await shot(kid, 'kid-me');

    // ── The photo is changed by asking: the child sends one, the desk decides ──
    await kid.click('.ui-page button:has-text("Edit profile")');
    await kid.waitForSelector('.ui-sheet input[type=file]', { timeout: 15000 });
    const { testPhoto } = require('./_photo');
    await kid.setInputFiles('.ui-sheet input[type=file]', await testPhoto(kid, { blur: 4, name: 'me.jpg' }));
    chk('Photo: a blurred photo is refused before it is sent, saying why', await kid.waitForFunction(() => /blurry/i.test(document.body.innerText), null, { timeout: 15000 }).then(() => true, () => false)
      && !(await kid.$('img[alt="The photo you chose"]')));
    await kid.setInputFiles('.ui-sheet input[type=file]', await testPhoto(kid, { name: 'me.jpg' }));
    await kid.waitForSelector('img[alt="The photo you chose"]', { timeout: 15000 });
    await kid.fill('.ui-sheet .ui-field:has-text("Why the new photo") input', 'My old one is from last year');
    await kid.waitForFunction(() => { const b = [...document.querySelectorAll('.ui-sheet button')].find(x => /Send to the desk/.test(x.textContent)); return b && !b.disabled; }, null, { timeout: 30000 });
    await kid.click('.ui-sheet button:has-text("Send to the desk")');
    await kid.waitForSelector('.ui-sheet button:has-text("Withdraw")', { timeout: 15000 }).catch(() => {});
    chk('Photo: the new photo goes to the desk as an ask, with the reason', q(`db_row("SELECT reason FROM photo_change_requests WHERE subjectId = 'NGG-MV-K2' AND status = 'pending'")['reason'] ?? ''`) === 'My old one is from last year');
    chk('Photo: …and nothing on the record changes yet', q(`db_row("SELECT photoUrl FROM members WHERE memberId = 'NGG-MV-K2'")['photoUrl'] ?? ''`) === '');
    chk('Photo: the dialog offers to withdraw it', await kid.isVisible('.ui-sheet button:has-text("Withdraw")'));
    await shot(kid, 'kid-photo-ask');
    chk('no page errors (11-year-old)', kid.errs.length === 0, kid.errs.join(' | '));

    // ── An account whose type is not spelled exactly "NGG" is still a member ──
    const lc = await as('NGG-MV-K3', false);
    await lc.goto(BASE + '/dashboard', { waitUntil: 'domcontentloaded' }); await waitForBoot(lc);
    await lc.waitForSelector('.mem-root .ui-page h1', { timeout: 90000 }).catch(() => {});
    chk('Type "ngg" (any case) opens the portal, as the server counts it', await lc.isVisible('.mem-root .ui-page h1'));

    // ── Classic stays reachable ──
    await mb.goto(BASE + '/dashboard?classic=1', { waitUntil: 'domcontentloaded' });
    await waitForBoot(mb);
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

    // ── The desk approves the child's photo from the Inbox ──
    await ad.goto(BASE + '/control/inbox/photos', { waitUntil: 'domcontentloaded' });
    await waitForBoot(ad);
    await ad.waitForSelector('text=Asks to change their photo', { timeout: 60000 }).catch(() => {});
    await ad.click('text=Asks to change their photo').catch(() => {});
    await ad.waitForSelector('figcaption:has-text("Asked for")', { timeout: 15000 }).catch(() => {});
    chk('Inbox: the ask shows the photo now beside the one asked for', await ad.isVisible('figcaption:has-text("Asked for")') && await ad.isVisible('figcaption:has-text("Now")'));
    await ad.click('.cr-ib-pane button:has-text("Approve")').catch(() => ad.click('button:has-text("Approve")'));
    await ad.waitForTimeout(1500);
    chk('Inbox: approved, the photo the child sent is on their record', q(`db_row("SELECT photoUrl FROM members WHERE memberId = 'NGG-MV-K2'")['photoUrl'] ?? ''`) !== ''
      && q(`db_row("SELECT status FROM photo_change_requests WHERE subjectId = 'NGG-MV-K2' ORDER BY id DESC LIMIT 1")['status'] ?? ''`) === 'approved');
    chk('no page errors (admin)', ad.errs.length === 0);
    if (ad.errs.length) console.error(ad.errs.join('\n'));
  } catch (e) {
    failed++;
    console.error('  ✗ FAIL: ' + (e && e.stack || e));
  } finally {
    try { browser && await browser.close(); } catch (_) {}
    cleanup();
  }
  console.log('\n' + (failed ? `❌ FAIL: ${passed} passed, ${failed} failed (member portal)` : `✅ PASS: ${passed} passed, 0 failed (member portal)`));
  process.exit(failed ? 1 : 0);
})();
