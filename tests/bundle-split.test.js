/* The production build ships two bundles (build.js MORE): the public site, and
 * everything behind a sign-in. A public visitor must never download the
 * second, and nothing may break because it is not there.
 *
 *  1. STATIC: a core file may name something the second bundle defines only
 *     where that is reached at run time on a signed-in route, or behind a
 *     `typeof X === "function"` guard. Each such name is listed below with its
 *     reason; a new one fails here, so somebody decides rather than finds out
 *     in production.
 *  2. IN A BROWSER, against dist/: every route of the registry. A public route
 *     renders without fetching the second bundle; a signed-in route fetches it
 *     and renders; no route throws.
 *
 *   node build.js && node tests/bundle-split.test.js
 */
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawn } = require('child_process');
const { waitForServer } = require('./_serve');
const { declarations } = require('../tools/dead-code.js');

const ROOT = path.join(__dirname, '..');
let passed = 0, failed = 0;
const ok = (label, cond, extra) => { if (cond) { passed++; console.log('  ✓ ' + label); } else { failed++; console.log('  ✗ FAIL: ' + label + (extra ? '\n      ' + extra : '')); } };

/* ── 1. Static ─────────────────────────────────────────────────────────── */
const buildSrc = fs.readFileSync(path.join(ROOT, 'build.js'), 'utf8');
const ORDER = [...buildSrc.match(/const ORDER = \[([\s\S]*?)\];/)[1].matchAll(/'([^']+)'/g)].map(x => x[1]);
// Which file went where is the build's own record, not a re-reading of its rules.
const manifest = JSON.parse(fs.readFileSync(path.join(ROOT, 'dist', 'build-manifest.json'), 'utf8'));
/* The staff code: app-more (the Control Room and the shared staff code) plus each staff AREA (build.js AREAS),
   which ship separately. For what the public and people bundles may borrow, they are one "signed-in" side. */
const AREAS = manifest.areas || {};
const AREA_OF = {}; for (const [a, v] of Object.entries(AREAS)) for (const f of v.list || []) AREA_OF[f] = a;
const BASE_LIST = new Set((manifest.more && manifest.more.list) || []);
const MORE_LIST = new Set([...BASE_LIST, ...Object.keys(AREA_OF)]);
const isMore = f => MORE_LIST.has(f);
/* The STUDY bundle (build.js STUDY): the Labs, tools, timetable and Learn, fetched by their own routes. */
const STUDY_LIST = new Set((manifest.study && manifest.study.list) || []);
const isStudy = f => STUDY_LIST.has(f);
/* The PEOPLE bundle (build.js PEOPLE): the member portal, the family app, Community, the agreement. Signed-in like
   app-more, so the public bundle's borrowing rule covers both; and its own borrowing from app-more is checked below. */
