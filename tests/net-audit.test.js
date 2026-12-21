#!/usr/bin/env node
/* Nothing downloaded twice, nothing downloaded for nothing (owner, 1 Dec 2026: "Fix all multiple/unnecessary
 * browser downloads"). Runs tools/net-audit.js against the production build — a visitor on three public pages,
 * a child on their portal, staff in the Control Room — and holds the promises, not the byte counts:
 *   - no address is downloaded twice in one page load, and no API call is made twice;
 *   - nothing fails;
 *   - a child never downloads the staff bundle or the Labs; no signed-in page downloads the Labs on arrival;
 *   - a page holds ONE app stylesheet: the public subset or the full sheet, never both;
 *   - the icon font is the subset build.js cuts, never the full 147 KB + 132 KB Phosphor files;
 *   - Inter is one variable file, not a file per weight.
 *
 *   node build.js && node tests/net-audit.test.js
 */
const path = require('path');
let passed = 0, failed = 0;
const chk = (m, c, extra) => { if (c) { passed++; console.log('  ✓ ' + m); } else { failed++; console.log('  ✗ FAIL: ' + m + (extra ? '\n      ' + extra : '')); } };

(async () => {
  try { require('playwright-core'); } catch (_) { console.log('⏭  net audit: skipped (playwright-core not installed)'); process.exit(0); }
  let rows;
  try { rows = await require(path.join(__dirname, '..', 'tools', 'net-audit.js')).audit(); }
  catch (e) { console.log('  ✗ FAIL: harness error: ' + String(e.message || e).split('\n')[0]); console.log('❌ FAIL: 0 passed, 1 failed (net audit)'); process.exit(1); }
  const at = (who, p) => rows.find(r => r.who === who && r.path.startsWith(p));
  const urls = r => r.reqs.map(q => q.path);

  for (const r of rows) {
    console.log('── ' + r.who + ' ' + r.path + ' (' + r.n + ' requests, ' + (r.total / 1024).toFixed(0) + ' KB) ──');
    chk('it draws, with no page error', r.drew && r.errs.length === 0, r.errs.join(' | '));
    chk('no address is downloaded twice', r.dupes.length === 0, r.dupes.map(d => d.n + '× ' + d.path).join(', '));
    chk('no API call is made twice', r.dupeApi.length === 0, r.dupeApi.map(d => d.n + '× ' + d.call).join(', '));
    chk('nothing fails', r.failed.length === 0, r.failed.join(', '));
    const appSheets = urls(r).filter(u => /^\/styles-app(-public)?\.[0-9a-f]{10}\.css/.test(u));
    chk('one app stylesheet: the public subset or the full sheet, never both', appSheets.length === 1, appSheets.join(', '));
    chk('the icon font is the subset, never the full Phosphor files', !urls(r).some(u => /^\/vendor\/phosphor\/Phosphor(-Fill)?\.woff2/.test(u)));
    chk('Inter is one variable file, not a file per weight', !urls(r).some(u => /inter-latin-\d00-normal/.test(u)));
  }
  const kid = at('child', '/dashboard'), staff = at('staff', '/control');
  console.log('── who gets which bundle ──');
  chk('a child on their portal gets the people bundle and the full app sheet', urls(kid).some(u => /^\/app-people\./.test(u)) && urls(kid).some(u => /^\/styles-app\.[0-9a-f]{10}\.css/.test(u)));
  chk('…and never the staff bundle', !urls(kid).some(u => /^\/app-more\./.test(u)));
  chk('…nor the Labs, which only a Labs screen fetches', !urls(kid).some(u => /^\/app-study\./.test(u)));
  // The staff areas that load on their own (app.jsx NGG_ROUTE_BUNDLES): signed in, each draws from its own bundle alone.
  const bundles = r => new Set(urls(r).map(u => (u.match(/^\/app-([a-z]+)\.[0-9a-f]{10}\.min\.js/) || [])[1]).filter(Boolean));
  const only = (r, want) => { const b = bundles(r); return want.every(x => b.has(x)) && [...b].every(x => want.includes(x)); };
  chk('the ID Card Studio draws from the studio bundle alone — not the Control Room, not the member portals', only(at('staff', '/club/id-cards'), ['studio']), [...bundles(at('staff', '/club/id-cards'))].join(', '));
  chk('the learner Design Studio fetches its workbench and artwork bundles', only(at('child', '/studio/design'), ['workbench','artwork']));
  chk('the mentor portal draws from the people and mentor bundles alone', only(at('staff', '/mentor'), ['people', 'mentor']), [...bundles(at('staff', '/mentor'))].join(', '));
  chk('the instructor portal draws from the people and instructor bundles alone', only(at('staff', '/instructor'), ['people', 'instructor']), [...bundles(at('staff', '/instructor'))].join(', '));
  chk('the Control Room draws from people and more, without the studios, the portals or M&E', only(staff, ['people', 'more']), [...bundles(staff)].join(', '));
  chk('a public page gets the public subset of the app sheet', ['/', '/club', '/join'].every(p => urls(at('visitor', p)).some(u => /^\/styles-app-public\./.test(u))));
  console.log((failed ? '❌ FAIL: ' : '✅ PASS: ') + passed + ' passed, ' + failed + ' failed (net audit)');
  process.exit(failed ? 1 : 0);
})();
