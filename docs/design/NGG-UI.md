# NGG UI — one system for every portal

Status: **adopted 23 Dec 2026** (owner: "I want a rebuild"). Supersedes, for the portals, the per-portal designs in
`docs/design/portals/*.dc.html`. Holds: `tests/ui-kit.test.js`. Reference page: **`/ui`**.

## 1. Why this exists

On 23 Dec 2026 the portals were built from **22 separate designs** — the member portal alone from seven (v9, and
v10 in three age bands × desktop and phone). Each was compiled into its own app with its own classes. The CSS held
**913 colours, 130 corner radii, 193 font sizes and 342 shadows** under 268 class prefixes. A child saw a different
screen at 14 than at 16, and on a phone than on a laptop; four portals had four sidebars; one fact (a streak) was
shown three ways on three pages. Nothing held any of it together, so every new screen made it worse.

The staff portals (Club, Summer) and the mentor's *Due now* already shared a sound skeleton. This system takes that
skeleton, writes it down once, and closes the scales so it cannot drift again.

## 2. The rules (a change is checked against these, not argued about)

1. **One frame.** Every signed-in page is `UiApp` → `UiPage`. Sidebar on a wide screen, a bottom bar of at most five
   places on a phone, a top bar with where-you-are and search. No portal draws its own frame.
2. **Two levels of navigation, never more.** A *place* (sidebar / bottom bar) and its *tabs*. A tab does not have
   tabs. If a page needs more, it is two pages.
3. **One design per portal, every width.** It adapts to the space it has (container queries inside the page). There
   is no "phone design" and no "age-band design". Age changes the **words** and how much is shown — not the layout.
4. **One purpose per page, one primary button per page.** The primary is the thing the page is for. Everything else
   is secondary or a link.
5. **Lead with what needs the person.** A portal home opens with a `UiList` of what is due, most urgent first — the
   Club's *Needs you*, the mentor's *Due now*. Numbers come after, and only the ones that change a decision.
6. **A fact lives in one place, in one wording.** A streak is "4 days" everywhere it appears, from one formatter.
7. **No filler.** No decorative circles or blobs, no tiles that only hold a dash, no hero card for "nothing today".
   Empty is a `UiState kind="empty"` that says what will appear and when.
8. **Three states, always.** Loading, empty, and an honest error with a retry (`UiState`). A silent empty is a bug.
9. **Closed scales.** Colours, type sizes, spacing, radii and shadows come from §3 and nowhere else. The test fails a
   `ui-` rule that uses a raw value.
10. **Classes, not inline chrome.** Components carry their classes; a page passes data, not styles.

## 3. Scales (declared once, in `styles-app.css`, the `@ngg-ui` block)

The values are the owner's November palette (`docs/design/tokens-v2.css`), closed.

| | Tokens |
|---|---|
| Surface | `--ui-bg` page `#fafaf9` · `--ui-card` `#fff` · `--ui-tray` `#f4f4f3` · `--ui-line` `#ececea` · `--ui-line-2` `#e2e2df` |
| Ink | `--ui-ink` `#0b0b0c` · `--ui-ink-2` `#5d5d63` (secondary, AA) · `--ui-ink-3` `#a1a1a6` (icons/disabled only) |
| Brand | `--ui-navy` `#0c1432` · `--ui-gold` `#f5b026` · `--ui-gold-text` `#8a6406` (gold on light, AA) |
| Status | `ok` `#e7f6ec/#14532d` · `warn` `#fff3d6/#6b4b00` · `due` `#ffe9e2/#8f2d12` · `info` `#eef2ff/#3730a3` (bg/fg) |
| Type | `--ui-t-meta` 13 · `--ui-t-small` 14 · `--ui-t-body` 16 · `--ui-t-lead` 18 · `--ui-t-h3` 20 · `--ui-t-h2` 24 · `--ui-t-h1` 30 |
| Weight | 400 body · 600 headings, labels and buttons. Nothing else. |
| Space | `--ui-s-1` 4 · `-2` 8 · `-3` 12 · `-4` 16 · `-5` 24 · `-6` 32 · `-7` 48 |
| Radius | `--ui-r-sm` 8 (badges, icon boxes) · `--ui-r` 12 (buttons, fields, rows) · `--ui-r-lg` 16 (cards) · `--ui-r-pill` |
| Shadow | `--ui-shadow` (cards) · `--ui-shadow-pop` (menus, sheets). Two. |
| Control | `--ui-ctl` 44px — every button, field and row is at least this tall (touch floor). Fields are 16px text so iOS does not zoom. |
| Width | `--ui-page` 1040px content measure; `--ui-side` 248px sidebar. |

Fonts are roles (CLAUDE.md §8): headings `--v2-font-display` at 600, everything else `--v2-font-body`.

## 4. Components (`src/ui/ui-kit.jsx`)

| Component | What it is |
|---|---|
| `UiApp` | The frame: `brand`, `places` (≤ 7 on wide, first 5 on the phone bar), `current`, `onGo`, `account`, `context` (a centre/course switcher), `topbar` (path + search + actions). |
| `UiPage` | `title`, `lead` (one line), `actions` (≤ 1 primary), `tabs`, `children`. Holds the content measure. |
| `UiTabs` | One row of tabs; scrolls sideways on a phone; `aria-selected`, arrow keys. |
| `UiSection` | A heading, an optional link on the right, and its content. |
| `UiCard` | A surface. No decoration props. |
| `UiList` / `UiRow` | The workhorse: icon, title, meta, a trailing badge or value, chevron when it goes somewhere. |
| `UiStat` / `UiStats` | A labelled number with a note; `tone` only from status. Two to four in a row, never a lone dash — omit a stat with no value. |
| `UiButton` | `kind`: primary · secondary · ghost · danger. `href` or `onClick`. |
| `UiBadge` | neutral · ok · warn · due · info. |
| `UiState` | `kind`: loading · empty · error (`onRetry` required). |
| `UiField` | Label, hint, error, and an input / select / textarea at 16px. |
| `UiAvatar`, `UiProgress` | Initials or photo; a bar with its text equivalent. |

## 5. What is retired, and the order

Each portal moves whole, behind its own route, and its old design files and classes are deleted when it does — no
period with both. Every step is checked with the screenshot walk (`PP_WIDTHS=390,1280 PP_SHOTS=… node
tests/portals-phone.test.js`) before and after.

1. **Kit + `/ui` + test.** Done 23 Dec 2026.
2. **Member portal** (Today · Learn · School · Club · Me) — retires `member-portal-v9`, the six `member-portal-v10-*`
   designs, `mp9-view.jsx`, `member10/`. **Done 24 Dec 2026**: `MemPortal` (`src/modules/member/`) draws every
   screen from the kit over `Mp9Portal`'s data and actions, which draw nothing now; Learn and the study tools sit in
   `NggMemberFrame`, also on `UiApp`. The designs, the views, the v10 chrome and ~1,100 of their CSS rules are gone.
   `tests/member-portal-ui.test.js` walks every screen at 390 and 1280.
3. **Family portal** — retires `family-portal-v3/v4*`, `fp3-view*.jsx`.
4. **Learn** inside the member frame — retires `learn-v2*`, the Lessons dashboard's thirteen cards.
5. **Instructor**, then **mentor**, then **community**.
6. **Club** and **Summer** staff portals onto `UiApp` (closest already; mostly a swap of the frame).

Until a portal has moved, it is frozen: fixes only, no new screens.
