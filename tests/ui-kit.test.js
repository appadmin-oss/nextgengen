#!/usr/bin/env node
/* ============================================================================
   NGG UI holds its scales (docs/design/NGG-UI.md).

   Part 1, static: inside the @ngg-ui block of styles-app.css, every colour,
   type size, weight, radius, shadow and space comes from a --ui- token, and
   the scales are the size the spec says (seven type sizes, four radii, two
   shadows). The kit's components carry no inline chrome — the only inline
   style allowed is a width, which is data (a bar's length).

   Part 2, in a browser: the reference page /ui at a phone and a desktop width.
   Every component draws; nothing sits off the side of the screen; every
   control meets the 44px touch floor and every field is 16px (so iOS does not
   zoom); the phone has the bottom bar and no sidebar, the desktop the
   reverse; one primary button per page; and every ui- element's computed
   colour is one of the palette's.

   Run:  node tests/ui-kit.test.js      (UI_SHOTS=dir for screenshots)
   ========================================================================== */
'use strict';
const fs = require('fs'), path = require('path'), os = require('os');
const { spawn } = require('child_process');
const ROOT = path.resolve(__dirname, '..');
let passed = 0, failed = 0;
const chk = (label, ok, detail) => { if (ok) { passed++; console.log('  ✓ ' + label); } else { failed++; console.log('  ✗ FAIL: ' + label + (detail ? '\n      ' + String(detail).slice(0, 600) : '')); } };

/* ── Part 1: the stylesheet and the components ─────────────────────────────── */
const css = fs.readFileSync(path.join(ROOT, 'styles-app.css'), 'utf8');
const a = css.indexOf('/* @ngg-ui begin'), b = css.indexOf('/* @ngg-ui end */');
chk('the @ngg-ui block exists, once', a >= 0 && b > a && css.indexOf('/* @ngg-ui begin', a + 1) < 0);
const block = css.slice(a, b).replace(/\/\*[\s\S]*?\*\//g, '');
const rootM = /:root\s*\{([^}]*)\}/.exec(block);
const tokens = {};
(rootM ? rootM[1] : '').replace(/(--ui-[a-z0-9-]+)\s*:\s*([^;]+);/g, (_, k, v) => { tokens[k] = v.trim(); });
const count = re => Object.keys(tokens).filter(k => re.test(k)).length;
chk('seven type sizes (--ui-t-*)', count(/^--ui-t-/) === 7, Object.keys(tokens).filter(k => /^--ui-t-/.test(k)).join(' '));
chk('four radii (--ui-r*)', count(/^--ui-r(-|$)/) === 4);
chk('two shadows', count(/^--ui-shadow/) === 2);
chk('two weights', count(/^--ui-w-/) === 2);
chk('one control height, 44px', tokens['--ui-ctl'] === '44px');

