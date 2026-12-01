# Next: the portal home screens (28 Nov 2026)

Read `docs/design/HANDOFF-REDESIGN.md` (the owner's redesign handoff; the bundle is not in this repo) first.

## Done on `claude/ngg-portal-navigation`
The member portal's MENU is the v10 design's, one menu for every age and view (`mp9Areas` in
`src/modules/member9/mp9-more.jsx`; parity held by `tests/member-nav.test.js`). The family portal's phone bar
already matched the v4 design; its desktop sidebar now has the design's Family account and Help (`sideItems`
in `fp3-app.jsx`). The design's **Learning** item is not added: there is no family Learning page to point at yet.

**Member v10 Today, 9–13 (desktop board) is done.** It is the design itself, compiled, bound to real data:
- `tools/bind-mp10a.py` turns `docs/design/portals/member-portal-v10-913.dc.html` into
  `src/modules/member10/mp10a-subs.json` (regenerate, never edit the JSON); `tools/dc-compile.js` (with the
  handoff's patch applied) compiles it to `mp10a-view.jsx`. The binder ASSERTS no sample copy is left.
- Values: `mp10Vals()` in `mp9-more.jsx`; it is shown from `todaySlot()` when `v10Today()` (under 14).
  v9's own Today blocks are hidden by `v9Today` (a sub in `mp9-subs.json`) so nothing shows twice.
- Honest substitutions, each because no source exists: "Points this week" is the XP total; the proverb card is
  dropped; the PetMini slot is empty; the board's own sidebar, top bar and `<main>` are dropped (the portal frame
  has them); fonts are the portal's self-hosted ones, not the design's Google Fonts.
- 14+ keep the v9 Today. Checks in `tests/member-v9.test.js` (the K2 member, aged 11): the board's sections,
  their name, no sample copy, nothing twice, "See all" opens Learn.

## Not done, in this order
1. **The phone board** (`member-portal-v10-913-phone.dc.html`, already in the repo): same binder
   approach; today a phone shows the desktop board stacked by its own container queries.
2. **Family v4 Today + child switcher** (handoff §4.6): same method; `fp3-app.jsx` is the controller to extend.
3. **Learn and Labs v2** (handoff §4.7).
4. Then the 14–15 and 16–17 member bands.

Faithful (`appadmin-oss/faithful`): `faithful outline <board>` lists a board's copy and structure in seconds,
which is the fastest way to write the subs map; `faithful verify <board> --build <url>` once it renders.
