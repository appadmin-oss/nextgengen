# HANDOFF: NGG redesign v2 (public site, member and family portals, Learn/Labs, pets)

**For:** a Claude Code session in `appadmin-oss/nextgengen`.
**From:** the design session on the Claude Design canvas "NGG portals audit" (https://claude.ai/artifact/QqqCfa6YKLSp51RssELKT5), 15 Nov 2026.
**Read first:** the repo's `CLAUDE.md`. It wins over this file. Log any conflict you find in `docs/HANDOFF.md`.

This is the second version of the handoff. The first described the designs; this one is fitted to how the repo already turns designs into code. Everything marked **verified** was run against a copy of the repo on 15 Nov 2026.

---

## 0. Start here

1. Copy `repo/` over the repository root. It only **adds** files; it overwrites nothing.
2. Apply `patches/dc-compile.patch` with `git apply patches/dc-compile.patch` (§2).
3. Record the test baseline before changing anything: `npm run test:all`, plus `php api/tests/run.php` for the PHP count. `CLAUDE.md` §10 says pre-existing failures are facts to report.
4. Work through the phases in §4 in order. Commit after each one.

Suggested first prompt:

> Read CLAUDE.md and docs/redesign/HANDOFF-REDESIGN.md, apply the patch, record the baseline, then do Phase 1.

### What is in the bundle

| Path | What it is |
|---|---|
| `repo/docs/design/site/*.dc.html` | 10 public-site designs: home, Summer, Club, Anchor, Parents, Centres, Volunteer, Stories, About, Apply |
| `repo/docs/design/portals/*.dc.html` | Member portal v10 (three age bands, each with a desktop and a phone view), family portal v4 (desktop and phone), Learn v2, Labs v2, and two pet boards |
| `repo/docs/design/copy/*.txt` | Every visible string per design, in order. This is the copy deck and the input for each `*-subs.json`. |
| `repo/docs/design/tokens-v2.css` | Tokens, for the hand-written parts (pet card, shared shells) |
| `repo/assets/fonts/` | Epilogue 600 and Source Sans 3 (400–600), self-hosted, plus `fonts-v2.css` |
| `repo/assets/symbols/` | The owner's nine symbols (SVG, plus `syms.json` path data) and four lattice tiles (§3.3) |
| `repo/assets/photos-v2/`, `repo/assets/film/` | Five photos; the hero film and its poster |
| `repo/assets/pets/` | Base art, the pangolin growth stages, frame strips, in-between atlases, `data/*.json` |
| `repo/src/modules/pets/pet-motion.jsx` | The pet player: plain JS, one global, tested |
| `patches/dc-compile.patch` | The compiler change (§2) |
| `reference/screens/` | Every board rendered (desktop 1440, phone 390). The home page is captured viewport by viewport (`home/`) because it has sticky sections. |
| `reference/fidelity-report.txt` | Board vs compiled view, per design and width (§2.3) |
| `reference/pet-motion.mp4` | The pet player, recorded |
| `pets-demo/demo.html` | The player on its own. Run `python3 -m http.server` at the bundle root, then open `/pets-demo/demo.html`. |
| `tools/fidelity/` | Scripts that reproduce the fidelity report |
| `tools/pet-frames/` | The pipeline that made the pet frames (§6.8) |
| `tools/pattern/sym.py` | The symbol-lattice generator |

---

## Status (9 Dec 2026)

What is built, checked against the tree rather than remembered. Update this table when a phase moves.

| Phase | Design | State |
|---|---|---|
| 1 | compiler, fonts, assets | **Done.** `dc-compile` also decodes entities in text now (4.3 below). Assets copied to `assets/film`, `assets/photos-v2`, `assets/symbols`. |
| 2 | nine site pages (summer, club, anchor, parents, centres, volunteer, stories, about, apply) | **Done, 9 Dec**, subject to the Club and Apply merges noted in docs/HANDOFF.md. Each page has a compiled `src/modules/site2/<name>-v2-view.jsx` (`stories-v1`) and a controller `<name>-v2-app.jsx` on real data; the routes are `chrome: "own"`; `stories` is a new route. `site2-chrome.jsx` drives every design's `.hd` header (menus, focus trap, scroll lock, current-page mark). The navy band and footer carry `--focus-ring:#d0ff3a`. |
| 3 | home | **Done, 3 Dec.** `home-v9-view.jsx` (compiled) + `home-v9-app.jsx` (controller) + `site2-chrome.jsx` (shared site behaviour). Route `home` is `chrome: "own"`. Lighthouse not yet measured. |
| 4 | member v10 home | **9–13 desktop board done** (`mp10a-view.jsx`, shown to every member for now). **Phone home done by hand** for all three bands (`mp10-phone-home.jsx`, one component, a band picks the sections). **14–15 and 16–17 desktop boards not built** (`mp10b`, `mp10c`). |
| 5 | family v4 home | **Done, 13 Dec, as a hand-written view** (the 12 Dec handoff's route, not the compiled `fp4`/`fp4p` boards): `src/modules/family3/fp3-view-v2.jsx` over the same `fp3-app.jsx` controller, the default for everyone; `?design=v1` shows the old view. Money is the shared `Fp4Money` card. Instructor Portal v2 (`ip6-view-v2.jsx`) shipped the same day the same way. |
| 6 | Learn and Labs | **Learn done** (`ln2-view.jsx`, `ln2p-view.jsx`, used by `page-learn.jsx`). **Labs not built** (`lb2`, `lb2p`). |
| 7 | pets | **Started.** `domain/pets.php`, `pets/pet-motion.jsx`, `pets/pets-ui.jsx`, `PetMini` in the member home. §6.8 art still outstanding. |

### How the home was made real (the pattern for Phase 2)

- **Edit the design, never the generated view.** Bindings, links and removals go into `docs/design/site/home-v9.dc.html`; then `node tools/dc-compile.js docs/design/site/home-v9.dc.html HomeV9View hv9 src/modules/site2/home-v9-view.jsx`. The untouched original is not kept in the repo; `git log -p` on the design file shows each change.
- **No sample data on a live page.** Every demo is bound to an op or wrapped in a `{{ …Show }}` flag that hides it when nothing true exists. The controller's header comment in `home-v9-app.jsx` is the table of what each demo became.
- **The design's inline `<script>` blocks do not compile.** Their behaviour was ported by hand into `site2-chrome.jsx` (menus, focus trap, scroll lock `s2-lock`, greeting rotation, video pause, reveal/count, the footer mark's spin via `.s2-spin`) or the controller (pathway scroll, finder, countdown). The confetti burst (`data-burst`) has no element in the design and was not ported.
- **Images:** `<image-slot>` compiles to nothing; slots became `<img src="{{ … }}">`. The film poster (`assets/film/poster-v6.jpg`) has mock UI baked into the picture, so it is used only as the film's own poster and its gallery tile, never as a stage photo.
- **Checks that caught real faults:** axe at 1440 and 390 (a `<p aria-label>` → `.sr-only` text; white on the coral "Lead" chip, ~3:1 → navy ink); `build.test.js`'s undeclared-property check (`--r`, `--d`, `--i` from the design's CSS → fallbacks in the design); the prerender, which stalls 60s per page when the app crashes (a deleted `EventsBand` still exported).