const rules = block.slice(rootM ? rootM.index + rootM[0].length : 0);
const bad = [];
const decls = [];
rules.replace(/([^{}]+)\{([^{}]*)\}/g, (_, sel, body) => { body.split(';').forEach(d => { const m = /^\s*([a-z-]+)\s*:\s*(.+?)\s*$/.exec(d); if (m) decls.push([sel.trim(), m[1], m[2]]); }); });
/* env(safe-area-inset-*) is the phone's notch and home bar: a device value, not a design one. */
const isVarish = v => /^(?:var\(--ui-[a-z0-9-]+\)|0|auto|none|inherit|transparent|env\(safe-area-inset-[a-z]+, 0px\)|calc\(.*var\(--ui-.*\))$/.test(v);
for (const [sel, prop, val] of decls) {
  if (/#[0-9a-f]{3,8}\b|rgba?\(|hsla?\(/i.test(val)) bad.push(sel + ' { ' + prop + ': ' + val + ' } — a raw colour');
  if (prop === 'font-size' && !/^var\(--ui-t-/.test(val)) bad.push(sel + ' { font-size: ' + val + ' }');
  if (prop === 'font-weight' && !/^var\(--ui-w-/.test(val)) bad.push(sel + ' { font-weight: ' + val + ' }');
  if (prop === 'border-radius' && !/^(var\(--ui-r[a-z-]*\)|inherit|0)( var\(--ui-r[a-z-]*\))*$/.test(val)) bad.push(sel + ' { border-radius: ' + val + ' }');
  if (prop === 'box-shadow' && !/^(var\(--ui-shadow[a-z-]*\)|none)$/.test(val)) bad.push(sel + ' { box-shadow: ' + val + ' }');
  if (/^(padding|margin|gap|row-gap|column-gap)(-|$)/.test(prop)) {
    const parts = val.match(/calc\([^()]*(?:\([^()]*\)[^()]*)*\)|var\([^)]*\)|env\([^)]*\)|\S+/g) || [];
    if (!parts.every(isVarish)) bad.push(sel + ' { ' + prop + ': ' + val + ' }');
  }
}
chk('every colour, size, weight, radius, shadow and space in the block is a token', bad.length === 0, bad.join('\n      '));

for (const f of ['src/ui/ui-kit.jsx', 'src/ui/ui-gallery.jsx']) {
  const src = fs.readFileSync(path.join(ROOT, f), 'utf8');
  const inl = (src.match(/style=\{\{[^}]*\}\}/g) || []).filter(s => !/^style=\{\{\s*width:[^,}]*\}\}$/.test(s));
  chk(f + ': no inline chrome (a width is data; nothing else)', inl.length === 0, inl.join(' '));
}
const kit = fs.readFileSync(path.join(ROOT, 'src/ui/ui-kit.jsx'), 'utf8');
chk('the kit is in the build and in index.html, in order', fs.readFileSync(path.join(ROOT, 'build.js'), 'utf8').includes("'src/ui/ui-kit.jsx'") && /ui-kit\.jsx[\s\S]*ui-gallery\.jsx/.test(fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8')));
chk('an error state cannot be drawn without a retry', /kind === "error" \? <UiButton onClick=\{onRetry\}>Try again/.test(kit));

/* ── Part 2: /ui in a browser ──────────────────────────────────────────────── */
function loadChromium() { for (const m of [process.env.PLAYWRIGHT_MODULE, 'playwright', 'playwright-core'].filter(Boolean)) { try { return require(m).chromium; } catch (_) {} } return null; }
const PORT = process.env.UI_PORT || '8352', BASE = 'http://127.0.0.1:' + PORT;
const CFG = path.join(ROOT, 'api', 'config.php');
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'ngg-ui-'));
const SHOTS = process.env.UI_SHOTS || '';
let server;
const cleanup = () => { try { if (server) process.kill(-server.pid); } catch (_) {} try { fs.unlinkSync(CFG); } catch (_) {} try { fs.rmSync(TMP, { recursive: true, force: true }); } catch (_) {} };

