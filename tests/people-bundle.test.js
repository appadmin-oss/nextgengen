#!/usr/bin/env node
/* The people bundle, signed in, against the PRODUCTION build (build.js PEOPLE; app.jsx NggChunkGate).
 *
 * The promise: a child opening their portal downloads the people bundle and never the staff's app-more (the Control
 * Room, page-admin, the studios) — and their portal is whole, the registration progress card included. Staff get
 * both, in order, and their screens draw. tests/bundle-split.test.js covers an anonymous visitor on every route;
 * this covers what only a signed-in session can show: the role decides the bundles.
 *
 * Serves dist/ through a router that does what dist/.htaccess does (real files, /api to PHP, everything else to
 * spa.php), with a throwaway dist/api/config.php — refused if one is already there.
 *
 *   node build.js && node tests/people-bundle.test.js
 */
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawn, execSync } = require('child_process');
const { waitForServer } = require('./_serve');

const ROOT = path.resolve(__dirname, '..');
const DIST = path.join(ROOT, 'dist');
const PORT = process.env.PB_PORT || String(8400 + Math.floor(Math.random() * 400));
const BASE = 'http://127.0.0.1:' + PORT;
const CFG = path.join(DIST, 'api', 'config.php');
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'ngg-people-'));
let passed = 0, failed = 0, server, browser;
const chk = (m, c, extra) => { if (c) { passed++; console.log('  ✓ ' + m); } else { failed++; console.log('  ✗ FAIL: ' + m + (extra ? '\n      ' + extra : '')); } };

let seq = 0;
function php(snippet) {
  const f = path.join(TMP, `s${++seq}.php`);
  fs.writeFileSync(f, `<?php $GLOBALS['CONFIG']=require ${JSON.stringify(CFG)}; require ${JSON.stringify(DIST + '/api/_lib/bootstrap.php')}; db_conn();\n` + snippet);
  return execSync('php ' + JSON.stringify(f), { cwd: DIST, stdio: ['ignore', 'pipe', 'pipe'] }).toString().trim();
}
function cleanup() {
  try { if (server) process.kill(-server.pid); } catch (_) {}
  try { fs.unlinkSync(CFG); } catch (_) {}
  try { fs.rmSync(TMP, { recursive: true, force: true }); } catch (_) {}
}