## 1. Owner decisions (locked)

1. **One light look.**
   - **Do:** page background `#fafaf9`; white cards with a 1px `#ececea` border and one soft shadow.
   - **Don't:** no glass, no cream page, no 3D or tactile styling.
2. **Type.**
   - **Do:** Epilogue for headings, **weight 600 only**; Source Sans 3 for body text.
   - **Don't:** no Cormorant, no Unbounded, no Geist on redesigned screens.
   - Caveat Brush stays for the one hand-drawn accent on the home page.
3. **Afrocentric, but light.**
   - **Do:**
     - the owner's nine symbols as small eyebrow glyphs, one meaning tag per hero, and a faint organised lattice (§3.3);
     - a welcome chip that cycles every 3 seconds through "Ẹ káàbọ̀!", "Nnọọ!", "Barka da zuwa!", "Una welcome!" and "Welcome!", each with its `lang` attribute (`yo`, `ig`, `ha`, `pcm`, `en`).
   - **Don't:** nothing heavier.
4. **Motion is smart and clean.**
   - **Do:** scroll-driven reveals and pinned sections.
   - **Don't:** no progress tracker, no ticker, no tracks marquee, no background-colour shifts on scroll.
   - **Do:** a static default under `prefers-reduced-motion`.
5. **Hero film.**
   - **Message:** "School is what they MUST KNOW. NGG is what they CAN DO." The end card reads only "NGG is what they can do."
   - **Where:** inside the hero's photo frame, not full-bleed. Pause button always visible.
   - **Files:** `/assets/film/ngg-film-v6.mp4` and `poster-v6.jpg`.
6. **Kemi is retired.**
   - **Already done in these sources:**
     - removed from the home hero (the greeting chip stays);
     - on the 9–13 dashboard, replaced by the member's own pet (a `<dc-import name="PetMini">` slot, §4.5).
7. **Pets.**
   - **What:** chosen during dashboard onboarding (pangolin, tortoise, hornbill or lion cub) and **named by the member**.
   - **Care:** cared for through real NGG work; the pet grows, earns upgrades and gets seasonal outfits.
   - **Art:** the rounder, soft-shaded set only.
   - **Motion:** drawn frames with in-betweens, never a still image pushed around. Each animal moves like itself; they stand and dance.
