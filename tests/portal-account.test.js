#!/usr/bin/env node
/* ============================================================================
   The member portal's account basics, end to end — the P0s from the portal
   audit: a member changes their password (the current one is asked for, and
   a wrong one is said in words), forgets it and sets a new one from a code
   emailed to the record, and signs out from inside the portal. Ideas are
   their own request kind: they never fill the cap that "I need help" shares,
   an anonymous one needs no email, and the Control Room thanks it or passes
   it on rather than "approving" it. The mentor portal signs out too.

   Run:  node tests/portal-account.test.js     (PA_SHOTS=dir for screenshots)
   ========================================================================== */
'use strict';

const { execSync, spawn } = require('child_process');
const { waitForServer, waitForBoot } = require('./_serve');
const fs = require('fs');
const path = require('path');
const os = require('os');

const ROOT = path.resolve(__dirname, '..');
const PORT = process.env.PA_PORT || '8331';
const BASE = 'http://127.0.0.1:' + PORT;
const CFG = path.join(ROOT, 'api', 'config.php');
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'ngg-pa-'));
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
const chk = (m, c, extra) => { if (c) { passed++; console.log('  ✓ ' + m); } else { failed++; console.error('  ✗ FAIL: ' + m + (extra ? ' — ' + extra : '')); } };
function cleanup() {
  try { if (server) process.kill(-server.pid); } catch (_) {}
  try { fs.unlinkSync(CFG); } catch (_) {}
  try { fs.rmSync(TMP, { recursive: true, force: true }); } catch (_) {}
}
async function as(memberId, admin, viewport) {
  const token = php(`echo session_issue(db_row("SELECT * FROM members WHERE memberId = '${memberId}'"), ${admin ? 'true' : 'false'});`);
  const ctx = await browser.newContext({ viewport: viewport || { width: 1280, height: 1000 }, permissions: ['microphone'] });
  await ctx.addCookies([{ name: 'ngg_sess', value: token, domain: '127.0.0.1', path: '/', httpOnly: true },
                        { name: 'ngg_csrf', value: 'e2e-csrf-token-0123456789', domain: '127.0.0.1', path: '/' }]);
  const pg = await ctx.newPage();
  pg.errs = [];
  pg.on('pageerror', e => pg.errs.push(String(e).slice(0, 300)));
  return pg;
}

