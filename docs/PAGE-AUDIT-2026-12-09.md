# Page audit — 9 Dec 2026

**Branch audited:** `afv/mentor-message-screening` (latest, `71f771b2`), built fresh from source with `node build.js`.
**How:** the production build served by PHP with a throwaway SQLite database (one centre, an admin, members aged
11/14/16, a mentor with two mentees, a guardian with two children). Every route in `routes.json`, all 102 Control
Room tabs, all 18 member-dashboard screens and every Learn/Study page linked from them, visited signed out and
signed in as each role, at 1440×900 and 390×844. **622 page loads.** Each page was checked for script errors,
failed API calls, horizontal overflow, broken images, blank or stuck screens, and error messages, and was
screenshotted.

## Summary

Nothing on the site is wiped out. The home page, all public pages, the member dashboard, Learn, Study, the mentor
portal, the family portal and all 102 Control Room tabs load and draw on desktop and phone. No page has
horizontal overflow, broken images or "undefined/NaN" values. The repo's own checks pass (build 32/32, route
registry 60/60, contrast 21/21, fonts 16/16, no `!important`, bundle split 24/24, people bundle 13/13).

What the site does have is **two different designs**, plus a handful of real bugs.

## Real problems, most serious first

### 1. Learn → My pet crashes for every member (all ages, desktop and phone)
`/learn/pet` shows "This part of the site didn't load". Error: `ReferenceError: studioSpecs is not defined`.

Two faults together:
- `LearnPet` lives in `src/modules/pets/`, which `build.js` puts in the **people** bundle. The `learn` route only
  loads the **study** bundle (`NGG_STUDY_ROUTES`), so `LearnPet` is missing.
- The missing name triggers `NggChunkGate`'s fallback: load every bundle. `nggAllBundles()` takes the area
  bundles in `<meta name="ngg-area-…">` order, which puts **artwork before workbench**. `design.jsx` (artwork) runs
  `studioSpecs.set(...)` at load time, but `studioSpecs` is defined in `shell.jsx` (workbench). Artwork throws and
  never reports ready, so the fallback always fails.

The second fault is wider than the pet page: **any** screen that ever relies on the "load everything" fallback
ends on this crash. Broken since `850ff43c` (1 Dec, Learn v2 + pets).
Fix: load `people` for the pet view (or move `LearnPet` into the study bundle); list workbench before artwork.

### 2. Two designs on one site
Only the home page uses the new "v9" design (white, black buttons, the new header and footer). Every other public
page (about, summer, centres, club, community, anchor, book, media, parents, volunteers, mentors, blog, support,
contact, telegram, policies, legal, status boards, join, shop, notice…) still uses the old navy and cream header,
footer, colours and type. Going from Home to any other page looks like changing websites.
`docs/design/HANDOFF-REDESIGN.md` lists phase 2 (the nine site pages and `stories`) as **not started**. The
`stories` route the new header links to doesn't exist yet.

### 3. The committed `dist/` is out of date
`71f771b2` (7 Dec, mentor-message screening) changed `src/` and the PHP but never rebuilt `dist/`: a fresh build
differs from the committed one in 22 files. A zip made from the committed `dist/` does not contain that change.

### 4. `/profile` shows a made-up member
The public profile page shows "Tunde" with a banner "Sample profile — illustrative layout, not a real member",
even to a signed-in member (who is someone else). The redesign rule is "no sample data on a live page".

### 5. Learn's sign-in box sits off-centre
Signed out, `/learn` on desktop puts the "Sign in to open your lessons" card at x 245–907 of 1440 (centre 576,
not 720).

### 6. `/id-cards` signed out shows an error, not a sign-in
It shows "Couldn't load the records. Check your connection and try again." instead of asking the visitor to sign in.

### Minor
- Design Studio for someone not on a design course: the message is right, but "Try again" can't change anything,
  and "Create poster" / "Import file" stay active. The dark studio panel also sits inside a light page frame with
  pale bands on both sides.
- The ID Card Studio calls `id-studio.php?view=av`, which answers 400 `not_configured` when the photo service
  isn't set up. The page copes, but it logs an error on every visit.

## Checked and found fine (not bugs)
- `/timetable` ↔ `/timetable/about` looked like a redirect loop locally; on real hosting `.htaccess` serves
  `timetable-about.html` for `/timetable/about`, so it works.
- `/summerprofile` and `/shop-order` show "page not found" at their bare names by design; they live at
  `/q/<code>` and `/shop/order/<id>`.
- `/pay`, `/mou`, `/certificate`, `/verify`, `/review`, `/reshoot`, `/journal-entry`, `/gate`, `/enrol` show
  "link not valid" without a code in the link, which is correct.
- The family portal looks blank for a few seconds while loading, then shows both children and their pages.
- The scroll-in headings on the home page are invisible only until they scroll into view.

## Not covered
Instructor portal with a real instructor record (seen only as an admin), Summer School and Club desks with live
data, payments against Paystack, AI features (off in the test config). There was no live-site access; this audits
the code on the branch, not the deployed copy.