8. **The family child switcher** is underline tabs, sleek, designed around five children. It must still work at the server's limit of **eight** (§4.6).
9. **Mobile follows Duolingo's methods:** one hero task, quick shortcuts, swipe rows, a bottom tab bar, a visible streak. Not Duolingo's 3D styling.

---

## 2. How designs become code here: `tools/dc-compile.js`

The repo already has the pipeline these designs need (`CLAUDE.md` and `docs/HANDOFF.md`):

1. **Design source:** a `.dc.html` design lives in `docs/design/…`.
2. **Compile:** `node tools/dc-compile.js <design> <ViewName> <prefix> <out.jsx> [subs.json]` writes a markup-only view, and writes its static styles as classes into `styles-app.css`.
3. **Controller:** builds the values object `v` from real ops (see `mp9-app.jsx` and `fp3-app.jsx`).
4. **Sample data:** a `*-subs.json` maps the design's sample copy to `{{ paths }}`.

Every file in `repo/docs/design/` is written for this pipeline. **Do not retype the markup by hand.** `docs/HANDOFF.md` records that retyping is how fidelity was lost last time.

### 2.1 Why the patch is needed (verified)

Before the patch, the compiler lost three things these designs depend on:

| Problem | Effect | Fix in the patch |
|---|---|---|
| `@container` and `@supports` blocks were dropped. Only `@media` was kept. | Every responsive layout collapsed. `CLAUDE.md` §11 requires container queries for panels. | Conditional groups are parsed by brace depth (they can nest) and kept. |
| Only the first `<style>` in the helmet was read | The home design (4 style blocks, the first empty) lost all its CSS | All helmet styles, joined in order |
| Base rules were emitted after the inline-derived classes, and `!important` was stripped | A base rule beat what was an inline style in the design. Responsive overrides lost to inline values. | An **opt-in** per design: `<meta name="dc-cascade" content="design">`. Base rules go before the classes; rules inside `@media`/`@container`/`@supports` go after them, under the real root class. |

**End to end (verified):** on a clean copy of the repo, the bundle was copied in, the patch applied, three designs compiled, and `node tests/no-important.test.js` passed (829 files).

**No regression (verified):** with the patch, all eight existing designs (club v3, community v3, family v3, instructor v6, member v9, mentor v15, student directory, summer v3) compile to byte-identical views and an identical `styles-app.css`, except for the "Re-run" path in each header comment. Re-run them yourself after applying the patch and diff before committing.

### 2.2 What was done to the sources so they compile cleanly

- Assets point at real repo paths. The logo uses the existing `/assets/logo.png`; it is the same mark.
- The large inline SVG tiles became `/assets/symbols/lattice-*.svg`. The generated CSS per site page dropped from about 118 KB to about 15 KB. The home design's embedded copy of the Phosphor icon CSS (163 KB) is removed; the site already loads `/vendor/phosphor/phosphor.css`.
- **Zero `!important`.** `tests/no-important.test.js` scans `docs/**/*.dc.html`.
- Rules aimed at a design's own top element (for example `.pg{…container-type…}`) were moved onto that element. The compiler scopes base rules to the root's descendants, so they would never match.
- Attributes are all double-quoted. The compiler's parser printed an unquoted `class=mut` as text.
- Each design carries the `dc-cascade` opt-in.
- Vocabulary is fixed per `CLAUDE.md` §5 and §11:
  - "summer student" → "Summer School" / "participant";
  - Anchor's "cohort" → "intake";
  - "Top 15% of cohort" → "Top 15% of members your age";
  - "Ask Kemi" → "Ask the Helper";
  - "companion" → "pet" (§6.1 explains why).

### 2.3 Fidelity (verified): `reference/fidelity-report.txt`

Each design was compiled with the patched tool, rendered by React 18 with only the generated CSS and the self-hosted fonts, and compared pixel by pixel with the board as drawn at 1440, 1024 and 768 (phones at 390).

- **Matches:** every site page except home, both family views, all of Learn and Labs, and the 14–15 and 16–17 portals are within **0.5%**, with identical heights at every width.
- **Expected differences:**

| Design | Diff | Why |
|---|---|---|
| Home | 6–31% | The design is values-driven (`{{ headline }}` and similar). It cannot match until its controller exists (§4.3). |
| 9–13 portal | 3–7% | Kemi was replaced by the `PetMini` slot on purpose |
| Pet rig board | 3–4% | A spec board whose demo runs on a script; it is not a screen to compile |

Reproduce with `tools/fidelity/` (`fidbuild.py` compiles, `fidshot.js` screenshots). Edit the paths at the top of each.

### 2.4 Compile table

Prefixes are short and unique per design. Two designs must never share a prefix; their generated blocks would overwrite each other in `styles-app.css`.