const PEOPLE_LIST = new Set((manifest.people && manifest.people.list) || []);
const isPeople = f => PEOPLE_LIST.has(f);
const strip = s => s.replace(/\/\*[\s\S]*?\*\//g, ' ').replace(/(^|[^:"'`\\])\/\/[^\n]*/g, '$1').replace(/"(?:[^"\\\n]|\\.)*"|'(?:[^'\\\n]|\\.)*'/g, '""');
const text = {}, decl = {};
for (const f of ORDER) {
  const t = strip(fs.readFileSync(path.join(ROOT, f), 'utf8')); text[f] = t;
  /* Declarations by PARSING (tools/dead-code.js), never a regex over stripped text: a string holding "/*"
     (accept="image/*") made the comment stripper swallow whole stretches of a file, declarations and all. */
  decl[f] = new Set(declarations(fs.readFileSync(path.join(ROOT, f), 'utf8')).map(d => d.name));
}
const core = ORDER.filter(f => !isMore(f) && !isStudy(f) && !isPeople(f)), more = ORDER.filter(isMore), study = ORDER.filter(isStudy), people = ORDER.filter(isPeople);
ok('the split moves the signed-in areas out of what a public visitor loads', more.length >= 30 && core.includes('app.jsx') && core.includes('page-home.jsx'));
const coreNames = new Set(); core.forEach(f => decl[f].forEach(n => coreNames.add(n)));
const moreNames = new Set(); more.concat(people).forEach(f => decl[f].forEach(n => { if (!coreNames.has(n) && n.length >= 4) moreNames.add(n); }));
/* Names a core file may mention, and why that is safe. */
const ALLOWED = {
  // app.jsx: the route map, behind thunks; NggChunkGate loads the bundle first (NGG_MORE_ROUTES).
  LearnerDesignStudio: 'learner Design Studio route',
  MouPage: 'route (/mou/<token>, in NGG_PEOPLE_ROUTES): a family signing link never weighs on a public visitor',
  ControlRoomPage: 'route', IdCardStudioPage: 'route', MentorHome: 'route', InstructorHome: 'route', FamilyPage: 'route', DesignerPage: 'route',
  crPalettePages: 'typeof guard in command.jsx',
  CurriculumEditor: 'staff lesson form, staff routes only; NggChunkGate loads and redraws',
  MemPortal: 'typeof guard; dashboard is in NGG_PEOPLE_ROUTES (the member portal on NGG UI)',   // mp9Speakable / mp9AsgState: now borrowed by the study bundle (Learn), behind typeof guards
  Cm3App: 'typeof guard; community is in NGG_PEOPLE_ROUTES', cm3DocUrl: 'inside the community app (community route)',
  SummerAdminPortal: 'summer-admin route (NGG_MORE_ROUTES); the chunk gate loads it first', ClubAdminPortal: 'club-admin route (NGG_MORE_ROUTES); the chunk gate loads it first',

};
const found = {};
for (const f of core) for (const n of moreNames) {
  if (new RegExp('(?<![\\w$.])' + n.replace(/\$/g, '\\$') + '(?![\\w$])').test(text[f])) (found[n] = found[n] || []).push(f);
}
const unexplained = Object.keys(found).filter(n => !ALLOWED[n]);
ok('every name the public bundle borrows from the signed-in one is listed with its reason', unexplained.length === 0,
  unexplained.map(n => n + ' ← ' + found[n].join(', ')).join('\n      '));
const stale = Object.keys(ALLOWED).filter(n => !found[n]);
ok('…and the list names nothing that is no longer borrowed', stale.length === 0, stale.join(', '));

/* The PEOPLE bundle may reach into the staff's app-more only where a member or family never needs it: a member or a
   family loads the people bundle alone (app.jsx nggIsPeopleOnly), so anything else would be missing for them. */
ok('the people bundle holds the member portal, the family app, Community and the agreement, and app-more no longer does',
  people.some(f => /member9/.test(f)) && people.some(f => /family3/.test(f)) && people.some(f => /community3/.test(f)) && people.includes('page-mou.jsx')
  && !more.some(f => /member9|family3|community3|page-mou/.test(f)));
const peopleNames = new Set(); core.concat(people, study).forEach(f => decl[f].forEach(n => peopleNames.add(n)));
const staffOnly = new Set(); more.forEach(f => decl[f].forEach(n => { if (!peopleNames.has(n) && n.length >= 4) staffOnly.add(n); }));
const PEOPLE_ALLOWED = {
  AdminTotpGate: 'typeof guard in Community: the moderation gate, shown only to staff, who load app-more as well',
};
const pFound = {};
for (const f of people) for (const n of staffOnly) {
  if (new RegExp('(?<![\\w$.])' + n.replace(/\$/g, '\\$') + '(?![\\w$])').test(text[f])) (pFound[n] = pFound[n] || []).push(f);
}
const pUnexplained = Object.keys(pFound).filter(n => !PEOPLE_ALLOWED[n]);
ok('every name the people bundle borrows from the staff bundle is listed with its reason', pUnexplained.length === 0, pUnexplained.map(n => n + ' ← ' + pFound[n].join(', ')).join('\n      '));
ok('…and that list names nothing no longer borrowed', Object.keys(PEOPLE_ALLOWED).every(n => pFound[n]), Object.keys(PEOPLE_ALLOWED).filter(n => !pFound[n]).join(', '));

/* The staff AREAS (build.js AREAS, owner 1 Dec 2026: "Fix ngg's modularity"). Each is entered only through the
   names below; anything else reaching into an area would be a ReferenceError for whoever has not loaded it. And an
   area that a route loads WITHOUT app-more (app.jsx NGG_ROUTE_BUNDLES: the studios, the mentor and instructor
   portals) may not name anything app-more defines. */
ok('the staff areas ship on their own: the studios, the mentor and instructor portals, the Club and Summer desks, M&E',
  ['studio', 'mentor', 'instructor', 'club', 'summer', 'analytics'].every(a => AREAS[a] && (AREAS[a].list || []).length > 0)
  && !more.some(f => BASE_LIST.has(f) && AREA_OF[f]));
const AREA_ENTRY = {
  LearnerDesignStudio: 'artwork: learner Design Studio route',
  studioSpecs: 'workbench: each studio supplies its renderer',
  StudioReadOnly: 'workbench: marking opens the same renderer',
  StudioShell: 'workbench: learner studio entry components',
  StudioProperties: 'workbench: shared inspector',
  studioDownload: 'workbench: studio export',
  studioUuid: 'workbench: one id maker for every studio (older Android browsers lack crypto.randomUUID)',

  IdCardStudioPage: 'studio: the id-cards route (app.jsx), which loads the studio bundle first',
  DesignerPage: 'studio: the designer route (app.jsx), which loads the studio bundle first',
  MentorHome: 'mentor: the mentor route (app.jsx)', InstructorHome: 'instructor: the instructor route (app.jsx)',
  Cp3Portal: 'club: ClubAdminPortal (page-portals), drawn only on the club-admin route, which loads the club bundle',
  Ss3Portal: 'summer: SummerAdminPortal (page-portals), drawn only on the summer-admin route, which loads the summer bundle',
  AnalyticsWorkspace: 'analytics: the M&E screen, inside NggBundleGate (cr-tab-analytics)',
};
const areaDecl = {}; for (const [f, a] of Object.entries(AREA_OF)) decl[f].forEach(n => { if (n.length >= 4) areaDecl[n] = a; });
const aFound = {};
for (const f of ORDER) for (const n of Object.keys(areaDecl)) {
  if (AREA_OF[f] === areaDecl[n]) continue;
  if (new RegExp('(?<![\\w$.])' + n.replace(/\$/g, '\\$') + '(?![\\w$])').test(text[f])) (aFound[n] = aFound[n] || []).push(f);
}
const aUnexplained = Object.keys(aFound).filter(n => !AREA_ENTRY[n]);
ok('every name reaching into a staff area from outside it is its entry, listed with its reason', aUnexplained.length === 0, aUnexplained.map(n => areaDecl[n] + ': ' + n + ' ← ' + aFound[n].join(', ')).join('\n      '));
ok('…and that list names nothing no longer reached', Object.keys(AREA_ENTRY).every(n => aFound[n]), Object.keys(AREA_ENTRY).filter(n => !aFound[n]).join(', '));
const baseOnly = new Set(); [...BASE_LIST].forEach(f => decl[f].forEach(n => { if (!coreNames.has(n) && n.length >= 4 && !people.some(g => decl[g].has(n))) baseOnly.add(n); }));
const standalone = Object.keys(AREA_OF).filter(f => ['studio', 'mentor', 'instructor'].includes(AREA_OF[f]));
const sa = {};
for (const f of standalone) for (const n of baseOnly) if (new RegExp('(?<![\\w$.])' + n.replace(/\$/g, '\\$') + '(?![\\w$])').test(text[f])) (sa[n] = sa[n] || []).push(f);
ok('the studios and the mentor and instructor portals name nothing from app-more, which their routes do not load', Object.keys(sa).length === 0, Object.entries(sa).map(([n, fs2]) => n + ' ← ' + fs2.join(', ')).join('\n      '));

/* The same rule for the STUDY bundle: what the public bundle borrows from it, and why that is safe. */
ok('the study bundle holds the Labs, tools, timetable and Learn, and the public bundle no longer does', study.length >= 15 && !core.some(f => /mathslab|tools-|timetable|page-learn|chess-engine/.test(f)));
const studyNames = new Set(); study.forEach(f => decl[f].forEach(n => { if (!coreNames.has(n) && n.length >= 4) studyNames.add(n); }));
const STUDY_ALLOWED = {
  NGG_LABS: 'typeof guard in app.jsx (is this /study/<lab>?)', ToolsApp: 'study route; NggChunkGate fetches the study bundle first', ApplicantRoom: 'applied route (NGG_STUDY_ROUTES); NggChunkGate fetches the study bundle first',
  TimetableMakerPage: 'timetable route (NGG_STUDY_ROUTES)', LearnPage: 'learn route (NGG_STUDY_ROUTES)',
  lessonBlockFor: 'typeof guard in components.jsx; a fence with a language waits in NggStudyGate', LxField: 'inside a check question, inside NggStudyGate',
  AsdHandIn: 'dashboard, inside NggStudyGate (fetched when a hand-in opens)', LrnExam: 'dashboard, inside NggStudyGate (fetched when a lesson opens)',
};
const sFound = {};
for (const f of core) for (const n of studyNames) {
  if (new RegExp('(?<![\\w$.])' + n.replace(/\$/g, '\\$') + '(?![\\w$])').test(text[f])) (sFound[n] = sFound[n] || []).push(f);
}
const sUnexplained = Object.keys(sFound).filter(n => !STUDY_ALLOWED[n]);
ok('every name the public bundle borrows from the study bundle is listed with its reason', sUnexplained.length === 0, sUnexplained.map(n => n + ' ← ' + sFound[n].join(', ')).join('\n      '));
ok('…and that list names nothing no longer borrowed', Object.keys(STUDY_ALLOWED).every(n => sFound[n]), Object.keys(STUDY_ALLOWED).filter(n => !sFound[n]).join(', '));

/* ── 2. In a browser, against the real build ───────────────────────────── */
(async () => {
  const dist = path.join(ROOT, 'dist');
  const idx = fs.readFileSync(path.join(dist, 'index.html'), 'utf8');
  const meta = (idx.match(/name="ngg-more" content="([^"]+)"/) || [])[1];
  ok('the production page names every staff area\'s bundle, and each is there', Object.keys(AREAS).length >= 6
    && Object.entries(AREAS).every(([a, v]) => idx.includes('name="ngg-area-' + a + '" content="/' + v.file + '"') && fs.existsSync(path.join(dist, v.file))));
  ok('the production page says where the signed-in bundle is, and loads only the public one', !!meta && fs.existsSync(path.join(dist, meta))
    && !/<script[^>]+app-more/.test(fs.readFileSync(path.join(dist, 'index.html'), 'utf8')));
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ngg-split-'));
  const router = path.join(tmp, 'router.php');
  fs.writeFileSync(router, `<?php $p = parse_url($_SERVER['REQUEST_URI'], PHP_URL_PATH); $f = ${JSON.stringify(dist)} . $p;
if ($p !== '/' && is_file($f)) return false;
if (preg_match('#^/api/#', $p)) { http_response_code(503); header('Content-Type: application/json'); echo '{"ok":false,"error":"offline"}'; return true; }
readfile(${JSON.stringify(dist)} . '/index.html');`);
  const PORT = 8000 + Math.floor(Math.random() * 900);
  const BASE = 'http://127.0.0.1:' + PORT;
  const server = spawn('php', ['-S', '127.0.0.1:' + PORT, '-t', dist, router], { detached: true, stdio: 'ignore' });
  let browser;
  try {
    await waitForServer(BASE);
    const pw = require('playwright-core');
    const d = fs.existsSync('/opt/pw-browsers') && fs.readdirSync('/opt/pw-browsers').find(x => /^chromium-\d+$/.test(x));
    browser = await pw.chromium.launch(d ? { executablePath: require('./_responsive-probe').chromiumPath(fs) } : {});
    const ctx = await browser.newContext();
    const page = await ctx.newPage();
    const errs = [], wire = [];
    page.on('pageerror', e => errs.push(String(e).slice(0, 160)));
    page.on('request', r => wire.push(r.url()));
    await page.goto(BASE + '/', { waitUntil: 'load' });
    await page.waitForFunction(() => typeof pathForPage === 'function' && typeof ROUTES !== 'undefined', null, { timeout: 60000 });
    const routes = await page.evaluate(() => ROUTES.filter(r => r.addressable !== false).map(r => ({ id: r.id, path: pathForPage(r.id) })));
    // What each route needs, from the registry itself (app.jsx NGG_ROUTE_BUNDLES), for a visitor not signed in.
    const expect = await page.evaluate(() => Object.fromEntries(ROUTES.map(r => [r.id, nggBundlesFor(r.id)])));
    const needs = await page.evaluate(() => NGG_MORE_ROUTES);
    const peopleNeeds = await page.evaluate(() => NGG_PEOPLE_ROUTES);
    const studyNeeds = await page.evaluate(() => NGG_STUDY_ROUTES);
    const bad = [], leaked = [], missing = [], sLeaked = [], sMissing = [], pLeaked = [], pMissing = [], exact = [];
    for (const r of routes) {
      const p = await ctx.newPage(); const e = [], w = [];
      p.on('pageerror', x => e.push(String(x).slice(0, 160))); p.on('request', x => w.push(x.url()));
      await p.goto(BASE + r.path, { waitUntil: 'load' });
      await p.waitForFunction(() => { const el = document.getElementById('root'); return el && el.children.length && !document.querySelector('.ngg-chunk-wait[role=status]'); }, null, { timeout: 45000 }).catch(() => e.push('never drew'));
      await p.waitForTimeout(600);
      // Exactly the bundles the registry names: none missing, and none extra (a staff area another route needs).
      const got = new Set(w.map(u => (u.match(/\/app-([a-z]+)\.[0-9a-f]{10}\.min\.js/) || [])[1]).filter(Boolean));
      const want = new Set(expect[r.id] || []);
      const extra = [...got].filter(x => !want.has(x)), lacking = [...want].filter(x => !got.has(x));
      if (extra.length || lacking.length) exact.push(r.id + (extra.length ? ' +' + extra.join('+') : '') + (lacking.length ? ' −' + lacking.join('−') : ''));
      const fetched = w.some(u => /app-more\./.test(u));
      if (e.length) bad.push(r.id + ': ' + e[0]);
      if (!needs.includes(r.id) && fetched) leaked.push(r.id);
      if ((expect[r.id] || []).includes('more') && !fetched) missing.push(r.id);
      const signedIn = needs.includes(r.id) || peopleNeeds.includes(r.id);
      const sFetched = w.some(u => /app-study\./.test(u));
      if (!signedIn && !studyNeeds.includes(r.id) && sFetched) sLeaked.push(r.id);
      if (studyNeeds.includes(r.id) && !sFetched) sMissing.push(r.id);
      // A signed-in screen fetches the study bundle only when it draws a Labs name (NggStudyGate), never on arrival.
      if (signedIn && !studyNeeds.includes(r.id) && sFetched) sLeaked.push(r.id);
      // A visitor who is not signed in counts as a member here: the people routes fetch app-people, not app-more.
      const pFetched = w.some(u => /app-people\./.test(u));
      if (!signedIn && pFetched) pLeaked.push(r.id);
      if ((expect[r.id] || []).includes('people') && !pFetched) pMissing.push(r.id);
      await p.close();
    }
    ok('every route draws from the production build with no error (' + routes.length + ' routes)', bad.length === 0, bad.join('\n      '));
    ok('every route downloads exactly the bundles NGG_ROUTE_BUNDLES names for it, no more and no fewer', exact.length === 0, exact.join('\n      '));
    ok('a public route never downloads the signed-in bundle', leaked.length === 0, 'fetched it: ' + leaked.join(', '));
    ok('a public route never downloads the people bundle', pLeaked.length === 0, 'fetched it: ' + pLeaked.join(', '));
    ok('…every route that needs the people bundle fetches it (the member and family routes, and the staff ones that borrow from it)', pMissing.length === 0, 'did not: ' + pMissing.join(', '));
    ok('…and a signed-in route fetches it before it draws', missing.length === 0, 'did not: ' + missing.join(', '));
    ok('a route outside the Labs, tools, timetable and Learn never downloads the study bundle', sLeaked.length === 0, 'fetched it: ' + sLeaked.join(', '));
    ok('…and those routes fetch it before they draw', sMissing.length === 0, 'did not: ' + sMissing.join(', '));
    ok('the home page itself downloaded nothing it does not use', !wire.some(u => /app-(more|study)\./.test(u)) && errs.length === 0, errs.join(' | '));
  } catch (e) {
    ok('browser run', false, String(e && e.stack || e).slice(0, 400));
  } finally {
    if (browser) await browser.close();
    try { process.kill(-server.pid); } catch (_) {}
    fs.rmSync(tmp, { recursive: true, force: true });
  }
  console.log('\n' + (failed ? `❌ FAIL: ${passed} passed, ${failed} failed (bundle split)` : `✅ PASS: ${passed} passed, 0 failed (bundle split)`));
  process.exit(failed ? 1 : 0);
})();
