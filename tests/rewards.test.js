#!/usr/bin/env node
/* ============================================================================
   NGG Rewards (src/modules/rewards/rw-ui.jsx, domain/rewards.php; docs/design/REWARDS.md), end to end: a real PHP
   server, a member with a pet and a week of learning, and thirteen others in the league.

     - Today draws the strip (pet, streak, today's XP, rank) and three quests, quietly: the next step keeps the one
       filled button; the streak and rank open their sheets; a streak milestone is celebrated once.
     - The League shows member IDs and pets, never a name, "You" for the member, and the promotion zone.
     - A chest opens once, to a prize; Me opens on the records and the showcase; Achievements lists every medal,
       and pinning one puts it on the showcase; My record, My work and Genius ID each draw.
     - On a phone and a desktop: nothing off the side, no page errors.

   Run:  node tests/rewards.test.js      (SHOTS=<dir> saves screenshots)
   ========================================================================== */
'use strict';
const { execSync, spawn } = require('child_process');
const { waitForServer, waitForBoot } = require('./_serve');
const fs = require('fs'), path = require('path'), os = require('os');

const ROOT = path.join(__dirname, '..');
const PORT = process.env.RW_PORT || '8398';
const BASE = 'http://127.0.0.1:' + PORT;
const CFG = path.join(ROOT, 'api', 'config.php');
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'ngg-rwt-'));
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
    php(`$now = now_iso(); $t = rw_today();
      $mk = function($id, $disp, $name) use ($now) { db_insert('members', ['memberId' => $id, 'fullName' => $name, 'email' => strtolower($id).'@example.org', 'type' => 'NGG', 'status' => 'active', 'role' => 'member', 'centre' => 'Egbeda', 'dob' => '2012-03-01', 'displayId' => $disp, 'createdAt' => $now, 'updatedAt' => $now]); };
      $mk('NGG-RW-1', '026-014', 'Tobi Adeyemi');
      db_insert('member_pets', ['memberId' => 'NGG-RW-1', 'species' => 'lion', 'name' => 'Sunny', 'nameStatus' => 'approved', 'nameChangedAt' => '', 'equipped' => '[]', 'outfitsOff' => '[]', 'greetedOn' => '', 'nameDecidedBy' => 'rules', 'nameDecidedAt' => $now, 'createdAt' => $now, 'updatedAt' => $now]);
      for ($i = 0; $i < 9; $i++) { $d = rw_add_days($t, -$i); if (rw_dow($d) === 7 && $i) continue; db_insert('learn_days', ['memberId' => 'NGG-RW-1', 'day' => $d, 'xp' => $i === 0 ? 30 : 45 + $i * 3, 'steps' => 5]); }
      $sp = ['pangolin', 'tortoise', 'hornbill', 'lion'];
      for ($k = 2; $k <= 14; $k++) { $id = 'NGG-RW-' . $k; $mk($id, sprintf('026-%03d', 100 + $k), 'Member ' . $k);
        if ($k % 3) db_insert('member_pets', ['memberId' => $id, 'species' => $sp[$k % 4], 'name' => 'Pet' . $k, 'nameStatus' => 'approved', 'nameChangedAt' => '', 'equipped' => '[]', 'outfitsOff' => '[]', 'greetedOn' => '', 'nameDecidedBy' => 'rules', 'nameDecidedAt' => $now, 'createdAt' => $now, 'updatedAt' => $now]);
        db_insert('learn_days', ['memberId' => $id, 'day' => $t, 'xp' => 12 * $k + ($k % 5) * 7, 'steps' => 3]); }
      rw_tick(); echo 'ok';`);
    server = spawn('php', ['-S', '127.0.0.1:' + PORT, '-t', ROOT], { cwd: ROOT, detached: true, stdio: 'ignore' });
    await waitForServer(BASE);
    browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || require('./_responsive-probe').chromiumPath(require('fs')) });
    const SHOTS = process.env.SHOTS || '';
    if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });
    const shot = async (p, name, full) => { if (SHOTS) await p.screenshot({ path: path.join(SHOTS, name + '.png'), fullPage: !!full }); };
    const tok = php(`echo session_issue(db_row("SELECT * FROM members WHERE memberId = 'NGG-RW-1'"), false);`);
    const cookies = [{ name: 'ngg_sess', value: tok, domain: '127.0.0.1', path: '/', httpOnly: true }, { name: 'ngg_csrf', value: 'e2e-csrf-token-0123456789', domain: '127.0.0.1', path: '/' }];
    const strays = p => p.evaluate(() => { const W = document.documentElement.clientWidth; return [...document.querySelectorAll('[class*="rw-"]')].filter(e => { const r = e.getBoundingClientRect(); return r.width && (r.right > W + 1 || r.left < -1) && !e.closest('.rw-confetti'); }).map(e => e.className.baseVal !== undefined ? e.className.baseVal : e.className).slice(0, 3); });
    let first = true;
    for (const vp of [{ w: 390, h: 844, tag: 'phone' }, { w: 1280, h: 900, tag: 'desk' }]) {
      const ctx = await browser.newContext({ viewport: { width: vp.w, height: vp.h } });
      await ctx.addCookies(cookies);
      const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(String(e).slice(0, 300)));
      await p.goto(BASE + '/dashboard', { waitUntil: 'domcontentloaded' }); await waitForBoot(p);
      await p.waitForSelector('.rw-strip-wrap, .rw-moment', { timeout: 60000 }); await sleep(800);
      if (first) {
        const m = await p.$('.rw-moment');
        chk(vp.tag + ': a streak of seven or more is celebrated, with the focus on Continue', !!m && await p.evaluate(() => !!document.activeElement && document.activeElement.classList.contains('rw-moment-go')));
        await shot(p, vp.tag + '-moment');
        while (await p.$('.rw-moment')) { await p.click('.rw-moment-go'); await sleep(500); }
      } else chk(vp.tag + ': the celebration is not shown a second time', !(await p.$('.rw-moment')));
      await p.waitForSelector('.rw-strip', { timeout: 30000 });
      const strip = await p.evaluate(() => ({ chips: document.querySelectorAll('.rw-strip .rw-chip').length, pet: !!document.querySelector('.rw-strip-pet img'),
        streak: (document.querySelector('.rw-chip.is-lit b, .rw-chip.is-risk b') || {}).textContent,
        primaries: [...document.querySelectorAll('.ui-btn.is-primary')].filter(b => b.offsetParent).length,
        quests: document.querySelectorAll('.rw-quests li').length }));
      chk(vp.tag + ': Today draws the pet, the streak, today\'s XP and the rank, and three quests', strip.chips === 3 && strip.pet && Number(strip.streak) >= 7 && strip.quests === 3, JSON.stringify(strip));
      chk(vp.tag + ': the rewards add no second filled button to Today', strip.primaries <= 1, JSON.stringify(strip));
      const s1 = await strays(p);
      chk(vp.tag + ': nothing of the rewards runs off the side', !s1.length, JSON.stringify(s1));
      await shot(p, vp.tag + '-today', true);
      await p.click('.rw-chip:has-text("day streak")'); await p.waitForSelector('.rw-week li');
      chk(vp.tag + ': the streak opens this week, Monday to Sunday', (await p.$$('.rw-week li')).length === 7);
      await p.keyboard.press('Escape'); await sleep(300);
      chk(vp.tag + ': Escape closes the sheet', !(await p.$('.ui-sheet')));
      await p.click('button.rw-chip:has-text("for ")'); await p.waitForSelector('.rw-ladder li');
      chk(vp.tag + ': the rank opens what the next rank needs and all eight ranks', (await p.$$('.rw-ladder li')).length === 8 && !!(await p.$('.ui-sheet .ui-list')));
      await p.keyboard.press('Escape'); await sleep(300);
      await p.goto(BASE + '/dashboard/league', { waitUntil: 'domcontentloaded' }); await p.waitForSelector('.rw-board-row', { timeout: 60000 }); await sleep(500);
      const lg = await p.evaluate(() => ({ labels: [...document.querySelectorAll('.rw-board-row .rw-board-who')].map(e => e.firstChild.textContent.trim()), text: document.body.innerText,
        you: !!document.querySelector('.rw-board-row.is-you'), up: !!document.querySelector('.rw-board-line.is-up'), pets: document.querySelectorAll('.rw-board-row .rw-avatar').length }));
      chk(vp.tag + ': the league shows the member as "You", the others by member ID, the promotion zone, a pet face on every row',
        lg.you && lg.labels.includes('You') && lg.labels.filter(l => /^026-\d{3}$/.test(l)).length === 13 && lg.up && lg.pets === 14, JSON.stringify(lg.labels));
      chk(vp.tag + ': no child\'s name appears on the league', !/Member \d+/.test(lg.text));
      const s2 = await strays(p);
      chk(vp.tag + ': the league runs off no side', !s2.length, JSON.stringify(s2));
      chk(vp.tag + ': the league leads with the member\'s own progress', !!(await p.$('.rw-own b')));
      await shot(p, vp.tag + '-league', true);
      await p.click('.ui-tab:has-text("Session")'); await p.waitForSelector('.rw-week-lead, .ui-state.is-empty', { timeout: 30000 }); await sleep(300);
      chk(vp.tag + ': the session view draws (the standings, or an honest empty state)', !!(await p.$('.rw-week-lead, .ui-state.is-empty')));
      // Structure C (owner, 28 Dec 2026): Achievements, My record and My work; the old address opens Achievements.
      await p.goto(BASE + '/dashboard/passport', { waitUntil: 'domcontentloaded' }); await p.waitForSelector('.rw-grid li', { timeout: 60000 }); await sleep(300);
      const ach = await p.evaluate(() => ({ title: (document.querySelector('main h1') || {}).textContent, lit: document.querySelectorAll('.rw-grid li:not(.is-locked)').length,
        locked: document.querySelectorAll('.rw-grid li.is-locked').length, near: document.querySelectorAll('.rw-near li').length, recs: document.querySelectorAll('.rw-record').length }));
      chk(vp.tag + ': /dashboard/passport opens Achievements: the closest first, the earned medals as a grid, no records mixed in',
        ach.title === 'Achievements' && ach.lit >= 1 && ach.locked === 0 && ach.near === 2 && ach.recs === 0, JSON.stringify(ach));
      await p.click('.ui-tab:has-text("Not yet")'); await sleep(300);
      const ny = await p.evaluate(() => document.querySelectorAll('.rw-grid li.is-locked').length);
      chk(vp.tag + ': Not yet lists the rest: thirteen in all', ach.lit + ny === 13, String(ach.lit + ny));
      await p.click('.ui-tab:has-text("Earned")'); await sleep(200);
      if (first) {
        await p.click('.rw-grid li:not(.is-locked) .rw-grid-i'); await p.waitForSelector('.ui-sheet .rw-steps li');
        await shot(p, vp.tag + '-medal');
        await p.click('.ui-sheet button:has-text("Pin to my showcase")');
        await p.waitForFunction(() => !!document.querySelector('.rw-grid-pin'), null, { timeout: 15000 });
        const pins = php(`echo json_encode(rw_json(rw_state('NGG-RW-1'), 'seen')['pins'] ?? []);`);
        chk(vp.tag + ': pinning saves to the member\'s showcase', /^\["[a-z]+"\]$/.test(pins.trim()), pins);
        await p.keyboard.press('Escape'); await sleep(300);
      }
      await shot(p, vp.tag + '-achievements', true);
      await p.goto(BASE + '/dashboard/me', { waitUntil: 'domcontentloaded' }); await p.waitForSelector('.rw-show li', { timeout: 60000 }); await sleep(400);
      const me = await p.evaluate(() => { const hs = [...document.querySelectorAll('main .ui-section-h, main h2')].map(h => h.textContent.trim());
        return { recs: document.querySelectorAll('.rw-record').length, pinned: document.querySelectorAll('.rw-show-i:not(.is-empty)').length, heads: hs,
          primaries: [...document.querySelectorAll('.ui-btn.is-primary')].filter(b => b.offsetParent).length }; });
      chk(vp.tag + ': Me opens on the profile: four records, the showcase with the pinned medal, then My progress and Account',
        me.recs === 4 && me.pinned === 1 && me.heads.indexOf('Showcase') > -1 && me.heads.indexOf('My progress') > me.heads.indexOf('Showcase') && me.heads.indexOf('Account') > me.heads.indexOf('My progress'), JSON.stringify(me));
      const s3 = await strays(p);
      chk(vp.tag + ': Me runs off no side', !s3.length, JSON.stringify(s3));
      await shot(p, vp.tag + '-me', true);
      for (const [path, title] of [['/dashboard/record', 'My record'], ['/dashboard/work', 'My work'], ['/dashboard/id', 'Genius ID']]) {
        await p.goto(BASE + path, { waitUntil: 'domcontentloaded' }); await p.waitForFunction(t => (document.querySelector('main h1') || {}).textContent === t, title, { timeout: 60000 });
        await p.waitForFunction(() => !document.querySelector('main .ui-state.is-loading'), null, { timeout: 30000 }).catch(() => {});
        chk(vp.tag + ': ' + path + ' draws "' + title + '" with a way back to Me', await p.evaluate(() => /Me/.test((document.querySelector('.ui-back, [class*="back"]') || {}).textContent || '')) || vp.tag === 'desk');
        await shot(p, vp.tag + '-' + path.split('/').pop(), true);
      }
      chk(vp.tag + ': no page errors', !errs.length, errs.join(' | '));
      first = false;
      await ctx.close();
    }
    php(`rw_chest_give('NGG-RW-1', 'test:1', 'quests', 'Quests chest'); echo 'ok';`);
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } }); await ctx.addCookies(cookies);
    const p = await ctx.newPage();
    await p.goto(BASE + '/dashboard', { waitUntil: 'domcontentloaded' }); await waitForBoot(p);
    await p.waitForSelector('.rw-quest-chest.is-ready .ui-btn', { timeout: 60000 });
    await p.click('.rw-quest-chest .ui-btn'); await p.waitForSelector('.ui-sheet .ui-btn.is-primary');
    await p.click('.ui-sheet .ui-btn.is-primary'); await p.waitForSelector('.rw-prize-t', { timeout: 15000 });
    const prize = await p.textContent('.rw-prize-t');
    chk('the chest opens to a prize, said in words', !!prize && prize.trim().length > 1, prize);
    await shot(p, 'phone-chest');
    const left = php(`echo count(rw_chests_waiting('NGG-RW-1'));`);
    chk('an opened chest leaves the waiting list', left === '0', left);
    await ctx.close();
  } catch (e) { failed++; console.error('  ✗ FAIL: ' + (e && e.stack || e)); } finally { try { await browser.close(); } catch (_) {} cleanup(); }
  console.log((failed ? '❌' : '✅') + ' rewards: ' + passed + ' passed, ' + failed + ' failed');
  process.exit(failed ? 1 : 0);
})();