| Design (`docs/design/…`) | View | Prefix | Out file |
|---|---|---|---|
| `site/home-v9.dc.html` | `HomeV9View` | `hv9` | `src/modules/site2/home-v9-view.jsx` |
| `site/summer-v2.dc.html` | `SummerV2View` | `ssu2` | `src/modules/site2/summer-v2-view.jsx` |
| `site/club-v2.dc.html` | `ClubV2View` | `scl2` | `src/modules/site2/club-v2-view.jsx` |
| `site/anchor-v2.dc.html` | `AnchorV2View` | `san2` | `src/modules/site2/anchor-v2-view.jsx` |
| `site/parents-v2.dc.html` | `ParentsV2View` | `spa2` | `src/modules/site2/parents-v2-view.jsx` |
| `site/centres-v2.dc.html` | `CentresV2View` | `sce2` | `src/modules/site2/centres-v2-view.jsx` |
| `site/volunteer-v2.dc.html` | `VolunteerV2View` | `svo2` | `src/modules/site2/volunteer-v2-view.jsx` |
| `site/stories-v1.dc.html` | `StoriesV1View` | `sst1` | `src/modules/site2/stories-v1-view.jsx` |
| `site/about-v2.dc.html` (rebuilt 16 Nov from the live 2040 brief with an editorial layout; bind its lists to `formation.jsx`) | `AboutV2View` | `sab2` | `src/modules/site2/about-v2-view.jsx` |
| `site/apply-v2.dc.html` | `ApplyV2View` | `sap2` | `src/modules/site2/apply-v2-view.jsx` |
| `portals/member-portal-v10-913.dc.html` | `Mp10aView` | `mp10a` | `src/modules/member10/mp10a-view.jsx` |
| `portals/member-portal-v10-913-phone.dc.html` | `Mp10apView` | `mp10ap` | `src/modules/member10/mp10ap-view.jsx` |
| `portals/member-portal-v10-1415.dc.html` | `Mp10bView` | `mp10b` | `src/modules/member10/mp10b-view.jsx` |
| `portals/member-portal-v10-1415-phone.dc.html` | `Mp10bpView` | `mp10bp` | `src/modules/member10/mp10bp-view.jsx` |
| `portals/member-portal-v10-1617.dc.html` | `Mp10cView` | `mp10c` | `src/modules/member10/mp10c-view.jsx` |
| `portals/member-portal-v10-1617-phone.dc.html` | `Mp10cpView` | `mp10cp` | `src/modules/member10/mp10cp-view.jsx` |
| `portals/family-portal-v4.dc.html` | `Fp4View` | `fp4` | `src/modules/family4/fp4-view.jsx` |
| `portals/family-portal-v4-phone.dc.html` | `Fp4pView` | `fp4p` | `src/modules/family4/fp4p-view.jsx` |
| `portals/learn-v2.dc.html` | `Ln2View` | `ln2` | `src/modules/learn/ln2-view.jsx` |
| `portals/learn-v2-phone.dc.html` | `Ln2pView` | `ln2p` | `src/modules/learn/ln2p-view.jsx` |
| `portals/labs-v2.dc.html` | `Lb2View` | `lb2` | `src/modules/mathslab/lb2-view.jsx` |
| `portals/labs-v2-phone.dc.html` | `Lb2pView` | `lb2p` | `src/modules/mathslab/lb2p-view.jsx` |
| `portals/pets-onboarding-v1.dc.html`, `pets-rig-v1.dc.html` | **reference only** | n/a | n/a. Build the pet UI by hand (§6.6). |

The compiler does not create folders: `mkdir -p` the output folder first. Every new file goes into `build.js` `ORDER` **and** `index.html`, in the same order (`validateOrderAgainstIndex()` enforces this). It must load after `src/modules/dc/dc-runtime.jsx` and before the controller that uses it. Add the compile command to the generated file's header, as the existing views do.

### 2.5 Sample data becomes real data

For each design, start a `*-subs.json` from `docs/design/copy/<name>.txt`. Every name, date, count, amount and status in the copy deck is sample data; map it to a `{{ path }}` the controller fills.

- A key that no longer exists in the design is a compile error. That is the safeguard against sample text returning to a live page.
- Lists become `<sc-for list="{{ … }}" as="…">` in the design file itself. Edit the design, not the generated view, then recompile.

---

## 3. Design system pieces outside the compiler

### 3.1 Fonts

1. Append `repo/assets/fonts/fonts-v2.css` to `assets/fonts/fonts.css`. The compiler drops `@font-face`; the site's `fonts.css` owns the faces.
2. The subsets are latin, latin-ext and vietnamese. Vietnamese carries U+1EB9 ẹ, U+1ECD ọ and the combining tone marks, so **Yoruba renders in the brand font (verified with fontTools)**.
3. Source Sans 3 is one variable file per subset (`font-weight: 400 600`). Epilogue ships at 600 only.
4. Both fonts are under the SIL Open Font License; add them to the third-party notices.

