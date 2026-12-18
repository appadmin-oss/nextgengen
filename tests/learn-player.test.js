#!/usr/bin/env node
/* ============================================================================
   THE LEARN ENGINE'S PLAYER, end to end: a member plays the reference v2 lesson
   (Coding · week 1 · lesson 2) in a real browser against the real PHP backend.

     · a v2 lesson opens in the player, one step at a time, with the big button
     · a wrong answer is told WHY, and can be tried again; a right one continues
     · a parsons, a trace, a worked example, a bug fix and a change run in the UI,
       the code ones through the sandbox, with the tests reported by name
     · the resource questions are marked on the server
     · the exit ticket arrives without keys; a fail redraws different questions
     · the task: code, checks, reasoning, hand in → complete → in the portfolio
     · the week screen shows the day (streak, XP, review due, portfolio)
     · no console errors on the way

   Run:  node tests/learn-player.test.js        LP_SHOTS=<dir> saves screenshots.
   ========================================================================== */
'use strict';

const { execSync, spawn } = require('child_process');
const { waitForServer, waitForBoot } = require('./_serve');
const fs = require('fs');
const path = require('path');
const os = require('os');

const ROOT = path.resolve(__dirname, '..');
const PORT = process.env.LP_PORT || '8297';
const BASE = 'http://127.0.0.1:' + PORT;
const CFG = path.join(ROOT, 'api', 'config.php');
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'ngg-lp-'));
const DB = path.join(TMP, 'ngg.db');
const SEED = JSON.parse(fs.readFileSync(path.join(ROOT, 'api/_lib/seeds/curriculum-practical-coding-2026.json'), 'utf8'));
const LESSON = SEED.lessons.find(l => l.course === 'Coding' && l.week === 1 && l.position === 2);

