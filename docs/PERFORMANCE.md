# Performance on low-end phones

Owner, 18 Nov 2026: "Fix the issue of the NGG site constantly lagging … It must work perfectly on low-end devices …
It is too heavy … Research! How does Canva do? How do games do it?"

## What the research says

- **Tiered loading** (how games ship): load what the first screen needs, then the current "level", then
  everything else only when it is needed. PROXX (Google's feature-phone case study) moved everything not
  needed for interactivity into a lazy chunk and cut time-to-interactive on a 2G feature phone from 11 s to
  5.4 s. — web.dev, *Techniques to make a web app load fast, even on a feature phone*.
- **Adaptive loading** (Facebook): classify the device (RAM via `navigator.deviceMemory`, cores via
  `hardwareConcurrency`, data saver, connection type) and give the low end a cheaper experience. — web.dev,
  *Adaptive loading*. NGG already does this: **Lite mode** turns on automatically before first paint.
- **Don't render what isn't on screen**: `content-visibility: auto` skips layout and paint of off-screen
  sections (web.dev measured 232 ms → 30 ms; independent tests found smaller but real gains).
- **Measure spikes, not averages** (game streaming write-ups): long tasks are what a person feels as lag.
- Canva has published no engineering detail on this; its job adverts name page load, interaction latency,
  jank and memory as the targets — the same four measured here.

## What the build does now

| Bundle | Holds | Loaded |
|---|---|---|
| `app.<hash>.min.js` | the public site | every page |
| `app-study.<hash>.min.js` | Labs, study tools, timetable maker, Learn, chess engine, lesson blocks | `/study`, `/timetable`, `/learn`, and with the signed-in bundle |
| `app-more.<hash>.min.js` | Control Room, studios, every portal | signed-in routes (`NGG_MORE_ROUTES`) |

- `build.js` `STUDY` and `MORE` decide which files go where; `NGG_STUDY_ROUTES` / `NGG_MORE_ROUTES` in
  `app.jsx` decide which routes fetch what; `NggChunkGate` waits (and, on a `ReferenceError`, loads
  everything and redraws). `tests/bundle-split.test.js` fails when the public bundle borrows a name from either
  of the others without a listed reason, or when a route downloads a bundle it does not need.
- **Stylesheets**: public pages get `styles-app-public.<hash>.css` — the rules whose classes the public sources
  use (`tools/css-split.js`, by evidence). The full sheet is swapped in with the signed-in bundle, so signed-in
  screens keep the original cascade.
- **Icons**: only the Phosphor icons some source names (`phosphor-used.<hash>.css`).
- **Libraries on demand**: TanStack Table (when a table first draws) and jsQR (when a camera reader opens) no
  longer load on every page.
- **Logo**: 512 px palette PNG (9.5 KB, was 95 KB); `assets/logo-1080.png` stays for card printing.
- **Service worker**: precaches the slim public sheet, not 1.1 MB of Control Room styles.
- **Lite mode** also skips rendering off-screen sections (`content-visibility`).

## Measured (production build, emulated low-end phone: 6× CPU, 1.6 Mbps, 150 ms RTT)

| | Before | After |
|---|---|---|
| Home page ready | 24.4 s | 16.4 s |
| Home page bytes (uncompressed) | 4.87 MB | 3.0 MB |
| Public JavaScript | 2.33 MB (630 KB gzip) | 1.64 MB (436 KB gzip) |
| Control Room CSS on a public page | 1,106 KB | 318 KB |
| Network requests in 30 s idle | 0 | 0 |

Background work was not the problem: an idle page makes no requests and requests one animation frame.

## 21 Nov 2026: the first screen from HTML, not from the bundle

Measured with `tools/perf-probe.js` (`npm run perf:probe`): `dist/` served as the host serves it, an emulated
low-end Android phone (6× CPU, 1.6 Mbps down, 150 ms RTT), cold cache. The numbers are transferred bytes
(compressed), which is why they differ from the uncompressed table above.

| Home page | Before | After |
|---|---|---|
| First contentful paint | 2.2 s | **1.2 s** |
| Largest contentful paint (the page you see) | 5.4 s | **1.2 s** |
| Bytes over the wire | 969 KB | 835 KB |

`/club` went from 4.8 s to **1.1 s** for its largest paint. Repeat visits were already fast (service worker).

What changed:
- **Prerendered first screens** (`tools/prerender.js`, run by `build.js` when Chromium is present). The real app,
  in Chromium at build time, saves each indexable page's first screen. Its API calls are held open, so data
  areas are saved in their loading state. The home page's goes into `index.html`; `api/public/spa.php` puts each
  other page's own snapshot in its place, and none for an unknown address or a signed-in area. React's
  `createRoot` replaces it with the same screen. A CSS rule hides the boot screen whenever a page arrives drawn.
- **Per-page critical CSS** (`applyCriticalCss` in `build.js`): the rules whose classes appear in that page's
  snapshot (`tools/css-split.js`), about 60 KB a page, inlined. The two full sheets (826 KB) are added by a
  small inline script, so they no longer block the first paint; `<noscript>` keeps the plain links.
  `app.jsx` draws once they have loaded (`window.__nggCss`, at most 8 s), so no screen draws unstyled.
- **React deferred**, no longer parser-blocking in the head.
- ~~Precompressed Brotli and gzip copies~~ — **removed 25 Nov 2026**. On the live host (Cloudflare in front of the
  server) the served `.br` copy was compressed a second time, so every script and stylesheet reached the browser as
  unreadable bytes ("Invalid or unexpected token") and the site loaded blank. The host compresses on the fly
  correctly, so the copies were worth ~20% of transfer and cost the whole site. `tests/perf-shell.test.js` now holds
  that none are built or served. If they ever come back, prove on the live host first that a `.br` request decodes
  to the file exactly once.
- **Icon fonts subset** to the 609 icons the site names (`tools/phosphor-subset.py`, cached in
  `vendor/phosphor/subset/` and recorded in `vendor/VERSIONS.json` by the build): 144 KB → 60 KB and
  129 KB → 51 KB.
- A build without Chromium (or with `NGG_PRERENDER=0`) ships the plain shell, and old snapshots are removed so
  none is served under a newer app. `tests/perf-shell.test.js` holds all of it.

## Next, in order of value

1. Split `page-club.jsx` (546 KB) and `page-other.jsx` (539 KB) by area into their own bundles — the same
   mechanism, one more entry in `build.js` and `app.jsx` each.
2. ~~Subset the Phosphor font~~ (done 21 Nov).
3. ~~Prerender the first screen~~ (done 21 Nov, every public page).

## 1 Dec 2026: the people bundle, and what games teach about the Control Room

Owner: "We need the best speed on any device … the Control Room. Please research how games do it too, especially
on low-end and mid-range devices."

### What the research adds

- **Quality tiers chosen at runtime** (Unity's mobile optimisation guide; Unreal's mobile performance
  guidelines): a game detects the device and scales particles, shadows and resolution down for weak hardware.
  The web's equivalent is adaptive loading (web.dev, *Adaptive loading*): `navigator.deviceMemory` (Chromium
  only) and `navigator.hardwareConcurrency` (all three engines) classify the device. NGG's Lite mode is this
  tier switch, set before first paint.
