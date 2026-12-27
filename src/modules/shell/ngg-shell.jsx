/* ============================================================================
   THE MEMBER SHELL (docs/design/PORTAL-STRUCTURE.md, owner 22 Dec 2026: "Fix").
   One menu for a member, drawn the same by the portal (/dashboard), Learn (/learn) and the study tools (/study):
   five places — Today · Learn · School · Club · Me — each with its own tabs, from ONE registry
   (NGG_MEMBER_PLACES). Moving between them is nggGo(): the address changes and the router follows, so the page
   never reloads. This file is in the public bundle because the portal (people) and Learn (study) both draw it.
   The frame is NGG UI's (UiApp, src/ui/ui-kit.jsx); the old member10 chrome was retired with the member portal's rebuild.
   ========================================================================== */

/* The five places. A tab is [label, path, flag, subs]. flag keeps a tab for some members only ("older": 14 and
   over; "money": anyone who handles their own money; "studio": a member on a design course), read from what the
   portal knows (nggMemberWho). subs are the tab's own pages, [label, path, flag]: drawn as a second row only while
   the tab is open, so a place never shows more than five tabs and no page goes missing. The first tab is where
   the place opens; a tab with subs opens on its first. */
const NGG_MEMBER_PLACES = [
  { id: "today",  label: "Today",  icon: "ph ph-house", tabs: [["Today", "/dashboard"], ["Week", "/dashboard/timetable"]] },
  { id: "learn",  label: "Learn",  icon: "ph ph-book-open-text", tabs: [
    ["Lessons", "/learn", "", [["Lessons", "/learn"], ["Design Studio", "/studio/design", "studio"]]],
    ["Homework", "/dashboard/learn"],
    ["Review", "/learn/review", "", [["Practise", "/learn/review"], ["Flashcards", "/study/revise"], ["Quiz me", "/study/revise/quiz"]]],
    ["Labs & tools", "/study/labs"],
    ["Notes", "/learn/notes", "", [["My notes", "/learn/notes"], ["Summarise notes", "/study/revise/notes"]]]] },
  { id: "school", label: "School", icon: "ph ph-graduation-cap", tabs: [["Study hour", "/learn/school"], ["Curriculum", "/learn/school/curriculum"], ["My school", "/learn/school/my-school"], ["My plan", "/learn/school/plan"], ["Report", "/dashboard/results"]] },
  { id: "club",   label: "Club",   icon: "ph ph-users-three", tabs: [["Saturday", "/dashboard/saturday"], ["Mentor", "/dashboard/mentor"], ["Reflect", "/dashboard/companion"],
    ["Projects", "/dashboard/community", "", [["Projects & ideas", "/dashboard/community"], ["NGG Community", "/community"]]], ["Opportunities", "/dashboard/opportunities", "older"]] },
  { id: "me",     label: "Me",     icon: "ph ph-user-circle", tabs: [["Progress", "/dashboard/growth"], ["Badges", "/dashboard/passport"], ["Journal", "/dashboard/journal"],
    ["Genius ID", "/dashboard/me", "", [["Profile & ID card", "/dashboard/me"], ["Money", "/dashboard/account", "money"]]],
    ["Help", "/dashboard/help", "", [["Help", "/dashboard/help"], ["Ask NGG", "/dashboard/support"], ["My requests", "/dashboard/records"]]]] },
];
/* Addresses that are not a tab or a sub-page of their own: [prefix, place, tab, sub]. First match wins, so the
   deeper address comes first. Every old address keeps working: it lands on its place. */