(async () => {
  const chromium = loadChromium();
  if (!chromium) { console.log('⏭  ui kit: browser part skipped (playwright not installed)'); return finish(); }
  if (fs.existsSync(CFG)) { console.error('api/config.php already exists — refusing to overwrite. Move it aside and re-run.'); process.exit(2); }
  const { waitForServer, waitForBoot } = require('./_serve');
  const { PROBE, chromiumPath } = require('./_responsive-probe');
  fs.writeFileSync(CFG, `<?php return [
    'db' => ['dsn' => '', 'sqlite_path' => ${JSON.stringify(path.join(TMP, 'ngg.db'))}],
    'mail' => ['from_name' => 'NGG', 'from_email' => 'no-reply@example.org', 'reply_to' => '', 'smtp' => ['host' => '']],
    'app_origin' => ${JSON.stringify(BASE)}, 'cookie_secret' => 'uikit_e2e_secret_reference_0123456789ab',
    'cookie_secure' => false, 'cookie_name' => 'ngg_sess', 'cookie_domain' => '', 'cookie_samesite' => 'Lax',
    'cache_dir' => ${JSON.stringify(path.join(TMP, 'cache'))}, 'rate_limits' => ['default' => ['max' => 100000, 'window' => 60]], 'cache_ttl' => ['default' => 0],
    'session_ttl' => 604800, 'kiosk_ttl' => 43200, 'session_idle' => ['admin' => 1800, 'member' => 43200, 'kiosk' => 43200], 'webcron' => ['enabled' => false], 'ai' => ['enabled' => false], 'debug' => false,
  ];\n`);
  let browser;
  try {
    server = spawn('php', ['-S', '127.0.0.1:' + PORT, '-t', ROOT], { cwd: ROOT, detached: true, stdio: 'ignore' });
    await waitForServer(BASE);
    browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || chromiumPath(fs) });
    if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });
    const palette = new Set(Object.values(tokens).filter(v => /^#/.test(v)).map(h => {
      const x = h.length === 4 ? h.slice(1).split('').map(c => c + c).join('') : h.slice(1);
      return 'rgb(' + [0, 2, 4].map(i => parseInt(x.slice(i, i + 2), 16)).join(', ') + ')';
    }));
    for (const vp of [{ w: 390, h: 844, phone: true }, { w: 1280, h: 860, phone: false }]) {
      const ctx = await browser.newContext({ viewport: { width: vp.w, height: vp.h }, hasTouch: vp.phone, isMobile: vp.phone, deviceScaleFactor: SHOTS ? 2 : 1 });
      const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
      const tag = '@' + vp.w;
      for (const [where, ready] of [['/ui', '.ui-list'], ['/ui/kit', '.ui-btn.is-primary']]) {
        await p.goto(BASE + where, { waitUntil: 'domcontentloaded' }); await waitForBoot(p);
        await p.waitForSelector('.ui-app ' + ready, { timeout: 60000 });
        await p.waitForTimeout(400);
        const r = await p.evaluate(PROBE, { sel: '.ui-app *', floor: 44 });
        chk(where + tag + ': nothing off the side of the screen', !r.strays.length, JSON.stringify(r.strays.slice(0, 3)));
        const small = r.small.filter(s => !/a\.skip-link /.test(s));   // the site's own skip link, off screen until focused; not the kit's
        chk(where + tag + ': every control meets the 44px floor', !small.length, JSON.stringify(small.slice(0, 4)));
        const m = await p.evaluate(() => {
          const vis = el => { const r = el.getBoundingClientRect(), cs = getComputedStyle(el); return r.width > 0 && r.height > 0 && cs.display !== 'none' && cs.visibility !== 'hidden'; };
          const cols = new Set();
          document.querySelectorAll('.ui-app [class*="ui-"]').forEach(el => { if (!vis(el)) return; const cs = getComputedStyle(el);
            [cs.color, cs.backgroundColor, cs.borderTopColor].forEach(c => { if (c && c !== 'rgba(0, 0, 0, 0)') cols.add(c); }); });
          return { side: vis(document.querySelector('.ui-side')), bar: vis(document.querySelector('.ui-tabbar')),
            primaries: [...document.querySelectorAll('.ui-btn.is-primary')].filter(vis).length,
            fields: [...document.querySelectorAll('.ui-input')].filter(vis).map(f => parseFloat(getComputedStyle(f).fontSize)),
            h1: document.querySelectorAll('h1').length, cols: [...cols] };
        });
        chk(where + tag + (vp.phone ? ': phone — bottom bar, no sidebar' : ': desktop — sidebar, no bottom bar'), vp.phone ? (m.bar && !m.side) : (m.side && !m.bar));
        chk(where + tag + ': one primary button, one page title', m.primaries <= 1 && m.h1 === 1, JSON.stringify({ primaries: m.primaries, h1: m.h1 }));
        const off = m.cols.filter(c => !palette.has(c) && !/^rgba\(/.test(c));
        chk(where + tag + ': every colour drawn is the palette\'s', off.length === 0, off.join(' '));
        if (where === '/ui/kit') {
          await p.click('.ui-tab:has-text("Forms")'); await p.waitForSelector('.ui-input');
          const fs16 = await p.evaluate(() => [...document.querySelectorAll('.ui-input')].map(f => parseFloat(getComputedStyle(f).fontSize)));
          chk('/ui/kit' + tag + ': every field is 16px (no iOS zoom)', fs16.length === 3 && fs16.every(x => x >= 16), fs16.join(','));
          await p.click('.ui-tab:has-text("States")'); await p.waitForSelector('.ui-state.is-error');
          chk('/ui/kit' + tag + ': loading, empty and error states draw; the error has a retry', await p.evaluate(() => !!document.querySelector('.ui-state[aria-busy="true"]') && !!document.querySelector('.ui-state.is-error .ui-btn')));
          await p.focus('.ui-tab[aria-selected="true"]'); await p.keyboard.press('ArrowRight');
          chk('/ui/kit' + tag + ': tabs move with the arrow keys', await p.evaluate(() => document.activeElement && document.activeElement.textContent.trim() === 'Forms'));
          await p.click('.ui-tab:has-text("Parts")');
        }
        if (SHOTS) await p.screenshot({ path: path.join(SHOTS, (where.replace(/\W+/g, '-').replace(/^-|-$/g, '') || 'ui') + '-' + vp.w + '.png'), fullPage: true });
      }
      chk('no page error' + tag, !errs.length, errs[0]);
      await ctx.close();
    }
  } catch (e) { chk('the browser part ran', false, e && e.stack); }
  finally { try { if (browser) await browser.close(); } catch (_) {} cleanup(); }
  finish();
})();

function finish() {
  console.log((failed ? '❌ FAIL' : '✅ PASS') + ': ' + passed + ' passed, ' + failed + ' failed (NGG UI)');
  process.exit(failed ? 1 : 0);
}
process.on('SIGINT', () => { cleanup(); process.exit(130); });