### 3.2 Tokens

`docs/design/tokens-v2.css` defines the `--v2-*` tokens for hand-written CSS (the pet card, any shared shell). The compiled views carry their own values, which match these tokens.

### 3.3 The symbol pattern (updated 15 Nov at the owner's request)

**Lattice:** a half-drop lattice of the nine symbols:

- every glyph the same optical size, centred in a 72px cell;
- odd rows shifted half a cell;
- no symbol next to itself;
- a small dot between neighbours in a row.

**Tile:** 216×432 px, `background-size: 216px 432px`. Files: `lattice-ffffff-006.svg` (on navy) and `lattice-0c1432-005.svg` (on light).

**Where it shows:**

| Surface | Treatment |
|---|---|
| Footer | A `::before` layer with a radial mask from the top-right corner (900×420 px, or 320×300 px on phones). It fades out before the brand text and the link columns. |
| CTA band | A right-edge mask |
| Light `.pat` | A centre mask |

**Regenerate:** `tools/pattern/sym.py` makes the tiles. Keep any change subtle: the owner asked for "less visible, organised".

---

## 4. Phases

Every phase finishes with the repo's routine:

- `node build.js`;
- `php api/tests/run.php`;
- the suites the change touches, by name: `test:routes`, `test:ui`, `test:family`, `test:a11y`, `test:contrast`, `test:noimportant`;
- `npm run test:all` before pushing;
- `npm run test:mysql` where SQL changed.

Also update the docs (`docs/ADMIN-GUIDE.md` where staff-facing; append to `docs/HANDOFF.md`). **Never claim a suite passed without running it.**

### 4.1 Phase 1: compiler, fonts, assets

- **Do:**
  - apply the patch;
  - add the fonts;
  - copy the assets;
  - recompile the eight existing designs and confirm no diff.
- **Done when:** the build passes; the `no-important` and `contrast` suites pass; the existing portals look unchanged.

### 4.2 Phase 2: public site pages

- **Do:**
  - compile the nine non-home site designs (§2.4);
  - in each `page-*.jsx`, render the view with values from the data the page already loads;
  - keep every existing data hookup and form endpoint (Summer search, Centres directory, the `/join` flow through `goApply`).
- **Routes:** `stories` is new. Add it to `ROUTES` in `app.jsx` and nowhere else. Apply maps to the `join` route; Volunteer to `ngg-volunteer`, with the `volunteers` landing kept.
- **Header and footer:** they are in every site design. Their behaviour lives in one shared site-chrome controller:
  - the `<details>` dropdowns close on Escape and on an outside click, with focus returned to the trigger;
  - the mobile menu traps focus and locks scroll;
  - Sign in is a chooser (parent → `/family`, member → `/dashboard`, mentor or staff → `/mentor`).
- **Done when:** each page matches its screenshot at 1440, 1024, 768 and 390; the `routes` and `a11y` suites pass.

### 4.3 Phase 3: home (`page-home.jsx`)

- **Controller:** the design is values-driven. Its own logic is the `class Component` in the design's `<script type="text/x-dc">` (`renderVals()` plus handlers, about 46 KB). Port it to a controller on real data, as `fp3-app.jsx` did for the family portal.
- **Values to source:**
  - stats: members, centres, missions this term, attendance last Saturday;
  - the persona and headline set;
  - pathway stages;
  - crafts;
  - the finder's age, interest and centre data (the design used a Nigerian-states list from a scratch script; use the centres directory the site already has);
  - stories;
  - events;
  - the quote of the week (`src/modules/qow` exists: reuse it);
  - the newsletter (use the existing subscribe op, or say none exists).
- **Motion:** scroll-driven CSS with `@supports` and reduced-motion guards (now kept by the compiler); the film pauses off screen.
- **Done when:** it matches `reference/screens/home/*` and Lighthouse mobile performance is ≥ 85 (throttled).

### 4.4 Phase 4: member portal v10, the home screen (`/dashboard`)

**Scope.** The v10 boards redesign **the Today/home screen only**. Every other member-portal section (Mentor, Growth, Results, the weekly Companion verdict, Learn, Saturday, Journal, Money, Records…) keeps rendering `Mp9View` until it is redesigned.

**Steps:**

1. In `mp9-app.jsx`, for the `today` section, render the age band's v10 view instead.
2. **Band:** compute it from `members.dob`. Ages 9–13 → `a`; 14–15 → `b`; 16 and over → `c`. If the date of birth is missing, use `b`.
3. **Desktop or phone view:** choose by the portal container's width, not the viewport: the phone view below 760px.
4. **Values:** fill them from the reads `MP9_NEED.today` already makes (`today`, `dash`, `mine`, `chat`, `form`, `mom`, `jm`, `circle`). The cards map onto these:
   - mission and streak: `member.today` and `dash`;
   - mentor: `chat` and `mine`;
   - mood check-in: `journal.mine.mood`;
   - courage dare: `mp9.dare` in `member_state`;
   - Saturday timeline: the public formation;
   - proverb: `qow`.

