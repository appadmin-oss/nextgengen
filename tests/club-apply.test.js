#!/usr/bin/env node
/* ============================================================================
   The Club application (/join?program=anchor, page-apply.jsx), end to end
   against the real PHP backend: the bad data the old Google Form took cannot
   be sent (a surname typed twice, "@gmail", a ten-digit phone, a dark photo,
   a phone number as a promo code); 18 and over is sent to NGV; the answers
   are normalised; the agreements land in the ledger with the policy version;
   the same child sent again updates the application; "Apply for another
   child" keeps the family; the policy opens in place; and the phone layout is
   its own (full-screen pickers, a fixed Back / Continue bar).

   Run:  node tests/club-apply.test.js
   ========================================================================== */
'use strict';

const { execSync, spawn } = require('child_process');
const { waitForServer, waitForBoot } = require('./_serve');
const fs = require('fs');
const path = require('path');
const os = require('os');

const ROOT = path.resolve(__dirname, '..');
const PORT = process.env.CA_PORT || '8341';
const BASE = 'http://127.0.0.1:' + PORT;
const CFG = path.join(ROOT, 'api', 'config.php');
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'ngg-ca-'));
const DB = path.join(TMP, 'ngg.db');

let seq = 0;
function php(snippet) {
  const code = `<?php $GLOBALS['CONFIG']=require ${JSON.stringify(CFG)}; require ${JSON.stringify(ROOT + '/api/_lib/bootstrap.php')}; db_conn();\n` + snippet;
  const f = path.join(TMP, `s${++seq}.php`);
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
const SHOTS = path.join(ROOT, 'tests', 'screens', 'club-apply');
const yearsAgo = (n, md) => (new Date().getFullYear() - n) + '-' + (md || '01-15');

(async () => {
  const chromium = loadChromium();
  if (!chromium) { console.log('⏭  club application: skipped (playwright not installed)'); process.exit(0); }
  if (fs.existsSync(CFG)) { console.error('api/config.php already exists — refusing to overwrite. Move it aside and re-run.'); process.exit(2); }
  fs.writeFileSync(CFG, `<?php return [
    'db' => ['dsn' => '', 'sqlite_path' => ${JSON.stringify(DB)}],
    'mail' => ['from_name' => 'NGG', 'from_email' => 'no-reply@example.org', 'reply_to' => 'next@afrovanguard.org.ng', 'smtp' => ['host' => ''], 'sink_file' => ${JSON.stringify(path.join(TMP, 'mail.jsonl'))}],
    'app_origin' => ${JSON.stringify(BASE)},
    'cookie_secret' => 'club_apply_secret_0123456789abcdef',
    'cookie_secure' => false, 'cookie_name' => 'ngg_sess', 'cookie_domain' => '', 'cookie_samesite' => 'Lax',
    'cache_dir' => ${JSON.stringify(path.join(TMP, 'cache'))},
    'rate_limits' => ['default' => ['max' => 100000, 'window' => 60]], 'cache_ttl' => ['default' => 0],
    'session_ttl' => 604800, 'kiosk_ttl' => 43200, 'session_idle' => ['admin' => 1800, 'member' => 43200, 'kiosk' => 43200],
    'webcron' => ['enabled' => false], 'ai' => ['enabled' => false], 'debug' => false,
  ];\n`);
  try {
    php(`db_migrate(db_conn());`
      + `db_insert('centres', ['centreId'=>'CEN-CA-1','name'=>'Egbeda','code'=>'EG','color'=>'#e9a21b','status'=>'active','slug'=>'egbeda','programmes'=>'ngg','createdAt'=>now_iso()]);`
      + `db_insert('centres', ['centreId'=>'CEN-CA-2','name'=>'Ayobo','code'=>'AY','color'=>'#3b5bdb','status'=>'active','slug'=>'ayobo','programmes'=>'ngg','createdAt'=>now_iso()]);`
      + `setting_set('fees', ['enabled'=>true,'membershipFee'=>10000,'membershipEveryMonths'=>12,'monthlyDues'=>4000,'trainingFee'=>0,'balanceCap'=>0,'remindEnabled'=>false], 't');`
      // A code only works when staff made it (domain/join-codes.php); the form below types this one.
      + `db_insert('promo_codes', ['code'=>'NEXTGEN26','percent'=>10,'scope'=>'all','status'=>'active','createdAt'=>now_iso(),'updatedAt'=>now_iso()]);`
      + `db_insert('members', ['memberId'=>'NGG-CA-ADMIN','fullName'=>'Test Admin','email'=>'admin.ca@example.com','type'=>'NGG','status'=>'active','role'=>'super_admin','centre'=>'Egbeda','createdAt'=>now_iso(),'updatedAt'=>now_iso()]);`);
    server = spawn('php', ['-S', '127.0.0.1:' + PORT, '-t', ROOT], { cwd: ROOT, detached: true, stdio: 'ignore' });
    await waitForServer(BASE);
    const d = fs.existsSync('/opt/pw-browsers') && fs.readdirSync('/opt/pw-browsers').find(x => /^chromium-\d+$/.test(x));
    browser = await chromium.launch(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : d ? { executablePath: require('./_responsive-probe').chromiumPath(require('fs')) } : {});
    const errs = [];
    const open = async (w, h, at) => {
      const ctx = await browser.newContext({ viewport: { width: w, height: h || 900 } });
      const p = await ctx.newPage();
      p.on('pageerror', e => errs.push(String(e).slice(0, 300)));
      await p.goto(BASE + (at || '/join?program=anchor'), { waitUntil: 'domcontentloaded' });
      await waitForBoot(p);
      await p.waitForSelector(at === '/policies' ? '.pol-page' : '.apf', { timeout: 30000 });
      return p;
    };
    // A photo drawn in the page (tests/_photo.js): a portrait that passes the quality gate, and copies that must not.
    const { testPhoto } = require('./_photo');
    const blurField = async (p, sel) => { await p.focus(sel); await p.keyboard.press('Tab'); };
    const pickCombo = async (p, id, text) => { await p.fill('#apf-in-' + id, text); await p.keyboard.press('Enter'); };
    const cont = p => p.click('.apf-inlinebar .apf-btn--ink, .apf-bar .apf-btn--ink');

    console.log('weak signal: the centres request drops twice, then gets through');
    {
      const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
      const p = await ctx.newPage(); let drops = 0;
      await p.route('**/api/public/programme.php*', r => { if (drops < 2) { drops++; return r.abort('connectionreset'); } return r.continue(); });
      await p.goto(BASE + '/join?program=anchor', { waitUntil: 'domcontentloaded' }); await waitForBoot(p);
      const ok = await p.waitForSelector('#apf-fld-centre [role=radio]', { timeout: 30000 }).then(() => true, () => false);
      chk('the form retries by itself: two dropped requests, and the centres still appear with no error shown', ok && drops === 2 && !(await p.$('.apf-loaderr')));
      // The next visit on a dead line still has the centres: the last list this phone saw.
      await p.route('**/api/public/programme.php*', r => r.abort('connectionreset'));
      await p.reload({ waitUntil: 'domcontentloaded' }); await waitForBoot(p);
      const cached = await p.waitForSelector('#apf-fld-centre [role=radio]', { timeout: 40000 }).then(() => true, () => false);
      chk('with no connection at all, the centres this phone last saw are shown, not an error', cached && !(await p.$('.apf-loaderr')));
      await ctx.close();
    }

    console.log('desktop (1320): the form, step by step');
    fs.mkdirSync(SHOTS, { recursive: true });
    const P = await open(1320, 1000);
    await P.waitForSelector('#apf-fld-centre [role=radio]', { timeout: 30000 });
    chk('the step list and the ID card preview sit either side of the form', (await P.$$('.apf-steprow')).length === 8 && !!(await P.$('.apf-idprev')) && !(await P.$('.apf-bar')));
    const meter = async p => Number(((await p.innerText('.apf-meter-t b, .apf-topsteps-t span')).match(/(\d+)% answered/) || [])[1]);
    // Nationality is a smart default (Nigerian, pre-chosen), so the meter opens a little above zero: a true head start.
    const m0 = await meter(P);
    chk('the progress meter opens low, crediting only the pre-chosen default', m0 >= 0 && m0 < 10);
    await cont(P);
    chk('…and a Continue press that answered nothing does not move it (answered, never visited)', (await meter(P)) === m0);
    chk('Continue with nothing chosen lists what is missing, at the top', /3 things need fixing/.test(await P.innerText('.apf-errsum')));
    await P.click('#apf-fld-filledBy [role=radio]:has-text("parent or guardian")');
    // NGG Online is offered, so how they take part is asked before the centre (docs/ONLINE-MEMBERS-PLAN.md).
    await P.click('#apf-fld-join [role=radio]:has-text("At a centre")');
    await P.click('#apf-fld-centre [role=radio]:has-text("Egbeda")');
    const m1 = await meter(P);
    chk('three answers move the meter, and only a little: it counts every required field in the form', m1 > m0 && m1 < 20);
    await cont(P);
    await P.waitForSelector('#apf-in-firstName');
    await P.fill('#apf-in-firstName', 'tolu'); await P.fill('#apf-in-surname', 'TOLU'); await blurField(P, '#apf-in-surname'); await blurField(P, '#apf-in-firstName');
    chk('a surname typed as the first name is caught', /First name and surname are the same/.test(await P.innerText('#apf-fld-firstName')));
    await P.fill('#apf-in-surname', 'adebayo'); await blurField(P, '#apf-in-surname');
    chk('names are title-cased, and the ID card preview prints SURNAME, First', (await P.inputValue('#apf-in-firstName')) === 'Tolu' && (await P.inputValue('#apf-in-surname')) === 'Adebayo'
      && /ADEBAYO, Tolu/.test(await P.innerText('.apf-idprev')) && /ID card: ADEBAYO, Tolu/.test(await P.innerText('#apf-fld-surname')));
    await P.fill('#apf-in-dob', yearsAgo(20)); await blurField(P, '#apf-in-dob');
    chk('18 and over is sent to NGV, by name, not just refused', /Tolu is 20: register for NGV instead/.test(await P.innerText('.apf-ngv')) && /At 18 and over, register for NGV/.test(await P.innerText('#apf-fld-dob')));
    const ngvHref = new URL(await P.getAttribute('.apf-ngv-btn', 'href'));
    chk('…to NGV\'s application form on Afrovanguard, not its landing page', ngvHref.origin + ngvHref.pathname === 'https://afrovanguard.org.ng/academy/ngv/register.php');
    chk('…carrying what they typed here, so the form opens filled in',
      ngvHref.searchParams.get('from') === 'ngg' && ngvHref.searchParams.get('name') === 'Tolu Adebayo' && ngvHref.searchParams.get('dob') === yearsAgo(20));
    await P.fill('#apf-in-dob', yearsAgo(6)); await blurField(P, '#apf-in-dob');
    chk('under 10 says the age the date makes them', /This date makes them [56]\./.test(await P.innerText('#apf-fld-dob')));
    await P.fill('#apf-in-dob', yearsAgo(13)); await blurField(P, '#apf-in-dob');
    chk('a good date of birth shows the age today', /Age 1[23] today/.test(await P.innerText('#apf-fld-dob')) && !(await P.$('.apf-ngv')));
    await P.click('#apf-fld-sex [role=radio]:has-text("Female")');
    await P.screenshot({ path: path.join(SHOTS, 'desktop-applicant.png'), fullPage: true });
    await P.fill('#apf-in-email', ' Tolu.Family@GMAIL '); await blurField(P, '#apf-in-email');
    chk('an email with no dot-domain is refused and the likely fix offered', /Enter a full email address/.test(await P.innerText('#apf-fld-email')) && /Did you mean tolu\.family@gmail\.com\?/.test(await P.innerText('#apf-fld-email')));
    await P.click('#apf-fld-email .apf-help button');
    chk('…“Use it” takes the fix', (await P.inputValue('#apf-in-email')) === 'tolu.family@gmail.com');
    await P.fill('#apf-in-mobile', '+234 803 123 4567'); await blurField(P, '#apf-in-mobile');
    chk('phones are normalised to 0XXXXXXXXXX', (await P.inputValue('#apf-in-mobile')) === '08031234567');
    await cont(P);

    await P.waitForSelector('#apf-in-school');
    await P.fill('#apf-in-school', 'salvation army ayobo');
    chk('the school list searches every school in Lagos and Ogun (GRID3 open data), each with its LGA',
      await P.waitForFunction(() => /Salvation Army[^]*Alimosho, Lagos/.test((document.querySelector('.apf-lb') || {}).innerText || ''), null, { timeout: 15000 }).then(() => true, () => false));
    await pickCombo(P, 'school', 'Egbeda Sen');
    await pickCombo(P, 'class', 'jss 2');
    chk('the school and class pickers search and pick with the keyboard', (await P.inputValue('#apf-in-school')) === 'Egbeda Senior High School' && (await P.inputValue('#apf-in-class')) === 'JSS 2');
    await P.fill('#apf-in-classArm', 'b'); await blurField(P, '#apf-in-classArm');
    chk('a class arm typed in lower case is mended (b → B)', (await P.inputValue('#apf-in-classArm')) === 'B');
    await cont(P);

    await P.waitForSelector('#apf-in-address');
    await P.fill('#apf-in-address', '12 OLA STREET, EGBEDA, NEAR THE BUS STOP'); await blurField(P, '#apf-in-address');
    chk('an address typed in capitals is tidied as they leave the box (CMS-style acronyms kept)', (await P.inputValue('#apf-in-address')) === '12 Ola Street, Egbeda, Near the Bus Stop');
    await pickCombo(P, 'resState', 'Lagos'); await pickCombo(P, 'resLga', 'Alim');
    chk('the LGA list is the state’s own', (await P.inputValue('#apf-in-resLga')) === 'Alimosho');
    await pickCombo(P, 'resState', 'Ogun');
    chk('changing the state clears the LGA', (await P.inputValue('#apf-in-resLga')) === '');
    await pickCombo(P, 'resState', 'Lagos'); await pickCombo(P, 'resLga', 'Alimosho');
    await pickCombo(P, 'originState', 'Ogun');
    chk('nationality starts as Nigerian', (await P.inputValue('#apf-in-nationality')) === 'Nigerian');
    await cont(P);

    await P.waitForSelector('#apf-in-parent1Name');
    await P.click('#apf-fld-parent1Rel [role=radio]:has-text("Mother")');
    await P.fill('#apf-in-parent1Name', 'mrs adunni adebayo'); await blurField(P, '#apf-in-parent1Name');
    await P.fill('#apf-in-parent1Phone', '8031234567'); await blurField(P, '#apf-in-parent1Phone');
    chk('a ten-digit number missing its 0 is mended', (await P.inputValue('#apf-in-parent1Phone')) === '08031234567');
    await cont(P);
    chk('the parent’s email is required: the Membership Agreement goes there to sign (owner, 29 Dec 2026)',
      !!(await P.$('#apf-fld-parent1Email .apf-err')) && !!(await P.$('#apf-in-parent1Name')));
    await P.fill('#apf-in-parent1Email', 'adunni.parent@example.com'); await blurField(P, '#apf-in-parent1Email');
    await cont(P);
    chk('the second parent is asked for unless the family says there is none', /Second parent or guardian/.test(await P.innerText('.apf-card')) && !!(await P.$('#apf-fld-parent2Name .apf-err')));
    await P.click('#apf-fld-parent2None [role=switch]');
    chk('…“no second parent” hides those fields', !(await P.$('#apf-in-parent2Name')));
    await cont(P);

    await P.waitForSelector('.apf-courses');
    chk('courses open with three suggestions, the full list behind "See all"', (await P.$$('.apf-course')).length === 3 && /See all \d+ courses/.test(await P.innerText('#apf-fld-course')));
    await P.click('#apf-fld-hobbies .apf-chip:has-text("Coding")');
    const sug = await P.$$eval('.apf-course b', b => b.map(x => x.textContent));
    chk('…and picking a hobby changes them to fit (Coding → coding courses)', /Coding|Software|Robotics|Artificial/.test(sug.join(' ')) && /Suggested from what they enjoy/.test(await P.innerText('#apf-fld-course')));
    await P.click('#apf-fld-hobbies .apf-chip:has-text("Coding")');
    await P.click('#apf-fld-course button:has-text("See all")');
    chk('…"See all" shows every course, with a search', (await P.$$('.apf-course')).length > 10 && !!(await P.$('.apf-courses input[aria-label="Search courses"]')));
    await P.click('.apf-course:has-text("Robotics")');
    await P.fill('#apf-in-vision', 'Yes');
    await blurField(P, '#apf-in-vision');
    chk('"Yes" is not a vision', /Write at least 40 characters/.test(await P.innerText('#apf-fld-vision')) && /more characters/.test(await P.innerText('#apf-fld-vision .apf-meter')));
    await P.fill('#apf-in-vision', '');
    await P.click('.apf-starters button:has-text("I want to become")');
    await P.waitForFunction(() => document.activeElement && document.activeElement.id === 'apf-in-vision', null, { timeout: 3000 });
    await P.type('#apf-in-vision', 'an engineer who builds robots that clean our streets.');
    chk('a starter puts the words in, and the meter turns to “Great”', /^I want to become an engineer/.test(await P.inputValue('#apf-in-vision')) && /Great · \d+ characters/.test(await P.innerText('#apf-fld-vision .apf-meter')));
    await P.click('#apf-fld-hobbies .apf-chip:has-text("Chess")');
    await P.fill('.apf-addown input', 'baking'); await P.keyboard.press('Enter');
    chk('an own hobby becomes a title-cased chip', !!(await P.$('#apf-fld-hobbies .apf-chip.is-on:has-text("Baking")')));
    for (const a of ['Education', 'Health', 'Sport']) await P.click('#apf-fld-influenceAreas .apf-chip:has-text("' + a + '")');
    chk('areas of influence stop at three', await P.$eval('#apf-fld-influenceAreas .apf-chip:has-text("Media")', b => b.disabled));
    await cont(P);

    await P.waitForSelector('#apf-fld-agree');
    chk('the fees are said before anybody applies, from the server’s own terms', /₦10,000 membership fee/.test(await P.innerText('.apf-info')) && /Nothing to pay today/.test(await P.innerText('.apf-info')));
    const badge = () => P.evaluate(() => (document.querySelector('.apf-photo-badge') || {}).innerText || '');
    const tryPhoto = async (opts, re) => {
      await P.setInputFiles('.apf-photo input[type=file]:not([capture])', await testPhoto(P, opts));
      // Wait for THIS photo's verdict, not the last one's: the reason or the pass names it.
      await P.waitForFunction(r => new RegExp(r, 'i').test((document.querySelector('.apf-photo') || {}).innerText || ''), re, { timeout: 15000 }).catch(() => {});
      return P.innerText('.apf-photo');
    };
    chk('a photo too dark to see the face is refused, with the reason', /too dark/i.test(await tryPhoto({ dark: 0.85 }, 'too dark')));
    chk('a blurred photo is refused (it used to be only a warning), with what to do', /blurry/i.test(await tryPhoto({ blur: 4 }, 'blurry')) && /Needs another try/.test(await badge()));
    chk('a photo too small to print is refused, not enlarged', /too small/i.test(await tryPhoto({ w: 420, h: 560 }, 'too small')));
    await tryPhoto({}, 'Meets the rules');
    chk('a usable photo is cropped to the card and shown in the preview', !!(await P.$('.apf-idprev-ph img')));
    await P.click('.apf-agree-row:has-text("Photos, videos and website") .apf-agree-read');
    await P.waitForSelector('.apf-pol');
    chk('the policy opens in place, as a drawer, at its own section', /Photos and videos/.test(await P.innerText('.apf-pol-h')) && /This consent is a condition of membership/.test(await P.innerText('.apf-pol-body')));
    await P.click('.apf-pol-f .apf-btn--ink');
    chk('…“I agree” there ticks that agreement', (await P.getAttribute('.apf-agree-row:has-text("Photos, videos and website") [role=checkbox]', 'aria-checked')) === 'true' && !(await P.$('.apf-pol')));
    await P.click('button:has-text("Agree to all")');
    await P.screenshot({ path: path.join(SHOTS, 'desktop-finish.png'), fullPage: true });
    chk('Agree to all ticks the rest', /All agreed/.test(await P.innerText('.apf-agree-h')));
    chk('the promo code waits behind "someone gave me a code"', !(await P.$('#apf-in-promoCode')) && !!(await P.$('#apf-fld-promoOpen [role=switch]')));
    await P.click('#apf-fld-promoOpen [role=switch]');
    await P.fill('#apf-in-promoCode', '0704 653 6485 NEXTGENREG'); await blurField(P, '#apf-in-promoCode');
    chk('a phone number in the promo code is refused', /4 to 20 letters or numbers/.test(await P.innerText('#apf-fld-promoCode')));
    await P.fill('#apf-in-promoCode', 'nextgen26'); await blurField(P, '#apf-in-promoCode');
    await pickCombo(P, 'heardFrom', 'WhatsApp');
    await cont(P);

    await P.waitForSelector('.apf-review');
    await P.screenshot({ path: path.join(SHOTS, 'desktop-review.png'), fullPage: true });
    const rev = await P.innerText('.apf-review');
    chk('the review shows every section with an Edit', (await P.$$('.apf-rev')).length === 7 && /Tolu Adebayo/.test(rev) && /JSS 2/.test(rev) && /Alimosho, Lagos/.test(rev) && /All agreed \(v2026\.10\)/.test(rev) && /NEXTGEN26/.test(rev));
    await cont(P);
    await P.waitForSelector('.apf-done', { timeout: 30000 });
    chk('sent: a reference, the copy’s address and three next steps', /Application sent for Tolu/.test(await P.innerText('.apf-done')) && /NGG-/.test(await P.innerText('.apf-done')) && (await P.$$('.apf-next li')).length === 3);
    const row = JSON.parse(php(`echo json_encode(db_row("SELECT * FROM applications WHERE email = 'tolu.family@gmail.com'"));`));
    const det = JSON.parse(row.details || '{}');
    chk('the application keeps every answer, normalised', row.program === 'anchor' && row.track === 'Robotics' && row.phone && det.school === 'Egbeda Senior High School' && det.class === 'JSS 2'
      && det.parent1Name === 'Mrs Adunni Adebayo' && det.parent1Phone === '08031234567' && det.hobbies.includes('Baking') && det.promoCode === 'NEXTGEN26' && det.filledBy === 'parent' && row.photoUrl);
    chk('the agreements are in the ledger, version 2026.10', php(`echo db_row("SELECT COUNT(*) c FROM consents WHERE studentId = ? AND policyVersion = '2026.10' AND status = 'granted'", ['APP:' . '${row.ref}'])['c'];`) === '6');
    chk('the saved draft is cleared on send', await P.evaluate(() => localStorage.getItem('ngg-apply') === null));

    /* The waiting room (/applied, owner 29 Dec 2026): the family opens their application with the reference and email,
       sees where it is, practises in Labs lite, plays the puzzle — and sees it move when staff accept. */
    console.log('the waiting room: /applied');
    {
      const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
      const W = await ctx.newPage(); W.on('pageerror', e => errs.push(String(e).slice(0, 300)));
      await W.goto(BASE + '/applied?ref=' + encodeURIComponent(row.ref), { waitUntil: 'domcontentloaded' }); await waitForBoot(W);
      await W.waitForSelector('.apr-open', { timeout: 60000 });
      const refIn = W.locator('.apr-form input').first();
      chk('waiting room: the reference from the email link is filled in', (await refIn.inputValue()) === row.ref);
      await W.locator('.apr-form input[type=email]').fill('wrong.person@example.com'); await W.click('.apr-form .ui-btn.is-primary');
      chk('waiting room: the wrong email opens nothing, and says so', await W.waitForFunction(() => /couldn’t find an application/.test(document.querySelector('.apr-form').innerText), null, { timeout: 15000 }).then(() => true, () => false));
      await W.locator('.apr-form input[type=email]').fill('tolu.family@gmail.com'); await W.click('.apr-form .ui-btn.is-primary');
      await W.waitForSelector('.apr-hero', { timeout: 15000 });
      const hero = await W.innerText('.apr-hero');
      chk('waiting room: their own name, the steps, and the current one is “Being reviewed”', /Tolu/.test(hero) && (await W.$$('.apr-step')).length === 6
        && /Being reviewed/.test(await W.textContent('.apr-step.is-now')) && /Application received/.test(await W.textContent('.apr-step.is-done')));
      chk('waiting room: no site navigation, just the application', !(await W.$('nav.topnav, .site-nav, footer.site-footer, .ssc-app')));
      await W.screenshot({ path: path.join(SHOTS, 'applied-status.png'), fullPage: true });
      const startBtn = W.locator('.apr-tile.is-main .ui-btn.is-primary');
      const box = await startBtn.boundingBox();
      chk('waiting room: practice is the first thing to do — its button is on the first screen of a phone, no tabs, no scrolling',
        !!box && box.y + box.height <= 844 && !(await W.$('[role=tablist]')) && /Start five questions/.test(await startBtn.innerText()));
      chk('waiting room: the status is one slim bar with the step named; every step is one tap away',
        (await W.$$('.apr-seg')).length === 6 && /Being reviewed · Step 2 of 6/.test(await W.innerText('.apr-prog-lbl')) && !!(await W.$('details.apr-all')));
      await startBtn.click();
      await W.waitForSelector('.apr-q', { timeout: 20000 });
      chk('Labs lite: a round of questions from the Lab, question 1 of 5', /Question 1 of 5/.test(await W.innerText('.apr-q')));
      if (await W.$('.mlb-opts .mlb-opt')) await W.click('.mlb-opts .mlb-opt >> nth=0'); else await W.fill('.apr-q .mlb-in', '1');
      await W.click('.apr-acts button:has-text("Check")');
      chk('Labs lite: the answer is marked on the server, right or wrong, with what to do next',
        await W.waitForSelector('.apr-fb', { timeout: 15000 }).then(() => true, () => false) && /Next question/.test(await W.innerText('.apr-acts')));
      await W.screenshot({ path: path.join(SHOTS, 'applied-labs.png'), fullPage: true });
      await W.click('.apr-back');
      await W.waitForSelector('.apr-tile.is-row', { timeout: 15000 });
      await W.click('.apr-tile.is-row:has-text("Number Cages")');
      await W.waitForSelector('.cdk-grid', { timeout: 20000 });
      chk('puzzle: a 4 × 4 Number Cages grid with a number pad', (await W.$$('.cdk-cell')).length === 16 && (await W.$$('.cdk-key')).length === 5);
      await W.click('.cdk-cell >> nth=0'); await W.keyboard.press('3');
      chk('puzzle: tap a square and type a number', (await W.innerText('.cdk-cell >> nth=0')).includes('3'));
      await W.click('.cdk-acts button:has-text("Hint")');
      chk('puzzle: a hint fills a square with its answer', /Filled in/.test(await W.innerText('.cdk')));
      await W.screenshot({ path: path.join(SHOTS, 'applied-game.png'), fullPage: true });
      await ctx.close();
    }

    await P.click('button:has-text("Apply for another child")');
    await P.waitForSelector('#apf-in-firstName');
    chk('Apply for another child keeps the family and starts at the applicant', (await P.inputValue('#apf-in-firstName')) === '' && (await P.inputValue('#apf-in-email')) === 'tolu.family@gmail.com'
      && /Step 2|You’re here/.test(await P.innerText('.apf-steprow.is-cur')));
    await P.context().close();

    console.log('the same child again');
    const S = await open(1100, 900);
    await S.evaluate(() => localStorage.removeItem('ngg-apply'));
    await S.click('#apf-fld-filledBy [role=radio] >> nth=0'); await S.click('#apf-fld-join [role=radio] >> nth=0'); await S.click('#apf-fld-centre [role=radio] >> nth=0'); await cont(S);
    await S.waitForSelector('#apf-in-email');
    await S.fill('#apf-in-email', 'tolu.family@gmail.com'); await S.fill('#apf-in-dob', row.dob); await blurField(S, '#apf-in-dob');
    chk('while filling in, a child who applied before is noticed: sending will update, not duplicate',
      await S.waitForFunction(() => /applied before\. Sending this will update/.test((document.querySelector('.apf-note') || {}).innerText || ''), null, { timeout: 8000 }).then(() => true, () => false));
    await S.fill('#apf-in-dob', '2012-02-02'); await blurField(S, '#apf-in-dob');
    chk('…and a different date of birth on the same email (a sibling) is not', await S.waitForFunction(() => !document.querySelector('.apf-note'), null, { timeout: 8000 }).then(() => true, () => false));
    chk('…the check says yes or no and nothing else', JSON.stringify(Object.keys(await S.evaluate(d => NGGApi.public.applyCheck('tolu.family@gmail.com', d), row.dob)).filter(k => k !== 'ok').sort()) === JSON.stringify(['open', 'seen']));
    await S.evaluate(v => localStorage.setItem('ngg-apply', JSON.stringify({ step: 7, v })), Object.assign({ filledBy: 'parent', join: 'centre', centre: 'Egbeda', firstName: 'Tolu', middleName: '', surname: 'Adebayo', dob: det && row.dob, sex: 'Female',
      email: 'tolu.family@gmail.com', mobile: '08031234567', school: 'Egbeda Senior High School', class: 'JSS 3', classArm: '', address: '12 Ola Street, Egbeda', resState: 'Lagos', resLga: 'Alimosho',
      originState: 'Ogun', originLga: '', nationality: 'Nigerian', parent1Rel: 'Mother', parent1Name: 'Adunni Adebayo', parent1Phone: '08031234567', parent1Email: 'adunni.parent@example.com', parent2None: true, course: 'Robotics',
      vision: 'I want to become an engineer who builds robots that clean our streets.', hobbies: ['Chess'], influenceAreas: ['Education'], photoUrl: row.photoUrl, heardFrom: 'WhatsApp',
      cParticipation: true, cMedical: true, cData: true, cComms: true, cMedia: true }));
    await S.reload({ waitUntil: 'domcontentloaded' }); await waitForBoot(S);
    await S.waitForSelector('.apf-review', { timeout: 30000 });
    chk('a reload resumes at the same step with the same answers', /JSS 3/.test(await S.innerText('.apf-review')) && /Saved on this device/.test(await S.innerText('.apf-head')));
    await cont(S);
    /* Changing an application someone already sent needs the code emailed to
       that inbox (an email and a date of birth are not a secret). The test
       holds the inbox: it sets a known code, as the email would carry one. */
    await S.waitForSelector('#apf-editcode', { timeout: 30000 });
    chk('sending the same child again asks for the code emailed to that address, and changes nothing yet',
      /emailed a 6-digit code/.test(await S.innerText('.apf-card')) && JSON.parse(php(`echo db_row("SELECT details FROM applications WHERE email = 'tolu.family@gmail.com'")['details'];`)).class === 'JSS 2');
    php(`$a = db_row("SELECT id, details FROM applications WHERE email = 'tolu.family@gmail.com'"); $d = json_decode($a['details'], true);`
      + ` $d['_edit'] = ['hash' => hash('sha256', $a['id'] . '|111222'), 'exp' => gmdate('Y-m-d\\TH:i:s\\Z', time() + 900), 'tries' => 0];`
      + ` db_update('applications', ['details' => json_encode($d)], ['id' => $a['id']]); echo 1;`);
    await S.fill('#apf-editcode', '000000'); await cont(S);
    chk('…a wrong code is refused, by name', await S.waitForFunction(() => /That code is not right/.test((document.querySelector('.apf-card') || {}).innerText || ''), null, { timeout: 15000 }).then(() => true, () => false));
    await S.fill('#apf-editcode', '111222'); await cont(S);
    await S.waitForSelector('.apf-done', { timeout: 30000 }).catch(async e => { console.error('    page said: ' + (await S.innerText('.apf-card').catch(() => '')).slice(0, 300)); throw e; });
    chk('the same child sent again updates the application, and says so', /Application updated/.test(await S.innerText('.apf-done')) && /updated it with these answers/.test(await S.innerText('.apf-done'))
      && php(`echo db_row("SELECT COUNT(*) c FROM applications WHERE email = 'tolu.family@gmail.com'")['c'];`) === '1'
      && JSON.parse(php(`echo db_row("SELECT details FROM applications WHERE email = 'tolu.family@gmail.com'")['details'];`)).class === 'JSS 3');
    chk('…and the code they joined with is kept, though the corrected answers did not repeat it',
      (JSON.parse(php(`echo db_row("SELECT details FROM applications WHERE email = 'tolu.family@gmail.com'")['details'];`)).promo || {}).code === 'NEXTGEN26');
    await S.context().close();

    /* The server does not answer (the December outage): the application must be kept on the device and the family
       told it is saved, never "we couldn't send"; and it must arrive by itself once the server is back. */
    console.log('the server does not answer');
    const U = await open(1100, 900);
    await U.evaluate(v => localStorage.setItem('ngg-apply', JSON.stringify({ step: 7, v })), Object.assign({ filledBy: 'parent', join: 'centre', centre: 'Egbeda', firstName: 'Kemi', middleName: '', surname: 'Bello',
      sex: 'Female', dob: '2013-05-05', email: 'kemi.bello@gmail.com', mobile: '08031230000', school: 'Egbeda Senior High School', class: 'JSS 1', classArm: '', address: '3 Ola Street, Egbeda', resState: 'Lagos', resLga: 'Alimosho',
      originState: 'Ogun', originLga: '', nationality: 'Nigerian', parent1Rel: 'Mother', parent1Name: 'Bisi Bello', parent1Phone: '08031230000', parent1Email: 'bisi.bello@gmail.com', parent2None: true, course: 'Robotics',
      vision: 'I want to become a doctor who opens a clinic for the children on our street.', hobbies: ['Chess'], influenceAreas: ['Education'], photoUrl: row.photoUrl, heardFrom: 'WhatsApp',
      cParticipation: true, cMedical: true, cData: true, cComms: true, cMedia: true }));
    await U.route('**/api/public/apply.php', r => r.abort('connectionrefused'));
    await U.reload({ waitUntil: 'domcontentloaded' }); await waitForBoot(U);
    await U.waitForSelector('.apf-review', { timeout: 30000 });
    await cont(U);
    await U.waitForSelector('.apf-done', { timeout: 30000 }).catch(async e => { console.error('    page said: ' + (await U.innerText('.apf-card').catch(() => '')).slice(0, 300)); throw e; });
    chk('no answer from the server: “Application saved”, kept on this device, never an error',
      /Application saved for Kemi/.test(await U.innerText('.apf-done')) && /saved on this device and sends itself/.test(await U.innerText('.apf-done')) && !(await U.$('.apf-senderr')));
    chk('…it is in the outbox, waiting', (await U.evaluate(() => window.outbox.pending())) === 1);
    await U.unroute('**/api/public/apply.php');
    await U.evaluate(() => window.outbox.flush());
    chk('…and once the server answers it arrives by itself, once',
      await (async () => { for (let i = 0; i < 60; i++) { if ((await U.evaluate(() => window.outbox.pending())) === 0) return true; await U.waitForTimeout(500); } return false; })()
      && php(`echo db_row("SELECT COUNT(*) c FROM applications WHERE email = 'kemi.bello@gmail.com'")['c'];`) === '1');
    await U.context().close();

    console.log('NGG Online: the parent\'s code, then accepted and paid on the spot');
    php(`db_insert('members', ['memberId'=>'NGG-CA-ADM','fullName'=>'Ada Admin','email'=>'ada.admin@example.org','type'=>'NGG','status'=>'active','role'=>'super_admin','createdAt'=>now_iso()]);`
      + `setting_set('fees', ['enabled'=>true,'membershipFee'=>10000,'membershipEveryMonths'=>12,'monthlyDues'=>4000,'trainingFee'=>0,'balanceCap'=>0,'remindEnabled'=>false,'onlineMonthly'=>13000,'onlineMonthlyUsd'=>10,'onlineCourseFee'=>0], 't'); echo 1;`);
    const O = await open(1200, 900);
    const onDraft = { filledBy: 'parent', join: 'online', centre: '', firstName: 'Amara', middleName: '', surname: 'Okafor', dob: yearsAgo(12, '04-04'), sex: 'Female',
      email: 'amara.kid@gmail.com', mobile: '08035550101', school: 'Egbeda Senior High School', class: 'JSS 2', classArm: '', address: '4 Palm Avenue, Ikeja', resState: 'Lagos', resLga: 'Ikeja',
      originState: 'Anambra', originLga: '', nationality: 'Nigerian', parent1Rel: 'Mother', parent1Name: 'Ngozi Okafor', parent1Phone: '08035550100', parent1Email: 'ngozi.okafor@gmail.com', parent2None: true,
      course: 'Robotics', vision: 'I want to become an engineer who builds robots that clean our streets.', hobbies: ['Chess'], influenceAreas: ['Education'], photoUrl: row.photoUrl, heardFrom: 'WhatsApp',
      cParticipation: true, cMedical: true, cData: true, cComms: true, cMedia: true, cOnline: true, cVideo: true };
    await O.evaluate(v => localStorage.setItem('ngg-apply', JSON.stringify({ step: 6, v })), onDraft);
    await O.reload({ waitUntil: 'domcontentloaded' }); await waitForBoot(O);
    await O.waitForSelector('#apf-fld-parentCode', { timeout: 30000 });
    const agreeTxt = await O.innerText('.apf-agree');
    chk('online: the agreements add the NGG Online terms and the live-class agreement', /NGG Online terms/.test(agreeTxt) && /Live classes on video/.test(agreeTxt) && /2026\.12-online/.test(agreeTxt));
    const feesTxt = await O.evaluate(() => [...document.querySelectorAll('.apf-info')].map(e => e.innerText).join(' | '));
    chk('online: the fees say it is checked straight away and can be paid at once, with the refund rule', /as soon as you send it/.test(feesTxt) && /refunded in full within 7 days/.test(feesTxt) && /₦13,000/.test(feesTxt));
    await O.click('#apf-fld-parentCode button:has-text("Email the code")');
    chk('online: “Email the code” sends it to the parent’s address, shown masked', await O.waitForFunction(() => /Sent to .*\*/.test((document.querySelector('#apf-fld-parentCode [role=status]') || {}).innerText || ''), null, { timeout: 10000 }).then(() => true, () => false));
    // The test holds the parent's inbox: it adds a known code, as the email would carry one.
    php(`db_insert('apply_parent_codes', ['email'=>'ngozi.okafor@gmail.com','codeHash'=>oj_code_hash('ngozi.okafor@gmail.com','424242'),'expiresAt'=>gmdate('Y-m-d\\TH:i:s\\Z', time()+900),'createdAt'=>now_iso()]); echo 1;`);
    await O.fill('#apf-in-parentCode', '999999'); await cont(O);
    await O.waitForSelector('.apf-review'); await cont(O);
    chk('online: a wrong code is refused by name and nothing is sent', await O.waitForFunction(() => /code is not right/.test(document.body.innerText), null, { timeout: 30000 }).then(() => true, () => false)
      && php(`echo db_row("SELECT COUNT(*) c FROM applications WHERE email = 'amara.kid@gmail.com'")['c'];`) === '0');
    await O.waitForSelector('#apf-in-parentCode', { timeout: 10000 });
    await O.fill('#apf-in-parentCode', '424242'); await cont(O);
    await O.waitForSelector('.apf-review'); await cont(O);
    await O.waitForSelector('.apf-done', { timeout: 60000 });
    await O.screenshot({ path: path.join(SHOTS, 'online-accepted.png'), fullPage: true });
    const doneTxt = await O.innerText('.apf-done');
    const payHref = await O.getAttribute('.apf-done a.apf-pay', 'href').catch(() => null);
    chk('online: accepted in the same answer, with “Pay … now” to the invoice', /Accepted: Amara is in NGG Online/.test(doneTxt) && payHref && /\/pay\/[0-9a-f]+/.test(payHref) && /₦13,000/.test(doneTxt));
    const oa = JSON.parse(php(`echo json_encode(db_row("SELECT status, convertedMemberId, review FROM applications WHERE email = 'amara.kid@gmail.com'"));`));
    chk('online: the application is accepted and a member made at NGG Online, the check recorded', oa.status === 'accepted' && /"decision":"clear"/.test(oa.review)
      && php(`echo db_row("SELECT centre FROM members WHERE memberId = ?", ['${oa.convertedMemberId}'])['centre'];`) === 'NGG Online');
    chk('online: the online terms are in the ledger at their version, signed with the parent’s code',
      php(`echo db_row("SELECT method FROM consents WHERE studentId LIKE 'APP:%' AND type = 'online_terms' AND policyVersion = '2026.12-online' ORDER BY id DESC LIMIT 1")['method'] ?? '';`).includes('parent code'));
    await O.goto(payHref, { waitUntil: 'domcontentloaded' }); await waitForBoot(O);
    chk('online: “Pay now” opens the invoice page with the amount', await O.waitForFunction(() => /13,000/.test(document.body.innerText), null, { timeout: 30000 }).then(() => true, () => false));
    await O.context().close();

    console.log('/policies');
    const Q = await open(1200, 900, '/policies');
    await Q.waitForSelector('.pol-doc', { timeout: 30000 });
    chk('/policies is a page of its own, with a contents list and every section — the club’s eleven and NGG Online’s seven', (await Q.$$('.pol-toc a')).length === 18 && (await Q.$$('.pol-sec')).length === 18 && /Version 2026\.10/.test(await Q.innerText('.pol-doc-h')));
    await Q.context().close();

    console.log('phone (390)');
    const M = await open(390, 844);
    await M.waitForSelector('#apf-fld-centre [role=radio]', { timeout: 30000 });
    await M.screenshot({ path: path.join(SHOTS, 'phone-start.png') });
    chk('on a phone: the top progress bar and a fixed Back / Continue bar, no step list', !!(await M.$('.apf-topsteps')) && !!(await M.$('.apf-bar')) && !(await M.$('.apf-steprow')));
    await M.click('#apf-fld-filledBy [role=radio] >> nth=0'); await M.click('#apf-fld-join [role=radio] >> nth=0'); await M.click('#apf-fld-centre [role=radio] >> nth=0');
    await cont(M);
    await M.waitForSelector('#apf-in-firstName');
    chk('on a phone the step line carries the same honest measure', /\d+% answered/.test(await M.innerText('.apf-topsteps-t')) && !(await M.$('.apf-meter')));
    await cont(M); // to show errors, then go on with a valid draft for the School step
    await M.evaluate(() => { const s = JSON.parse(localStorage.getItem('ngg-apply')); s.step = 2; localStorage.setItem('ngg-apply', JSON.stringify(s)); });
    await M.reload({ waitUntil: 'domcontentloaded' }); await waitForBoot(M);
    await M.waitForSelector('#apf-in-school', { timeout: 30000 });
    chk('a returning family is welcomed back with their answers kept and how far along they are', /Welcome back\. Your answers were kept on this device and you’re \d+% of the way through/.test(await M.innerText('.apf-note--ok')));
    chk('…and the card preview is not crowding a phone before the photo step', !(await M.$('.apf-idprev')));
    await M.click('#apf-in-school');
    await M.waitForSelector('.apf-sheet', { timeout: 5000 });
    await M.screenshot({ path: path.join(SHOTS, 'phone-picker.png') });
    chk('a picker opens as a full-screen sheet with its search focused', await M.evaluate(() => document.activeElement && document.activeElement.closest('.apf-sheet') !== null));
    await M.keyboard.type('Ayobo Sen');
    await M.click('.apf-sheet .apf-lb-o >> nth=0');
    chk('…and a tap picks', (await M.inputValue('#apf-in-school')) === 'Ayobo Senior High School' && !(await M.$('.apf-sheet')));
    chk('nothing scrolls sideways on a phone', await M.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1));
    await M.evaluate(() => { const s = JSON.parse(localStorage.getItem('ngg-apply')); s.step = 6; localStorage.setItem('ngg-apply', JSON.stringify(s)); });
    await M.reload({ waitUntil: 'domcontentloaded' }); await waitForBoot(M);
    await M.waitForSelector('#apf-fld-photo', { timeout: 30000 });
    chk('on a phone, the photo step shows the card being made, with their name on it', /NGG MEMBER/.test(await M.innerText('.apf-idprev.is-inline').catch(() => '')));
    await M.click('.apf-linkbtn:has-text("start a new application")');
    chk('…and “start a new application” from the welcome note really starts over', !!(await M.waitForSelector('#apf-fld-filledBy', { timeout: 10000 }).catch(() => null)) && !(await M.$('.apf-note--ok')));
    await M.context().close();

    console.log('the waiting room after staff accept');
    {
      const row2 = JSON.parse(php(`echo json_encode(db_row("SELECT id, ref FROM applications WHERE email = 'tolu.family@gmail.com'"));`));
      const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
      const W = await ctx.newPage(); W.on('pageerror', e => errs.push(String(e).slice(0, 300)));
      await W.goto(BASE + '/applied?ref=' + encodeURIComponent(row2.ref), { waitUntil: 'domcontentloaded' }); await waitForBoot(W);
      await W.waitForSelector('.apr-open', { timeout: 60000 });
      await W.locator('.apr-form input[type=email]').fill('tolu.family@gmail.com'); await W.click('.apr-form .ui-btn.is-primary');
      await W.waitForSelector('.apr-hero', { timeout: 15000 });
      const row = row2;
      // Staff accept the application: the waiting room shows the next step, the parent's agreement.
      const cv = JSON.parse(php(`echo json_encode(backend_dispatch('admin.application.convert', ['requesterId' => 'NGG-CA-ADMIN', 'id' => (int)${row.id}, 'centre' => 'Egbeda']));`));
      const invItems = cv.memberId ? JSON.parse(php(`echo db_row("SELECT items FROM membership_invoices WHERE memberId = ? ORDER BY id DESC LIMIT 1", ['${cv.memberId}'])['items'] ?? '[]';`) || '[]') : [];
      if (!invItems.some(i => i.kind === 'waiver')) console.error('    invoice lines: ' + JSON.stringify(invItems).slice(0, 500));
      chk('accepting the application makes the member, with a joining invoice 10% off for NEXTGEN26 and the agreement sent to the parent',
        !!cv.ok && !!cv.memberId && cv.invoice && cv.invoice.total > 0 && invItems.some(i => i.kind === 'waiver' && /NEXTGEN26/.test(i.label)) && cv.mou && /\/mou\//.test(cv.mou.link || ''));
      await W.reload({ waitUntil: 'domcontentloaded' }); await waitForBoot(W);
      await W.waitForSelector('.apr-hero', { timeout: 30000 });
      chk('waiting room: after acceptance it says “Offered a place” is done and the parent’s agreement is next',
        /Offered a place/.test(await W.textContent('.apr-line')) && /Membership Agreement/.test(await W.textContent('.apr-step.is-now'))
        && /Your turn: a parent signs the Membership Agreement/.test(await W.innerText('.apr-main')));
      await W.screenshot({ path: path.join(SHOTS, 'applied-accepted.png'), fullPage: true });
      await ctx.close();
    }
    chk('no page errors', errs.length === 0);
    if (errs.length) console.error(errs.join('\n'));
  } catch (e) {
    failed++; console.error('  ✗ harness error: ' + (e && e.stack || e));
  } finally {
    try { browser && await browser.close(); } catch (_) {}
    cleanup();
    console.log(`\n${failed ? '❌ FAIL' : '✅ PASS'}: ${passed} passed, ${failed} failed (club application)`);
    process.exit(failed ? 1 : 0);
  }
})();
