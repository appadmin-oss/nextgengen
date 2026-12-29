#!/usr/bin/env node
/* ============================================================================
   Study tools (/study), end to end: real PHP server, a real member session,
   every tool driven the way a member would — keyboard included.

     · Flashcards: make a deck, review it with Space and the number keys, and
       the server has the schedule; the overview counts the week.
     · Focus timer, the typing course (a lesson typed through with a slip, saved, still there on another device), calculator (sums, angles,
       an honest error), graph plotter (a curve and its table), dictionary
       (answered by a stand-in, so the test needs no internet).
     · Signed out: the account tools ask to sign in; the others just work.
     · Phone width: no sideways scroll on any tool.

   Run:  node tests/study-tools.test.js
   ========================================================================== */
'use strict';
const { execSync, spawn } = require('child_process');
const { waitForServer, waitForBoot } = require('./_serve');
const fs = require('fs'), path = require('path'), os = require('os');

const ROOT = path.resolve(__dirname, '..');
const PORT = process.env.STT_PORT || '8378';
const BASE = 'http://127.0.0.1:' + PORT;
const CFG = path.join(ROOT, 'api', 'config.php');
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'ngg-stt-'));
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
  if (!chromium) { console.log('⏭  study tools: skipped (playwright not installed)'); process.exit(0); }
  if (fs.existsSync(CFG)) { console.error('api/config.php already exists — refusing to overwrite. Move it aside and re-run.'); process.exit(2); }
  fs.writeFileSync(CFG, `<?php return [
    'db' => ['dsn' => '', 'sqlite_path' => ${JSON.stringify(DB)}],
    'mail' => ['from_name' => 'NGG', 'from_email' => 'no-reply@example.org', 'reply_to' => '', 'smtp' => ['host' => '']],
    'app_origin' => ${JSON.stringify(BASE)}, 'cookie_secret' => 'stt_e2e_secret_tools_0123456789abcdefg',
    'cookie_secure' => false, 'cookie_name' => 'ngg_sess', 'cookie_domain' => '', 'cookie_samesite' => 'Lax',
    'cache_dir' => ${JSON.stringify(path.join(TMP, 'cache'))}, 'rate_limits' => ['default' => ['max' => 100000, 'window' => 60]], 'cache_ttl' => ['default' => 0],
    'session_ttl' => 604800, 'kiosk_ttl' => 43200, 'session_idle' => ['admin' => 1800, 'member' => 43200, 'kiosk' => 43200], 'webcron' => ['enabled' => false], 'ai' => ['enabled' => false], 'debug' => false,
  ];\n`);
  try {
    php(`$now = now_iso(); db_insert('members', ['memberId' => 'NGG-STT-1', 'fullName' => 'Chidi Okafor', 'email' => 'chidi@example.org', 'type' => 'NGG', 'status' => 'active', 'role' => 'member', 'centre' => 'Egbeda', 'createdAt' => $now, 'updatedAt' => $now]); echo 'ok';`);
    server = spawn('php', ['-S', '127.0.0.1:' + PORT, '-t', ROOT], { cwd: ROOT, detached: true, stdio: 'ignore' });
    await waitForServer(BASE);
    const d = fs.readdirSync('/opt/pw-browsers').find(x => /^chromium-\d+$/.test(x));
    browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || require('./_responsive-probe').chromiumPath(require('fs')) });
    const ctx = await browser.newContext({ viewport: { width: 1100, height: 900 } });
    const tok = php(`echo session_issue(db_row("SELECT * FROM members WHERE memberId = 'NGG-STT-1'"), false);`);
    await ctx.addCookies([{ name: 'ngg_sess', value: tok, domain: '127.0.0.1', path: '/', httpOnly: true }, { name: 'ngg_csrf', value: 'e2e-csrf-token-0123456789', domain: '127.0.0.1', path: '/' }]);
    // The dictionary, answered by a stand-in: the test needs no internet.
    await ctx.route('https://api.dictionaryapi.dev/**', r => r.request().url().endsWith('/zzzz')
      ? r.fulfill({ status: 404, contentType: 'application/json', body: '{"title":"No Definitions Found"}' })
      : r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify([{ word: 'resilient', phonetic: '/rɪˈzɪliənt/', phonetics: [], meanings: [{ partOfSpeech: 'adjective', definitions: [{ definition: 'Able to recover quickly from difficulty.', example: 'a resilient learner' }], synonyms: ['tough', 'strong'] }] }]) }));
    const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(String(e).slice(0, 200)));

    /* Inside the member shell each tool is a page of Learn (NAVIGATION-STACKS.md): reached from the sidebar, never
       from a tool row of its own. */
    const learnPage = async l => { await p.locator('.ui-side .ui-nav-s').filter({ hasText: new RegExp('^' + l.replace(/[&]/g, '\\$&') + '$') }).first().click(); await p.waitForTimeout(300); };
    // ── Flashcards ──
    await p.goto(BASE + '/study/cards', { waitUntil: 'domcontentloaded' }); await waitForBoot(p);
    await p.waitForSelector('.stt-state.is-empty, .stt-decks', { timeout: 30000 });
    chk('flashcards open on an honest empty state', /No decks yet/.test(await p.innerText('.stt-panel')));
    /* A signed-in member is inside the member shell (PORTAL-STRUCTURE.md step 4): flashcards are Learn → Review's
       page, so the shell draws that tab and page and the study tools draw neither row of their own. */
    chk('an old address (/study/cards) lands on its new home, Learn → Review → Flashcards', /\/study\/revise$/.test(p.url())
      && /Flashcards/.test(await p.innerText('.ui-apphead .ui-tabs [aria-selected="true"]')) && /Review/.test(await p.innerText('.ui-side .ui-nav-s[aria-current="page"]')) && (await p.$$('.stt-tabs')).length === 0, p.url());
    await p.click('button:has-text("New deck")');
    await p.fill('#stt-deck-name', 'Biology: cells');
    await p.fill('#stt-f-0', 'Nucleus'); await p.fill('#stt-b-0', 'Holds the DNA');
    await p.click('summary:has-text("Paste many cards")');
    await p.fill('#stt-paste', 'Mitochondria — where the cell makes energy\nRibosome :: makes proteins');
    await p.click('button:has-text("Add these cards")');
    await p.click('button:has-text("Save 3 cards")');
    await p.waitForSelector('.stt-deck', { timeout: 15000 });
    chk('a deck made by hand and by pasting is saved, all three cards due', /Biology: cells/.test(await p.innerText('.stt-deck')) && /3 due/.test(await p.innerText('.stt-due')));
    await p.click('.stt-deck button:has-text("Review")');
    await p.waitForSelector('.stt-flash');
    let seen = 0;
    for (let i = 0; i < 3; i++) {
      await p.keyboard.press('Space');
      await p.waitForSelector('.stt-flash-back');
      await p.keyboard.press('3');
      seen++;
      /* The grade is saved before the next card shows; a key pressed before then is ignored, so wait for it. */
      await p.waitForSelector('.stt-flash-back', { state: 'detached', timeout: 10000 });
    }
    await p.waitForSelector('text=/Done: 3 cards reviewed/', { timeout: 10000 });
    chk('reviewed with the keyboard alone (Space shows, 3 is "Good"), the session ends with a summary', seen === 3);
    const sched = JSON.parse(php(`echo json_encode(db_all("SELECT intervalDays, reps FROM study_cards WHERE memberId = 'NGG-STT-1'"));`));
    chk('the server scheduled each card for tomorrow', sched.length === 3 && sched.every(c => c.intervalDays === 1 && c.reps === 1));

    // ── Focus: the timer and the week together (reached the way a member does: Learn → Focus timer) ──
    await learnPage('Focus timer');
    await p.waitForSelector('.stt-big', { timeout: 15000 });
    const ov = await p.innerText('.stt-panel');
    chk('Focus shows the focus timer and the week together: a streak, 0 due, 3 reviewed', !!(await p.$('.stt-ring')) && /1\s*day/.test(ov) && /0\s*due now/.test(ov) && /3 reviewed this week/.test(ov), ov.slice(0, 300));

    chk('inside the member shell the tools draw no tab row of their own: Learn\'s pages are the menu', (await p.$$('.stt-tabs')).length === 0
      && /Focus timer/.test(await p.innerText('.ui-side .ui-nav-s[aria-current="page"]')));

    // ── Focus timer ──
    await p.click('.stt-chip:has-text("15 · 3")');
    chk('a preset sets the block length', (await p.innerText('.stt-ring-t')) === '15:00');
    await p.click('button:has-text("Start")');
    await p.waitForTimeout(2300);
    const tt = await p.innerText('.stt-ring-t');
    chk('the timer runs to the clock', /^14:5\d$/.test(tt) && /Focus/.test(await p.title()), tt);
    await p.click('button:has-text("Pause")');
    const logged = await p.evaluate(() => NGGApi.member.tools.log({ tool: 'focus', minutes: 15, label: 'Test' }).then(() => true, () => false));
    chk('a finished block is logged to the member\'s record', logged && php(`echo (int)db_row("SELECT SUM(minutes) n FROM study_sessions WHERE memberId = 'NGG-STT-1' AND tool = 'focus'")['n'];`) === '15');

    // ── Typing course (tools-typing.jsx) ──
    await learnPage('Typing course');
    await p.waitForSelector('.typ-next', { timeout: 15000 });
    const nLessons = await p.evaluate(() => TYP_LESSONS.length);
    const course0 = await p.innerText('.stt-panel');
    chk('the typing course opens on its map: six units, every lesson listed, none passed yet, then the tests',
      (await p.$$eval('.stt-panel section h2', hs => hs.map(h => h.textContent.trim()))).filter(t => t !== 'Badges').length === 7 &&
      (await p.$$eval('.stt-panel section h2', hs => hs[hs.length - 1].textContent.trim())) === 'Tests and certificates' && new RegExp('0 of ' + nLessons).test(course0) && /Start the first lesson/.test(course0), course0.slice(0, 300));
    /* Only keys a lesson (or an earlier one) has taught, at every seed. */
    const leaks = await p.evaluate(() => {
      const bad = [];
      TYP_LESSONS.filter(l => l.keys || l.teach === 'WORDS').forEach(l => { for (let s = 1; s < 60; s++) {
        const t = typText(l, s * 7919), ok = (/^[0-9]+$/.test(l.keys) ? '1234567890'.slice(0, l.keys === '12345' ? 5 : 10) : l.known) + ' ';
        const stray = t.split('').filter(c => !ok.includes(c)); if (stray.length || t.length < 20) { bad.push(l.id + ':' + stray.join('') + ':' + t.length); break; }
      } });
      return bad;
    });
    chk('every drill uses only the keys taught so far, and is long enough to practise on', leaks.length === 0, leaks.join(' '));
    /* The rules that fit the course to the child (docs/TYPING.md). */
    const rules = await p.evaluate(() => {
      const L = id => TYP_LESSONS.find(l => l.id === id), now = Date.parse('2026-12-27T12:00:00Z'), at = (m) => new Date(now - m * 60e3).toISOString();
      const fail = { lesson: 'home-2', wpm: 3, accuracy: 70, minutes: 1 };
      const best1 = typBest([{ lesson: 'home-1', wpm: 12, accuracy: 96, at: at(5 * 1440) }]);
      const stuck = typCoach({ runs: [fail, fail, fail].map((r, i) => Object.assign({ at: at(i + 1) }, r)).concat([{ lesson: 'home-1', wpm: 12, accuracy: 96, at: at(30) }]), best: best1, weak: [], age: 12, now });
      const back = typCoach({ runs: [{ lesson: 'home-1', wpm: 12, accuracy: 96, at: at(5 * 1440) }], best: best1, weak: ['d'], age: 12, now });
      const placed = typCoach({ runs: [{ lesson: 'placement', wpm: 19, accuracy: 94, at: at(2) }], best: {}, weak: [], age: 12, now });
      const tired = typTired([98, 97, 92, 90, 88].map((a, i) => ({ accuracy: a, at: at(14 - i * 3) })), now);
      const model = typMergeKeys({}, { r: [12, 4, 900], f: [30, 0, 300], j: [30, 0, 320], k: [20, 1, 310] });
      return { goals: [typGoal(L('real-1'), 10), typGoal(L('real-1'), 13), typGoal(L('real-1'), 16)], stuck: stuck.stuck && stuck.upNext.id === 'home-2',
        warm: back.warm && back.warm.id === 'home-1', placed: placed.upNext.id, tired, weak: typWeak(model).join(''),
        practice: typText({ teach: 'WEAK', keys: '', known: '' }, 7, ['q']).split(' ').slice(0, 4).every(w => /^q+$/.test(w)),
        grip: typGrip('ru').slice(0, 2).join(' '), ladder: typLadder('surf'),
        human: [typHuman(250, []), typHuman(60, Array(20).fill(150)), typHuman(60, Array(20).fill(5))].join(',') };
    });
    chk('the course fits the child: goals by age (15, 20, 23 for the speed of 20), stuck → slow lap, back after days → warm-up, placement skips ahead, tiredness and weak keys are seen',
      rules.goals.join() === '15,20,23' && rules.stuck && rules.warm && rules.placed === 'num-1' && rules.tired && rules.weak === 'r' && rules.practice, JSON.stringify(rules));
    chk('a run no person could type is not counted: over 200 words a minute, or keys 5ms apart', rules.human === 'false,true,false', rules.human);
    chk('QuickQWERTY\'s drills: grip to the home key and back (frfr rfrf), and the word ladder (s su sur surf)', rules.grip === 'frfr rfrf' && rules.ladder === 's su sur surf', JSON.stringify(rules));
    await p.click('.typ-next .ui-btn.is-primary');
    await p.waitForSelector('#typ-in');
    /* The lesson fits the window and never scrolls (owner, 29 Dec 2026): the line and the whole keyboard on one screen,
       at the owner's own window (1362 × 680) and a short laptop (1280 × 600). */
    for (const [w, h] of [[1362, 680], [1280, 600]]) {
      await p.setViewportSize({ width: w, height: h }); await p.waitForTimeout(250);
      const fit = await p.evaluate(() => { const st = document.querySelector('.typ-stage'), kb = document.querySelector('.typ-kb'), ln = document.querySelector('.typ-text');
        const r = kb && kb.getBoundingClientRect(); return { scroll: st.scrollHeight - st.clientHeight, kbBottom: r ? Math.round(r.bottom) : -1, line: !!ln && ln.getBoundingClientRect().height > 0, vh: innerHeight }; });
      chk(`the lesson fits ${w} × ${h} with no scrolling, the line and the whole keyboard on screen`, fit.scroll <= 0 && fit.line && fit.kbBottom > 0 && fit.kbBottom <= fit.vh, JSON.stringify(fit));
      if (process.env.TYP_SHOTS) await p.screenshot({ path: process.env.TYP_SHOTS + `/0-lesson-${w}x${h}.png` });
    }
    await p.setViewportSize({ width: 1100, height: 900 });
    const drill = (await p.textContent('label[for="typ-in"]')).replace(/^Type this: /, '');
    chk('the first lesson is F and J alone', /^[fj ]+$/.test(drill) && /F and J/.test(await p.innerText('.typ-lesson h2')), drill);
    await p.focus('#typ-in'); await p.keyboard.type('x');
    chk('a wrong key does not move on: it is marked, and the cursor stays', await p.evaluate(() => { const c = document.querySelector('.typ-cur'); return !!c && c.classList.contains('is-bad') && !document.querySelector('.typ-done'); }));
    await p.keyboard.type(drill, { delay: 90 });
    await p.waitForSelector('.typ-result', { timeout: 5000 });
    await p.waitForFunction(() => /Saved to your record/.test(document.querySelector('.typ-result').textContent), null, { timeout: 10000 }).catch(() => {});
    const done = await p.innerText('.typ-result');
    /* The slipped place is typed twice and right first time at neither: (n − 1) of n + 1 keys. */
    const acc = Math.round((drill.length - 1) / (drill.length + 1) * 100);
    chk('typed through with one slip: passed, with the accuracy that slip costs, and saved to the record',
      /Passed\./.test(done) && /Saved to your record/.test(done) && new RegExp(acc + '%\\s*accuracy').test(await p.innerText('.typ-live')), done + ' / ' + acc);
    const row = JSON.parse(php(`echo json_encode(db_row("SELECT label, accuracy FROM study_sessions WHERE memberId = 'NGG-STT-1' AND tool = 'typing' ORDER BY id DESC LIMIT 1"));`));
    chk('…as a course run the server knows: course:home-1', row && row.label === 'course:home-1' && Number(row.accuracy) === acc, JSON.stringify(row));
    chk('one primary button: Next lesson', (await p.$$eval('.typ-lesson .ui-btn.is-primary', b => b.map(x => x.textContent.trim()))).join('|') === 'Next lesson');
    await p.click('.typ-lesson .ui-btn.is-primary');
    const drill2 = (await p.textContent('label[for="typ-in"]')).replace(/^Type this: /, '');
    chk('Next lesson is D and K, with F and J still in it', /D and K/.test(await p.innerText('.typ-lesson h2')) && /^[fjdk ]+$/.test(drill2) && /[dk]/.test(drill2), drill2);
    /* The record follows the member, not the device. */
    await p.evaluate(() => localStorage.removeItem('ngg-typing-course-v1'));
    await p.reload(); await waitForBoot(p); await p.waitForSelector('.typ-next', { timeout: 20000 });
    const course1 = await p.innerText('.stt-panel');
    chk('after a reload with this device forgotten, the course still shows the pass, and D and K up next',
      new RegExp('1 of ' + nLessons).test(course1) && /Up next[\s\S]*D and K/.test(course1), course1.slice(0, 300));
    /* Timed tests (docs/TYPING.md "Tests and certificates"): the clock, not the text, ends a test; a 3-minute test
       at 95% and 30+ words a minute earns a certificate the public page verifies. The page's clock is faked so the
       suite does not wait three minutes: real typing, then the clock is moved to the end. */
    { const tp = await p.context().newPage();
      await tp.clock.install();
      await tp.goto(p.url(), { waitUntil: 'domcontentloaded' }); await waitForBoot(tp); await tp.waitForSelector('.typ-next', { timeout: 20000 });
      const tiles = await tp.$$eval('.typ-map[aria-label="Typing tests"] button', b => b.map(x => x.innerText.replace(/\s+/g, ' ')));
      chk('three tests: 1, 3 and 5 minutes, the longer two certificate tests', tiles.length === 3 && /1-minute test Warm-up/.test(tiles[0]) && /3-minute test Certificate test/.test(tiles[1]), tiles.join(' | '));
      await tp.click('.typ-map[aria-label="Typing tests"] li:nth-child(2) button');
      await tp.waitForSelector('#typ-in');
      const txt = (await tp.textContent('label[for="typ-in"]')).replace(/^Type this: /, '');
      chk('a test is unseen sentences, longer than anyone types in the time, with no keyboard or hands drawn',
        txt.length > 180 * 15 && /[A-Z].*\./.test(txt) && !(await tp.$('.typ-kb')) && !(await tp.$('.typ-hands')), txt.length + ' chars');
      const n = 470;
      await tp.focus('#typ-in'); await tp.keyboard.type(txt.slice(0, n), { delay: 60 });
      chk('the clock counts down while typing', /^2:\d\d$/.test((await tp.innerText('.typ-clock b')).trim()), await tp.innerText('.typ-live'));
      await tp.clock.fastForward(181000);
      await tp.waitForSelector('.typ-result', { timeout: 8000 });
      await tp.waitForFunction(() => /Certificate earned|Test done/.test(document.querySelector('.typ-result').textContent), null, { timeout: 10000 }).catch(() => {});
      await tp.waitForFunction(() => !/Saving/.test(document.querySelector('.typ-result').textContent), null, { timeout: 10000 }).catch(() => {});
      const res = await tp.innerText('.typ-result');
      const wpm = Math.round(n / 5 / 3);
      chk('the result is words a minute over the full three minutes (' + wpm + '), and a 30 band certificate is earned',
        /Certificate earned/.test(res) && new RegExp(wpm + '\\s*words a minute').test(await tp.innerText('.typ-big')), res.slice(0, 200));
      const cert = JSON.parse(php(`$c = db_row("SELECT certId, band, wpm FROM typing_certs WHERE memberId = 'NGG-STT-1' ORDER BY id DESC LIMIT 1"); $d = doc_by('docNo', $c['certId']); $c['url'] = '/api/public/document.php?t=' . rawurlencode($d['token']); echo json_encode($c);`));
      chk('…recorded on the server with band 30, as an NGG-CLT document', cert && Number(cert.band) === 30 && Number(cert.wpm) === wpm && /^NGG-CLT-/.test(cert.certId), JSON.stringify(cert));
      chk('the result names the badges this test earned', /New badge[\s\S]*Under the clock/.test(await tp.innerText('.typ-result')), await tp.innerText('.typ-result'));
      chk('one primary button: See your certificate', (await tp.$$eval('.typ-lesson .ui-btn.is-primary', b => b.map(x => x.textContent.trim()))).join('|') === 'See your certificate');
      const cp = await p.context().newPage();
      await cp.setViewportSize({ width: 1240, height: 900 });
      await cp.goto(BASE + cert.url, { waitUntil: 'domcontentloaded' });
      await cp.waitForSelector('.cert', { timeout: 20000 });
      const ctext = await cp.innerText('.cert');
      chk('the certificate is the Club\'s printed sheet: Certificate of typing, the speed in its badge, signatures and a check code', /Certificate of typing/i.test(ctext) && /30\s*words a minute/.test(ctext) && /Check code/i.test(ctext) && /Programme Director/i.test(ctext), ctext.slice(0, 300));
      if (process.env.TYP_SHOTS) { await tp.setViewportSize({ width: 1280, height: 900 }); await tp.screenshot({ path: process.env.TYP_SHOTS + '/7-test-result.png' }); await cp.screenshot({ path: process.env.TYP_SHOTS + '/8-certificate.png', fullPage: true });
        await p.reload(); await waitForBoot(p); await p.waitForSelector('.typ-badges', { timeout: 20000 }); await (await p.$('.typ-badges')).scrollIntoViewIfNeeded(); await p.screenshot({ path: process.env.TYP_SHOTS + '/9-badges.png' }); }
      await cp.close(); await tp.close();
      chk('the course shows a badge shelf, earned first', (await p.$$eval('.typ-badges li', l => l.map(x => x.className))).join(',').startsWith('is-on'));
      php(`db_exec("DELETE FROM typing_certs WHERE memberId = 'NGG-STT-1'"); db_exec("DELETE FROM documents WHERE memberId = 'NGG-STT-1' AND docNo LIKE 'NGG-CLT-%'");`);
    }
    /* Computer only (owner, 28 Dec 2026): on a phone the course shows progress, and no lesson opens. */
    /* By the DEVICE, not its screen (owner): an Android phone's user agent at a desktop-sized window is still a phone,
       and the desktop browser this suite runs in (any width) is a computer. */
    { const ph = await (await browser.newContext({ viewport: { width: 1280, height: 900 }, userAgent: 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Mobile Safari/537.36' })).newPage();
      await ph.context().addCookies(await p.context().cookies());
      await ph.goto(p.url(), { waitUntil: 'domcontentloaded' }); await waitForBoot(ph);
      await ph.waitForSelector('.ui-notice:has-text("Practise on a computer")', { timeout: 60000 });
      const t = await ph.innerText('.stt-panel');
      chk('on a phone: "Practise on a computer", the progress still shown (1 of ' + nLessons + '), and nothing that starts a lesson',
        new RegExp('1 of ' + nLessons).test(t) && !(await ph.$('.typ-next')) && (await ph.$$('.stt-panel .typ-map button')).length === 0, t.slice(0, 300));
      await ph.goto(BASE + '/study/tools/typing?lesson=fj', { waitUntil: 'domcontentloaded' }).catch(() => {});
      await ph.waitForSelector('.ui-notice:has-text("Practise on a computer")', { timeout: 60000 }).catch(() => {});
      chk('…and no lesson\'s typing box is ever drawn on a phone', !(await ph.$('#typ-in')));
      await ph.context().close(); }
    /* An iPad (owner: "allow iPads with a keyboard"): locked until a real key is pressed on the course page. */
    { const tb = await (await browser.newContext({ viewport: { width: 1180, height: 820 }, hasTouch: true, userAgent: 'Mozilla/5.0 (iPad; CPU OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1' })).newPage();
      await tb.context().addCookies(await p.context().cookies());
      await tb.goto(p.url(), { waitUntil: 'domcontentloaded' }); await waitForBoot(tb);
      await tb.waitForSelector('.ui-notice:has-text("Connect a keyboard")', { timeout: 60000 });
      const locked = (await tb.$$('.stt-panel .typ-map button')).length === 0;
      await tb.keyboard.press('k');
      await tb.waitForSelector('.typ-next', { timeout: 10000 }).catch(() => {});
      chk('on an iPad: "Connect a keyboard" and no lesson until a real key is pressed; then the lessons open',
        locked && !!(await tb.$('.typ-next')) && (await tb.$$('.stt-panel .typ-map button')).length > 0 && !(await tb.$('.ui-notice:has-text("Connect a keyboard")')));
      await tb.context().close(); }

    // ── Calculator ──
    await learnPage('Maths & words'); await p.click('#stt-sub-calc');
    await p.fill('#stt-calc-in', '2(3 + 4)^2');
    chk('the calculator works as you type, with implied multiplication and powers', (await p.innerText('#stt-calc-out')) === '= 98');
    await p.press('#stt-calc-in', 'Enter');
    await p.fill('#stt-calc-in', 'sin(30) + ans');
    chk('angles in degrees by default, and the last answer is ans', (await p.innerText('#stt-calc-out')) === '= 98.5');
    await p.click('button[aria-pressed="false"]:has-text("Radians")');
    await p.fill('#stt-calc-in', 'cos(pi)');
    chk('…and in radians when chosen', (await p.innerText('#stt-calc-out')) === '= -1');
    await p.fill('#stt-calc-in', '0.1 + 0.2');
    chk('no floating-point dust (0.1 + 0.2 = 0.3)', (await p.innerText('#stt-calc-out')) === '= 0.3');
    await p.fill('#stt-calc-in', '2 +');
    await p.press('#stt-calc-in', 'Enter');
    chk('an unfinished sum gets a sentence, not NaN', /needs a number/.test(await p.innerText('#stt-calc-out')));
    await p.fill('#stt-calc-in', 'alert(1)');
    await p.press('#stt-calc-in', 'Enter');
    chk('nothing but maths is run: an unknown word is refused by name', /isn’t a function this calculator knows/.test(await p.innerText('#stt-calc-out')));
    await p.fill('#stt-calc-in', '');
    await p.click('.stt-key[aria-label="7"]'); await p.click('.stt-key[aria-label="times"]'); await p.click('.stt-key[aria-label="6"]'); await p.click('.stt-key:has-text("=")');
    chk('the on-screen keys work too, and the answer goes to the history', /7\*6|7×6/.test(await p.innerText('.stt-hist-list')) && /= 42/.test(await p.innerText('.stt-hist-list')));

    // ── A sum with x in it is one press from its graph ──
    await p.fill('#stt-calc-in', 'x^2 - 9');
    await p.click('button:has-text("plot it as a graph")');
    await p.waitForSelector('.stt-graph');
    chk('the calculator hands a sum with x in it to the graph plotter', (await p.inputValue('#stt-fn-0')) === 'x^2 - 9' && /\/study\/tools\/graph$/.test(p.url()));
    // ── Graphs ──
    await p.fill('#stt-fn-0', 'x^2 - 4'); await p.fill('#stt-fn-1', '');
    await p.waitForTimeout(200);
    const coloured = await p.evaluate(() => { const c = document.querySelector('.stt-graph'), g = c.getContext('2d'), d = g.getImageData(0, 0, c.width, c.height).data; let n = 0;
      for (let i = 0; i < d.length; i += 4) if (d[i] < 60 && d[i + 1] < 110 && d[i + 2] > 140) n++; return n; });
    chk('the curve is drawn in its colour', coloured > 200, String(coloured));
    const tbl = await p.innerText('.stt-table');
    chk('…and the table gives its values, for anyone who cannot see the picture (x = 0 → −4)', /\n0\s+-4\b/.test(tbl), tbl);
    await p.fill('#stt-fn-0', 'x^2 +');
    chk('a broken function says why', /needs a number on each side/.test(await p.innerText('.stt-fn')));
    await p.click('button[aria-label="Zoom in"]');

    // ── Number bases (moved from the Tech lab into Maths) ──
    await p.click('#stt-sub-bases');
    await p.fill('#stt-b-in', '255');
    chk('number bases: 255 is 11111111, FF, and needs 8 bits', /11111111/.test(await p.innerText('.stt-dl')) && /\bFF\b/.test(await p.innerText('.stt-dl')) && /Bits needed\s*8/.test(await p.innerText('.stt-dl')));

    // ── Dictionary ──
    await p.click('#stt-sub-dict');
    await p.fill('#stt-dict-q', 'resilient'); await p.press('#stt-dict-q', 'Enter');
    await p.waitForSelector('.stt-dict', { timeout: 10000 });
    chk('the dictionary gives meaning, example and synonyms', /Able to recover quickly/.test(await p.innerText('.stt-dict')) && /resilient learner/.test(await p.innerText('.stt-dict')));
    await p.click('button:has-text("Add to My words")');
    await p.waitForSelector('text=/Added to My words/', { timeout: 10000 });
    const mw = JSON.parse(php(`echo json_encode(db_all("SELECT c.front, c.back FROM study_cards c JOIN study_decks d ON d.deckId = c.deckId WHERE d.name = 'My words' AND d.memberId = 'NGG-STT-1'"));`));
    chk('a word looked up becomes a flashcard in "My words"', mw.length === 1 && mw[0].front === 'resilient' && /recover quickly/.test(mw[0].back));
    await p.click('button:has-text("Add to My words")');
    await p.waitForSelector('text=/Already in My words/', { timeout: 10000 });
    chk('…once: the same word twice is not two cards', JSON.parse(php(`echo json_encode(db_all("SELECT c.id FROM study_cards c JOIN study_decks d ON d.deckId = c.deckId WHERE d.name = 'My words'"));`)).length === 1);
    await p.fill('#stt-dict-q', 'zzzz'); await p.press('#stt-dict-q', 'Enter');
    await p.waitForSelector('text=/No entry for/', { timeout: 10000 });
    chk('…and a word it does not know says so', true);
    // ── Labs: one tab, a hub generated from the Lab registry, every subject Lab behind it ──
    await learnPage('Labs');
    await p.waitForSelector('.stt-hub-card', { timeout: 15000 });
    const hub = await p.locator('.stt-hub-card b').allInnerTexts();
    chk('inside the member shell the Labs are a page of Learn, marked in the sidebar, with no tool row over them', (await p.$$('.stt-tab')).length === 0 && /^Labs$/.test((await p.innerText('.ui-side .ui-nav-s[aria-current="page"]')).trim()));
    if (process.env.STT_SHOT) await p.screenshot({ path: process.env.STT_SHOT, fullPage: true });
    chk('the Labs hub lists every subject Lab (' + hub.join(', ') + ')', hub.includes('Maths Lab') && hub.includes('Physics Lab'));
    await p.click('.stt-hub-card:has-text("Physics Lab")');
    await p.waitForTimeout(400);
    chk('inside a subject Lab, Labs stays the marked page, and "All Labs" leads back', /\/study\/physics/.test(p.url()) && /^Labs$/.test((await p.innerText('.ui-side .ui-nav-s[aria-current="page"]')).trim()) && await p.locator('.stt-back:has-text("All Labs")').count() === 1);
    await p.click('.stt-back');
    chk('…and back on the hub', /\/study\/labs$/.test(p.url()) && await p.locator('.stt-hub-card').count() >= 2);
    for (const [from, to] of [['/study/maths/graph', '/study/tools/graph'], ['/study/words', '/study/tools/dict'], ['/study/maths', '/study/tools']]) {
      await p.goto(BASE + from, { waitUntil: 'domcontentloaded' }); await waitForBoot(p); await p.waitForSelector('.stt-panel-h', { timeout: 30000 }); await p.waitForTimeout(200);
      chk('an old address forwards: ' + from + ' → ' + to, new URL(p.url()).pathname === to);
    }
    // ── Course tools ──
    await learnPage('Labs'); await p.click('#stt-sub-course');
    await p.click('button:has-text("Code playground")');
    await p.waitForSelector('.stt-preview');
    await p.click('.stt-chip:has-text("JavaScript")');
    await p.fill('#stt-code-ed', "console.log('hello from the sandbox');\ntry { console.log('read ' + parent.document.title); } catch (e) { console.log('parent blocked'); }\ntry { localStorage.setItem('ngg-sandbox-probe', '1'); console.log('own storage ' + localStorage.getItem('ngg-sandbox-probe')); } catch (e) { console.log('storage blocked'); }");
    await p.click('button:has-text("Run")');
    await p.waitForSelector('.stt-con-list li:has-text("hello from the sandbox")', { timeout: 15000 });
    await p.waitForTimeout(300);
    const con = await p.innerText('.stt-con-list');
    chk('the code playground runs the member\'s JavaScript and shows its console', /hello from the sandbox/.test(con));
    /* The preview has storage of its own for one run (code-sandbox.html: the Coding course saves lists), so the
       promise is not "localStorage throws" — it is that nothing written there reaches this site's storage. */
    const leaked = await p.evaluate(() => localStorage.getItem('ngg-sandbox-probe'));
    chk('…in a sandbox: it cannot reach this page or its storage', /parent blocked/.test(con) && /own storage 1/.test(con) && leaked === null && !/read /.test(con), con);
    await p.click('button:has-text("All course labs")');
    await p.click('button:has-text("Password strength")');
    await p.fill('#stt-pw', 'password123');
    chk('the password checker calls a common password very weak, and says why', /Very weak/.test(await p.innerText('.stt-panel')) && /most common passwords/.test(await p.innerText('.stt-tips')));
    await p.click('button:has-text("All course labs")');
    await p.click('button:has-text("Colour contrast")');
    await p.fill('#stt-fg', '#777777'); await p.fill('#stt-bg', '#ffffff');
    const cc = await p.innerText('.stt-panel');
    chk('colour contrast: #777 on white is 4.48:1 — fails body text, passes large, and offers the closest colour that passes', /4\.48/.test(cc) && /✗ Body text/.test(cc) && /✓ Large text/.test(cc) && /Closest text colour that passes/.test(cc));
    await p.click('button:has-text("All course labs")');
    await p.click('button:has-text("Break-even & profit")');
    const be = await p.innerText('.stt-dl');
    chk('break-even: ₦60,000 fixed at ₦600 a unit is 100 a month, and 150 sold is ₦30,000 profit', /100 a month/.test(be) && /₦30,000/.test(be), be);
    await p.click('button:has-text("All course labs")');
    await p.click('button:has-text("Metronome")');
    await p.click('.stt-chip:has-text("+1")');
    chk('the metronome sets a tempo', /91/.test(await p.innerText('.stt-ring-t')));
    await p.click('button:has-text("All course labs")');
    await p.click('button:has-text("Piano & scales")');
    await p.selectOption('#stt-root', '7');
    chk('the piano names a scale\'s notes (G major has F♯)', /G major:.*F♯/.test(await p.innerText('.stt-panel')));
    chk('no page errors (signed in)', !errs.length, errs.join(' | '));

    // ── Signed out ──
    const anon = await (await browser.newContext({ viewport: { width: 390, height: 844 } })).newPage(); const aerr = []; anon.on('pageerror', e => aerr.push(String(e).slice(0, 200)));
    await anon.goto(BASE + '/study/cards', { waitUntil: 'domcontentloaded' }); await waitForBoot(anon);
    await anon.waitForSelector('.stt-state:not([aria-busy])', { timeout: 30000 }).catch(() => {});
    chk('signed out (no member shell), the study tools keep their own tab row: Today, Labs, Revise, Tools', JSON.stringify(await anon.locator('.stt-tab').allInnerTexts()) === JSON.stringify(['Today', 'Labs', 'Revise', 'Tools']));
    await anon.focus('#stt-tab-revise'); await anon.keyboard.press('ArrowRight'); await anon.waitForURL(/\/study\/tools/, { timeout: 5000 }).catch(() => {}); await anon.waitForFunction(() => document.querySelector('#stt-tab-tools')?.getAttribute('aria-selected') === 'true', null, { timeout: 5000 }).catch(() => {});
    chk('signed out, the tabs move with the arrow keys, focus goes with them, and the address follows', /\/study\/tools/.test(anon.url()) && (await anon.getAttribute('#stt-tab-tools', 'aria-selected')) === 'true'
      && (await anon.evaluate(() => document.activeElement && document.activeElement.id)) === 'stt-tab-tools');
    await anon.click('#stt-tab-revise');
    chk('signed out, Revise asks to sign in — and says what works without one', /Sign in to keep flashcards/.test(await anon.innerText('.stt-panel')) && !!(await anon.$('.stt-state button:has-text("Sign in")')));
    let wide = [];
    for (const t of ['home', 'labs', 'tools']) {
      await anon.click('#stt-tab-' + t); await anon.waitForTimeout(150);
      if (!(await anon.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1))) wide.push(t);
    }
    chk('signed out, the other tools work, and none scrolls sideways on a phone', !wide.length && /= 9/.test(await (async () => { await anon.click('#stt-tab-tools'); await anon.fill('#stt-calc-in', '3^2'); return anon.innerText('#stt-calc-out'); })()), wide.join(','));
    chk('no page errors (signed out)', !aerr.length, aerr.join(' | '));
  } catch (e) { failed++; console.error('  ✗ FAIL: ' + (e && e.stack || e)); }
  finally { try { browser && await browser.close(); } catch (_) {} cleanup(); }
  console.log((failed ? '❌' : '✅') + ' study tools: ' + passed + ' passed, ' + failed + ' failed');
  process.exit(failed ? 1 : 0);
})();
