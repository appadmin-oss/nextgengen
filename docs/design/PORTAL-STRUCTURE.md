# NGG portal structure: one app per person

Status: steps 2 (the member shell), 3 (one Today, one Week) and 4 (Learn) built, 22–23 Dec 2026, on today's addresses (§9.4). The rest is proposal. Owner decisions are in §9.
Companion canvas (clickable child and parent prototypes, the component kit): the "NGG one app:
proposed structure" artifact.

## 1. The problem, measured

A child's week is spread across **seven separate apps**, each with its own shell, menu, colours
and words. Every hop between them is a full page reload into a different bundle.

| App | Where | Menu |
|---|---|---|
| Portal | `/dashboard` (`Mp9Portal`) | Home · Missions · Learn · Mentor · Progress · Community · Opportunities · My Genius ID · Help; phone: 4 + **Me** |
| Learn | `/learn/*` (`LearnApp`) | This week · My courses · Timetable · School · Review · Notes · Helper · Labs · Portfolio · My pet · Back to My NGG; phone: 4 + **More** |
| Study tools | `/study/*` (`ToolsApp`) | Today · Labs · Revise · Tools, then inside a Lab: Home · Map · Courses · Certificates · Progress · Exams |
| Timetable | `/timetable` | its own maker and "My week" wizard |
| Journal | `/journal/` (separate PWA) | Journey · Focus · Growth · You, dark purple theme |
| Community | `/community` | its own |
| Studio | `/studio/design` | its own (and titled the same as the staff `/designer`) |

What a child and a parent actually feel, most painful first:

1. **Seven apps for one child.** Moving between them is `location.assign`, not navigation.
2. **Lessons live in Learn, homework lives only in the Portal** (`mp9-more.jsx` lessons screen).
3. **Five timetables**: `/dashboard/timetable`, `/learn/timetable`, `/timetable`, `/timetable?easy=1`, classic `DashTimetable`.
4. **Five homes**: Portal Today, Learn This week, School This week, Study Today, Journal Journey.
5. **One word, several meanings**: *This week* (3 places), *Progress/Growth*, *Review* (questions, flashcards, staff desk), *Curriculum* (Club lessons vs the national syllabus), *Missions*.
6. **Child and parent use different words for the same fact**: Progress vs Growth, My requests vs Messages, Saturday vs Saturdays.
7. **Phone menus hide most places**, behind *Me* in one app and *More* in the other, organised differently.
8. **The look changes on every hop**: white portal, `#fafaf9` Learn, dark purple Journal, Study's own tokens. The portal's per-area colours (`MP9_AREA_OF`) no longer match its own menu.
9. **"Labs" opens two different pages** (`/study/labs` from the Portal, `/study/lab` from Learn).
10. **Ten sign-in doors.**

Seen in the running app (22 Dec, a seeded JSS 1 member, 390px wide): Learn → School shows two
menus at once, School's tabs (This week · Curriculum · My school · My plan) above Learn's bar
(This week · Courses · Review · Helper · More), with "This week" in both. A Maths Lab page carries
Study's four tabs plus the Lab's six. The family app's bar reads Today · Saturdays · Growth ·
Fees · Messages while the child's says Progress.

Underneath it, the design system has fragmented:

- 181 CSS class prefixes in `styles-app.css` (115 more in `styles.css`). The member portal alone uses 9 (m9, m9x, m9c, m9n, mpc, mph, mpg, mpj, mp10a); Learn uses 7.
- **41 button classes, 57 card classes, 45 tab/tab-bar classes, 82 empty/error/state classes**, 43 toast/modal/drawer/sheet classes, 25+ sheet/drawer/dialog components.
- 21 views compiled from `.dc.html` emit 6,675 lines of generated CSS with 4,934 hashed class names and **4,366 hard-coded colours** (183 distinct). The controllers add 3,542 more in `.jsx`.
- Dead compiled views still ship: `nggDesign()` defaults to v2, so `fp3-view.jsx` and `ip6-view.jsx` are bypassed by their hand-written `-v2` twins.

