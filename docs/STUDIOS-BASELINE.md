# Learner studios · production baseline

Tested revision `ee494fb` with the built SPA, real PHP routes, disposable SQLite records and signed session cookies. The Chromium sessions used separate learner and administrator accounts.

| Action | What happened |
|---|---|
| Administrator opens /designer at 390 px and 1280 px | The template chooser appears with zero canvases. Choosing Poster (A4 portrait) creates both Fabric canvases. Neither viewport overflows. |
| Administrator renames the poster, saves and selects PNG | “Saved” appears at both widths. Both sessions download centre-print-rehearsal-300dpi.png. No failed requests or uncaught page errors. |
| Course member opens /designer at 390 px and selects the same poster | The member sees Save, Publish and Batch. The console reports 403 for four staff reads covering templates, cards, volunteer cards and assets. |
| Member names and saves the poster | The save POST to the staff registration endpoint returns 403. A PNG can still be downloaded. The member has no personal saved poster to reopen from the server. |

## Baseline commands

- `node build.js` produced build `01b019c9f9` and prerendered 26 pages.
- `npm run test:designer` reported 75 passed, 0 failed.
- `node tests/bundle-split.test.js` reported 24 passed, 0 failed.
- `node tests/net-audit.test.js` reported 69 passed, 2 failed. Both child dashboard widths made two requests to the member notifications endpoint.
- `node tools/perf-probe.js /designer` reported cold FCP 0.9 s, LCP 5.8 s, 1125 KB and 23 requests. Warm FCP was 0.4 s, LCP 1.1 s, 4 KB and 23 requests. The logged “app drawn” times of 124.6 s and 120.6 s include the probe's readiness timeout. This probe gives every API request a 503 and cannot measure an authenticated editor becoming usable.