**Done when:**

- the `dashboard-routing`, `member-v9`, `ui` and `a11y` suites pass;
- the three bands are tested with seeded dates of birth;
- there is no layout shift at the 1040px container reflow.

### 4.5 The `PetMini` slot

Both 9–13 views contain `<dc-import name="PetMini" size="92|64">`. Register `v.dcImports.PetMini = props => h(CompanionPet, { size: +props.size, small: true })` (component in §6.6). Until a member has adopted a pet, render nothing there; the card still lays out.

### 4.6 Phase 5: family portal v4, the home screen (`/family`)

**Scope.** As with the member portal, the v4 boards are the **Today** screen and the **child switcher**. Other `fp3` sections keep rendering.

**Keep `fp3`'s rules:**

- the URL is the state (`?child=&view=&sub=`);
- `[` and `]` switch child;
- the last child is remembered in `localStorage` (`ngg.family.child`);
- every write goes through an op and reports a refusal in words.

**Child switcher:**

- **Pattern:** `role="tablist"` underline tabs, 52px high, `scroll-snap`, no scrollbar.
- **Tabs:**
  - "Everyone" first, with a live "N of M in";
  - then one tab per child: initials avatar, name, and a status dot with text (In 8:41 / Not in yet / Excused / No session).
- **Keyboard:** roving `tabindex`; arrows, Home and End.
- **Scale:** the server allows **up to eight children** (`too_many_wards`), so seed eight in the test. Tabs past the visible width scroll, with a right-edge fade.

**Today:**

- **Presence:** "Is she there?", with "She's away" (marks the day excused) and "Call centre".
- **"Needs you".**
- **KPIs:** one hairline strip.
- **Mentor's note**, with Reply.
- **"How she's growing":** four 5-segment bars, This term / Last term.
- **What she's learning.**
- **Coming up.**
- **Fees:** the server's `fees3` view only, never client arithmetic.
- **Check-in texts:** a toggle.
- **Pet line:** mood only, approved name only (§6).

**Done when:** the `family` and `a11y` suites pass with 1, 5 and 8 children.

### 4.7 Phase 6: Learn and Labs

- **Learn:** compile the Learn views; the controller uses the curriculum reads already in `page-learn.jsx`.
- **Labs** (`/study/lab`): restyle only. Maths Lab logic, certificates and ops are untouched (`docs/MATH-LAB-PLAN.md`).
- **Done when:** `learn-app`, `labs-client`, `mathlab-e2e` and `a11y` pass.

### 4.8 Phase 7: pets (§6)

---

## 5. Accessibility and performance

The floor in `CLAUDE.md` §9 applies to everything here:

- 4.5:1 text contrast;
- an `aria-label` on every icon-only control, `aria-pressed` on toggles;
- Escape closes menus and returns focus;
- live regions for counts;
- loading, empty and honest-error states with a retry;
- layout in CSS, not inline.

**Performance budgets:**

- mobile LCP < 2.5 s on home;
- film ≤ 2 MB with `preload="metadata"`;
- responsive WebP or AVIF photos;
- only the active pet's art loads.

---

## 6. Pets

### 6.1 Naming: call it "pet", never "companion"

`companion` already means the **weekly assessment** in this repo:

- `api/_lib/domain/companion.php` and its table, `member_assessments`;
- the ops `member.companion`, `admin.companion.board` and `admin.companion.assess`;
- the "Companion" section of the member portal.

A second "companion" would collide in code, ops and the member's own menu. So:

- table `member_pets`;
- domain `domain/pets.php`;
- ops `pet.*`;
- module `src/modules/pets/`;
- UI copy "your pet".

The boards already say "pet".

### 6.2 Product rules (owner-approved)

**Onboarding (dashboard onboarding, step 2 of 4):**

1. **Choose:**
   - Pangolin: "Gentle outside, tough inside";
   - Tortoise: "Patient and clever, like Ìjàpá";
   - Hornbill: "Bold, loud, sees far";
   - Lion cub: "Brave and loyal".
2. **Name it:** up to 16 characters; changeable once a term. **Staff approve the name before anyone else sees it;** until then, others see the species.
3. **Meet it.**

**Care is real work:**

| Meter | Filled by |
|---|---|
| Fed | Finishing a lesson |
| Happy | A mission or a courage dare |
| Rested | The daily mood check-in |

- **Grow** counts Saturdays attended.
- **Effort:** about two minutes a day, Sundays off.

**Kind, not punishing:**

- It never dies, gets ill or leaves.
- After 3 care-free days (Sundays not counted) it is **sleepy**. One action wakes it, and no progress is lost.
- No guilt messages and no late pushes.