None of this is anyone's single mistake. It is what happens when each surface gets its own
redesign: every portal was built well on its own terms, and the terms never met.

## 2. How professionals solve this

| Rule | Source |
|---|---|
| One app shell for every role; the role decides which destinations appear, not which app you are in. | GOV.UK service navigation; Canvas, Google Classroom, Khan Academy |
| **3–5 destinations** in a phone bar, up to 7 in a desktop rail. Beyond that is a design problem, not a "More" menu. | Material 3 navigation bar/rail; Apple HIG tab bars |
| Visible navigation is used about twice as much as hidden navigation (48% vs 27% on desktop). | Nielsen Norman Group, *Hamburger menus and hidden navigation* |
| Sub-navigation: under 6 items, tabs or an accordion; 6–15, a section menu; over 15, a landing page. | NN/g, *Local navigation* |
| "You are here" everywhere: `aria-current`, the nav label equals the page `<h1>`, breadcrumbs two levels down. | NN/g; GOV.UK breadcrumbs |
| Site navigation is links in a `<nav>`; ARIA `menu` is only for action menus. | W3C WAI-ARIA Authoring Practices (APG) |
| A parent sees the child's own pages, read-only, plus parent-only actions; never a parallel app with other words. | Khan Academy parent view; Seesaw family app |
| Three layers of tokens: raw values, meaning, component. Screens read only the meaning layer. | GitHub Primer, Atlassian Design System |
| Build a small set of components that follow the APG keyboard contracts; use native `<dialog>`, `popover`, `<details>` where they do the job. | W3C APG; MDN |
| Design for age bands (6–8, 9–12, 13–18): large targets, short sentences, nothing that requires a drag; never assume a teen is tech-savvy. | NN/g children's UX research |
| Default every child setting to private; no guilt or loss-framed nudges; show the child when an adult can see their activity. | ICO Age Appropriate Design Code, standards 7, 11, 13 |
| Migrate one portal at a time from an interface inventory, behind the same URLs. | Brad Frost, *Interface inventory*; Martin Fowler, *Strangler fig* |

Code we can use without a bundler or an npm runtime dependency (CLAUDE.md §1):

- **GOV.UK Frontend** (MIT): service navigation, tabs, task list, error summary. Read for markup and behaviour; hand-port into `ngg-` classes.
- **Open Props** (MIT): one CSS file of sizes, radii and shadows, to seed the raw layer.
- **W3C APG examples** (W3C licence): the exact keyboard behaviour for tabs, disclosure, dialog, menu button and combobox.
- **shadcn/ui and Radix** (MIT) are references only: they need Tailwind or npm, so we read them, never install them.

## 3. The proposed structure

### The child: five places, every screen

| Place | Holds | Replaces |
|---|---|---|
| **Today** | Today (study hour, next lesson, homework due, Saturday) · **Week**, the one timetable | Portal Home, Learn This week, Study Today, Journal Journey, classic Overview; all five timetables |
| **Learn** | Courses (with their homework inside) · Review · Labs · Notes | Learn app, Portal Lessons, Study Labs/Revise/Tools, flashcards as a place |
| **School** | Study hour · Curriculum · My school · Results & plan | Learn → School (built this month), Portal → School results |
| **Club** | Saturday · Mentor · Projects · Opportunities | Missions, Mentor, Community, Opportunities |
| **Me** | Progress · Journal · Genius ID · Help | Progress, Journal app, My Genius ID, Help/My requests, Settings |

A rail on a computer, a bar on a phone, **the same five in both**, with no *More*. Each place has
at most four tabs, and every tab is its own URL, so a link or a refresh opens the right one.
Study tools (focus timer, typing) become actions inside Today and Learn, not a place.

### The parent: the same words