let _seq = 0;
function php(snippet, extra = []) {
  const code = `<?php $GLOBALS['CONFIG']=require ${JSON.stringify(CFG)};`
    + ['response', 'db', 'util'].concat(extra).map(f => `require ${JSON.stringify(ROOT + '/api/_lib/' + f + '.php')};`).join('')
    + `db_conn();\n` + snippet;
  const f = path.join(TMP, `s${++_seq}.php`);
  fs.writeFileSync(f, code);
  return execSync('php ' + JSON.stringify(f), { cwd: ROOT }).toString().trim();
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
const keyOf = it => it.kind === 'mcq' || it.kind === 'predict' ? it.answer : it.kind === 'order' ? it.lines : it.kind === 'short' ? (it.accept || [it.answer])[0] : it.kind === 'trace' ? it.table.map(r => r.answer) : null;

(async () => {
  const chromium = loadChromium();
  if (!chromium) { console.log('⏭  learn player: skipped (playwright not installed)'); process.exit(0); }
  if (fs.existsSync(CFG)) { console.error('api/config.php already exists — refusing to overwrite.'); process.exit(2); }
  fs.writeFileSync(CFG, `<?php return [
    'db' => ['dsn' => '', 'sqlite_path' => ${JSON.stringify(DB)}],
    'mail' => ['from_name' => 'NGG', 'from_email' => 'no-reply@example.org', 'reply_to' => 'no-reply@example.org', 'smtp' => ['host' => '']],
    'app_origin' => ${JSON.stringify(BASE)}, 'cookie_secret' => 'learn_player_test_secret_0123456789',
    'cookie_secure' => false, 'cookie_name' => 'ngg_sess', 'cookie_domain' => '', 'cookie_samesite' => 'Lax',
    'cache_dir' => ${JSON.stringify(path.join(TMP, 'cache'))},
    'rate_limits' => ['default' => ['max' => 100000, 'window' => 60]], 'cache_ttl' => ['default' => 0],
    'session_ttl' => 604800, 'kiosk_ttl' => 43200, 'session_idle' => ['admin' => 1800, 'member' => 43200, 'kiosk' => 43200],
    'webcron' => ['enabled' => false], 'ai' => ['enabled' => false], 'debug' => false, 'seed_bundled_curriculum' => false,
  ];\n`);
  const errs = [];
  try {
    const lessonJson = JSON.stringify(Object.assign({}, LESSON, { status: 'published' }));
    fs.writeFileSync(path.join(TMP, 'lesson.json'), lessonJson);
    const uid = php(`db_migrate(db_conn());`
      + `db_insert('centres', ['centreId'=>'C-LP-EG','name'=>'Egbeda','code'=>'EG','status'=>'active','createdAt'=>now_iso()]);`
      + `db_insert('members', ['memberId'=>'NGG-LP-M1','fullName'=>'Tobi Adeyemi','email'=>'lp-m1@example.org','type'=>'NGG','status'=>'active','role'=>'member','track'=>'Coding','courses'=>json_encode(['Coding']),'centre'=>'Egbeda','createdAt'=>now_iso(),'updatedAt'=>now_iso()]);`
      + `$v = curriculum_validate(json_decode(file_get_contents(${JSON.stringify(path.join(TMP, 'lesson.json'))}), true), true); if (empty($v['ok'])) { echo 'ERR ' . json_encode($v); exit; }`
      + `echo curriculum_write($v, null, 'system', 'seed');`, ['bootstrap']);
    chk('the reference lesson seeds through the validator', /^CUR-/.test(uid));
    if (!/^CUR-/.test(uid)) throw new Error(uid);

    server = spawn('php', ['-S', '127.0.0.1:' + PORT, '-t', ROOT], { cwd: ROOT, detached: true, stdio: 'ignore' });
    await waitForServer(BASE);
    const d = fs.existsSync('/opt/pw-browsers') && fs.readdirSync('/opt/pw-browsers').find(x => /^chromium-\d+$/.test(x));
    browser = await chromium.launch(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : d ? { executablePath: require('./_responsive-probe').chromiumPath(fs) } : {});
    const token = php(`echo session_issue(db_row("SELECT * FROM members WHERE memberId = 'NGG-LP-M1'"), false);`, ['session']);
    // LP_FLOW_W runs the whole lesson at another phone width (360, 320) — the default is 390.
    const FLOW_W = Number(process.env.LP_FLOW_W) || 390;
    const ctx = await browser.newContext({ viewport: { width: FLOW_W, height: 800 }, deviceScaleFactor: 1, isMobile: FLOW_W < 500, hasTouch: FLOW_W < 500 });
    await ctx.addCookies([{ name: 'ngg_sess', value: token, domain: '127.0.0.1', path: '/', httpOnly: true },
                          { name: 'ngg_csrf', value: 'e2e-csrf-token-0123456789', domain: '127.0.0.1', path: '/' }]);
    const P = await ctx.newPage();
    const exitBodies = [], openBodies = [];
    if (process.env.LP_DEBUG) P.on('request', r => { if (/learn-engine|curriculum\.php/.test(r.url())) console.log('    ↪ ' + r.method() + ' ' + r.url().replace(BASE, '') + ' ' + (r.postData() || '').slice(0, 80)); });
    P.on('response', async r => {
      try {
        if (!/\/api\/member\/learn-engine\.php/.test(r.url())) return;
        if (r.request().method() === 'GET' && /[?&]unit=/.test(r.url())) { openBodies.push(await r.text()); return; }
        if (r.request().method() !== 'POST') return;
        const body = JSON.parse(r.request().postData() || '{}');
        if (body.action === 'exit') exitBodies.push(await r.text());
      } catch (_) {}
    });
    P.on('pageerror', e => errs.push(String(e).slice(0, 200)));
    P.on('console', m => { if (m.type() === 'error' && !/favicon|Failed to load resource|\[BABEL\]/.test(m.text())) errs.push('console: ' + m.text().slice(0, 200)); });
    const focusLog = [];
    const shot = async n => {
      // Where focus is at each screen: it must never fall back onto the page's "Skip to content" link.
      focusLog.push(n + ':' + await P.evaluate(() => { const a = document.activeElement; return a ? a.tagName + (a.className ? '.' + String(a.className).split(' ')[0] : '') : 'none'; }));
      if (process.env.LP_SHOTS) await P.screenshot({ path: path.join(process.env.LP_SHOTS, n + '.png'), fullPage: true });
      // Nothing on this screen may stick out past the window: named, so a failure says which element.
      const out = await P.evaluate(() => {
        const W = window.innerWidth, bad = new Set();
        const scrolls = el => { for (let e = el.parentElement; e; e = e.parentElement) { const o = getComputedStyle(e).overflowX; if (o === 'auto' || o === 'scroll' || o === 'hidden' || o === 'clip') return e !== document.documentElement && e !== document.body; } return false; };
        document.querySelectorAll('body *').forEach(e => {
          const b = e.getBoundingClientRect(); if (!b.width || !b.height) return;
          const cs = getComputedStyle(e); if (cs.position === 'fixed' || cs.visibility === 'hidden') return;
          if ((b.right > W + 1 || b.left < -1) && !scrolls(e)) bad.add((e.className && typeof e.className === 'string' ? '.' + e.className.split(' ')[0] : e.tagName) + '@' + Math.round(b.left) + '-' + Math.round(b.right));
        });
        return { page: document.documentElement.scrollWidth - W, bad: [...bad].slice(0, 6) };
      });
      if (out.page > 1 || out.bad.length) overflowLog.push(n + ' ' + JSON.stringify(out));
    };
    const overflowLog = [];
    const openLesson = '/learn/lesson/' + encodeURIComponent(uid);
    await P.goto(BASE + openLesson, { waitUntil: 'domcontentloaded' });
    await waitForBoot(P);
    await P.waitForSelector('.lp-card', { timeout: 90000 });
    chk('a v2 lesson opens in the player, one step on the screen', (await P.$$('.lp-card')).length === 1 && new RegExp('step 1 of ' + LESSON.steps.length, 'i').test(await P.innerText('.lp-step-n')));
    const leak = openBodies.map(t => (t.match(/.{80}"(accept|answer|answers|answerLines|solution)"\s*:\s*["\[{].{40}/) || [''])[0]).filter(Boolean);
    chk('…and the lesson arrived with no answer key in it (' + openBodies.length + ' response(s))' + (leak.length ? ' — ' + leak[0] : ''), openBodies.length > 0
      && openBodies.every(t => !/"(accept|answer|answers|answerLines|solution)"\s*:\s*["\[{]/.test(t)));
    await shot('01-hook');

    const steps = LESSON.steps;
    const big = () => P.click('.lp-act .lp-btn');
    const pickOpt = async k => { await P.click(`.lp-card .lp-opts .lp-opt >> nth=${k}`); };
    const reorder = async (want, scope) => {
      for (let t = 0; t < want.length; t++) {
        for (let guard = 0; guard < 12; guard++) {
          const cur = await P.$$eval(scope + ' .lp-order li code', ns => ns.map(n => n.textContent));
          const at = cur.indexOf(want[t]);
          if (at === t) break;
          await P.click(`${scope} .lp-order li >> nth=${at} >> button[aria-label^="Move up"]`);
        }
      }
    };
    const stepNo = async () => +((await P.innerText('.lp-step-n')).match(/step (\d+) of/i) || [0, 0])[1];
    let sawCompare = false, sawHonest = false, ownWords = 0, sawTests = false;
    for (let i = 0; i < steps.length; i++) {
      const s = steps[i];
      if (process.env.LP_FLOW_W) { await P.waitForTimeout(250); await shot('s' + String(i + 1).padStart(2, '0') + '-' + s.type); }
      await P.waitForFunction(n => { const e = document.querySelector('.lp-step-n'); return e && new RegExp('step ' + n + ' of', 'i').test(e.textContent); }, i + 1, { timeout: 20000 });
      if (s.type === 'hook') { if (s.options) await pickOpt(1); else await P.fill('.lp-card textarea.lp-input', 'A big heading: Saturday hours'); await big(); continue; }
      if (s.type === 'teach' || s.type === 'reveal') { await big(); continue; }
      if (s.type === 'worked') { for (let k = 0; k < s.parts.length; k++) await big(); continue; }
      if ((s.type === 'check' || s.type === 'predict') && s.item.kind === 'short') {
        const box = '.lp-card .lp-input';
        if (!sawCompare) {
          // An open question has many right answers: an answer without the key ideas is shown the model, and the
          // learner says honestly whether theirs means the same. Nothing is marked "wrong" for wording.
          await P.fill(box, 'I am not sure yet'); await big();
          await P.waitForSelector('.lp-fb.is-cmp', { timeout: 15000 });
          sawCompare = (await P.innerText('.lp-fb')).includes((s.item.accept || [s.item.answer])[0].slice(0, 30));
          await shot('02-compare');
          await P.click('.lp-judge .lp-btn.is-ghost');           // Mine is different
          await P.waitForSelector('.lp-fb:not(.is-cmp)', { timeout: 15000 });
          sawHonest = /honest/i.test(await P.innerText('.lp-fb'));
          await big(); continue;
        }
        // Said in their own words: the same key ideas in a different order are right.
        const key = (s.item.accept || [s.item.answer])[0];
        const words = key.replace(/[.]$/, '').split(/,\s*|\.\s+/).reverse().join('. ');
        await P.fill(box, words); await big();
        await P.waitForSelector('.lp-fb.is-ok', { timeout: 15000 }); ownWords++;
        await big(); continue;
      }
      if (s.type === 'check' || s.type === 'predict') {
        await pickOpt(s.item.answer); await big(); await P.waitForSelector('.lp-fb.is-ok'); await big(); continue;
      }
      if (s.type === 'trace') {
        // Two misses are told two different things, never "not quite" twice (owner, 17 Dec 2026).
        const missOnce = async () => { for (const el of await P.$$('.lp-trace input')) await el.fill('zzz'); await big(); await P.waitForSelector('.lp-fb.is-no'); return (await P.innerText('.lp-fb-h')).trim(); };
        const h1 = await missOnce(); await big();               // Try again
        const h2 = await missOnce(); await big();
        chk('a miss, then a second miss, are told different things (' + h1 + ' / ' + h2 + ')', h1 !== h2 && /another go/i.test(h1) && /hint/i.test(h2) && !/not quite/i.test(h2));
        const ins = await P.$$('.lp-trace input');
        for (let k = 0; k < ins.length; k++) await ins[k].fill((s.item || s).table[k].answer.toUpperCase() + ' ');
        await big(); await P.waitForSelector('.lp-fb.is-ok'); await big(); continue;
      }
      if (s.type === 'parsons') { await reorder(s.lines, '.lp-card'); await shot('03-parsons'); await big(); await P.waitForSelector('.lp-fb.is-ok'); await big(); continue; }
      if (s.type === 'fix' || s.type === 'modify') {
        const fixed = s.solution;                           // the seed's reference — the page itself never receives it
        await P.click('.lp-row .lp-btn'); await P.waitForSelector('.lp-tests', { timeout: 15000 });
        const before = await P.innerText('.lp-tests');
        await P.fill('.lp-editor', fixed);
        await P.click('.lp-row .lp-btn');
        await P.waitForFunction(() => /(\d+) of \1 checks pass/.test((document.querySelector('.lp-tests-h') || {}).textContent || ''), null, { timeout: 15000 });
        if (s.type === 'fix') { sawTests = !/(\d+) of \1 checks pass/.test(before); await shot('04-fix-tests'); }
        await big(); continue;
      }
      if (s.type === 'resource') {
        const items = s.anchorItems;
        for (let k = 0; k < items.length; k++) await P.click(`.lp-anchor >> nth=${k} >> .lp-opt >> nth=${(items[k].answer + 1) % items[k].options.length}`);
        await big(); await P.waitForSelector('.lp-anchor.is-wrong', { timeout: 15000 });
        chk('resource · wrong answers marked by the server, with "go back and look"', /resource itself/i.test(await P.innerText('.lp-card')));
        for (let k = 0; k < items.length; k++) await P.click(`.lp-anchor >> nth=${k} >> .lp-opt >> nth=${items[k].answer}`);
        await big(); await P.waitForSelector('.lp-anchor.is-right', { timeout: 15000 }); await shot('05-resource');
        await big(); continue;
      }
    }
    chk('an open answer without the key ideas is shown the model answer to compare, not marked wrong', sawCompare);
    chk('…and "mine is different" is thanked for honesty and moves on', sawHonest);
    chk('the key ideas in the learner\'s own words and order are right: ' + ownWords, ownWords >= 1);
    const stepRow = php(`echo db_row("SELECT state FROM learn_attempts WHERE memberId = 'NGG-LP-M1' ORDER BY id DESC LIMIT 1")['state'];`);
    chk('…and the server recorded the honest verdict', stepRow.includes('"self":"different"'));
    chk('the code steps run in the sandbox: the bug fails its checks, the fix passes them', sawTests);

    // ── Exit ticket ──
    await P.waitForSelector('#lp-exit-h', { timeout: 20000 });
    // One question at a time, as the steps are: five numbered dots, one question on screen.
    const ids1 = await P.$$eval('.lp-xdot', ns => ns.length);
    chk('the exit ticket: 5 questions, shown one at a time', ids1 === 5 && (await P.$$('.lp-xq.is-one')).length === 1);
    chk('…and the exit response carried no key: ' + exitBodies.length + ' response(s)', exitBodies.length > 0 && exitBodies.every(t => !/"(answer|accept|answers|answerLines|whys|explain)"\s*:/.test(t)));
    chk('…"Next question" waits for an answer', await P.$eval('.lp-x-go', b => b.disabled));
    const readTitles = async () => { const out = []; for (let k = 0; k < 5; k++) { await P.click(`.lp-xdot >> nth=${k}`); out.push(await P.innerText('.lp-xq.is-one .lp-q-p')); } await P.click('.lp-xdot >> nth=0'); return out; };
    const titlesBefore = await readTitles();
    // fail it: hand in wrong answers
    const pool = LESSON.pool; const byPrompt = {}; pool.forEach(it => { byPrompt[it.prompt] = it; });
    const one = '.lp-xq.is-one';
    const answerAll = async right => {
      for (let k = 0; k < 5; k++) {
        const it = byPrompt[(await P.innerText(`${one} .lp-q-p`)).trim()];
        if (it) {
          if (it.kind === 'mcq' || it.kind === 'predict') await P.click(`${one} >> .lp-opt >> nth=${right ? it.answer : (it.answer + 1) % it.options.length}`);
          else if (it.kind === 'short') await P.fill(`${one} >> .lp-input`, right ? (it.accept || [it.answer])[0] : 'no idea');
          else if (it.kind === 'order') { if (right) await reorder(it.lines, one); }
          else if (it.kind === 'trace') { const ins = await P.$$(`${one} .lp-trace input`); for (let j = 0; j < ins.length; j++) await ins[j].fill(right ? it.table[j].answer : 'x'); }
        }
        if (k < 4) await P.click('.lp-x-go');                // Next question
      }
    };
    await answerAll(false);
    chk('…the last question hands it in', /Hand it in/.test(await P.innerText('.lp-x-go')));
    await big();
    await P.waitForSelector('.lp-fb.is-no', { timeout: 20000 });
    chk('a failed exit ticket points at what to look at again', (await P.$$('.lp-xv .lp-link')).length > 0 || /Look again/.test(await P.innerText('.lp-card')));
    chk('…with the score first, above the questions', /not yet/.test(await P.innerText('#lp-exit-h')));
    await shot('06-exit-fail');
    await big();                                            // New questions
    await P.waitForFunction(() => !document.querySelector('.lp-fb') && document.querySelectorAll('.lp-xdot').length === 5, null, { timeout: 20000 });
    const titlesAfter = await readTitles();
    chk('…and the retry asks DIFFERENT questions', titlesAfter.length === 5 && !titlesAfter.some(t => titlesBefore.includes(t)));
    await answerAll(true); await big();
    await P.waitForSelector('.lp-fb.is-ok', { timeout: 20000 });
    chk('right answers pass the exit ticket — the score leads', /Passed/.test(await P.innerText('#lp-exit-h')) && /You know this/.test(await P.innerText('.lp-fb')));
    await P.waitForTimeout(1500);
    chk('…and the result stays on screen until they press Continue', (await P.$$('#lp-exit-h')).length === 1);
    await big();

    // ── The task ──
    await P.waitForSelector('#lp-make-h', { timeout: 20000 });
    await shot('07-make');
    for (let k = 0; k < 3; k++) { await P.click('.lp-row .lp-btn'); await P.waitForSelector('.lp-tests', { timeout: 15000 }); await P.waitForTimeout(300); }
    await P.fill('#lp-why', 'I tried three times and my page still does not pass, so I want help with the headings.');
    chk('after three runs that do not pass, the task offers "send it to my instructor — I’m stuck"', (await P.$$('button:has-text("I’m stuck")')).length === 1);
    await P.fill('.lp-editor', LESSON.make.solution);
    await P.click('.lp-row .lp-btn');
    await P.waitForFunction(() => /(\d+) of \1 checks pass/.test((document.querySelector('.lp-tests-h') || {}).textContent || ''), null, { timeout: 15000 });
    await P.fill('#lp-why', 'I used h2 for my sections because they sit straight under the page title in the outline, and my link says it books on WhatsApp.');
    await big();
    await P.waitForSelector('.lp-end', { timeout: 20000 });
    chk('handing in a passing task completes the lesson', /Lesson complete/.test(await P.innerText('.lp-end')));
    chk('…with the practice tiers to go deeper, competition level included', /Compete|Stretch yourself/.test(await P.innerText('.lp-end')));
    await P.click('.lp-tier[open] button.lp-link:has-text("Try it here") >> nth=0');
    await P.waitForSelector('.lp-play .lp-editor', { timeout: 10000 });
    chk('a practice task can be tried here: an editor that starts from their own page, and a live preview',
      (await P.inputValue('.lp-play .lp-editor')).includes('<') && (await P.$$('.lp-play iframe.lp-frame')).length === 1);
    await shot('08-end');
    const st = php(`echo db_row("SELECT status FROM curriculum_progress WHERE memberId = 'NGG-LP-M1' AND unitId = '${uid}'")['status'];`);
    chk('the record every report reads says completed', st === 'completed');

    // ── A pet, offered at the end of the first lesson (redesign handoff §6) ──
    await P.waitForSelector('.lp-pet-end.is-offer', { timeout: 20000 });
    await P.click('.lp-pet-end.is-offer button');
    await P.waitForSelector('.pet-onb .pet-choice', { timeout: 20000 });
    chk('choose your pet: the four animals, with their lines', (await P.$$('.pet-choice')).length === 4 && /Patient and clever/.test(await P.innerText('.pet-onb')));
    await shot('09a-pet-choose');
    await P.click('.pet-choice:has-text("Hornbill")');
    await P.click('.pet-onb .lp-act .lp-btn');
    await P.fill('#pet-name', 'Kiki');
    await P.click('.pet-onb .lp-act .lp-btn:has-text("Meet")');
    await P.waitForSelector('.pet-onb canvas.pet-canvas', { timeout: 20000 });
    chk('meet it: the drawn pet, labelled in words', /Kiki the hornbill/.test(await P.getAttribute('.pet-onb canvas.pet-canvas', 'aria-label')));
    await shot('09b-pet-meet');
    await P.click('.pet-onb .lp-act .lp-btn');
    await P.waitForSelector('.lp-pet-end canvas', { timeout: 20000 });
    const petRow = php(`echo json_encode(db_row("SELECT species, name, nameStatus FROM member_pets WHERE memberId = 'NGG-LP-M1'"));`);
    chk('the pet is saved, and its name checked at once — no waiting for staff', /"species":"hornbill"/.test(petRow) && /"name":"Kiki"/.test(petRow) && /"nameStatus":"approved"/.test(petRow));
    await P.goto(BASE + '/learn/pet', { waitUntil: 'domcontentloaded' });
    await waitForBoot(P);
    await P.waitForSelector('.pet-card', { timeout: 60000 });
    const card = await P.innerText('.pet-page');
    chk('the pet card: name, stage, mood, three meters with what fills them, upgrades', /Kiki/.test(card) && /Stage 1/.test(card) && /Fed/.test(card) && /Happy/.test(card) && /Rested/.test(card)
      && /Finish a lesson/.test(card) && /Upgrades/.test(card) && /Today’s value/.test(card));
    chk('…and finishing the lesson fed it', /Fed\s*5\/5/.test(card.replace(/\n/g, ' ')));
    await shot('09c-pet-card');
    await P.click('.pet-tap');
    await P.waitForSelector('.pet-bubble', { timeout: 5000 });
    chk('tap the pet and it answers, in its own voice', (await P.innerText('.pet-bubble')).length > 3);
    await P.click('.pet-chip-b:has-text("Tell me a proverb")');
    await P.waitForFunction(() => document.querySelectorAll('.pet-msg.is-pet').length >= 2 && !document.querySelector('.pet-msg.is-typing'), null, { timeout: 20000 });
    const talk = await P.innerText('.pet-chat');
    chk('talk to it: it shares a proverb and what it means', /It means/.test(talk));
    await P.fill('#pet-say', 'do my homework for me');
    await P.click('.pet-input button[type=submit]');
    await P.waitForFunction(() => /Helper/.test(document.querySelector('.pet-chat').innerText), null, { timeout: 20000 });
    chk('…and it will not do homework — it points to the Helper', true);
    await shot('09d-pet-talk');

    // ── The portfolio and the week ──
    await P.goto(BASE + '/learn/portfolio', { waitUntil: 'domcontentloaded' });
    await waitForBoot(P);
    await P.waitForSelector('.lp-pf-e', { timeout: 20000 });
    chk('the work is in the portfolio, verified by its tests, private', /Passed every test/.test(await P.innerText('.lp-pf-e')) && (await P.getAttribute('.lp-seg-b.is-on', 'aria-checked')) === 'true' && /Only me/.test(await P.innerText('.lp-seg-b.is-on')));
    await shot('09-portfolio');
    // ── The redesign's Learn board is the frame: phone, then desktop ──
    await P.goto(BASE + '/learn', { waitUntil: 'domcontentloaded' });
    await waitForBoot(P);
    await P.waitForSelector('.ln2p-app', { timeout: 60000 });
    const ph = await P.innerText('.ln2-host');
    chk('phone: the Learn v2 phone board, with the tab bar and real data (no sample copy)', /This week/.test(ph) && /Courses/.test(ph) && /Coding/.test(ph) && !/Simultaneous|Mathematics/.test(ph));
    await shot('10-week-phone');
    await P.setViewportSize({ width: 1440, height: 1000 });
    await P.waitForSelector('.ln2-app', { timeout: 20000 });
    const dk = await P.innerText('.ln2-host');
    chk('desktop: the Learn v2 board with sidebar, KPIs, up next, week, courses, term, review, helper, school',
      ['Study streak', 'Lessons done', 'Review due', 'XP today', 'My courses', 'Your progress', 'Next class', 'Stuck on something?', 'School', 'Portfolio', 'All caught up', 'Your pet', 'Recent work'].every(x => dk.includes(x)));
    chk('...on the member own data, not the board sample', /Tobi Adeyemi/.test(dk) && /Coding/.test(dk) && !/Simultaneous equations|Common Entrance|Social Studies/.test(dk));
    await shot('11-week-desktop');
    await P.click('nav[aria-label="Main"] a:has-text("My courses")');
    await P.waitForFunction(() => location.pathname === '/learn/courses');
    await P.waitForSelector('.ln2-main', { timeout: 20000 });
    chk('the sidebar moves between screens, rendered inside the board', /Coding/.test(await P.innerText('.ln2-main'))
      && (await P.getAttribute('nav[aria-label="Main"] a:has-text("My courses")', 'aria-current')) === 'page');
    await P.goto(BASE + openLesson, { waitUntil: 'domcontentloaded' });
    await waitForBoot(P);
    await P.waitForSelector('.ln2-main .lp', { timeout: 60000 });
    chk('the lesson player runs inside the board', (await P.$$('.ln2-app .lp')).length === 1);
    await shot('12-lesson-desktop');

    chk('at ' + FLOW_W + 'px every lesson screen fits the window' + (overflowLog.length ? ' — ' + overflowLog.slice(0, 6).join(' | ') : ''), overflowLog.length === 0);
    console.log('  focus at each screen: ' + focusLog.join(' | '));
    chk('focus never falls back onto the skip link: ' + focusLog.filter(f => /skip-link/.test(f)).join(', '), !focusLog.some(f => /skip-link/.test(f)));
    // ── Responsive: every Learn screen at every common width — no sideways scroll, nothing hidden under the tab bar ──
    const widths = process.env.LP_WIDTHS ? process.env.LP_WIDTHS.split(',').map(Number) : [320, 360, 390, 430, 768, 1024, 1280, 1440];
    // LP_ROUTES=lesson narrows the sweep to the lesson screen (the full sweep is ~48 cold boots in dev).
    const routes = process.env.LP_ROUTES === 'lesson' ? [openLesson] : ['/learn', '/learn/pet', '/learn/portfolio', '/learn/courses', '/learn/review', openLesson];
    const bad = [];
    for (const w of widths) {
      await P.setViewportSize({ width: w, height: w < 768 ? 800 : 900 });
      for (const r of routes) {
        await P.goto(BASE + r, { waitUntil: 'domcontentloaded' });
        await waitForBoot(P);
        await P.waitForSelector('.ln2-app, .ln2p-app', { timeout: 60000 });
        await P.waitForTimeout(400);
        const m = await P.evaluate(() => {
          const out = { overflow: document.documentElement.scrollWidth - window.innerWidth, wide: [], covered: false };
          // Anything wider than the window, by name.
          document.querySelectorAll('.ln2-host *').forEach(e => { const b = e.getBoundingClientRect(); if (b.width && b.right > window.innerWidth + 1 && getComputedStyle(e).position !== 'fixed') out.wide.push((e.className && String(e.className).split(' ')[0]) || e.tagName); });
          out.wide = [...new Set(out.wide)].slice(0, 4);
          // Scroll to the end: the last thing on the page must sit above the phone tab bar.
          // Instant: the site scrolls smoothly, and a measurement taken mid-scroll reads the top of the page.
          window.scrollTo({ top: document.documentElement.scrollHeight, behavior: 'instant' });
          const bar = document.querySelector('.ln2p-app nav[aria-label="Main"]');
          const main = document.querySelector('.ln2p-app main, .ln2-app main');
          // In a lesson the tab bar steps aside (focus mode); a hidden bar covers nothing.
          if (bar && main && bar.offsetParent !== null) { const last = main.getBoundingClientRect().bottom, top = bar.getBoundingClientRect().top; out.covered = last > top + 2 && top < window.innerHeight; out.barTop = Math.round(top); out.lastBottom = Math.round(last); }
          return out;
        });
        if (m.overflow > 1 || m.wide.length || m.covered) bad.push(w + 'px ' + r + ': ' + JSON.stringify(m));
        if (process.env.LP_SHOTS && (r === '/learn' || r === '/learn/pet' || (r === openLesson && (w === 360 || w === 1280)))) await P.screenshot({ path: path.join(process.env.LP_SHOTS, 'r-' + w + '-' + r.replace(/\W+/g, '_') + '.png') });
      }
    }
    chk('responsive: ' + widths.length + ' widths × ' + routes.length + ' screens with no sideways scroll and nothing under the tab bar' + (bad.length ? ' — ' + bad.slice(0, 4).join(' | ') : ''), bad.length === 0);
    chk('no console errors on the way: ' + JSON.stringify(errs.slice(0, 3)), errs.length === 0);
  } catch (e) {
    failed++; console.error('  ✗ FAIL: ' + (e && e.stack || e));
  } finally {
    try { if (browser) await browser.close(); } catch (_) {}
    cleanup();
  }
  console.log(`\nlearn player: ${passed} passed, ${failed} failed`);
  process.exit(failed ? 1 : 0);
})();
