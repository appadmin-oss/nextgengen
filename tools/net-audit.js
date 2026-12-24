#!/usr/bin/env node
/* What each kind of visitor's browser downloads (owner, 1 Dec 2026: "Fix all multiple/unnecessary browser
 * downloads"). Serves dist/ as the host does (real files, /api to PHP, the rest to spa.php), signs in as each
 * kind of visitor and records every request a page load makes, then names:
 *   - the same address fetched more than once in one page load (a duplicate download);
 *   - the same API call made more than once in one page load (a duplicate request);
 *   - anything that failed (4xx/5xx), which is a download that bought nothing;
 *   - the bytes and requests per page, by kind (script, stylesheet, font, image, api).
 *
 *   node build.js && node tools/net-audit.js            prints the table
 *   NET_JSON=out.json node tools/net-audit.js           also writes the raw requests
 *   NET_SHOTS=dir node tools/net-audit.js               also screenshots each page (phone width)
 *
 * tests/net-audit.test.js holds the result. A throwaway dist/api/config.php is written and refused if one exists.
 */
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawn, execFileSync } = require('child_process');

const ROOT = path.resolve(__dirname, '..');
const DIST = process.env.NET_DIST ? path.resolve(process.env.NET_DIST) : path.join(ROOT, 'dist');
const CFG = path.join(DIST, 'api', 'config.php');

/* The pages, by who opens them. `as` is null for an anonymous visitor. */
const VISITS = [
  { who: 'visitor', as: null, path: '/', ready: () => document.querySelector('#root > *') },
  { who: 'visitor', as: null, path: '/club', ready: () => document.querySelector('#root > *') },
  { who: 'visitor', as: null, path: '/join?program=anchor', ready: () => document.querySelector('.apf-card') },
  // The child is 11: the member portal's v10 Today board is for 9–13 (mp9-more.jsx v10Today).
  { who: 'child', as: 'NGG-NA-K1', path: '/dashboard', ready: () => document.querySelector('.mem-root .ui-page h1') },
  { who: 'child', as: 'NGG-NA-K1', path: '/dashboard', width: 1280, height: 900, ready: () => document.querySelector('.mem-root .ui-page h1') },
  { who: 'staff', as: 'NGG-NA-ADM', admin: true, path: '/control/home', ready: () => /What needs you today/.test(document.body.innerText) },
  // The staff areas that load without the Control Room (app.jsx NGG_ROUTE_BUNDLES): each draws from its own bundle.
  { who: 'child', as: 'NGG-NA-K1', path: '/studio/design', ready: () => !!document.querySelector('.dsn-room input[type=file]') },
  { who: 'staff', as: 'NGG-NA-ADM', admin: true, path: '/club/id-cards', ready: () => document.querySelector('.ids-app') },
  { who: 'staff', as: 'NGG-NA-ADM', admin: true, path: '/mentor', ready: () => { const r = document.getElementById('root'); return r && r.children.length && !document.querySelector('.ngg-chunk-wait'); } },
  { who: 'staff', as: 'NGG-NA-ADM', admin: true, path: '/instructor', ready: () => { const r = document.getElementById('root'); return r && r.children.length && !document.querySelector('.ngg-chunk-wait'); } },
];

