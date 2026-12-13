# Implementing a redesign page — the rules

> **13 Dec 2026, the NGG owner:** the Family Portal v2 and Instructor Portal v2 views are now the **default**
> ("v2 for everyone"). `?design=v1` brings back the old view in one browser; `?design=v2` returns to the default.
> The old views stay in the code as the fallback until the owner asks for them to be removed. The rules below
> were written while v1 was the default; for these two portals, read "v1" as the fallback. The About v2 parts of
> this guide were not applied: the live About page is already the compiled `about-v2` design (`src/modules/site2`).
> Tests: `node tests/family-ui.test.js` now runs v2; `NGG_DESIGN=v1 node tests/family-ui.test.js` runs the old view.

Read this before touching any page from the NGG redesign. The worked example is
**About v2**: `page-about-v2.jsx` + the `.a2` block at the end of `styles.css`.
Copy its shape.

## Why earlier attempts broke pages

1. **Class collisions.** The design boards use `.btn`, `.card`, `.chip`, `.on`,
   `.ph` and `.ab-*`. `styles.css` already defines all of them. Pasting design
   CSS restyled the whole site; pasting design markup picked up the old styles.
2. **The design was treated as the content.** Boards are shortened on purpose.
   The live About has the Anchor Journal, chess, the weekly review, the
   leadership test, community/finance, tracking and course disclosures — the
   board shows few of them. Matching the board meant deleting features, and
   `tests/about-page.test.js` failed.
3. **Duplicate chrome.** Boards draw their own header and footer. The app
   already has them.
4. **Too much at once.** One PR touching many pages, compiled with dc-compile,
   checked without the app's real CSS.

## The rules

1. **One page per PR.** Never two.
2. **Behind the flag.** Add `XxxV2Page` in a new `page-xxx-v2.jsx`. Rename the
   current component to `XxxPageV1` and make `XxxPage` a two-line switch on
   `nggDesign()` (defined in `page-about-v2.jsx`). `app.jsx` does not change.
   `?design=v2` turns v2 on in a browser; `?design=v1` turns it off.
3. **Never delete.** V1 stays untouched until the owner signs v2 off. Removing
   V1 is its own later PR.
4. **Same content, new layout.** Render from the same data (`formation.jsx`,
   `data.js`, the API) that V1 uses. Every section, button, id, `aria-*`
   relationship and route V1 has, v2 has. The board decides how it looks, never
   what it says.
5. **Own namespace.** One root class per page (`.a2`, then `.an2` for Anchor,
   `.ap2` for Apply …), every class prefixed with it. Do not style or reuse
   `.btn`, `.card`, `.chip`, `.on`, `.ph`, `.ab-*` or any other existing class.
   Reset bare elements with `.root :where(h1, p, ul …)` so spacing utilities
   still win. Put `[hidden] { display: none }` under the root (a `display:flex`
   class otherwise un-hides disclosures). No `!important`.
6. **No header, no footer.** The app chrome stays. The footer redesign is its
   own PR.
7. **Hand-write the JSX.** Do not run dc-compile on site pages. Use the board's
   CSS values (sizes, colours, radii, breakpoints) and rename its classes.
   Use `container-type: inline-size` on the root and `@container` queries.
8. **Assets by path.** Photos `/assets/photos-v2/*`, lattice
   `/assets/symbols/lattice-*.svg`, fonts already in `assets/fonts/fonts.css`.

## Done means all of these pass

```bash
node build.js
NGG_DESIGN=v2 node tests/<page>-page.test.js   # the page's own test, against v2
node tests/<page>-page.test.js                 # and still against v1
npm run test:noimportant && npm run test:routes && npm run test:contrast && npm run test:ui
```

If the page's test has no v2 switch yet, add it the way
`tests/about-page.test.js` does (`NGG_DESIGN` → `addInitScript` sets
`localStorage['ngg.design']`). Then screenshot the real app (`dist/` on
`php -S`) at 360, 390, 768, 1024 and 1440 with no horizontal overflow, and put
the screenshots in the PR.

## Order

About, Family portal and Instructor portal (done) → Anchor → Apply → Club → Parents → Volunteer → Centres → Summer →
Stories → footer → Home. Portals come after the site and follow the same rules.

## Portals: a new view over the same controller

The portals are already split into a controller (`*-app.jsx`, data, API, URL
state, handlers) and a view (`*-view.jsx`, markup only, everything from `v`).
A redesign replaces **only the view**:

1. Write `src/modules/<portal>/<prefix>-view-v2.jsx` exporting `XxxViewV2(v)`.
   Use every value and handler the v1 view uses. Do not change the controller's
   behaviour; adding a new value for v2 is fine (the instructor portal adds
   `screenTree` for its flat navigation, and v6 ignores it).
2. Switch in one line where the controller renders the view:
   `(nggDesign() === "v2" ? XxxViewV2 : XxxView)(this.renderVals())`.
3. Keep the root class (`fp3-app`, `i6-app` …): shared resets, 44px targets and
   the tests hang on it. Every other class gets a new prefix (`fv2-*`).
4. Keep landmarks, ids, roles and aria exactly (`header`, `main`,
   `nav[aria-label="Main"]`, `role=tab`, `aria-haspopup=dialog` …).
5. Styles go at the end of `styles-app.css`, scoped under the root.
6. Run the portal's e2e test both ways: `NGG_DESIGN=v2 node tests/family-ui.test.js`.

Worked examples: Family Portal v2 (`src/modules/family3/fp3-view-v2.jsx`) and
Instructor Portal v2 (`src/modules/instructor6/ip6-view-v2.jsx`).

A test that clicks by position (`:near(...)`) can pass on v1 by accident. If
v2 fails one, check what v1 actually clicked before changing the view; fix the
test to name what it means (as `tests/instructor-v6.test.js` now does for the roll).

## Type (canvas Type board, current)

- Website: Epilogue 800 for display and page titles; Source Sans 3 for everything else.
- **Family portal and staff tools: Source Sans 3 only.** Page title 700 32–40,
  section 700 24, card title 700 19, body 400 17/1.6, label 600 14 in sentence
  case. Nothing below 14px, no spaced-out capitals, no Geist, Sora or Bricolage.