const NGG_PLACE_EXTRA = [
  ["/learn/school/curriculum", "school", "/learn/school/curriculum"], ["/learn/school/my-school", "school", "/learn/school/my-school"],
  ["/learn/school/plan", "school", "/learn/school/plan"], ["/learn/school", "school", "/learn/school"],
  ["/learn/curriculum", "school", "/learn/school/curriculum"], ["/learn/hour", "school", "/learn/school"], ["/learn/plan", "school", "/learn/school/plan"],
  ["/learn/timetable", "today", "/dashboard/timetable"], ["/learn/portfolio", "me", "/dashboard/passport"], ["/learn/pet", "me", "/dashboard/passport"],
  ["/learn/review", "learn", "/learn/review"], ["/learn/notes", "learn", "/learn/notes"], ["/learn", "learn", "/learn", "/learn"],
  ["/study/revise/quiz", "learn", "/learn/review", "/study/revise/quiz"], ["/study/revise/notes", "learn", "/learn/notes", "/study/revise/notes"],
  ["/study/revise", "learn", "/learn/review", "/study/revise"], ["/study/cards", "learn", "/learn/review", "/study/revise"],
  ["/study/ai", "learn", "/learn/review", "/study/revise/quiz"], ["/learn/labs", "learn", "/study/labs"],
  ["/study", "learn", "/study/labs"], ["/studio", "learn", "/learn", "/studio/design"], ["/dashboard/learning", "learn", "/dashboard/learn"],
  ["/dashboard/requests", "me", "/dashboard/help", "/dashboard/records"], ["/dashboard/more", "me", ""],
  ["/community", "club", "/dashboard/community", "/community"],
  /* The public site's pages a member reads from inside their own frame (app.jsx): what they agreed to and how to
     get help are Me's Help; the shop is Me's money. The rest of the public site lights no place (nggMemberPlace). */
  ["/policies", "me", "/dashboard/help"], ["/legal", "me", "/dashboard/help"], ["/support", "me", "/dashboard/help"],
  ["/contact", "me", "/dashboard/help"], ["/shop", "me", ""], ["/shop-order", "me", ""],
];
/* The simple view's plainer words (a member who chose it, or a young one): the same tab, the same place, a
   plainer name. Only the words change, so a child who moves to the full view never relearns where anything is. */
const NGG_SIMPLE_WORDS = { "/dashboard/timetable": "When to come", "/dashboard/learn": "My homework", "/learn": "My lessons", "/dashboard/results": "My school report",
  "/dashboard/saturday": "This Saturday", "/dashboard/mentor": "Talk to my mentor", "/dashboard/companion": "How my week went", "/dashboard/opportunities": "Things to apply for",
  "/dashboard/growth": "My goals", "/dashboard/passport": "My badges", "/dashboard/journal": "My journal", "/dashboard/me": "My profile", "/dashboard/help": "Get help",
  "/dashboard/support": "Ask the NGG team" };
const nggTabLabel = (t, who) => (who && who.simple && NGG_SIMPLE_WORDS[t[1]]) || t[0];
/** What the portal knows about the member that decides a tab: { older, money, studio, simple }. The portal remembers it
 *  for Learn and the study tools; before the portal has been opened, an age-gated tab shows and the rest do not. */
function nggMemberWho() { try { return Object.assign({ older: true, money: false, studio: false, simple: false }, JSON.parse(sessionStorage.getItem("ngg.who") || "{}")); } catch (_) { return { older: true, money: false, studio: false, simple: false }; } }
function nggSetMemberWho(who) { try { sessionStorage.setItem("ngg.who", JSON.stringify(who)); } catch (_) {} }
const nggTabShown = (t, who) => !t[2] || !!who[t[2]];
/** A place's tabs for this member. */
function nggPlaceTabs(place, who) { const w = who || nggMemberWho(); return place.tabs.filter(t => nggTabShown(t, w)); }
/** A tab's own pages for this member ([] when it has none, or only one is left). */
function nggTabSubs(place, tab, who) {
  const w = who || nggMemberWho(), t = place.tabs.find(x => x[1] === tab);
  const subs = t && t[3] ? t[3].filter(x => nggTabShown(x, w)) : [];
  return subs.length > 1 ? subs : [];
}
/** Where an address belongs: { place, tab, sub } (tab and sub are paths; "" when none is lit). */
function nggMemberPlace(path) {
  const p = String(path || "/").replace(/\/+$/, "") || "/";
  for (const pl of NGG_MEMBER_PLACES) for (const t of pl.tabs) {
    if (t[1] === p) return { place: pl, tab: t[1], sub: t[3] ? t[1] : "" };
    for (const x of t[3] || []) if (x[1] === p) return { place: pl, tab: t[1], sub: x[1] };
  }
  for (const [pre, id, tab, sub] of NGG_PLACE_EXTRA) if (p === pre || p.indexOf(pre + "/") === 0) return { place: NGG_MEMBER_PLACES.find(x => x.id === id), tab, sub: sub || "" };
  /* An address of the member app nobody listed lands on Today; one from the public site is in no place at all. */
  if (/^\/(dashboard|learn|study|studio)(\/|$)/.test(p)) return { place: NGG_MEMBER_PLACES[0], tab: p === "/dashboard" ? "/dashboard" : "", sub: "" };
  return { place: NGG_MEMBER_PLACES[0], tab: "", sub: "", outside: true };
}
/** Go to an address inside the member app without reloading the page: the address changes, then the router and
 *  whichever app owns the address follow it (each already listens for back/forward). The Journal is its own
 *  installable app, so it is the one real page load. { replace: true } forwards an old address without leaving
 *  it in the history, so Back does not bounce. */