async function audit(opts = {}) {
  if (!fs.existsSync(path.join(DIST, 'index.html'))) throw new Error('dist/ is not built — run node build.js first');
  if (fs.existsSync(CFG)) throw new Error('dist/api/config.php exists — move it aside to run the audit');
  const { chromium } = require('playwright-core');
  const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'ngg-net-'));
  const PORT = String(8800 + Math.floor(Math.random() * 400));
  const BASE = 'http://127.0.0.1:' + PORT;
  let server, browser, seq = 0;
  const php = snippet => {
    const f = path.join(TMP, `s${++seq}.php`);
    fs.writeFileSync(f, `<?php $GLOBALS['CONFIG']=require ${JSON.stringify(CFG)}; require ${JSON.stringify(DIST + '/api/_lib/bootstrap.php')}; db_conn();\n` + snippet);
    return execFileSync('php', [f], { cwd: DIST, stdio: ['ignore', 'pipe', 'pipe'] }).toString().trim();
  };
  fs.writeFileSync(CFG, `<?php return [
    'db' => ['dsn' => '', 'sqlite_path' => ${JSON.stringify(path.join(TMP, 'ngg.db'))}],
    'mail' => ['from_name' => 'NGG', 'from_email' => 'no-reply@example.org', 'smtp' => ['host' => '']],
    'app_origin' => ${JSON.stringify(BASE)},
    'cookie_secret' => 'net_audit_secret_0123456789abcdef0123',
    'cookie_secure' => false, 'cookie_name' => 'ngg_sess', 'cookie_domain' => '', 'cookie_samesite' => 'Lax',
    'cache_dir' => ${JSON.stringify(path.join(TMP, 'cache'))},
    'rate_limits' => ['default' => ['max' => 100000, 'window' => 60]], 'cache_ttl' => ['default' => 0],
    'session_ttl' => 604800, 'session_idle' => ['admin' => 1800, 'member' => 43200, 'kiosk' => 43200],
    'webcron' => ['enabled' => false], 'ai' => ['enabled' => false], 'debug' => false,
  ];\n`);
  const router = path.join(TMP, 'router.php');
  // As the live host: every text response is compressed on the fly, once (Cloudflare in front; dist/ holds no
  // precompressed copies since 25 Nov 2026), so the bytes counted are what a phone receives.
  fs.writeFileSync(router, `<?php $p = parse_url($_SERVER['REQUEST_URI'], PHP_URL_PATH); $f = ${JSON.stringify(DIST)} . $p;
$gz = strpos($_SERVER['HTTP_ACCEPT_ENCODING'] ?? '', 'gzip') !== false;
$types = ['js' => 'application/javascript', 'css' => 'text/css', 'json' => 'application/json', 'svg' => 'image/svg+xml', 'webmanifest' => 'application/manifest+json'];
$ext = strtolower(pathinfo($p, PATHINFO_EXTENSION));
if ($gz) ob_start('ob_gzhandler');
if ($p !== '/' && is_file($f) && substr($p, -4) === '.php') { require $f; return true; }
if ($p !== '/' && is_file($f) && isset($types[$ext])) { header('Content-Type: ' . $types[$ext]); header('Cache-Control: public, max-age=31536000, immutable'); readfile($f); return true; }
if ($p !== '/' && is_file($f)) { if ($gz) ob_end_clean(); return false; }
if ($p === '/') { header('Content-Type: text/html; charset=utf-8'); readfile(${JSON.stringify(DIST)} . '/index.html'); return true; }
require ${JSON.stringify(DIST + '/api/public/spa.php')};`);
  const results = [];
  try {
    php(`$now = now_iso();
      db_insert('centres', ['centreId' => 'C-NA', 'name' => 'Egbeda', 'code' => 'EGB', 'status' => 'active', 'programmes' => 'ngg', 'slug' => 'egbeda', 'createdAt' => $now]);
      foreach ([['NGG-NA-K1', 'Tolu Child', 'member'], ['NGG-NA-ADM', 'Ade Admin', 'super_admin']] as [$id, $n, $r])
        db_insert('members', ['memberId' => $id, 'fullName' => $n, 'email' => strtolower(str_replace(' ', '.', $n)) . '@test.invalid', 'type' => 'NGG', 'status' => 'active', 'role' => $r,
          'courses' => $r === 'member' ? json_encode(['Graphic Design', 'Coding', 'Music']) : '[]',
          'dob' => $r === 'member' ? gmdate('Y-m-d', strtotime('-11 years -40 days')) : '',
          'centre' => 'Egbeda', 'joinDate' => gmdate('Y-m-d'), 'createdAt' => $now, 'updatedAt' => $now]);
      echo 'ok';`);
    if (opts.setup) php(opts.setup);
    server = spawn('php', ['-S', '127.0.0.1:' + PORT, '-t', DIST, router], { cwd: DIST, detached: true, stdio: 'ignore' });
    for (let i = 0; i < 100; i++) { try { await fetch(BASE + '/'); break; } catch (_) { await new Promise(r => setTimeout(r, 100)); } }
    const exe = require(path.join(ROOT, 'tests', '_responsive-probe')).chromiumPath(fs);
    browser = await chromium.launch(exe ? { executablePath: exe } : {});
    for (const v of opts.visits || VISITS) {
      const ctx = await browser.newContext({ viewport: { width: v.width || 390, height: v.height || 844 }, deviceScaleFactor: opts.shots ? 2 : 1, serviceWorkers: 'block' });
      if (v.as) {
        const token = php(`echo session_issue(db_row("SELECT * FROM members WHERE memberId = '${v.as}'"), ${v.admin ? 'true' : 'false'});`);
        await ctx.addCookies([{ name: 'ngg_sess', value: token, domain: '127.0.0.1', path: '/', httpOnly: true },
          { name: 'ngg_csrf', value: 'net-audit-csrf-0123456789', domain: '127.0.0.1', path: '/' }]);
      }
      const page = await ctx.newPage();
      const cdp = await ctx.newCDPSession(page);
      await cdp.send('Network.enable');
      const reqs = new Map();
      cdp.on('Network.requestWillBeSent', e => {
        if (!/^https?:/.test(e.request.url)) return;
        // NET_TRACE=1: who asked — the script stack behind each request, to find the caller of a duplicate.
        const st = process.env.NET_TRACE && e.initiator && e.initiator.stack ? e.initiator.stack.callFrames.map(f => (f.functionName || '(anon)') + ' ' + f.url.split('/').pop() + ':' + f.lineNumber + ':' + f.columnNumber).join('\n') : '';
        reqs.set(e.requestId, { url: e.request.url, method: e.request.method, type: e.type || '', post: e.request.postData || '', bytes: 0, status: 0, stack: st });
      });
      cdp.on('Network.responseReceived', e => { const r = reqs.get(e.requestId); if (r) { r.status = e.response.status; r.type = e.type || r.type; } });
      cdp.on('Network.loadingFinished', e => {
        const r = reqs.get(e.requestId); if (!r) return;
        r.bytes = e.encodedDataLength;
        // A refused API call says why in its body; the test needs the reason, not only the status.
        if (r.status >= 400 && /\/api\//.test(r.url)) r.why = cdp.send('Network.getResponseBody', { requestId: e.requestId })
          .then(b => { try { return JSON.parse(b.body).error || ''; } catch (_) { return ''; } }, () => '');
      });
      const errs = [];
      page.on('pageerror', e => errs.push(String(e).slice(0, 200)));
      await page.goto(BASE + v.path, { waitUntil: 'domcontentloaded', timeout: 90000 });
      const drew = await page.waitForFunction(v.ready, null, { timeout: 90000 }).then(() => true, () => false);
      // Settle: whatever a page fetches on its own after drawing belongs to the page load.
      await page.waitForLoadState('networkidle', { timeout: 30000 }).catch(() => {});
      await page.waitForTimeout(1500);
      if (opts.exercise) await opts.exercise(page, v);
      if (opts.shots) await page.screenshot({ path: path.join(opts.shots, v.who + '-' + (v.path.replace(/[^a-z0-9]+/gi, '-').replace(/^-|-$/g, '') || 'home') + '-' + (v.width || 390) + '.png') });
      for (const r of reqs.values()) if (r.why && typeof r.why.then === 'function') r.why = await r.why;
      const list = [...reqs.values()].map(r => Object.assign(r, { path: new URL(r.url).pathname + new URL(r.url).search }));
      results.push({ who: v.who, path: v.path, width: v.width || 390, drew, errs, reqs: list });
      await ctx.close();
    }
  } finally {
    try { if (browser) await browser.close(); } catch (_) {}
    try { if (server) process.kill(-server.pid); } catch (_) {}
    try { fs.unlinkSync(CFG); } catch (_) {}
    fs.rmSync(TMP, { recursive: true, force: true });
  }
  return results.map(analyse);
}