| Place | Is |
|---|---|
| **Today** | The child's Today, read-only, with what needs the parent first |
| **School** | The child's School pages, read-only, plus excuse a day, sign a plan, upload a report |
| **Club** | Attendance, mentor, **Progress** (not "Growth") |
| **Fees** | Parent only |
| **Messages** | Includes the same Requests list the child sees under Help |

The child sees a line on every page an adult can see: "Your parent can see School and Club."

### Staff

The Control Room, `/club-admin`, `/summer-admin`, `/mentor` and `/instructor` move onto the same
shell after the child and parent are done. Their overlaps (two Wi-Fi panels, four review queues)
are a separate inventory, not part of this phase.

### Words: one name per idea

Add these to the vocabulary table in `CLAUDE.md` §5 when the shell ships:

| Use | Never for this | Replaces |
|---|---|---|
| Today | | Home, This week, Overview, Journey |
| Week | | Timetable (child-facing), My week |
| Progress | | Growth, Grow, Goals & scores |
| Review | the staff desk (that is the *Review desk*) | Revise |
| Curriculum | the Club's lessons (those are *Club lessons*) | |
| Study hour | | the School "This week" tab |
| Me | | My Genius ID, You, Account |
| Help | | My requests, Records/Requests |

## 4. Tokens: build on what the owner already set

The owner's redesign tokens already exist in `docs/design/tokens-v2.css` (Nov 2026: `#fafaf9`
page, white cards with one 1px line, navy and gold, Epilogue 600 over Source Sans 3, no cream,
no glass). They become the **meaning** layer, and nothing new competes with them:

```css
/* 1. Raw values: only layer 2 reads these. Seeded from Open Props' scale. */
:root {
  --ngg-navy-900: #0c1432;  --ngg-gold-400: #f5b026;  --ngg-grey-50: #fafaf9;
  --ngg-size-1: 4px; --ngg-size-2: 8px; --ngg-size-3: 12px; --ngg-size-4: 16px;
  --ngg-size-5: 24px; --ngg-size-6: 32px;
  --ngg-radius-1: 8px; --ngg-radius-2: 12px; --ngg-radius-3: 16px; --ngg-radius-pill: 999px;
}
/* 2. Meaning: the existing --v2-* names (tokens-v2.css), pointed at layer 1. Screens read ONLY these. */
:root { --v2-bg: var(--ngg-grey-50); --v2-navy: var(--ngg-navy-900); --v2-gold: var(--ngg-gold-400); /* … */ }
/* The Journal's night look is a swap of layer 2 on one class, not a second palette. */
.ngg-night { --v2-bg: #12121a; --v2-card: #1c1c26; --v2-ink: #f4f4f6; --v2-ink-2: #b9b9c4; }
/* 3. Component: one control height, four radii, nothing off the scale. */
:root { --ngg-ctl: 44px; --ngg-card-radius: var(--ngg-radius-3); --ngg-rail-w: 224px; }
@media (pointer: coarse) { :root { --ngg-ctl: 48px; } }
```

`tests/tokens.test.js` (new) counts hex literals outside layer 1 and fails if the count rises, the
same ratchet `tests/fonts.test.js` already uses for font names.

## 5. The component kit

Twelve components in one new file, `ui-kit.jsx`, loaded right after `components.jsx` (it must be
added to `ORDER` in `build.js` and to `index.html` together). Every name starts `Ngg` or `ngg-`
because every top-level name is a global across all twenty-one files.

