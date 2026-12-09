# Brief: the learners' studios (Design, Code, Music)

**For:** Codex (or any engineer) working in this repository.
**Owner, 1 Dec 2026:** "The design studio does not even work. … rebuild it as a tool the graphics designers can use.
Completely functional and ultra lightweight, with a professional-grade interface. They use it for test exams and
learning. The coding, music and so on should also have theirs. It should use production-tested smart libraries, not
build from scratch."

Read `CLAUDE.md` first: every rule in it applies here. Above all:
- shared hosting, no Node on the server and no build step there;
- vendored libraries loaded on demand;
- one registry per concept;
- one renderer per artefact;
- loading, empty and error states;
- nothing that needs a drag.

---

## 0. Research first, then reproduce

Owner, 1 Dec 2026: "It has to be modular. You need to be able to use the studio in exams, tests and so on. It
needs to research."

**Research comes before code.** Write `docs/research/STUDIOS-RESEARCH.md` and commit it before the first line of
studio code. It must cite its sources (links), and answer these:
1. **How established tools do it.** Exam-safe editors in learning products: what an exam mode locks, how work is
   kept through a dropped connection, how a timed attempt is recorded, and what an examiner sees. Look at products
   such as Scratch, Replit/Codio-style classroom IDEs, Canva/Figma for Education, Noteflight/Flat, and the
   accessibility guidance for each.
2. **Library choice by evidence**, for each studio. Compare at least two candidates on:
   - licence;
   - size (gzip, measured);
   - maintenance (last release, open issues);
   - phone and touch support;
   - keyboard accessibility;
   - whether it can be vendored as one browser file.

   Choose with the numbers. §1.1 lists starting points, not conclusions: overrule them with evidence and say why.
3. **Weak-device behaviour.** What each library costs on a 6× throttled phone (memory, first interaction).
   Measure it, don't quote it.
4. **What the repo already has**, so nothing is built twice:
   - the Learn engine's sandbox tasks: `api/_lib/domain/learn-engine.php`, `assets/sandbox/code-sandbox.html`,
     whose `ngg-test` message runs a lesson's named tests, and `src/modules/learn/lrn-player.jsx`;
   - the exam player (`LrnExam`, `src/modules/learn/`);
   - assignments and hand-in (`domain/assignments.php`, `AsdHandIn`, `AssignmentDesk`);
   - the Labs' exam hall (`api/_lib/domain/labs.php`).

   Say exactly where a studio plugs into each.

## 0.1 Before writing anything

1. **Reproduce what is broken in the current Design Studio** (`/designer`, `page-designer.jsx`, `card-template.jsx`).
   - Run `node build.js` and open `/designer` from `dist/` at 390 px and at 1280 px, signed in as an admin.
   - Write down every failure: what you did, what happened, any console error.
   - Put the list at the top of your pull request. "It does not work" must become a list of facts before it
     becomes a rewrite.
2. **Record the baseline:**
   - `npm run test:designer`, `node tests/bundle-split.test.js`, `node tests/net-audit.test.js` and
     `node tools/perf-probe.js /designer`, with what each printed.
   - Pre-existing failures are facts to report, not yours to hide.

## 1. What to build

### 1.0 Modular: one studio, mounted anywhere