/** The kind of a request, as a person would group it. */
function kind(r) {
  if (/\/api\//.test(r.path)) return 'api';
  if (r.type === 'Script' || /\.js(\?|$)/.test(r.path)) return 'script';
  if (r.type === 'Stylesheet' || /\.css(\?|$)/.test(r.path)) return 'style';
  if (r.type === 'Font' || /\.(woff2?|ttf)(\?|$)/.test(r.path)) return 'font';
  if (r.type === 'Image' || /\.(png|jpe?g|webp|avif|svg|ico)(\?|$)/.test(r.path)) return 'image';
  if (r.type === 'Document') return 'document';
  return 'other';
}

/** An API call's identity: the path, its query and its body (an op name lives in one of them). */
function apiKey(r) { return r.method + ' ' + r.path + (r.post ? ' ' + r.post.slice(0, 200) : ''); }

function analyse(res) {
  const byKind = {};
  const seen = new Map(), seenApi = new Map();
  for (const r of res.reqs) {
    const k = kind(r);
    byKind[k] = byKind[k] || { n: 0, bytes: 0 };
    byKind[k].n++; byKind[k].bytes += r.bytes;
    if (k === 'api') seenApi.set(apiKey(r), (seenApi.get(apiKey(r)) || 0) + 1);
    else seen.set(r.path, (seen.get(r.path) || 0) + 1);
  }
  const dupes = [...seen].filter(([, n]) => n > 1).map(([p, n]) => ({ path: p, n }));
  const dupeApi = [...seenApi].filter(([, n]) => n > 1).map(([p, n]) => ({ call: p, n }));
  /* A deployment-specific refusal is not a broken download: `not_configured` is the server saying this install has
     no secret for an optional integration (Afrovanguard's cards), which the screen already treats softly and a
     configured site never sees. Every other failure counts. */
  const failed = res.reqs.filter(r => r.status >= 400 && r.why !== 'not_configured').map(r => r.status + ' ' + r.path + (r.why ? ' (' + r.why + ')' : ''));
  const total = res.reqs.reduce((a, r) => a + r.bytes, 0);
  return Object.assign(res, { byKind, dupes, dupeApi, failed, total, n: res.reqs.length });
}

function print(rows) {
  const kb = b => (b / 1024).toFixed(0) + ' KB';
  for (const r of rows) {
    console.log(`\n${r.who.padEnd(8)} ${r.path}  ${r.drew ? '' : '(DID NOT DRAW) '}${r.n} requests, ${kb(r.total)} over the wire`);
    console.log('  ' + Object.entries(r.byKind).map(([k, v]) => `${k} ${v.n} (${kb(v.bytes)})`).join(' · '));
    for (const d of r.dupes) console.log(`  DUPLICATE download ×${d.n}: ${d.path}`);
    for (const d of r.dupeApi) console.log(`  DUPLICATE api call ×${d.n}: ${d.call}`);
    for (const f of r.failed) console.log(`  FAILED: ${f}`);
    for (const e of r.errs) console.log(`  PAGE ERROR: ${e}`);
  }
}

module.exports = { audit, analyse, kind, apiKey, VISITS };
if (require.main === module) {
  const shots = process.env.NET_SHOTS ? path.resolve(process.env.NET_SHOTS) : null;
  if (shots) fs.mkdirSync(shots, { recursive: true });
  audit({ shots }).then(rows => {
    print(rows);
    if (process.env.NET_JSON) fs.writeFileSync(process.env.NET_JSON, JSON.stringify(rows, null, 1));
  }).catch(e => { console.error(e); process.exit(1); });
}