| Component | Replaces | Built on |
|---|---|---|
| `NggShell` | 7 shells (portal sidebar, Learn rail, Study header, Journal, …) | `<nav>` links, `aria-current` |
| `NggPageHeader` | ad-hoc titles | breadcrumb + the one `<h1>` |
| `NggTabs` | 45 tab classes | APG tabs pattern, URL-backed |
| `NggButton` / `NggLinkButton` | 41 button classes | `<button>` / `<a>` |
| `NggCard`, `NggStat` | 57 card classes | one surface |
| `NggState` | `EmptyState`, `ErrorState`, `DashboardError`, `CwEmpty`, `CrError`, `CmEmpty`, `lpEmpty` | loading / empty / error with retry |
| `NggDialog`, `NggSheet` | 25+ sheets and drawers | native `<dialog>` |
| `NggDisclosure` | accordions | native `<details>` |
| `NggMenuButton` | row menus | APG menu button, actions only |
| `NggField`, `NggCombobox` | form rows | label, hint, error; APG combobox |
| `NggChip` | 82 chip/pill/badge classes | status only, never clickable |
| `toast` | already one (`safety.jsx`) | unchanged |

### The shell

```jsx
// One registry of places per role. The role picks the row; nothing else lists destinations.
const NGG_PLACES = {
  member:   [["today","Today","/today"],["learn","Learn","/learn"],["school","School","/school"],
             ["club","Club","/club-hub"],["me","Me","/me"]],
  guardian: [["today","Today","/family"],["school","School","/family/school"],["club","Club","/family/club"],
             ["fees","Fees","/family/fees"],["msg","Messages","/family/messages"]],
};

function NggShell({ role, here, sees, children }) {
  const places = NGG_PLACES[role] || [];
  return (
    <div className="ngg-shell">
      <nav className="ngg-rail" aria-label="NGG">
        {places.map(([id, label, href]) => (
          <a key={id} href={href} className="ngg-rail-link" aria-current={id === here ? "page" : undefined}
             onClick={(e) => { if (e.metaKey || e.ctrlKey || e.button) return; e.preventDefault(); nggGo(href); }}>
            <NggIcon name={id} aria-hidden="true" /><span>{label}</span>
          </a>
        ))}
        {sees && <p className="ngg-rail-note">{sees}</p>}
      </nav>
      <main id="main" className="ngg-main">{children}</main>
    </div>
  );
}
```

`.ngg-rail` is a column rail at container widths above 48rem and a fixed bottom bar below it,
with a `@container` query on `.ngg-shell` (never `@media` on the window: CLAUDE.md §11).
`nggGo` is `history.pushState` plus the existing router, so moving between places never reloads.

### Tabs that are URLs

```jsx
// APG tabs: Left/Right move and activate, Home/End jump, one tab in the Tab order.
function NggTabs({ label, tabs, current, hrefFor }) {
  const refs = React.useRef([]);
  const at = Math.max(0, tabs.findIndex((t) => t.id === current));
  const move = (i) => { const n = (i + tabs.length) % tabs.length; refs.current[n]?.focus(); nggGo(hrefFor(tabs[n].id)); };
  const onKey = (e) => {
    const k = { ArrowRight: at + 1, ArrowLeft: at - 1, Home: 0, End: tabs.length - 1 }[e.key];
    if (k !== undefined) { e.preventDefault(); move(k); }
  };
  return (
    <div role="tablist" aria-label={label} className="ngg-tabs" onKeyDown={onKey}>
      {tabs.map((t, i) => (
        <a key={t.id} role="tab" href={hrefFor(t.id)} ref={(el) => (refs.current[i] = el)}
           aria-selected={i === at} tabIndex={i === at ? 0 : -1} className="ngg-tab"
           onClick={(e) => { e.preventDefault(); move(i); }}>{t.label}</a>
      ))}
    </div>
  );
}
```

### The three states, once

```jsx
// CLAUDE.md §9: loading, empty, and an honest error with a retry are not optional.
function NggState({ status, empty, error, onRetry, children }) {
  if (status === "loading") return <div className="ngg-state" aria-busy="true"><span className="ngg-skel" /><span className="ngg-skel" /></div>;
  if (status === "error") return (
    <div className="ngg-state is-error" role="alert">
      <b>{error?.title || "Couldn't load this"}</b><p>{error?.message || "Check your connection."}</p>
      {onRetry && <NggButton kind="secondary" onClick={onRetry}>Try again</NggButton>}
    </div>);
  if (status === "empty") return <div className="ngg-state"><b>{empty.title}</b>{empty.message && <p>{empty.message}</p>}{empty.action}</div>;
  return children;
}
```