A studio is a **module with one contract**, not a page. The same module is mounted:
- as a full page (`/studio/design`);
- inside a Learn lesson step (in place of, or alongside, today's code sandbox);
- inside an exam question (`LrnExam`);
- inside an assignment hand-in (`AsdHandIn`);
- inside a Lab;
- read-only in a marker's view (`AssignmentDesk`).

Never a second copy for any of these.

```js
// One registry of studio kinds — never a second list (CLAUDE.md §11).
const NGG_STUDIOS = { design: {...}, code: {...}, music: {...} };

/** Mounts a studio into `el`. Returns { getFile(), getPreview(), lock(), destroy() }. */
nggStudioMount(el, {
  kind: "design" | "code" | "music",
  file,                           // the studio file (§1.4), or a starter
  mode: "free" | "practice" | "test" | "exam" | "review",
  tools: { allow: [...], deny: [...] },   // what this question or assignment permits
  checks,                          // optional named checks (code tests; design/music rubric hooks)
  timeLimitSec, onChange, onSubmit, onCheck,
  readOnly,
});
```

- **Modes change behaviour, not code paths:**
  - `exam` hides denied tools, turns off paste from outside the studio where the instructor asks for it, and
    autosaves on a short interval;
  - `review` is read-only, drawn by the same renderer.
- **The host owns the attempt.**
  - The exam player, the assignment or the lesson records timing, submission and marking.
  - The studio only hands back the file, a preview and its check results.
  - So no studio has its own exam system.
- **Each studio kind is its own lazily loaded bundle and vendor set:**
  - fetched through `NggBundleGate` (app.jsx) when a host mounts it;
  - never loaded by a lesson, exam or page that has no studio in it.
- **A new kind** (photo editing, 3D, writing) is one more entry in `NGG_STUDIOS` and one bundle, with no change
  to the hosts.
- **Tests hold the contract:**
  - each kind mounted in each mode, by a contract test;
  - every host mounts through `nggStudioMount`, never a private copy, checked by a static sweep in the manner
    of `tests/bundle-split.test.js`.

Three studios for **learners in the Club's courses**, used for lessons, practice, tests and exams:

| Studio | Route | For |
|---|---|---|
| **Design Studio** | `/studio/design` | graphic design: layout, type, colour, shapes, images, export |
| **Code Studio** | `/studio/code` | HTML/CSS/JavaScript with live preview; Python |
| **Music Studio** | `/studio/music` | notation, a simple sequencer, synth and drum sounds, playback, export |

All three share:
- one shell: a toolbar, a canvas or editor, a properties panel, and a files list;
- one file model;
- one autosave;
- one hand-in path.

### 1.1 Use production-tested libraries; do not write editors from scratch

| Need | Use | Why |
|---|---|---|
| Design canvas | **Fabric.js 7.4.0**, already vendored (`vendor/`, `loadVendor`) | proven, MIT, already in this repo; selection, transforms, text, SVG/PNG export, JSON serialisation |
| Colour picking | **vanilla-colorful** (MIT, ~3 KB) | tiny, accessible, framework-free; or the vendored tui-color-picker if it meets the a11y bar |
| PDF export | **jsPDF 2.5.2**, already vendored | |
| Code editor | **CodeMirror 6** (MIT) | light and modular, mobile-friendly, accessible; not Monaco (megabytes, poor on phones) |
| Python | **Pyodide** (MPL-2.0), loaded only when Python is chosen | CPython in the browser; the host cannot run code |
| HTML/CSS/JS preview | a sandboxed `<iframe srcdoc sandbox="allow-scripts">` | no library needed; never same-origin |
| Audio engine | **Tone.js** (MIT) | scheduling, synths, sampler, transport |
| Notation | **abcjs** (MIT) | renders ABC notation as SVG and plays it |
| Audio export | Tone.js `Recorder` or `OfflineContext` to WAV | |

Libraries **not** to use, and why:
- **tldraw:** needs a production licence key.
- **Polotno:** commercial.
- **Monaco:** too heavy for the phones this programme serves.
- **Anything needing a server-side renderer or a Node runtime:** the host has neither.

**Vendoring**, as every library here is:
- Put a pinned, prebuilt browser file under `vendor/<name>/`, with an entry (version, bytes, sha256) in
  `vendor/VERSIONS.json`, loaded by `loadVendor` at first use.
- CodeMirror 6 and anything else shipped only as ES modules: write a small `tools/vendor-<name>.js` that bundles it
  ONCE with esbuild (already a dev dependency) into one IIFE file that you commit. The live host never builds.
- Pyodide: vendor only the core runtime files and load them from `/vendor/pyodide/`. Add the hosts and `wasm`
  needs to the production CSP in `build.js` (`writeProductionCsp`) and `.htaccess`, and prove the CSP still holds
  (`tests/prod-csp.test.js`).

### 1.2 Ultra-lightweight: budgets the tests hold

- **Nothing in the public bundle.**
  - Each studio is its own bundle: add it to `AREAS` in `build.js`, and its route to `NGG_ROUTE_BUNDLES` in
    `app.jsx`, the one registry of which route needs which bundle.
  - `tests/bundle-split.test.js` must pass and must list the studio's entry component.
- **Studio code (not counting vendored libraries): at most 60 KB gzip each.**
  - Libraries load only when the studio opens: Fabric for Design; CodeMirror for Code, with Pyodide only on choosing
    Python; Tone.js and abcjs for Music.
  - Add each studio route to `tools/net-audit.js` `VISITS`. `tests/net-audit.test.js` then holds:
    - no duplicate downloads, and nothing failing;
    - the studio fetches only its own bundles.
- **Fast on a weak phone:** `node tools/perf-probe.js /studio/design` (6× CPU, 1.6 Mbps) must show the editor
  usable within 3 s on a warm cache. Record cold and warm figures in `docs/PERFORMANCE.md`.
- **Weak devices:**
  - Respect Lite mode: fewer effects, no canvas shadows, a smaller history.
  - Cap canvas resolution by `devicePixelRatio`.
  - Never redraw on every pointer move without `requestAnimationFrame`.

### 1.3 A professional-grade interface

- **One design system:**
  - Use the studios' closed token scales (`CLAUDE.md` §8): the dark press room, ONE amber accent on the live action,
    `.dsn-*` classes, four radii, one control height.
  - No value off the scales, and no chrome in inline styles.
- **Layout:**
  - A toolbar, the work area, and a properties panel that becomes a bottom sheet on phones.
  - Use container queries, not media queries, for panel widths.
- **The design tools a designer expects:**
  - layers (reorder, lock, hide, rename);
  - alignment and distribution;
  - snapping to guides and the grid;
  - text with real fonts (the self-hosted ones in `assets/fonts/`);
  - shapes, images (upload, with the existing photo/upload path), crop;
  - colour with swatches and hex;
  - opacity, stroke, corner radius;
  - artboard presets (A4, Instagram post and story, poster, slide);
  - undo/redo;
  - copy/paste and duplicate;
  - zoom to fit;
  - export to PNG, SVG and PDF.
- **Keyboard first:**
  - Every operation has a keyboard route (`CLAUDE.md` §9: nothing may require a drag): arrow-key nudge,
    shift for 10 px, shortcuts for each tool.
  - The studio prints its keyboard contract on screen.
- **Accessibility:**
  - `aria-label` on every icon button, and `aria-pressed` on toggles.
  - Live-region announcements for selection and save state.
  - 4.5:1 text contrast.
  - Escape closes panels and focus returns to where it was.
- **Three states everywhere:** loading, empty (a starter template), and an honest error with a retry.

### 1.4 Learning, practice, tests and exams

Build on what exists; do not make a second assignment system:
- assignments: `domain/assignments.php`, `AssignmentDesk`, `AsdHandIn`;
- the exam player: `LrnExam`;
- curriculum: `domain/curriculum.php`.

- **A studio file** is one JSON document per file:
  - `{ kind: "design" | "code" | "music", version, title, data }`, saved through the existing upload/media path;
  - autosaved locally (IndexedDB) every few seconds, and to the server on a debounce;
  - "Saved" and "Offline: saved on this device" are said on screen.
- **Assignment kinds:**
  - An instructor can set a studio assignment with a **starter file** and **criteria**.
  - The learner opens it in the studio and hands in through `AsdHandIn`, attaching the file plus a rendered preview
    (PNG for design, the source and its output for code, WAV or MP3 plus notation SVG for music).
- **Exam mode:**
  - A timed attempt with a visible clock.
  - Tools the instructor disables are hidden, not just greyed out.
  - Autosave every 10 s.
  - Submits by itself when time ends; a lost connection keeps the work locally and submits on reconnect.
  - The server records start and submit times and refuses a late submission with a named error.
- **Marking:**
  - The instructor sees the handed-in work in `AssignmentDesk` **drawn by the same renderer the learner used**,
    read-only (one renderer per artefact, never a second drawing).
  - A rubric score and a comment, and the work returned with feedback.
- **Code checks:** optional instructor tests, run in the sandboxed iframe or in Pyodide, never on the server.
  Show the learner which checks pass.
- **Capabilities** (`CLAUDE.md` §4): setting studio assignments needs `curriculum`. Learners need only to be
  members on the course.

### 1.5 The ID card templates must keep working

The current `/designer` also draws **ID card templates**, which the ID Card Studio prints. That contract is relied on
and must not break:
- the `card_templates` table, `schemaJson` / `publishedJson` with a recorded `version`;
- `tplToFabric`, `dsnRaster`, `tplPreflight` and the server preflight;
- `admin_ids_design_set`.

Either:
- keep card templates as a **document kind** of the new Design Studio that reads and writes exactly that schema,
  with preflight; or
- keep the template editor as its own staff-only mode.

Whichever you choose: `npm run test:designer`, `node tests/ids-print.test.js` and `node tests/ids-studio.test.js`
must pass, and a published template must print in the ID Card Studio exactly as before.

## 2. What "done" means

1. All three studios open from the production build at 390 px and 1280 px, with no console error, and do everything
   in §1.3.
2. A learner can:
   - open a studio assignment, make something, hand it in, and see it returned with feedback;
   - sit a timed exam that auto-submits.

   Cover both end to end in a new Playwright suite per studio, added to `test:all` and `package.json`.
3. **The same studio module is mounted, through `nggStudioMount`, in all of these:**
   - a Learn lesson step;
   - an exam question (timed, auto-submitting);
   - an assignment hand-in;
   - a marker's read-only review.

   Each is covered by a test, and a sweep proves no host carries its own copy.
4. **`docs/research/STUDIOS-RESEARCH.md`** exists, cites its sources, and its measured numbers match the libraries
   chosen.
5. The budgets in §1.2 are met and held by tests, with the figures recorded.
6. Every existing suite still passes, including:
   - `npm run test:designer`, `test:a11y`, `bundle-split`, `net-audit`, `people-bundle`, `perf-shell`;
   - the PHP suite, on SQLite and on MySQL (`npm run test:mysql`);
   - and any migration follows `CLAUDE.md` §3.
7. **Docs:**
   - `docs/ADMIN-GUIDE.md`: how an instructor sets a studio assignment or exam.
   - `docs/PERFORMANCE.md`: the figures.
   - `docs/HANDOFF.md`: an appended entry, never a rewrite.
8. Never claim a test passed without running it. Say which command, and what it printed.

## 3. Work in this order

1. Research (§0), committed; then reproduce and record the Design Studio's failures (§0.1).
2. The shared shell, file model, autosave and hand-in path, with the Design Studio on Fabric.
3. Exam mode and marking, through the hosts (Learn step, exam question, assignment, Lab), never a studio's own.
4. Code Studio.
5. Music Studio.

Each step is a commit that leaves every suite green.