**Growth stages:**

| Stage | When | Unlock |
|---|---|---|
| Hatchling | First Saturday | n/a |
| Young | After 4 Saturdays | Coral beads |
| Grown | End of first term | Ankara head tie |
| Elder | Finishing Anchor 12 | Gold pin |

**Upgrades and outfits:**

- Upgrades are earned, never bought.
- Seasonal outfits come with a one-time greeting. The member can take the outfit off.

| Season | Dates | Outfit | Greeting (`lang`) |
|---|---|---|---|
| Independence Day | 1–7 Oct | Green-white-green sash | "Happy Independence Day, Naija!" (`en`) |
| Christmas | 20 Dec–1 Jan | Knitted scarf | "Ẹ kú ọdún! Merry Christmas!" (`yo`) |
| Eid / Sallah | A week from dates staff set (Eid moves every year) | Green and gold gele | "Barka da Sallah! Eid Mubarak!" (`ha`) |
| Children's Day | 27 May–2 Jun | Party hat | "Happy Children's Day!" (`en`) |

- **The greeting plays once a day per member,** on the first dashboard visit in the season: a groove or dance plus the greeting bubble. Store the day already greeted per member, not per device.
- **Never an every-visit hello.**
- **Eid dates** are a staff setting (a new `pet.seasons` row, or the existing programme settings); never hard-code them.

### 6.3 Data: one table; derive the rest from tables that exist

**Migration** (the three-edit rule; `NGG_SCHEMA_TARGET` was 231 when this was written, so check it):

```sql
CREATE TABLE member_pets (
  memberId TEXT PRIMARY KEY,            -- one pet per member
  species TEXT NOT NULL,                -- pangolin|tortoise|hornbill|lion
  name TEXT NOT NULL,                   -- ≤16 chars, trimmed, no control chars
  nameStatus TEXT NOT NULL DEFAULT 'pending',   -- pending|approved|rejected
  nameDecidedBy TEXT, nameDecidedAt TEXT, nameChangedAt TEXT,
  equipped TEXT NOT NULL DEFAULT '[]',          -- JSON: unlocked item ids worn
  outfitsOff TEXT NOT NULL DEFAULT '[]',        -- seasonal outfits the member took off
  createdAt TEXT NOT NULL, updatedAt TEXT NOT NULL
);
```

**Meters, mood and stage are computed on read and never stored**, from tables the repo already writes:

| Meter | Source (last 3 programme days, Sundays excluded) |
|---|---|
| Fed | `curriculum_progress.completedAt` (`status = 'completed'`) |
| Happy | `member_progress.submittedAt` (missions), or the `member_state` row `mp9.dare` with stage `reflect` (its `updatedAt`) |
| Rested | `journal.occurredOn` where `mood` is set (`journal.mine.mood`) |
| Stage | `attendance` rows for the member (Saturdays attended), plus Anchor 12 completion for Elder |

No hooks are needed in the lesson, mission or journal code, so nothing can drift. Use one grouped query per source, never one per day; `companion_metrics()` shows the pattern.

### 6.4 Ops (`domain/pets.php`, added to the bootstrap list and registered in `backend_dispatch()`)

| Op | Who | Does |
|---|---|---|
| `pet.get` | member (self) | The pet, computed meters, mood, stage, unlocks and the active seasonal outfit |
| `pet.adopt` | member, once | Takes `species` and `name`; the name starts `pending` |
| `pet.rename` | member, once a term | Sets the name back to `pending` |
| `pet.equip` | member | Equip or unequip unlocked items; remove a seasonal outfit |
| `admin.pets.names` / `admin.pets.names.decide` | staff with `people` | Name approval queue. Centre-scoped per `CLAUDE.md` §4. No new capability. |

Extend the family child summary with `petSpecies`, `petName` (approved only) and `petMood`. Pending names never leave `pet.get`.

### 6.5 The player (`src/modules/pets/pet-motion.jsx`): ship as is

**How it works:**

- **Frames:** drawn frames, cut out and aligned on one foot baseline.
- **Strips:** `/assets/pets/frames/<species>-a|d|s.webp`, 8 cells of 380×360 each.
- **In-betweens:** four optical-flow in-betweens per pose change, from `/assets/pets/inbetweens/<species>.webp`, eased per animal and blended every frame, so there are no cuts.
- **Springs:** follow-through (lean, stretch on rise, squash on landing, breathing).
- **Data:** `/assets/pets/data/{moves,tweens,cxy,anchors}.json`.
- **Sleepy:** `<species>-z.webp` is the resting pose with the eyes closed (painted lids), so a sleepy pet really sleeps.
- **Seasonal outfits, drawn in code:**
  - Children's Day: party hat;
  - Eid / Sallah: green and gold gele;
  - Christmas: knitted scarf;
  - Independence Day: green-white-green sash (a rosette and ribbon on the tortoise, which mostly stands on four legs).

  `anchors.json` holds each frame's eye line, eye spacing and crown height. Anchors are blended through the in-betweens, and the outfit fades out on frames with no face (the pangolin's ball, the lion's tumble).