- **Load the level, not the game** (asset streaming): a game ships the level being played. Here, a bundle per
  area of the app, chosen by who is signed in as well as by the page.
- **Object pooling and the frame budget** (Unity: "use object pooling instead of Instantiate and Destroy";
  practitioner reports of GC stutter on 1 GB Android phones): on a web page, the stutter is garbage and long
  tasks. Render lists in slices, and don't rebuild large arrays on every render.
- **Yield inside long work** (Chrome, *Use scheduler.yield() to break up long tasks*; web.dev, *Optimize long
  tasks*): `scheduler.yield()` lets input and paint in, then resumes ahead of other queued tasks. Support:
  Chrome and Android WebView from 129, Firefox from 142, not Safari. Fall back to `setTimeout(0)`, which works
  everywhere but loses the priority.
- No source found gives measurements for low-end Android specifically. Our own probe
  (`tools/perf-probe.js`, 6× CPU) stands in for those measurements.

### Built: the role decides the bundle

`app-more` held everything behind a sign-in: the Control Room, both studios, page-admin and the member and
family portals. So a child opening their portal downloaded the staff's tools. Now:

| Who | Downloads after the public bundle |
|---|---|
| A member or guardian on their portal | `app-people`: 695 KB, **204 KB gzip** |
| Staff | `app-people`, then `app-more`: 3,129 KB, 891 KB gzip |