(async () => {
  const chromium = loadChromium();
  if (!chromium) { console.log('⏭  portal account: skipped (playwright not installed)'); process.exit(0); }
  if (fs.existsSync(CFG)) { console.error('api/config.php exists — move it aside to run this suite.'); process.exit(1); }
  fs.writeFileSync(CFG, `<?php return [
    'db' => ['dsn' => '', 'sqlite_path' => ${JSON.stringify(DB)}],
    'mail' => ['from_name' => 'NGG', 'from_email' => 'no-reply@example.org', 'reply_to' => 'next@afrovanguard.org.ng', 'smtp' => ['host' => '']],
    'app_origin' => ${JSON.stringify(BASE)},
    'cookie_secret' => 'pa_e2e_secret_portal_account_0123456789',
    'cookie_secure' => false, 'cookie_name' => 'ngg_sess', 'cookie_domain' => '', 'cookie_samesite' => 'Lax',
    'cache_dir' => ${JSON.stringify(path.join(TMP, 'cache'))},
    'maps' => ['offline' => true],
    'rate_limits' => ['default' => ['max' => 100000, 'window' => 60]], 'cache_ttl' => ['default' => 0],
    'session_ttl' => 604800, 'kiosk_ttl' => 43200, 'session_idle' => ['admin' => 1800, 'member' => 43200, 'kiosk' => 43200],
    'webcron' => ['enabled' => false], 'ai' => ['enabled' => false], 'debug' => false,
  ];\n`);
  try {
    php(`
      $now = now_iso();
      $mk = function ($id, $name, $role = 'member', $extra = []) use ($now) { db_insert('members', $extra + ['memberId' => $id, 'fullName' => $name, 'email' => strtolower(str_replace(' ', '.', $name)) . '@pa.example',
        'type' => 'NGG', 'status' => 'active', 'role' => $role, 'centre' => 'Egbeda', 'createdAt' => $now, 'updatedAt' => $now]); };
      db_insert('centres', ['centreId' => 'C-EG', 'name' => 'Egbeda', 'code' => 'EGB', 'status' => 'active', 'programmes' => 'ngg', 'slug' => 'egbeda', 'createdAt' => $now]);
      $mk('NGG-PA-ADM', 'Ade Admin', 'super_admin');
      $mk('NGG-PA-LEAD', 'Lola Lead', 'centre_lead', ['centreScope' => json_encode(['C-EG'])]);
      $mk('NGG-PA-K1', 'Tolu Adebayo', 'member', ['track' => 'TECH', 'dob' => gmdate('Y-m-d', strtotime('-14 years')), 'displayId' => '026-014', 'passwordHash' => password_hash('first-pass-1', PASSWORD_DEFAULT)]);
      $mk('NGG-PA-MEN', 'Ngozi Eke');
      db_insert('mentors', ['mentorId' => 'MEN-PA-1', 'fullName' => 'Ngozi Eke', 'email' => 'ngozi.eke@pa.example', 'status' => 'active', 'centre' => 'Egbeda', 'tracks' => 'Coding',
        'programme' => 'ngg', 'memberId' => 'NGG-PA-MEN', 'checkedAt' => $now, 'maxMentees' => 8, 'createdAt' => $now]);
      foreach (array_merge(ms_required_modules(), academy_orientation_ids('mentor')) as $mod) db_insert('mentor_academy', ['mentorId' => 'MEN-PA-1', 'moduleId' => $mod, 'score' => 100, 'passedAt' => $now]);
      $mk('NGG-PA-MEN2', 'Ada Coding');
      db_insert('mentors', ['mentorId' => 'MEN-PA-2', 'fullName' => 'Ada Coding', 'email' => 'ada.coding@pa.example', 'status' => 'active', 'centre' => 'Egbeda', 'tracks' => 'Coding',
        'programme' => 'ngg', 'memberId' => 'NGG-PA-MEN2', 'checkedAt' => $now, 'maxMentees' => 8, 'createdAt' => $now]);
      db_insert('mentor_policy', ['mentorId' => 'MEN-PA-1', 'policyVersion' => MS_POLICY_VERSION, 'signedName' => 'x', 'acceptedAt' => $now]);
      $a = backend_dispatch('admin.ms.match.approve', ['requesterId' => 'NGG-PA-ADM', 'memberId' => 'NGG-PA-K1', 'mentorIds' => ['MEN-PA-1']]);
      backend_dispatch('admin.ms.match.choose', ['requesterId' => 'NGG-PA-ADM', 'matchId' => $a['matchId'], 'mentorId' => 'MEN-PA-1', 'chosenBy' => 'mentee']);
      if (!db_row("SELECT 1 FROM mentor_assignments WHERE memberId = 'NGG-PA-K1' AND status = 'active'")) db_insert('mentor_assignments', ['mentorId' => 'MEN-PA-1', 'memberId' => 'NGG-PA-K1', 'status' => 'active', 'startedAt' => $now]);
      echo 'ok';`);
    server = spawn('php', ['-S', '127.0.0.1:' + PORT, '-t', ROOT], { cwd: ROOT, detached: true, stdio: 'ignore' });
    await waitForServer(BASE);
    const d = fs.existsSync('/opt/pw-browsers') && fs.readdirSync('/opt/pw-browsers').find(x => /^chromium-\d+$/.test(x));
    // A fake microphone, so a voice note can be recorded headless.
    const media = { args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream'] };
    browser = await chromium.launch(Object.assign(media, process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : d ? { executablePath: require('./_responsive-probe').chromiumPath(require('fs')) } : {}));
    const q = sql => JSON.parse(php(`echo json_encode(${sql});`));
    const shot = (pg, n) => pg.screenshot({ path: (process.env.PA_SHOTS || TMP) + '/' + n + '.png' });
    const pwIs = pw => q(`password_verify(${JSON.stringify(pw)}, (string)db_row("SELECT passwordHash FROM members WHERE memberId = 'NGG-PA-K1'")['passwordHash'])`);
    const sheet = '[role="dialog"]';
    const sheetText = pg => pg.innerText(sheet).catch(() => '');
    const palette = async (pg, what) => {
      await pg.click('header button[title^="Search or jump"]');
      await pg.fill('[role="dialog"] input', what);
      await pg.click('[role="dialog"] [role="option"]:has-text("' + what + '"), [role="dialog"] button:has-text("' + what + '")');
    };
    const boot = async pg => {
      await pg.goto(BASE + '/dashboard', { waitUntil: 'domcontentloaded' });
      await waitForBoot(pg);
      await pg.waitForSelector('.mem-root .ui-page h1', { timeout: 60000 }).catch(async e => { console.error('DEBUG', pg.errs.join('\n'), (await pg.innerText('body')).slice(0, 800)); throw e; });
      await pg.waitForFunction(() => /Tolu/.test(document.body.innerText), null, { timeout: 30000 });
    };

    // ── Password: changing it asks for the current one ──
    const mb = await as('NGG-PA-K1', false);
    await boot(mb);
    // ── Getting started: a new member is told what to do first, from the record ──
    /* Today shows ONE next step (arena, 27 Dec 2026): getting started is the card or a row, as "n of 5 done" and the step next. */
    const PG = '.mem-root .ui-page';
    await mb.waitForFunction(() => /Getting started/.test((document.querySelector('.mem-root .ui-page') || {}).innerText || ''), null, { timeout: 30000 }).catch(() => {});
    const gs = await mb.innerText(PG).catch(() => '');
    chk('Getting started: a new member is told the first step, read from their record, and how many of the five are done',
      /Getting started/.test(gs) && /0 of 5 done/.test(gs) && /Add your photo|Say hello to|Write your first reflection|Link a parent or guardian|How is your week/.test(gs), gs.split('\n').join(' | ').slice(0, 600));
    if (!await mb.$('.td-now [role="radiogroup"]')) await mb.click(PG + ' ul[aria-label="Also today"] .ui-row:has-text("How is your week going")').catch(() => {});
    await mb.click('.td-now [role="radiogroup"] button:has-text("Okay")');
    await mb.click('.td-now .ui-btn:has-text("Send my answer")');
    await mb.waitForTimeout(1500);
    await mb.click('.td-now .ui-btn:has-text("Back to today")').catch(() => {});
    await mb.waitForFunction(() => /1 of 5 done/.test((document.querySelector('.mem-root .ui-page') || {}).innerText || ''), null, { timeout: 15000 }).catch(() => {});
    chk('Getting started: answering the check-in ticks itself off', /1 of 5 done/.test(await mb.innerText(PG).catch(() => '')));
    // ── Messages: written straight from a deep link, before any other screen has drawn ──
    await mb.goto(BASE + '/dashboard/mentor', { waitUntil: 'domcontentloaded' });
    await waitForBoot(mb); await mb.waitForSelector('.mem-root main [aria-label="Message"]', { timeout: 60000 });
    await mb.fill('main [aria-label="Message"]', 'Hello coach, straight from the link');
    await mb.click('main .ui-compose button:text-is("Send")');
    await mb.waitForTimeout(1500);
    const chatT = await mb.innerText('body');
    chk('Messages: a member with a mentor can write the moment the page opens — never “you don’t have a mentor”',
      q(`(int)db_row("SELECT COUNT(*) c FROM mentor_messages WHERE threadId = 'chat:NGG-PA-K1' AND body = 'Hello coach, straight from the link'")['c']`) === 1 && !/don’t have a mentor/.test(chatT));

    // The structure: a full-height conversation with the composer on screen, days marked, the side panel beside it.
    const lay = async pg => pg.evaluate(() => {
      const log = document.querySelector('.mem-root .ui-chat'), box = document.querySelector('.mem-root [aria-label="Message"]'), side = document.querySelector('.mem-root .ui-cols > .ui-stack');
      const r = box && box.getBoundingClientRect(), cr = log && log.getBoundingClientRect(), sr = side && side.getBoundingClientRect();
      return { composerOnScreen: !!r && r.bottom <= window.innerHeight && r.top > 0, tall: !!cr && cr.height >= 240, days: [...document.querySelectorAll('.mem-root .ui-chat-day')].map(d => d.innerText.trim()),
        sideShown: !!sr && sr.width > 0 && !!cr && sr.left >= cr.right, logScrolls: !!log && getComputedStyle(log).overflowY === 'auto' };
    });
    const L1 = await lay(mb);
    chk('Messages (desktop): a full-height conversation, the message box on screen without scrolling, days marked, the mentor panel beside it',
      L1.composerOnScreen && L1.tall && L1.days.includes('Today') && L1.sideShown && L1.logScrolls, JSON.stringify(L1));
    /* Quick replies are for answering (mp9-app.jsx showQuick): none while the
       child's own message is the last word, back once the mentor writes. */
    chk('Messages: no quick replies straight after the child’s own message', !(await mb.$('main button:has-text("Can we talk on Saturday?")')));
    php(`db_insert('mentor_messages', ['threadId' => 'chat:NGG-PA-K1', 'kind' => 'Reply', 'subjectId' => 'NGG-PA-K1', 'fromId' => 'NGG-PA-MEN', 'fromName' => 'Ngozi Eke', 'toId' => 'NGG-PA-K1', 'body' => 'How was school today?', 'status' => 'sent', 'readAt' => '', 'createdAt' => now_iso()]); echo 'ok';`);
    await mb.waitForSelector('main button:has-text("Can we talk on Saturday?")', { timeout: 45000 });
    const sentBefore = q(`(int)db_row("SELECT COUNT(*) c FROM mentor_messages WHERE threadId = 'chat:NGG-PA-K1'")['c']`);
    await mb.click('main button:has-text("Can we talk on Saturday?")');
    await mb.waitForTimeout(500);
    chk('Messages: a quick reply starts the message in the box; it does not send it',
      /Can we talk on Saturday\?/.test(await mb.inputValue('main [aria-label="Message"]')) && q(`(int)db_row("SELECT COUNT(*) c FROM mentor_messages WHERE threadId = 'chat:NGG-PA-K1'")['c']`) === sentBefore);
    await mb.fill('main [aria-label="Message"]', '');
    chk('Messages: the child’s own message says “Sent” until the mentor reads it', /Sent/.test(await mb.innerText('main')));
    php(`db_exec("UPDATE mentor_messages SET readAt = ? WHERE threadId = 'chat:NGG-PA-K1' AND fromId = 'NGG-PA-K1'", [now_iso()]);
      db_insert('mentor_messages', ['threadId' => 'chat:NGG-PA-K1', 'kind' => 'Reply', 'subjectId' => 'NGG-PA-K1', 'fromId' => 'NGG-PA-MEN', 'fromName' => 'Ngozi Eke', 'toId' => 'NGG-PA-K1', 'body' => 'Yes, see you at 8:30.', 'status' => 'sent', 'readAt' => '', 'createdAt' => now_iso()]);`);
    await mb.waitForFunction(() => /Yes, see you at 8:30\./.test(document.querySelector('main').innerText), null, { timeout: 45000 }).catch(() => {});
    const live = await mb.innerText('main');
    chk('Messages: the mentor’s reply appears on an open screen without a reload, and the child’s message now says “Seen”', /Yes, see you at 8:30\./.test(live) && /Seen/.test(live));
    await mb.click('main button:has-text("I need help with something")');
    await mb.waitForFunction(() => /Tell us what’s happening/.test(document.querySelector('main').innerText), null, { timeout: 10000 }).catch(() => {});
    chk('Messages: “I need help with something” opens Help instead of only messaging the mentor', /\/dashboard\/help$/.test(new URL(mb.url()).pathname) && /Tell us what’s happening/.test(await mb.innerText('main')));

    // ── Voice notes and reading aloud ──
    await mb.goto(BASE + '/dashboard/mentor', { waitUntil: 'domcontentloaded' }); await waitForBoot(mb);
    await mb.waitForSelector('main button[aria-label="Record a voice note"]', { timeout: 40000 }).catch(() => {});
    // The composer paints before the conversation arrives: wait for the mentor's messages, not the box.
    await mb.waitForSelector('main button[aria-label="Read aloud"]', { timeout: 20000 }).catch(() => {});
    chk('Voice: the message box has a microphone, and the mentor’s messages can be read aloud',
      await mb.isVisible('main button[aria-label="Record a voice note"]') && (await mb.$$('main button[aria-label="Read aloud"]')).length >= 1);
    // The test server has no storage bucket: the upload is answered with a path the site would have stored.
    await mb.evaluate(() => { window.NGGApi.uploadFile = () => Promise.resolve({ url: '/api/public/photo.php?id=vn-test.webm' }); });
    await mb.click('main button[aria-label="Record a voice note"]');
    await mb.waitForSelector('main button:text-is("Stop")', { timeout: 10000 });
    await mb.waitForTimeout(1500);
    await mb.click('main button:text-is("Stop")');
    await mb.waitForSelector('main button:has-text("Send voice note")', { timeout: 15000 });
    const before = q(`(int)db_row("SELECT COUNT(*) c FROM mentor_messages WHERE threadId = 'chat:NGG-PA-K1' AND mediaJson <> ''")['c']`);
    chk('Voice: recording never sends by itself — the child listens, then sends', before === 0 && await mb.isVisible('main audio[aria-label="Listen to your voice note"]'));
    await mb.click('main button:has-text("Send voice note")');
    await mb.waitForTimeout(1500);
    const vn = q(`db_row("SELECT body, mediaJson FROM mentor_messages WHERE threadId = 'chat:NGG-PA-K1' AND mediaJson <> '' ORDER BY id DESC LIMIT 1")`);
    chk('Voice: the voice note reaches the mentor’s thread, with its length as the words', !!vn && /^Voice note/.test(vn.body) && /vn-test\.webm/.test(vn.mediaJson) && /"type":"audio"/.test(vn.mediaJson));
    await mb.waitForSelector('main audio[aria-label="Voice note"]', { timeout: 15000 }).catch(() => {});
    chk('Voice: it plays in the child’s own thread', await mb.isVisible('main audio[aria-label="Voice note"]'));
    const thread = q(`backend_dispatch('member.mentor.messages', ['requesterId' => 'NGG-PA-MEN'])`);
    const conv = (thread.messages || []).find(x => x.threadId === 'chat:NGG-PA-K1') || {};
    chk('Voice: the mentor’s inbox carries the clip to play', (conv.thread || []).some(x => (x.media || []).some(m => m.type === 'audio')));

    // ── The journal: one tap from Today, one timeline with the portal ──
    await mb.goto(BASE + '/dashboard', { waitUntil: 'domcontentloaded' }); await waitForBoot(mb);
    await mb.waitForSelector('main a:has-text("Write today’s reflection")', { timeout: 40000 }).catch(() => {});
    const jl = await mb.$('main a:has-text("Write today’s reflection")');
    chk('Journal: Today has “Write today’s reflection”, opening the journal’s writer in the same tab',
      !!jl && /Write today’s reflection/.test(await jl.innerText()) && (await jl.getAttribute('href')) === '/journal/?write=1' && !(await jl.getAttribute('target')));
    /* "Your apps" is gone from the sidebar (owner, 1 Dec 2026): the journal is reached from Today's own button above
       and from Progress → Journal, which opens it in the same tab. */
    chk('Sidebar: the five places and nothing else — no "Your apps" group, no second Community entry', (await mb.innerText('aside nav')).split('Community').length - 1 <= 1 && !(await mb.$('aside [aria-label="Your apps"]'))
      && (await mb.$$eval('aside nav .ui-nav-a', a => a.map(x => x.textContent.trim()).join('|'))) === 'Today|Learn|School|Club|Me');
    await mb.click('aside nav .ui-nav-a:has-text("Me")');
    await mb.click('aside .ui-nav-s:has-text("Journal")').catch(() => {});
    await mb.click('main a:has-text("Write in my journal")').catch(() => {});
    await mb.waitForURL(/\/journal\//, { timeout: 15000 }).catch(() => {});
    chk('Me → Journal → “Write in my journal” opens the app in the same tab', /\/journal\//.test(mb.url()));
    await mb.evaluate(() => { try { localStorage.setItem('ngg_aj_onb', '1'); } catch (_) {} });
    await mb.goto(BASE + '/journal/?write=1', { waitUntil: 'domcontentloaded' });
    await mb.waitForSelector('textarea.aj-musing', { timeout: 60000 }).catch(async e => { console.error('DEBUG journal:', (await mb.innerText('body')).slice(0, 600), mb.errs); throw e; });
    await mb.fill('textarea.aj-musing', 'I led the warm-up and nobody laughed.');
    // The mentor arrives with the dashboard read, after the writer opens: wait for it, not a fixed moment.
    await mb.waitForSelector('button.aj-share', { timeout: 20000 }).catch(() => {});
    const shareBtn = await mb.$('button.aj-share');
    chk('Journal: the writer offers “Share with my mentor”, off until the member turns it on', !!shareBtn && (await shareBtn.getAttribute('aria-pressed')) === 'false');
    await mb.click('button.aj-share');
    await mb.click('button.btn-a:has-text("Anchor it")');
    await mb.waitForFunction(() => true, null, { timeout: 500 }).catch(() => {});
    await mb.waitForTimeout(2500);
    const jr = q(`db_row("SELECT entryId, visibility, mood FROM journal WHERE memberId = 'NGG-PA-K1' AND body LIKE 'I led the warm-up%' ORDER BY id DESC LIMIT 1")`);
    chk('Journal: the app saves through the portal’s journal, shared as chosen, with the mood on the portal’s 1–5 scale',
      !!jr && jr.visibility === 'mentor' && String(jr.mood) === '4');
    chk('Journal: the mentor is told a journal entry was shared', q(`(int)db_row("SELECT COUNT(*) c FROM notifications WHERE memberId = 'NGG-PA-MEN' AND title LIKE '%shared a journal entry%'")['c']`) === 1);
    chk('Journal: the app’s home has a way back to My NGG', await mb.isVisible('a.aj-back-ngg[href="/dashboard"]'));
    php(`db_insert('mentor_messages', ['threadId' => 'journal:${jr ? jr.entryId : ''}', 'kind' => 'Reply', 'subjectId' => 'NGG-PA-K1', 'fromId' => 'NGG-PA-MEN', 'fromName' => 'Ngozi Eke', 'toId' => 'NGG-PA-K1', 'body' => 'That took courage. Well done.', 'status' => 'sent', 'readAt' => '', 'createdAt' => now_iso()]);`);
    await mb.goto(BASE + '/dashboard/journal', { waitUntil: 'domcontentloaded' }); await waitForBoot(mb);
    await mb.waitForFunction(() => /That took courage/.test((document.querySelector('main') || {}).innerText || ''), null, { timeout: 40000 }).catch(() => {});
    const jT = await mb.innerText('main');
    chk('Journal: the portal’s Journal screen lists the entry written in the app, shared, with the mentor’s reply under it',
      /I led the warm-up/.test(jT) && /Shared with/.test(jT) && /That took courage/.test(jT) && /Today’s question/.test(jT), jT.slice(0, 500));

    // The password has its own place on Genius ID (Me → Account): no searching, no signing out.
    await mb.goto(BASE + '/dashboard/id', { waitUntil: 'domcontentloaded' }); await waitForBoot(mb);
    await mb.waitForSelector('main h2:has-text("Sign-in and password")', { timeout: 40000 }).catch(async e => { console.error('DEBUG me:', (await mb.innerText('body')).slice(0, 900), mb.errs); throw e; });
    await mb.waitForFunction(() => /You have a password/.test(document.querySelector('main').innerText), null, { timeout: 15000 }).catch(() => {});
    chk('Password: Me has a “Sign-in and password” section saying whether there is a password', /You have a password/.test(await mb.innerText('main')));
    const meT = await mb.innerText('main');
    chk('Profile: Me shows the whole record (ID, date of birth, centre, school, guardian) and an Edit profile button',
      /NGG ID/.test(meT) && /026-014/.test(meT) && /Date of birth/.test(meT) && /Centre/.test(meT) && /Guardian/.test(meT) && await mb.isVisible('main button:has-text("Edit profile")'));
    await mb.click('main button:has-text("Edit profile")');
    await mb.waitForSelector(sheet + ' textarea', { timeout: 15000 });
    await mb.fill(sheet + ' textarea', 'I like robots and football.');
    await mb.click(sheet + ' button:has-text("Save profile")');
    await mb.waitForFunction(() => /I like robots and football\./.test(document.querySelector('main').innerText), null, { timeout: 15000 }).catch(() => {});
    chk('Profile: Edit profile saves the bio, and Me shows it', /I like robots and football\./.test(await mb.innerText('main'))
      && q(`(string)db_row("SELECT bio FROM members WHERE memberId = 'NGG-PA-K1'")['bio']`) === 'I like robots and football.');
    const openPw = async () => { await mb.click('main section:has(h2:has-text("Sign-in and password")) button:has-text("Change password")'); await mb.waitForSelector(sheet + ' .ui-field:has(> label:text-is("New password")) input', { timeout: 20000 }); };
    await openPw();
    // The sheet reads the security record (hasPassword) itself; that read decides whether "Current password" is asked.
    await mb.waitForSelector(sheet + ' .ui-field:has(> label:text-is("Current password")) input', { timeout: 15000 }).catch(() => {});
    chk('Password: a member who has one is asked for the current password', await mb.isVisible(sheet + ' .ui-field:has(> label:text-is("Current password")) input'));
    await mb.fill(sheet + ' .ui-field:has(> label:text-is("New password")) input', 'second-pass-2');
    await mb.fill(sheet + ' .ui-field:has(> label:text-is("Confirm password")) input', 'second-pass-2');
    await mb.click(sheet + ' button:has-text("Change password")');
    await mb.waitForTimeout(500);
    chk('Password: …and is told to type it, not sent to the server without it', /Type your current password first/.test(await sheetText(mb)) && pwIs('first-pass-1'));
    await mb.fill(sheet + ' .ui-field:has(> label:text-is("Current password")) input', 'not-my-password');
    await mb.click(sheet + ' button:has-text("Change password")');
    await mb.waitForFunction(() => /current password/.test((document.querySelector('[role="dialog"]') || {}).innerText || ''), null, { timeout: 10000 }).catch(() => {});
    const wrong = await sheetText(mb);
    chk('Password: a wrong current password is said in words, never as a code', /isn’t your current password/.test(wrong) && !/bad_current_password/.test(wrong) && pwIs('first-pass-1'));
    await mb.fill(sheet + ' .ui-field:has(> label:text-is("Current password")) input', 'first-pass-1');
    await mb.click(sheet + ' button:has-text("Change password")');
    await mb.waitForFunction(() => /Password changed/.test(document.body.innerText), null, { timeout: 10000 }).catch(() => {});
    const meNow = await mb.evaluate(() => fetch('/api/auth/me.php', { credentials: 'same-origin' }).then(r => r.json()).catch(() => ({})));
    chk('Password: with the right current password it changes, the sheet closes, and the member is still signed in',
      pwIs('second-pass-2') && !(await mb.isVisible(sheet + ' .ui-field:has(> label:text-is("New password")) input')) && !!(meNow && meNow.member));
    await shot(mb, 'password-changed');

    // ── Password: forgotten, reset from a code emailed to the record ──
    await openPw();
    await mb.waitForSelector(sheet + ' button:has-text("Forgot it?")', { timeout: 10000 });
    await mb.click(sheet + ' button:has-text("Forgot it?")');
    await mb.waitForSelector(sheet + ' .ui-field:has(> label:text-is("Code from the email")) input', { timeout: 15000 });
    const otp = q(`(string)(db_row("SELECT otp FROM auth_sessions WHERE memberId = 'NGG-PA-K1' AND purpose = 'reset' ORDER BY id DESC LIMIT 1")['otp'] ?? '')`);
    chk('Reset: “Forgot it?” sends a code to the record, and the sheet asks for it instead of the current password',
      /^\d{6}$/.test(otp) && !(await mb.isVisible(sheet + ' .ui-field:has(> label:text-is("Current password")) input')) && /6-digit code/.test(await sheetText(mb)));
    await mb.fill(sheet + ' .ui-field:has(> label:text-is("Code from the email")) input', otp === '000000' ? '111111' : '000000');
    await mb.fill(sheet + ' .ui-field:has(> label:text-is("New password")) input', 'third-pass-3');
    await mb.fill(sheet + ' .ui-field:has(> label:text-is("Confirm password")) input', 'third-pass-3');
    await mb.click(sheet + ' button:has-text("Set my new password")');
    await mb.waitForFunction(() => /code isn’t right/.test((document.querySelector('[role="dialog"]') || {}).innerText || ''), null, { timeout: 10000 }).catch(() => {});
    chk('Reset: a wrong code is said in words and changes nothing', /code isn’t right/.test(await sheetText(mb)) && pwIs('second-pass-2'));
    await mb.fill(sheet + ' .ui-field:has(> label:text-is("Code from the email")) input', otp);
    await mb.click(sheet + ' button:has-text("Set my new password")');
    await mb.waitForFunction(() => /Password changed/.test(document.body.innerText), null, { timeout: 10000 }).catch(() => {});
    chk('Reset: the right code sets the new password, and the member stays in their portal', pwIs('third-pass-3') && await mb.isVisible('.mem-root main'));

    // ── Ideas: their own kind, never filling the help cap ──
    await mb.click('aside nav .ui-nav-a:has-text("Me")'); await mb.click('aside .ui-nav-s:has-text("Help")');
    await mb.waitForFunction(() => /Share an idea/.test(document.querySelector('main').innerText), null, { timeout: 15000 });
    chk('Help: the Help screen has “Share an idea” beside “Tell us what’s happening”, and the call for help as its one main button', /Tell us what’s happening/.test(await mb.innerText('main'))
      && (await mb.$$('main .ui-page-head .ui-btn.is-primary, main .ui-btn.is-primary')).length >= 1);
    for (let i = 0; i < 4; i++) {
      await mb.click('main button:has-text("Share an idea")');
      await mb.waitForSelector(sheet + ' .ui-field:has(> label:text-is("Your idea")) textarea', { timeout: 10000 });
      if (i === 0) {
        const t = await sheetText(mb);
        chk('Ideas: “makes me uncomfortable” is not an idea chip; it is a link to tell us privately',
          !/makes me uncomfortable/.test(t) && /Something feels wrong\? Tell us privately/.test(t));
      }
      await mb.click(sheet + ' button:has-text("Something NGG should change")');
      await mb.fill(sheet + ' .ui-field:has(> label:text-is("Your idea")) textarea', 'More robotics on Saturdays, idea ' + i);
      if (i === 3) await mb.click(sheet + ' button:has-text("Send without my name")');
      await mb.click(sheet + ' button:text-is("Send")');
      await mb.waitForFunction(() => ![...document.querySelectorAll('[role="dialog"] .ui-field > label')].some(l => l.textContent.trim() === 'Your idea'), null, { timeout: 10000 }).catch(async () => console.error('DEBUG idea sheet:', (await sheetText(mb)).slice(0, 600)));
    }
    const fb = q(`db_all("SELECT memberId, kind, topic, centre FROM member_requests WHERE kind = 'feedback' ORDER BY id")`);
    chk('Ideas: four ideas are four feedback rows with their topic; the anonymous one has no member, only the centre',
      fb.length === 4 && fb.every(r => r.topic === 'change') && fb.filter(r => r.memberId === 'NGG-PA-K1').length === 3 && fb[3].memberId === '' && fb[3].centre === 'Egbeda');
    chk('Ideas: none of them is a “help” request, so the help cap is untouched', q(`(int)db_row("SELECT COUNT(*) c FROM member_requests WHERE kind = 'help'")['c']`) === 0);
    const help = q(`backend_dispatch('member.request.create', ['memberId' => 'NGG-PA-K1', 'kind' => 'help', 'body' => 'Something happened at school'])`);
    chk('Ideas: with three ideas waiting, “I need help” still goes through', !!help.ok);
    // ── Experience: how NGG is going, as a rating ──
    await mb.click('main button:has-text("Share an idea")');
    await mb.waitForSelector(sheet + ' .ui-field:has(> label:text-is("Your idea")) textarea', { timeout: 10000 });
    await mb.click(sheet + ' button:has-text("How NGG is going for me")');
    const sendBtn = sheet + ' button:text-is("Send")';
    chk('Experience: choosing “How NGG is going for me” asks for a rating, and Send waits for one', await mb.isVisible(sheet + ' [role="radiogroup"]:has-text("Good")') && /How is NGG going for you/.test(await sheetText(mb)) && await mb.isDisabled(sendBtn));
    await mb.click(sheet + ' [role="radiogroup"] button:text-is("Good")');
    await mb.click(sendBtn);
    await mb.waitForTimeout(1200);
    chk('Experience: the rating alone is sent, as an experience row the desk can read',
      q(`(int)(db_row("SELECT rating FROM member_requests WHERE kind = 'feedback' AND topic = 'experience' ORDER BY id DESC LIMIT 1")['rating'] ?? 0)`) === 4);

    // ── Errors: never a raw code ──
    const codeShown = await mb.evaluate(() => [mp9Err({ code: 'missing_field:email' }), mp9Err({ code: 'no_member' }), mp9Err({ code: 'too_many_open', detail: 'You have 6 ideas waiting.' })]);
    chk('Errors: a code never reaches the child; a server sentence does', codeShown[0] === 'That didn’t work. Try again.' && codeShown[1] === 'That didn’t work. Try again.' && codeShown[2] === 'You have 6 ideas waiting.');

    // ── Control Room: thank it or pass it on ──
    const ad = await as('NGG-PA-ADM', true);
    await ad.goto(BASE + '/control?s=inbox', { waitUntil: 'domcontentloaded' });
    await waitForBoot(ad);
    await ad.waitForFunction(() => /More robotics on Saturdays/.test(document.body.innerText), null, { timeout: 60000 }).catch(async e => { console.error('DEBUG', ad.errs.join('\n'), (await ad.innerText('body')).slice(0, 1200)); });
    await ad.click('text=More robotics on Saturdays, idea 0');
    await ad.waitForTimeout(600);
    const pane = await ad.innerText('body');
    chk('Control Room: feedback offers “Thank and close” and “Pass to centre lead”, not Approve / Decline',
      /Thank and close/.test(pane) && /Pass to centre lead/.test(pane));
    await shot(ad, 'inbox-feedback');
    const rid0 = q(`db_row("SELECT requestId FROM member_requests WHERE kind = 'feedback' ORDER BY id LIMIT 1")['requestId']`);
    const passed1 = q(`backend_dispatch('admin.requests.decide', ['requesterId' => 'NGG-PA-ADM', 'requestId' => '${rid0}', 'answer' => 'pass', 'decision' => 'Can we try this?'])`);
    chk('Control Room: passing it reaches the Egbeda centre lead, and it stays open',
      !!passed1.ok && passed1.request.status === 'open' && q(`(int)db_row("SELECT COUNT(*) c FROM notifications WHERE memberId = 'NGG-PA-LEAD' AND body LIKE '%Can we try this?%'")['c']`) === 1);
    // The action opens the reply box (the note); its own button sends it, empty for a plain thank-you.
    await ad.click('.cr-ib-pane button:has-text("Thank and close")');
    await ad.waitForTimeout(400);
    await ad.locator('.cr-ib-pane button.is-primary:has-text("Thank and close")').last().click();
    await ad.waitForFunction(rid => true, rid0, { timeout: 1000 }).catch(() => {});
    await ad.waitForTimeout(1500);
    const thanked = q(`db_row("SELECT status, decision FROM member_requests WHERE requestId = '${rid0}'")`);
    chk('Control Room: “Thank and close” closes it with a plain thank-you the member reads',
      thanked.status === 'approved' && /Thank you for telling us/.test(thanked.decision)
      && q(`(int)db_row("SELECT COUNT(*) c FROM notifications WHERE memberId = 'NGG-PA-K1' AND title = 'Thank you for your idea'")['c']`) === 1);

    // ── A supporting mentor, added from the Control Room ──
    const sp = await ad.evaluate(() => NGGApi.admin.mentorSupport({ memberId: 'NGG-PA-K1', mentorId: 'MEN-PA-2', focus: 'Coding' }).then(r => r, e => ({ err: e.code || e.message })));
    chk('Supporting mentor: the Control Room adds one beside the main mentor', !!(sp && sp.added) && q(`(int)db_row("SELECT COUNT(*) c FROM mentor_assignments WHERE memberId = 'NGG-PA-K1' AND status = 'active'")['c']`) === 1);
    await mb.goto(BASE + '/dashboard/mentor', { waitUntil: 'domcontentloaded' }); await waitForBoot(mb);
    await mb.waitForFunction(() => /Also helping you/i.test((document.querySelector('main') || {}).innerText || ''), null, { timeout: 40000 }).catch(() => {});
    const spT = await mb.innerText('main').catch(() => '');
    chk('Supporting mentor: the child sees who is also helping, with what, and that their mentor sees everything', /Also helping you/i.test(spT) && /Coding/.test(spT) && /sees everything/.test(spT));

    // ── Sign out, from inside the portal ──
    chk('Sign out: the member portal has a Sign out control in its sidebar', await mb.isVisible('aside button[aria-label="Sign out"]'));
    await mb.click('aside button[aria-label="Sign out"]');
    await mb.waitForFunction(() => !document.querySelector('.mem-root'), null, { timeout: 20000 }).catch(() => {});
    const me1 = await mb.evaluate(() => fetch('/api/auth/me.php', { credentials: 'same-origin' }).then(r => r.json()).catch(() => ({})));
    chk('Sign out: it ends the session and leaves the portal', !(await mb.$('.mem-root')) && !(me1 && me1.member));
    const mbN = await as('NGG-PA-K1', false, { width: 390, height: 844 });
    await boot(mbN);
    await mbN.goto(BASE + '/dashboard/mentor', { waitUntil: 'domcontentloaded' }); await waitForBoot(mbN);
    await mbN.waitForSelector('.mem-root .ui-chat', { timeout: 40000 }).catch(() => {});
    await mbN.waitForTimeout(600);
    const L2 = await mbN.evaluate(() => { const box = document.querySelector('.mem-root [aria-label="Message"]'), r = box && box.getBoundingClientRect(), side = document.querySelector('.mem-root .ui-cols > .ui-stack'), sr = side && side.getBoundingClientRect();
      return { composerOnScreen: !!r && r.bottom <= window.innerHeight - 64 && r.top > 0, sideHidden: !sr || sr.top >= r.bottom, box: r && [Math.round(r.top), Math.round(r.bottom)], side: sr && [Math.round(sr.top), Math.round(sr.left)], vh: window.innerHeight }; });
    chk('Messages (phone): the message box is on screen above the tab bar, and the mentor panel sits below the conversation, never beside it', L2.composerOnScreen && L2.sideHidden, JSON.stringify(L2));
    await mbN.click('.ui-tabbar .ui-tab-a:has-text("Me")');   // Me opens on the profile; Genius ID is listed under Account
    await mbN.click('main .ngg-index .ui-row:has-text("Genius ID")');
    await mbN.waitForSelector('main .ui-row:has-text("Sign out")', { timeout: 20000 }).catch(() => {});
    chk('Sign out: on a phone (no sidebar), Me → Genius ID has Sign out', await mbN.isVisible('main .ui-row:has-text("Sign out")'));

    const mt = await as('NGG-PA-MEN', false);
    await mt.goto(BASE + '/mentor/ngg', { waitUntil: 'domcontentloaded' });
    await waitForBoot(mt);
    await mt.waitForSelector('aside[aria-label="Mentor portal"]', { timeout: 60000 }).catch(async () => { console.error('DEBUG mentor', mt.errs.join('\n'), (await mt.innerText('body')).slice(0, 800)); });
    const mside = await mt.innerText('aside[aria-label="Mentor portal"]').catch(() => '');
    chk('Mentor portal: shows the mentor’s own id, not a placeholder, and has Sign out', !/NGG-M-0142/.test(mside) && await mt.isVisible('aside button[aria-label="Sign out"]'));
    await mt.click('aside button[aria-label="Sign out"]');
    // Poll, not a fixed sleep: the sign-out request can take longer than any guess on a slow machine.
    let me2 = {};
    for (let i = 0; i < 30; i++) {
      me2 = await mt.evaluate(() => fetch('/api/auth/me.php', { credentials: 'same-origin' }).then(r => r.json()).catch(() => ({})));
      if (!(me2 && me2.member)) break;
      await mt.waitForTimeout(500);
    }
    chk('Mentor portal: Sign out ends the session', !(me2 && me2.member));

    chk('no page errors in any portal', ![mb, ad, mbN, mt].some(p => p.errs.length) || (console.error([mb, ad, mbN, mt].map(p => p.errs.join('\n')).join('\n')), false));
  } catch (e) {
    failed++; console.error('  ✗ FAIL: ' + (e && e.stack || e));
  } finally {
    try { if (browser) await browser.close(); } catch (_) {}
    cleanup();
  }
  console.log((failed ? '❌' : '✅') + ` portal account: ${passed} passed, ${failed} failed`);
  process.exit(failed ? 1 : 0);
})();