### Dialogs: native first

```jsx
// <dialog> gives focus trapping, Escape and the backdrop for free; we restore focus to the trigger.
function NggDialog({ open, onClose, title, children }) {
  const ref = React.useRef(null), back = React.useRef(null);
  React.useEffect(() => {
    const d = ref.current; if (!d) return;
    if (open && !d.open) { back.current = document.activeElement; d.showModal(); }
    if (!open && d.open) { d.close(); back.current?.focus?.(); }
  }, [open]);
  return (
    <dialog ref={ref} className="ngg-dialog" aria-labelledby="ngg-dlg-t" onClose={onClose}>
      <h2 id="ngg-dlg-t">{title}</h2>{children}
    </dialog>);
}
```

## 6. Moving over without breaking anything

Strangler fig: the new shell wraps the old screens first, then each screen is replaced inside it.
Every old URL keeps working through the existing alias tables (`lrnRoute`, `STT_ALIASES`,
`MP9_ROUTE`, app.jsx aliases), the same way `/learn/hour` forwards today.

1. **Kit and tokens.** `ui-kit.jsx`, the `ngg-` CSS, the token ratchet test. No screen changes.
2. **The shell, for members. BUILT (22 Dec 2026).** One registry, `NGG_MEMBER_PLACES` (`src/modules/shell/ngg-shell.jsx`): five places, their tabs, a tab's own pages as a second row (Genius ID → Money; Help → Ask NGG, My requests; Projects → NGG Community; Lessons → Design Studio) and the simple view's plainer words. The portal draws it in its redesigned chrome; Learn and the study tools sit inside `NggMemberFrame`, their own sidebars and "← My NGG" headers not drawn. `nggGo` moves between them with no reload, and Back works across them. On today's addresses, not new ones (§9.4). The family app's words match (Club, Progress). Tests: `tests/member-shell.test.js`; `member-v9`, `study-hours`, `member-nav` updated to the five places.
3. **Today and Week. BUILT (22 Dec 2026).** One home: Today (`/dashboard`) leads with **today's study hour** (`Mp9StudyHourCard`, from its own small op `member.studyhours.today`, with its own loading and error states so a failure there never takes Today down), and the other apps' homes stop calling themselves that: Learn's landing is **Lessons**, the study tools' home is **Focus**, last, inside the shell (a visitor without an account keeps "Today"). One timetable: **Week** (`/dashboard/timetable`). Learn's second drawing of the same data (`LearnTimetable`, `/learn/timetable`) is gone; the address forwards to Week with `nggGo(path, { replace: true })`, so Back does not bounce, and the board's link says Week. The `/timetable` maker stays Week's editor ("Make my own timetable" on Week). The portal's last page loads to other member apps (lesson, notice of a study hour, the maker, getting-started links) now go through `nggGo`; `lrnGo` hands any address outside `/learn` to it. Tests: `tests/member-shell.test.js` (33), `tests/learn-app.test.js` rewritten to the one menu and the one Week.
4. **Learn. BUILT (23 Dec 2026).** **Homework is in its course:** the course page (`LearnCourseHomework`) lists the instructor's hand-ins for that course (its track, or one of its lessons), from the same list the Homework tab draws, now carried in Learn's one boot request; "Hand it in" opens the portal's one hand-in form on that piece of work (`/dashboard/learn?handin=ID`, spent once closed) — one way to hand in, not two. The Homework tab stays as the list across every course. **Revise is Review's:** Review's pages are Practise, Flashcards (`/study/revise`) and Quiz me; Notes' are My notes and Summarise notes; inside the shell the study tools draw neither their Revise tab nor its second row, and the old `/study/cards`, `/study/ai` land on them. **Labs have one address:** `/learn/labs` opens them (`/study/labs`), the Learn tab "Labs & tools". Tests: `member-shell` (40), `learn-app` (course homework and the hand-in).
5. **Me. BUILT (23 Dec 2026).** Me → Journal has four pages in the shell: **Entries** (the portal's own list, with mentor replies), **Journey**, **Write** and **Goals**. The last three draw the Journal app (`journal/`) in a same-origin frame, embedded (`?embed=1`): it keeps its night look and its offline store, and draws no menu of its own, no "← My NGG" link and no install prompt; its help button stays on every screen. A frame rather than a token swap, because the Journal is a separate app on purpose (its own names, service worker and toast): the adapter sits at the boundary (`Mp9JournalFrame`). The shell names the page by `postMessage` (`ngg:journal-view`) without reloading the frame; the Journal reports where it went (`ngg:journal-at`), so the shell's page row follows a move made inside it. Both check the origin. Every Journal link in the portal (Today's "Write today's reflection", the shortcuts, getting started) now goes to these pages with `nggGo`. Opened at `/journal/` on its own, the Journal is unchanged and still installable. Not done: the token swap that would let the Journal be drawn by the portal itself.
6. **The parent. BUILT, words and places (23 Dec 2026).** The family app's five places are the child's words, in the child's order: **Today · School · Club · Fees · Messages**. School (the section the code calls `progress`) holds Study hours, Results and Lessons; Club (`attendance`) holds the attendance Record, Coming up, **Progress** (the scorecard and the Anchor week) and Mentor. The addresses are `view=school` and `view=club`; the old `growth` and `saturdays` still open, and an old Growth → Scorecard or Mentor link is moved to Club by one function, `fp3Place` (with `FP3_CLUB_OWNS`), used by the address reader and by `go()`, so every in-app jump follows the same rule. Number keys 1–5 follow the menu's order. Not done: drawing the family app in the member shell's frame itself (`NggMemberFrame`) — it keeps its own sidebar and phone bar, now with the same words, because its sidebar also carries the child switcher, Family account and Help, which the member shell has no place for.
7. **Staff portals** onto the same shell, then their own inventory.

Each step ships on its own, with its own tests, and can stop there.

## 7. How we know it worked

- **Inventory counts**, re-run per step: places a child can land (7 → 1), timetables (5 → 1), homes (5 → 1), button/card/tab classes (41/57/45 → 1 each), hard-coded colours (ratchet down only).
- **Task success, timed, at one centre**: a JSS 1 child finds this week's homework; starts the study hour; finds the Maths curriculum. A parent excuses a day; finds attendance. Before and after, five children and five parents.
- `tests/shell.test.js` (new): every member route renders inside `NggShell`; the nav label equals the `<h1>`; exactly one `aria-current="page"`; no member route reloads the page when moving between places.

## 8. Rules for new screens from today

Until the shell ships, so the gap doesn't widen:

- No new top-level place for children or parents. A new feature goes under one of the five.
- No new button, card, tab or empty-state class. Use the existing ones closest to the kit, then move them to `ngg-` when the kit lands.
- No new colour literal in `.jsx`.
- No `location.assign` between member screens.

## 9. Decisions for the owner

1. Approve the five child places (Today · Learn · School · Club · Me) and the five parent places.
2. Approve the vocabulary table in §3 for `CLAUDE.md`.
3. Does the Journal join the app as a tab under Me, or stay a separate installable app? *For now: a tab of Me that opens the installable app, unchanged.*
4. ~~Do members' new addresses replace `/dashboard`?~~ **No (decided 22 Dec 2026).** An address is not what made the portals confusing: the three menus and the reloads were. `/dashboard` and `/learn` are in members' bookmarks and in links we have already sent; a new address would have bought nothing a child can see and added a forwarding layer to keep forever. A place is a set of tabs over today's addresses; `NGG_PLACE_EXTRA` maps every other address to its place.
5. ~~Which step first?~~ The member shell (step 2), built on the existing chrome components; the kit (step 1) follows.