(async () => {
  if (!fs.existsSync(path.join(DIST, 'app-people.min.js'))) { console.error('✗ dist/ has no people bundle — run `node build.js` first'); process.exit(1); }
  if (fs.existsSync(CFG)) { console.error('dist/api/config.php exists — move it aside to run this suite.'); process.exit(1); }
  let chromium; try { ({ chromium } = require('playwright-core')); } catch (_) { console.log('⏭  people bundle: skipped (playwright-core not installed)'); process.exit(0); }
  fs.writeFileSync(CFG, `<?php return [
    'db' => ['dsn' => '', 'sqlite_path' => ${JSON.stringify(path.join(TMP, 'ngg.db'))}],
    'mail' => ['from_name' => 'NGG', 'from_email' => 'no-reply@example.org', 'smtp' => ['host' => '']],
    'app_origin' => ${JSON.stringify(BASE)},
    'cookie_secret' => 'people_bundle_e2e_secret_0123456789abcdef',
    'cookie_secure' => false, 'cookie_name' => 'ngg_sess', 'cookie_domain' => '', 'cookie_samesite' => 'Lax',
    'cache_dir' => ${JSON.stringify(path.join(TMP, 'cache'))},
    'rate_limits' => ['default' => ['max' => 100000, 'window' => 60]], 'cache_ttl' => ['default' => 0],
    'session_ttl' => 604800, 'session_idle' => ['admin' => 1800, 'member' => 43200, 'kiosk' => 43200],
    'webcron' => ['enabled' => false], 'ai' => ['enabled' => false], 'debug' => false,
  ];\n`);
  const router = path.join(TMP, 'router.php');
  fs.writeFileSync(router, `<?php $p = parse_url($_SERVER['REQUEST_URI'], PHP_URL_PATH); $f = ${JSON.stringify(DIST)} . $p;
if ($p !== '/' && is_file($f)) { if (substr($p, -4) === '.php') { require $f; return true; } return false; }
if ($p === '/') { readfile(${JSON.stringify(DIST)} . '/index.html'); return true; }
require ${JSON.stringify(DIST + '/api/public/spa.php')};`);
  try {
    php(`$now = now_iso();
      db_insert('centres', ['centreId' => 'C-PB', 'name' => 'Egbeda', 'code' => 'EGB', 'status' => 'active', 'programmes' => 'ngg', 'slug' => 'egbeda', 'createdAt' => $now]);
      foreach ([['NGG-PB-K1', 'Tolu Child', 'member'], ['NGG-PB-ADM', 'Ade Admin', 'super_admin']] as [$id, $n, $r])
        db_insert('members', ['memberId' => $id, 'fullName' => $n, 'email' => strtolower(str_replace(' ', '.', $n)) . '@test.invalid', 'type' => 'NGG', 'status' => 'active', 'role' => $r,
          'centre' => 'Egbeda', 'joinDate' => gmdate('Y-m-d'), 'createdAt' => $now, 'updatedAt' => $now]);
      echo 'ok';`);
    server = spawn('php', ['-S', '127.0.0.1:' + PORT, '-t', DIST, router], { cwd: DIST, detached: true, stdio: 'ignore' });
    await waitForServer(BASE);
    const exe = require('./_responsive-probe').chromiumPath(fs);
    browser = await chromium.launch(exe ? { executablePath: exe } : {});

    const as = async (memberId, admin) => {
      const token = php(`echo session_issue(db_row("SELECT * FROM members WHERE memberId = '${memberId}'"), ${admin ? 'true' : 'false'});`);
      const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
      await ctx.addCookies([{ name: 'ngg_sess', value: token, domain: '127.0.0.1', path: '/', httpOnly: true },
                            { name: 'ngg_csrf', value: 'e2e-csrf-token-0123456789', domain: '127.0.0.1', path: '/' }]);
      const pg = await ctx.newPage();
      pg.errs = []; pg.wire = [];
      pg.on('pageerror', e => pg.errs.push(String(e).slice(0, 200)));
      pg.on('request', r => pg.wire.push(r.url()));
      return pg;
    };
    const got = (pg, re) => pg.wire.some(u => re.test(u));

    console.log('── a child, signed in ──');
    const kid = await as('NGG-PB-K1', false);
    await kid.goto(BASE + '/dashboard', { waitUntil: 'domcontentloaded' });
    const drew = await kid.waitForSelector('.mem-root .ui-page h1', { timeout: 90000 }).then(() => true, () => false);
    await kid.waitForTimeout(1500);
    chk('the member portal draws from the production build', drew, kid.errs[0]);
    chk('…having fetched the people bundle', got(kid, /app-people\./));
    chk('…and NOT the staff bundle (the Control Room, page-admin, the studios)', !got(kid, /app-more\./), kid.wire.filter(u => /app-more/.test(u)).join(', '));
    chk('…with the portal whole: the registration progress card’s component is there', await kid.evaluate(() => typeof RclProgress === 'function'));
    chk('…and nothing threw', kid.errs.length === 0, kid.errs.join('\n      '));
    /* The four screens that draw a Labs name (the hand-in, the study helper, the assignment desk, the lesson block
       editor) fetch the study bundle when they open, through NggStudyGate. Drawn here as a screen would. */
    chk('the Labs bundle is not on a child\'s portal until a Labs screen opens', !got(kid, /app-study\./) && await kid.evaluate(() => typeof CurStudyHelper === 'undefined'));
    await kid.evaluate(() => {
      const el = document.createElement('div'); el.id = 'pb-gate'; document.body.appendChild(el);
      ReactDOM.createRoot(el).render(React.createElement(NggStudyGate, { render: () => React.createElement('div', { id: 'pb-drawn' }, typeof CurStudyHelper) }));
    });
    const gated = await kid.waitForSelector('#pb-drawn', { timeout: 60000 }).then(() => true, () => false);
    chk('…then a Labs screen fetches it, waits, and draws with the Labs names defined', gated && got(kid, /app-study\./) && (await kid.innerText('#pb-drawn')) === 'function');
    chk('…with nothing thrown', kid.errs.length === 0, kid.errs.join('\n      '));
    await kid.context().close();

    console.log('── staff, signed in ──');
    const adm = await as('NGG-PB-ADM', true);
    await adm.goto(BASE + '/control/home', { waitUntil: 'domcontentloaded' });
    // At a phone's width the Control Room is its phone tree (no .cr-side), so its own Home words are the sign it drew.
    const crDrew = await adm.waitForFunction(() => /What needs you today/.test(document.body.innerText), null, { timeout: 90000 }).then(() => true, () => false);
    if (!crDrew && process.env.PB_SHOT) { await adm.screenshot({ path: process.env.PB_SHOT }); console.log('    (shot: ' + process.env.PB_SHOT + '; text: ' + (await adm.evaluate(() => document.body.innerText.slice(0, 300))).replace(/\s+/g, ' ') + ')'); }
    await adm.waitForTimeout(1000);
    chk('the Control Room draws from the production build', crDrew, adm.errs[0]);
    chk('…having fetched both the people bundle and the staff bundle', got(adm, /app-people\./) && got(adm, /app-more\./));
    chk('…people first, so the staff bundle can use its names', adm.wire.findIndex(u => /app-people\./.test(u)) < adm.wire.findIndex(u => /app-more\./.test(u)));
    chk('…and nothing threw', adm.errs.length === 0, adm.errs.join('\n      '));
    await adm.goto(BASE + '/community', { waitUntil: 'domcontentloaded' });
    await adm.waitForFunction(() => window.__nggMoreLoaded === true, null, { timeout: 60000 }).catch(() => {});
    chk('staff on a people route (Community) have the staff bundle too, for their moderation tools', await adm.evaluate(() => window.__nggMoreLoaded === true && typeof AdminTotpGate === 'function'));
    await adm.context().close();
  } catch (e) {
    failed++; console.log('  ✗ FAIL: harness error: ' + String(e.message || e).split('\n')[0]);
  } finally {
    if (browser) await browser.close().catch(() => {});
    cleanup();
  }
  console.log((failed ? '❌ FAIL: ' : '✅ PASS: ') + passed + ' passed, ' + failed + ' failed (people bundle)');
  process.exit(failed ? 1 : 0);
})();
