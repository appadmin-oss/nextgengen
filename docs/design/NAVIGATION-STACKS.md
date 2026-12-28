# Decision: the member app navigates like Apple's apps (27 Dec 2026)

Status: **built 27 Dec 2026** (registry, frame, portal, study tools; `tests/member-shell.test.js` holds it). Was **accepted for build** (owner: "structure tabs like Apple"). Replaces the "tabs and chips" model of
PORTAL-STRUCTURE.md §3. Sources: PORTAL-RESEARCH-2.md (Apple HIG tab bars, sidebars, layout; NN/g navigation).

## The problem

Today a place (Learn, School, Club, Me) draws a row of up to five tabs, and a tab can draw a second row of chips. That
is two menus under the main one. Apple never does that: on iOS a tab bar holds the top-level places, and inside a
place you go **down** a hierarchy and come **back**. A segmented control switches between two or three views of the
*same* content, never between sections. Our tab rows mix both, so a child cannot tell a section from a view, and the
three rows read as clutter.

## The model

| Level | iPhone | Desktop (≥ 900px) | NGG |
|---|---|---|---|
| Place | Tab bar (bottom) | Sidebar | Today · Learn · School · Club · Me (unchanged, five) |
| Page in a place | Pushed onto a stack, "‹ Place" back button | The place expands in the sidebar to list its pages | Homework, Review, Notes… |
| View of one page | Segmented control (2–3) | Same | Today \| Week; Practise \| Flashcards \| Quiz |

Rules:

1. **A place opens on its home.** The home shows the place's main content first, then the place's other pages as one
   list ("In Learn"), like the Library tab in Apple Music or Health's Browse.
2. **A page shows a back link to its place, never a tab row.** The back target is the place's home, from the
   registry — not `history.back()` — so a deep link and a shared address go back to the right place.
3. **Segments only for peers.** A segmented control is allowed when its views show the same content in different ways
   (Today | Week, Practise | Flashcards | Quiz me, My notes | Summarise). At most three. Anything else is a page.
4. **Two levels, never three.** Place → page. A page's own sub-pages are segments or rows inside the page.
5. **On desktop the sidebar shows where you are**: the current place is expanded to its pages, with the current one
   marked (`aria-current`). No breadcrumbs: the sidebar and the back link already say it.
6. **Every old address still works** (NGG_PLACE_EXTRA), landing on the same page with the right place lit.

## The map

| Place | Home | Pages (rows on the home, pushed) | Segments |
|---|---|---|---|
| Today | Today (Now card) | — | Today \| Week |
| Learn | Lessons (continue where you stopped) | Homework · Review · Labs & tools · Notes · Design Studio (if on the course) | Review: Practise \| Flashcards \| Quiz me; Notes: My notes \| Summarise |
| School | Study hour | Curriculum · My school · My plan · Report | — |
| Club | Saturday | Mentor · Reflect · Projects · NGG Community · Opportunities (14+) | — |
| Me | Me (profile: records, showcase) | My progress: Achievements · My record · My work · Goals · Journal. Account: Genius ID · Money (if they handle money) · Help | Help: Help \| Ask NGG \| My requests |

## The registry

`NGG_MEMBER_PLACES` stays the one source, re-shaped:

```js
{ id: "learn", label: "Learn", icon, home: "/learn",
  pages: [ { label: "Homework", path: "/dashboard/learn", icon, flag },
           { label: "Review", path: "/learn/review", icon, segments: [["Practise", "/learn/review"], ["Flashcards", "/study/revise"], ["Quiz me", "/study/revise/quiz"]] }, … ] }
```

Derived from it, never hand-listed: the tab bar and sidebar, the home's page list (`NggPlaceIndex`), each page's back
target and title, the segment control, the command palette's entries, and `nggMemberPlace(path)`. The old tab/sub
shape is converted once at load during the migration, so the apps move one at a time.

## Build order

1. Registry re-shape plus `nggPlaceOf(path)` returning `{ place, page, segment }`; old shape derived for callers not
   yet moved. Unit test: every old address resolves; no page is in two places.
2. Frame (`UiApp` / `NggMemberFrame` / `MemPortal`): back link and title on pages, no tab row, segments where declared,
   sidebar expansion on desktop. Screen readers: the back link is a link named "Back to Learn".
3. `NggPlaceIndex` on each home: the member portal (Today, Club, Me), Learn, School, the study tools.
4. Tests: member-shell rewritten to the promises above (no tab rows anywhere; a page has exactly one way back; segments
   ≤ 3 and only where declared; the sidebar marks the page); screenshots at 390 and 1280.

## What it costs and what it risks

- Every member screen's chrome changes at once; the content does not. Risk is in the frame, so the frame changes in
  one place (the registry plus the frame), not per screen.
- A child who learnt the tab rows has to learn the back link. Apple's and Android's own research is that the stack is
  the model people already know from their phones.
- Tests that pin tab rows (member-shell, member-portal, study-tools) are rewritten in the same change, not after.

## As built (27 Dec 2026)

- **Registry** (`NGG_MEMBER_PLACES`, `ngg-shell.jsx`): a place is `[home, ...pages]`; an entry is
  `[label, path, flag, segments, icon, line]`. Segments only on Today (Today | Week), Review (Practise | Flashcards |
  Quiz me) and Notes (My notes | Summarise). Help lists Ask NGG and My requests as its pages (28 Dec 2026: they are
  not views of one thing). A page below a place's home (an address under an `NGG_PLACE_EXTRA` prefix, or a row marked
  `"page"`) is "deep": it shows "‹ Tab", never the place's page list. The test refuses a fourth segment,
  and an address in two places.
- **Learn's pages:** Homework, Review, Notes, Labs, Typing course, Maths & words, Focus timer (and Design Studio for a
  member on the course). Typing is one step from Learn, not four.
- **Me opens on the profile** (structure C, owner 28 Dec 2026, `docs/design/proposals/me-structure.html`): records and
  the showcase, then its pages in two headed groups. A registry entry's 7th element, `group`, is that heading;
  `"-"` keeps a page off the home's list (League, reached from Today's card). A place's `index: "after"` draws the
  list below the home's own content.
- **One derivation, two frames:** `nggPlaceNav()` gives both the portal (`MemPortal.render`) and the frame round
  Learn and the study tools (`NggMemberFrame`) their places with the open place's pages, the `back` link
  ("‹ Place") and the page's title; `NggPlaceIndex` is the home's list of pages (phone only; with the sidebar the
  pages are nested under the place). The kit's `UiApp` takes `pages` per place and `back`.
- **The study tools draw no tab row inside the member app**; a visitor without an account (the tools are public)
  still gets the tools' own rows.
- **The blog is "Stories"** and stays a public page with a "Back to My NGG" bar for a signed-in member, because it
  is the organisation's writing, not a member's page, and "The Journal" is the member's own diary.
