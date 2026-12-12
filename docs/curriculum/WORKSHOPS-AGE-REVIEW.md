# Workshops: age review (the 2023 freeCodeCamp revision)

Owner: the NGG owner (who asked on 11 Dec 2026: "Watch out! Some of these contents may be old").
Version date: 12 Dec 2026. Reviewer: Claude (coding agent). To repeat it: run the two scans below. Both are
plain Node one-liners over `assets/workshops/*.json`.

## What was checked, and how

The 24 workshops in `assets/workshops/` come from freeCodeCamp's curriculum as it stood on 12 June 2023. That
is the last revision under CC BY-SA 4.0 (`tools/fcc-workshops.js`). Two scans were run:

1. **The finished code** of each workshop (the last step's solution) was scanned for dated habits:
   - `var`, `.substr()`, `keyCode`, vendor prefixes (`-webkit-`)
   - `<center>`, `<font>`, `<marquee>`
   - `XMLHttpRequest`, `document.write`, `float` layouts
   - inline `onclick=`, `innerHTML +=`, `alert()`, and loose `==`
2. **The step instructions** were scanned for steps that *teach* `var`, `float` or `onclick`.

The web platform has not changed under these lessons. Every check still passes on its finished code and fails on its start, in a real browser: `tests/workshops.test.js` covers 1,711 steps and 5,686 checks.

## Findings

| What | Where | Verdict |
|---|---|---|
| Every workshop picture was a **broken image on the live site**. The sandbox's policy allowed no network at all. The dev server never reads `.htaccess`, so no test saw it. | All image steps (23 pictures on `cdn.freecodecamp.org`) | **Fixed.** The sandbox now allows *images* from that one host, with no referrer sent. Scripts, styles and data still cannot reach the network. `tests/workshop-player.test.js` applies the live policy and checks a cat photo loads while `fetch` is still blocked. All 23 picture links were checked live on 12 Dec 2026 (HTTP 200). |
| `var` taught first | Role-Playing Game, steps 19–22 | **Acceptable.** Step 23 switches to `let`, says why ("best practice"), and the finished code has no `var`. |
| Button behaviour set with `button.onclick = …` instead of `addEventListener` | Role-Playing Game, Spreadsheet, Statistics Calculator | **Acceptable for a first game.** The Calorie Counter (step 50) then teaches `addEventListener` and names the difference. Learners meet both, in that order. |
| Piano keys laid out with `float: left` | Piano, step 17 | **Dated.** Flexbox is today's tool for a row of keys. It still works and passes. A good extension task: "rebuild the keys with flexbox". |
| Drop capital with `float: left` on `::first-letter` | Magazine, step 59 | **Still right.** `initial-letter` is not yet in every browser, so `float` is the safe way. |
| `innerHTML +=` to add cards and items | Shopping Cart, Authors Page, Football Cards | **Acceptable at this level.** Mention `textContent` for anything a user typed (safety) when these are reviewed with learners. |
| `alert()` messages | Shopping Cart, Calorie Counter, Spam Filter | **Acceptable.** They work in the sandbox (it allows modals). |
| The Authors Page fetches freeCodeCamp's news API | Fetch and Promises | **Already handled.** NGG's own sample data replaces the network call (`mocks`), so it works offline and without that API. |
| Footer text `No Copyright - freeCodeCamp.org` | Cat Photo App, step 63 | **Kept.** The checks require it, and it credits the source. |

Nothing in these workshops is wrong or unsafe to teach. The one real fault, the missing pictures, is fixed. The dated items are marked above so instructors can mention them.

## Simpler wording

`tools/fcc-workshops-kid/<slug>.js` holds NGG's words for a ten-year-old. `node tools/fcc-workshops-kid/apply.js` writes them into the workshop files. Its `--check` (in `npm run test:workshops`) refuses wording that drops any exact text a step's checks need.

Done so far: **Build a Cat Photo Page** (all 69 steps). The other 23 workshops still show freeCodeCamp's original instructions until their wording is written.