A child or parent no longer downloads 891 KB gzip of staff code. They download 204 KB, which is **77% less
script to fetch and parse** on the phones that can least afford it.
- `NGG_PEOPLE_ROUTES` and `NGG_PEOPLE_ROLES` in `app.jsx` choose the bundle.
- `auth.jsx` publishes the role (`__nggRole`, the `ngg-auth` event), so the gate can ask for app-more once a
  staff sign-in is known.
- Scripts load with `async = false`, so people always runs before more.

Tests:
- `tests/people-bundle.test.js` signs in as a child and as staff against the production build, and checks the
  bytes on the wire.
- `tests/bundle-split.test.js` keeps app-people free of staff names, with `AdminTotpGate` the one allowed
  exception.

### Next, in order of value (Control Room)

1. ~~Split `app-more` by staff area.~~ Done (2 Dec 2026, below).
2. Time-slice the big roster renders (members, the Club desk) with `scheduler.yield()` and a `setTimeout`
   fallback, so a 500-row list never blocks a tap.
3. Feed Lite mode from `deviceMemory ≤ 2` *or* `hardwareConcurrency ≤ 4`, not one signal alone. Safari and
   Firefox report no memory, so the core count is the signal that reaches every engine.

Sources: [web.dev, Adaptive loading](https://web.dev/articles/adaptive-loading-cds-2019) ·
[Chrome, scheduler.yield()](https://developer.chrome.com/blog/use-scheduler-yield) ·
[web.dev, Optimize long tasks](https://web.dev/articles/optimize-long-tasks) ·
[Unity, mobile optimisation](https://docs.unity3d.com/2017.3/Documentation/Manual/MobileOptimisation.html) ·
[Unreal, mobile performance](https://dev.epicgames.com/documentation/en-us/unreal-engine/performance-guidelines-for-mobile-devices-in-unreal-engine)

## 2 Dec 2026: a bundle per staff area, and the fonts a page actually fetches

**Staff areas.** `app-more` was everything staff might open. Each portal that only some staff use is now its own
bundle (build.js `AREAS`), loaded by the routes that need it through `NGG_ROUTE_BUNDLES` and `NggBundleGate`:

| Bundle | Holds | gzip |
|---|---|---|
| `app-more` | the Control Room | 532 KB |
| `app-studio` | the ID Card Studio and the Design Studio | 100 KB |
| `app-club` | the Club desk | 95 KB |
| `app-mentor` | the mentor portal | 66 KB |
| `app-instructor` | the instructor portal | 43 KB |
| `app-analytics` | the M&E workspace | 38 KB |
| `app-summer` | the Summer School desk | 36 KB |

A mentor who never opens the Control Room no longer downloads it, nor the studios. `tests/bundle-split.test.js`
pins each bundle's exact set of files.

**Fonts.** The rebrand (Epilogue and Source Sans) removed three families' files, and with them a preload in
`index.html` that fetched Sora on every page while nothing but old card templates set it; the shell now preloads
the Epilogue heading face. The Journal's service worker precached nine font files that no longer existed. Its
install is `addAll()`, all or nothing, with the failure swallowed, so the Journal would have had **no** offline
shell at all; it precaches the three brand files now, and `tests/fonts.test.js` fails on any font file a page, a
stylesheet or a service worker names that is not there.