**API:**

```js
const pm = NGGPetMotion.create(canvas, { species, base: "/assets/pets/", data: { moves, tweens, cxy } });
pm.play("idle" | "notice" | "nod" | "happy" | "eat" | "sleepy" | "celebrate" | "dance" | "groove");
pm.react("lesson" | "mission" | "streak" | "stage");   // never the same big move twice
pm.setSpecies(s); pm.on((evt, detail) => {}); pm.destroy();
pm.setOutfit("christmas" | "independence" | "eid" | "childrens" | null);
pm.greet("christmas");   // outfit on, a groove or dance, and a 'greet' event with { text, lang }
NGGPetMotion.seasonFor(new Date(), { eid: ["2027-03-10", "2027-05-17"] });   // which season is on today, or null
```

**Timing per animal:**

| Animal | Rhythm |
|---|---|
| Tortoise | Slow, long holds |
| Hornbill | Snaps between poses and holds |
| Lion cub, pangolin | Springy |

**Built in:**

- pauses off screen and in hidden tabs;
- reduced motion holds the resting pose;
- only the active species loads; the atlas loads lazily.

Skip the atlas when `navigator.deviceMemory < 2` or `saveData` is set; the player falls back to eased cross-fades.

### 6.6 UI to build by hand (from boards 27 and 28)

**Components** (in `src/modules/pets/`, CSS classes in `styles-app.css` from the `--v2-*` tokens):

- `CompanionPet`:
  - holds `<canvas role="img" aria-label="Bisi the pangolin, thriving">`;
  - creates the player in an effect and calls `destroy()` on unmount;
  - `react(kind)` fires on op successes.
- `PetCard`:
  - stage area (24px radius, a gradient from `#f3efe4` to `#fafaf9`);
  - name and mood chip;
  - three meters, each with a text "what fills it" row;
  - growth progress.
- `PetOnboarding`: the three phone screens on board 27.
- Upgrades grid (Equipped / Unlocked / Locked; locked is greyscale at 45%) and the seasonal list.

**Reactions:**

| Event | Reaction |
|---|---|
| Lesson done | `eat` or `nod` |
| Mission | `happy` |
| 7-day streak | `celebrate` |
| New stage | `groove` |
| Sleepy | Shown when the mood is sleepy |

Meters and mood must also be **text** in the card; the canvas is decorative-plus-label.

### 6.7 Tests to add (wire them into `test:all`)

**PHP:**

- adopt once;
- name rules;
- a pending name is hidden from family and public reads;
- rename once a term;
- meters from seeded rows, including the Sunday exclusion;
- sleepy after 3 programme days;
- stage from attendance;
- the approval gate (`people`, centre scope);
- equip only what is unlocked.

**Browser:**

- adopt and name;
- the card renders;
- a reaction plays with no console errors;
- reduced motion shows the base frame;
- the family summary shows only an approved name.

### 6.8 Art still to make (the OpenAI credits ran out)

- Standing celebration sheets for all four species. The prompt is `tools/pet-frames/prompts.py`, `F2['c']`.
- A standing groove for the pangolin and hornbill (`F2['s']`). Until then, `groove` uses their dance sheets, which already stand.
- Growth stages for the tortoise, hornbill and lion cub.
- Generated seasonal outfit art, to replace the code-drawn outfits. Prompts and steps are in `tools/pet-frames/outfit_prompts.md`.

**Pipeline:**

1. Generate: `gen_openai_image.py` (`gpt-image-1.5`, a 4×2 grid on white).
2. Cut and align on the feet: `cut2.py`.
3. Add moves to `moves.json`.
4. Rebuild the in-betweens: `atlas.py`.

The scripts carry the design session's paths; edit them first. The key comes from the environment only; **never commit one.**

---

## 7. Open items (defaults in brackets)

1. **Stories:** [a new `stories` route], or fold it into `community`.
2. **Mixed looks:** v10/v4 home screens beside v9/v3 inner screens (Geist, older palette). [Accept for now; restyle the inner screens next], or hold the release until they are redesigned.
3. **Sidebar wordmark:** the portal sidebar wordmark uses Bricolage Grotesque 700 (already self-hosted). [Keep it for the wordmark only.]
4. **Newsletter:** the home "See you Saturday" letter needs a subscribe op. [Use an existing one if the repo has it; otherwise hide the form, rather than show a control that cannot act (`CLAUDE.md` §11).]

When finished, append a dated entry to `docs/HANDOFF.md`: what shipped, the test counts, and what remains from §6.8 and §7.
