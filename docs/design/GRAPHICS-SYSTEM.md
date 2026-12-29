# NGG graphics: making NGG vibrant and human

Status: **proposal, for the owner** (29 Dec 2026). Nothing built. Research by four agents (leading platforms, the Canva pipeline, child safety and representation, NGG's surfaces), proposals by an art director and a product designer, a cross-examination with a child-safety reviewer, and this verdict.

*Proposal from the head of brand on behalf of the panel, 29 Dec 2026. Nothing has been built yet. I re-checked three repo facts before writing: `api/public/spa.php` already rewrites og tags for each route; `FAMILY_CONSENTS` bundles `media` consent into membership; `photo-framing.php` sends ID headshots to Gemini.*

## 1. Direction and style rules

**The direction in plain words:** NGG should look like a confident Nigerian teenager's world on a bright afternoon. Trust comes from real NGG children at real centres. Warmth comes from NGG's own four animals (pangolin, hornbill, lion, tortoise). Art sits on white or navy space with one amber highlight. It celebrates, welcomes and explains, and it stays off working screens. It is drawn from the same rounded shapes as the app's buttons and cards, so the pictures and the interface read as one product. It looks grown-up rather than toddler-cute, because members are 10 to 17.

This is the pattern the leading products share. Duolingo builds every drawing from a few rounded shapes, uses bold colour on white space and saves its characters for the emotional moments (design.duolingo.com; blog.duolingo.com/shape-language-duolingos-art-style). Slack, redesigned by Pentagram, built its art from the logo's own shapes and cut its palette from 11 colours to 4 (pentagram.com/work/slack). Airbnb pushed its illustration away from "bubbly, childlike" towards honest and grounded (airbnb.design/your-face-here). Atlassian uses one-idea "spot" pictures for empty states and wins (atlassian.design/foundations/illustrations). We take their principles and none of their characters.

**Style rules (each one can be checked):**
- **R1 Closed palette.** Colours come only from existing tokens: navy `#0c1432`, gold `#f5b026`, gold-text `#8a6406`, wash `#fff7e6`, ink and white. Four support hues come from the existing `--rw-*` family, plus a fixed 6-step skin ramp that is never lightened.
- **R2 Shapes follow the UI kit.** Corners use the 8, 12 or 16 radius or a pill. A shadow is a flat navy pill.
- **R3 Flat fills.** No outline around a fill and no 3D. The only gradient allowed is the `--rw-night` pair. A stroke is allowed in instructional diagrams if it uses an on-palette colour and one weight per file.
- **R4 One accent per frame.** Gold appears on a single focal element. A human reviewer checks this.
- **R5 The four pets are the only characters.** They stay on their existing model sheets: a pet can gain a prop but is never redrawn. No new mascot.
- **R6 People are real photographs taken with consent.** No illustrated children in v1.
- **R7 Text on the site is live text, never baked into an image.** It sits over a scrim at 4.5:1 or better. Social posts may bake text if the caption repeats it.
- **R8 The Adinkra lattice (assets/symbols) is the only pattern.** It sits at 5 to 8% opacity or as an edge band, never behind body text.
- **R9 Every image has one registry role and a weight budget.**
- **R10 Motion only on celebrations,** 1.5 s or less, never looping, and off under reduced-motion.
- **One scene or photo per screen at most.** Spots do not count.

## 2. Image types and where each goes

| Type | What it is | Where it goes |
|---|---|---|
| **Photo** | Real, consented NGG children and centres | Home hero, programme sections, join step 1, centre pages, family home, stories. **Never in share cards** (see §5) |
| **Scene** | Flat illustration of a setting (study desk, centre doorway, festive street) with a pet. No people in v1 | Today greeting, join "application sent", typing unit map, fallback wherever a photo is missing, seasonal promos |
| **Spot** | One object for one idea, no characters, SVG | Empty, done, offline, waiting, locked, no-results and sent states; join steps; the typing finger-zone diagram |
| **Emblem** | One fixed shield frame with a variable glyph | Badge wall, rank and league crests, certificate seal, typing certificate |
| **Pattern** | Adinkra lattice bands and corners | Course covers, certificates, parent PDF, share cards |
| **Pet moment** | One of the four pets, as drawn now | Celebrations, Today, join success, typing pass, child cards in the family portal |

Art is opt-in per screen and allowed only on a home, a first-run screen or a finished state. It never goes on an error inside a form or table, the Control Room, rosters or the studios.

## 3. The Canva workflow and how art reaches the site

**What Canva is for.** Use it for templated raster work: share cards, promo strips and popups, social posts and stories, certificates, festival variants, and photo crops. Do not use it for spots or emblems, because the connector cannot export SVG; Claude writes those by hand as SVG in the repo. Do not use it for characters: Canva cannot re-pose a pet without redrawing it.

**What staff do, once:**
- Apply for Canva for Nonprofits, which gives Pro features free (canva.com/help/canva-for-nonprofits).
- Connect the connector.
- Build the Brand Kit: the R1 hex values, Epilogue 600 and Source Sans 3 as TTF, the logo, the pet PNGs and the lattice.
- Build **7 master templates** with every slot already in place: share card 1200×630, promo strip 1200×400, popup 800×800, hero 1920×1080, social post 1080×1350, story 1080×1920, certificate A4. The slots must exist up front because Claude cannot add text boxes or change fonts, backgrounds or shapes.
- Take consented photos and approve every image of a child.

**What Claude does through the connector:**
1. Find the brand template, then fill it in or edit it: swap the copy and images.
2. Check the thumbnail against R1 to R10.
3. Resize it for each channel.
4. Export a 2x PNG and download it at once, because the export links expire.

**How assets reach the site:**
- `tools/art-ingest.js` runs on a developer machine. It uses sharp as a devDependency only, with a runbook so someone else can repeat it. It strips EXIF and GPS, then writes WebP plus a JPG or PNG fallback at 480, 960 and 1440 widths into `assets/art/<role>/`. It writes AVIF only for heroes, because AVIF decodes slowly on low-end Android.
- **One registry, `NGG_ART`**, emitted as JSON and read only when art is used. It stays out of the public bundle, so `tests/bundle-split.test.js` keeps passing.
- `<UiArt role="…" priority?/>` in the UI kit is the only thing that draws a `<picture>`. It sets explicit width and height, lazy loading and async decoding. `priority` is for the single first-screen hero.
- `UiState` gains an optional `art` prop.
- **Share cards:** add a `share` field to `ROUTES`, exported in routes.json. spa.php then writes og:image, og:image:alt, width and height for each route, falling back to `share.default`.
- Everything is served from our own domain, because zero-rating only covers approved hosts (docs/ZERO-RATING.md). No Cloudinary or Canva URLs in shipped art.

**Size budgets** (enforced by a new `tests/art.test.js`, added to `test:all`):

| Asset | Budget |
|---|---|
| Spot | 8 KB (the typing diagram is allowed 15 KB) |
| Emblem glyph | 3 KB |
| Pet | 30 KB |
| 960w raster | 90 KB |
| Hero or share card | 120 KB |

The same test also fails the build on: a missing width or format, an orphan file, an off-domain URL, missing alt text, an off-palette fill in a spot, `<text>` or `<image>` inside a spot SVG, a photo without consent clearance, and GPS data left in a file.

**Staff seasonal swap:** by default the promo editor picks from approved `NGG_ART` entries tagged with a season, so art expires with the promo's dates. Uploading is kept for event photos:
- Capped at 5 MB and about 6000×6000 px.
- PHP GD converts to WebP if the host supports it, otherwise JPG.
- `imageAlt` is required, which needs a migration with all three edits.
- The homepage banner image needs a cache-invalidation topic.

## 4. Week one: 17 named assets, no new photography, no AI children

**Fix first:** change the live alt text "Club members coding" and "Anchor 12 member speaking" to neutral wording. Take the photos-v2 stills off /stories (author bylines), /parents and /centres, and put a lattice panel there instead.

| # | Asset | Format |
|---|---|---|
| 1–3 | `share.default`, `share.join`, `share.summer`: navy, lattice band, pangolin, live headline "Where Nigeria's next geniuses **grow**". No baked dates | 1200×630 JPG, ≤120 KB |
| 4–10 | Spots: `empty`, `done`, `offline`, `waiting`, `locked`, `search`, `sent` (objects, no pets) | SVG ≤8 KB |
| 11 | `pets/<pet>-512.webp`: the 4 base PNGs re-encoded, no new poses | WebP ≤30 KB |
| 12–13 | `scene.today.morning` and `.evening`, with the member's pet overlaid in code | 3 widths, ≤60 KB |
| 14 | `scene.join.success`: centre doorway with navy and gold bunting | ≤90 KB at 960 |
| 15 | `emblem.frame` plus 4 glyphs (streak, lesson, typing, attendance) | SVG |
| 16 | `pattern.lattice.band` | SVG ≤4 KB |
| 17 | `promo.jan-intake` from the strip and popup masters | WebP + JPG |

Code this week: UiArt, the `UiState art` prop, NGG_ART, art-ingest, art.test.js, ui-kit.test.js extended, the `share` field plus spa.php, docs/design/NGG-ILLUSTRATION.md, and an append to HANDOFF.md.

**Week two:** typing finger-zone diagram and unit map, track covers, the certificate, new pet poses from an illustrator, and a photo day at each centre.

## 5. Safety and representation hard lines

**Children and consent**
- **No photorealistic AI child is ever presented as an NGG member, result or testimonial.** By default there are no AI children in ads at all. Meta labels them anyway (about.fb.com/news/2025/02), and they mislead parents buying a real service.
- **No generative or restyling AI on a real child's photo,** Canva AI included. Face-detection for ID cards (Gemini) is a separate processor. It must be disclosed in the privacy notice, run only on a paid key, and have a DPIA entry.
- **Consent comes from the existing `consents` ledger, never from a JS file.** Fix: make `media` and `site_visibility` "answer required, grant optional" in `FAMILY_CONSENTS`. Split media consent into site, social, paid and print. Add an expiry, the child's own assent at 13 and over, and a withdrawal date. NDPA 2023 s.31 requires verified guardian consent. In a group photo every child must be cleared.
- **Child photos never go into git, og or share images, or reusable cut-outs.** Git history and crawler caches make withdrawal impossible. They live in a deletable uploads store, and withdrawal is honoured within 7 days.
- **Nothing that identifies a child in a published photo:** no name with a face, no school crest, no visible ID card or QR, no centre signage, no geotag. No swimwear or nightwear, and no child alone with an unrelated adult.
- Child photos go into Canva only in a nonprofit or Teams workspace with the Data Processing Addendum accepted and AI features off. The design is deleted after export.

**Representation**
- Children are shown building, presenting, typing and leading. No pity, poverty or saviour framing (Radi-Aid/SAIH; Africa No Filter).
- Range across every season's set: skin tones, 4C hair, braids, low cuts, hijab, girls and boys, glasses and disability, ages 10 to 17. No skin lightening or "beauty" filters.
- Settings are real NGG centres. No stock photos of children: no mud huts, no US suburbs, no glossy fake labs.
- Each festival gets its own template, reviewed by a staff member of that faith: Christmas, Eid el-Fitr, Eid el-Kabir/Sallah durbar, 1 Oct, 27 May, 12 Jun, school terms. No scripture used as decoration.
- Hausa always uses the NGG Hooks letters.
- The pets get a one-time cultural review: the headtie must not mock gele, and the pangolin never appears in a market or bushmeat scene.

**Brand and licence**
- Nothing imitates another product's characters or trade dress. Do not trace the reference ads.
- The NGG mark and the pets are never assembled from Canva library elements, which cannot be trademarked (canva.com/help/article/trademarks-logo).
- Confirm in writing that NGG owns the pet artwork.

## 6. Where the panel disagreed and how I decided

| Issue | Positions | Decision |
|---|---|---|
| Accent word colour | Product designer: rust `--ui-due-fg`. Art director: gold or a new token | **Gold on navy, gold-text on light.** `--ui-due-fg` means error/danger across the kit, so a promo in it teaches "red = something's wrong". If the owner wants red, it gets its own token. |
| Per-route share cards | Designer: static HTML per route in week two. Art director: spa.php | **spa.php, week one.** I verified it already rewrites og tags from routes.json. Static copies would be a second rendering path (CLAUDE.md §11). |
| Spots with pets | Art director: yes. Designer and safety reviewer: no | **Objects only.** A shrugging pet beside an honest error is wrong, and pets cannot fit in 8 KB without being redrawn. |
| UiState art default | Designer: on by default at all 68 call sites. Safety reviewer: opt-in | **Opt-in.** Most call sites are working screens. |
| Pet poses in Canva | Designer: 8 new poses | **Re-encodes only.** New poses go to an illustrator. |
| Strokes | Art director: none | **Allowed in diagrams,** on-palette, one weight per file. |
| Hero budget | 160 KB vs 120 KB | **120 KB.** |
| AVIF | Both: everywhere | **Heroes only.** It decodes slowly on low-end Android. |
| Script annotation line | Caveat or Kalam | **Social exports only** for now. On the site it needs a new font role in fonts.css (§8 rule). |
| photos-v2 stills | Art director: may stay. Designer: retire. Safety reviewer: urgent | **Pull them from /stories, /parents and /centres now. Neutral alt text elsewhere until the photo day.** |
| Illustrated children in scenes | Designer: allowed | **Not in v1.** No illustrator or representation reviewer yet, and no AI-drawn humans. |

## 7. Owner decisions

1. **Accent word:** gold, or a new red token? *Recommend gold.* If you want red, add `--ui-accent-hot`, never the error colour.
2. **Where photos-v2 came from (urgent):** were they AI-generated? *Recommend:* treat them as synthetic until proven otherwise and pull them now as above.
3. **AI children:** *Recommend never on the site and never in ads.* Illustration and pets instead.
4. **Unbundle media consent** in the family portal and add per-purpose consent, expiry and assent. *Recommend yes, before any photo day.*
5. **Gemini processing:** disclose it and require a paid key? *Recommend yes.*
6. **Public-facing pet:** *Recommend the pangolin on public pages, the member's own pet inside the app.*
7. **Promo art:** pick from approved art or upload? *Recommend picking by default, upload for event photos only.*
8. **Upload hosting:** *Recommend our own domain* (zero-rating).
9. **Canva for Nonprofits:** *Recommend applying this week.* Then check autofill on the live account; Canva's own docs disagree on which plans include it.
10. **Photo day** at 2 or 3 centres with consent forms: *Recommend late January*, after decision 4.
11. **A named owner for the art library,** with a 12-month review and monthly consent-expiry checks: *Recommend the head of brand.*

**Not verified:** the Canva connector is not connected in this session (tool behaviour comes from the plugin skill docs). Also unchecked: WebP support in PHP GD on the cPanel host, the minors clause in Canva's current Acceptable Use Policy, the ARCON children's article, and which Gemini tier the stored key is on.

**Files:** /home/user/nextgengen/api/public/spa.php, /home/user/nextgengen/api/_lib/domain/family-portal.php, /home/user/nextgengen/api/_lib/domain/photo-framing.php, /home/user/nextgengen/src/ui/ui-kit.jsx, /home/user/nextgengen/styles-app.css, /home/user/nextgengen/index.html, /home/user/nextgengen/src/modules/site2/stories-v1-app.jsx, /home/user/nextgengen/assets/photos-v2/, /home/user/nextgengen/assets/pets/, /home/user/nextgengen/assets/symbols/