function nggGo(path, opts) {
  const replace = !!(opts && opts.replace);
  if (/^\/journal(\/|$)/.test(path)) { if (replace) location.replace(path); else location.assign(path); return; }
  try { if (replace) history.replaceState({}, "", path); else if (location.pathname + location.search !== path) history.pushState({}, "", path); }
  catch (_) { location.assign(path); return; }
  try { window.dispatchEvent(new PopStateEvent("popstate", { state: {} })); } catch (_) {}
  try { window.scrollTo(0, 0); } catch (_) {}
}
/** A link that moves with nggGo (or the caller's own go) on a plain click and stays a real link for a new tab. */
function nggGoLink(path, go) {
  return { href: path, onClick: e => { if (e.metaKey || e.ctrlKey || e.shiftKey || e.button) return; e.preventDefault(); (go || nggGo)(path); } };
}
/** The frame for a member app that is not the portal yet (Learn, the study tools): the portal's own frame
 *  (NGG UI's UiApp: the five places as a sidebar, a bottom bar on a phone), and the place's tabs over the app.
 *  Until Learn is rebuilt on the kit (NGG-UI.md, retirement order), a tab's own pages show as a row of links under
 *  the tabs; on the rebuilt portal they are links inside the page, because a tab has no tabs. */
/** Who gets the member frame: an NGG member (not a Summer School account, not staff, not a family). One rule, used
 *  by the app's chrome (app.jsx) and the study tools alike. */
function nggIsMemberShell(m) {
  return !!m && String(m.type || "NGG").toUpperCase() === "NGG" && String(m.role || "member") === "member";
}
/* `title` names a public page the member is reading inside the frame (it has no place, so it has no tabs). */
function NggMemberFrame({ me, title, children }) {
  const { place, tab, sub, outside } = nggMemberPlace(typeof location !== "undefined" ? location.pathname : "/");
  const who = nggMemberWho(), m = me || {};
  const places = NGG_MEMBER_PLACES.map(pl => ({ id: pl.id, label: pl.label, icon: pl.icon, href: pl.tabs[0][1] }));
  const tabs = nggPlaceTabs(place, who), subs = nggTabSubs(place, tab, who);
  const curT = place.tabs.find(t => t[1] === tab), curS = subs.find(x => x[1] === sub);
  const crumbs = outside ? [title || "NGG"] : [place.label].concat(curT ? [nggTabLabel(curT, who)] : []).concat(curS && curS[1] !== tab ? [nggTabLabel(curS, who)] : []).concat(title && !curT ? [title] : []);
  return <UiApp brand={{ name: "My NGG", line: "Next Generation Genius", logo: "/assets/logo.png", href: "/dashboard" }}
    places={places} current={outside ? "" : place.id} onGo={p => nggGo(p)} crumbs={crumbs}
    account={{ name: m.name || "Me", line: m.sub || "", onSignOut: () => nggPortalSignOut() }}>
    <div className="ui-apphead">
      {!outside && tabs.length > 1 ? <UiTabs label={place.label} current={tab} onGo={p => nggGo(p)} items={tabs.map(t => ({ id: t[1], label: nggTabLabel(t, who), href: t[1] }))}/> : null}
      {!outside && subs.length ? <nav className="ui-choice" aria-label={curT ? nggTabLabel(curT, who) : place.label}>
        {subs.map(x => <a key={x[1]} className="ui-chip" aria-current={x[1] === sub ? "page" : undefined} {...nggGoLink(x[1])}>{nggTabLabel(x, who)}</a>)}</nav> : null}
    </div>
    <div className="ngg-frame-body">{children}</div>
  </UiApp>;
}
