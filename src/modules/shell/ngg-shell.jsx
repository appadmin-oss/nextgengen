/* ============================================================================
   THE MEMBER SHELL (docs/design/PORTAL-STRUCTURE.md, owner 22 Dec 2026: "Fix").
   One menu for a member, drawn the same by the portal (/dashboard), Learn (/learn) and the study tools (/study):
   five places — Today · Learn · School · Club · Me — each with its own tabs, from ONE registry
   (NGG_MEMBER_PLACES). Moving between them is nggGo(): the address changes and the router follows, so the page
   never reloads. This file is in the public bundle because the portal (people) and Learn (study) both draw it.
   The frame is NGG UI's (UiApp, src/ui/ui-kit.jsx); the old member10 chrome was retired with the member portal's rebuild.
   ========================================================================== */

/* The five places, navigated like Apple's own apps (docs/design/NAVIGATION-STACKS.md, owner 27 Dec 2026). A place
   is [home, ...pages]; each entry is [label, path, flag, segments, icon, line]:
   - the FIRST entry is the place's home: where the place opens. On a phone it lists the place's pages as rows; with
     the sidebar, the pages are nested under the place instead. A page shows "‹ Place" to go back, never a tab row.
   - `segments` are views of the SAME thing (Today | Week, Practise | Flashcards | Quiz me), at most three, drawn as
     one segmented control on that page. Anything that is not a view of the same thing is a page, not a segment.
   - `flag` keeps an entry for some members only ("older": 14 and over; "money": anyone who handles their own money;
     "studio": a member on a design course), read from what the portal knows (nggMemberWho).
   - `icon` and `line` are what the home's list of pages shows.
   - a place's `index: "after"` lists its pages below the home's own content (Me: the profile, then the pages).
   - `group` (optional, the 7th) is the heading the home lists the page under ("My progress", "Account"); "-" keeps a
     page off the home's list because a card on the home already leads there (League, from Today's league card):
     one route to a place, not two (NN/g: children are confused by two). The sidebar still nests it. */
const NGG_MEMBER_PLACES = [
  { id: "today",  label: "Today",  icon: "ph ph-house", tabs: [["Today", "/dashboard", "", [["Today", "/dashboard"], ["Week", "/dashboard/timetable"]]],
    ["League", "/dashboard/league", "", null, "ph ph-trophy", "This week's league and the session's standings", "-"]] },
  { id: "learn",  label: "Learn",  icon: "ph ph-book-open-text", tabs: [
    ["Lessons", "/learn"],
    ["Homework", "/dashboard/learn", "", null, "ph ph-backpack", "What your instructors set, and when it is due"],
    ["Review", "/learn/review", "", [["Practise", "/learn/review"], ["Flashcards", "/study/revise"], ["Quiz me", "/study/revise/quiz"]], "ph ph-cards", "Practise, flashcards and quizzes"],
    ["Notes", "/learn/notes", "", [["My notes", "/learn/notes"], ["Summarise", "/study/revise/notes"]], "ph ph-note-pencil", "Your notes, and the main points of them"],
    ["Labs", "/study/labs", "", null, "ph ph-flask", "Climb a subject to your level, one topic at a time"],
    ["Typing course", "/study/tools/typing", "", null, "ph ph-keyboard", "Touch typing, ten minutes a day"],
    ["Maths & words", "/study/tools", "", null, "ph ph-calculator", "Calculator, graphs, number bases and a dictionary"],
    ["Focus timer", "/study", "", null, "ph ph-timer", "Time a study block and see your week"],
    ["Design Studio", "/studio/design", "studio", null, "ph ph-paint-brush", "Your design course"]] },
  { id: "school", label: "School", icon: "ph ph-graduation-cap", tabs: [["Study hour", "/learn/school"],
    ["Curriculum", "/learn/school/curriculum", "", null, "ph ph-list-checks", "What your class is taught this term"],
    ["My school", "/learn/school/my-school", "", null, "ph ph-buildings", "Your school, class and term dates"],
    ["My plan", "/learn/school/plan", "", null, "ph ph-calendar-check", "When you study, and what"],
    ["Report", "/dashboard/results", "", null, "ph ph-exam", "Your school results each term"]] },
  { id: "club",   label: "Club",   icon: "ph ph-users-three", tabs: [["Saturday", "/dashboard/saturday"],
    ["Mentor", "/dashboard/mentor", "", null, "ph ph-chats-circle", "Talk to your mentor"],
    ["Reflect", "/dashboard/companion", "", null, "ph ph-sparkle", "How your week went"],
    ["Projects & ideas", "/dashboard/community", "", null, "ph ph-lightbulb", "Your pod's projects and ideas"],
    ["NGG Community", "/community", "", null, "ph ph-globe-hemisphere-west", "Every member's work, in one place"],
    ["Opportunities", "/dashboard/opportunities", "older", null, "ph ph-rocket-launch", "Competitions, programmes and things to apply for"]] },
  /* Me (structure C, owner 28 Dec 2026, docs/design/proposals/me-structure.html): who you are first, then what you
     have earned (Achievements, a game), what NGG has issued and checked (My record), and what you made (My work). */
  { id: "me",     label: "Me",     icon: "ph ph-user-circle", index: "after", tabs: [["Me", "/dashboard/me"],
    ["Achievements", "/dashboard/achievements", "", null, "ph ph-medal", "Medals and their levels", "My progress"],
    ["My record", "/dashboard/record", "", null, "ph ph-certificate", "Certificates and learning NGG has checked", "My progress"],
    ["My work", "/dashboard/work", "", null, "ph ph-folder-simple", "Your portfolio and learning outside NGG", "My progress"],
    ["Goals", "/dashboard/growth", "", null, "ph ph-target", "Your goal, life skills and future me", "My progress"],
    ["Journal", "/dashboard/journal", "", null, "ph ph-notebook", "Your entries and your mentor's replies", "My progress"],
    ["Genius ID", "/dashboard/id", "", null, "ph ph-identification-card", "Your card, sign-in, family and devices", "Account"],
    ["Money", "/dashboard/account", "money", null, "ph ph-wallet", "Fees, payments and receipts", "Account"],
    ["Help", "/dashboard/help", "", null, "ph ph-lifebuoy", "Get help, ask the NGG team, see your requests", "Account"]] },
];
/* Addresses that are not a tab or a sub-page of their own: [prefix, place, tab, sub, "page"]. First match wins, so
   the deeper address comes first. Every old address keeps working: it lands on its place. An address BELOW a prefix
   (a lesson under /learn), or one marked "page", is a page of that tab: it gets "‹ Tab", never the home's list. */
const NGG_PLACE_EXTRA = [
  ["/learn/school/curriculum", "school", "/learn/school/curriculum"], ["/learn/school/my-school", "school", "/learn/school/my-school"],
  ["/learn/school/plan", "school", "/learn/school/plan"], ["/learn/school", "school", "/learn/school"],
  ["/learn/curriculum", "school", "/learn/school/curriculum"], ["/learn/hour", "school", "/learn/school"], ["/learn/plan", "school", "/learn/school/plan"],
  ["/learn/timetable", "today", "/dashboard/timetable"], ["/learn/portfolio", "me", "/dashboard/work"], ["/learn/pet", "me", "/dashboard/me", "", "page"],
  ["/dashboard/passport", "me", "/dashboard/achievements"],
  ["/learn/review", "learn", "/learn/review"], ["/learn/notes", "learn", "/learn/notes"], ["/learn", "learn", "/learn"],
  ["/study/revise/quiz", "learn", "/learn/review", "/study/revise/quiz"], ["/study/revise/notes", "learn", "/learn/notes", "/study/revise/notes"],
  ["/study/revise", "learn", "/learn/review", "/study/revise"], ["/study/cards", "learn", "/learn/review", "/study/revise"],
  ["/study/ai", "learn", "/learn/review", "/study/revise/quiz"], ["/learn/labs", "learn", "/study/labs"],
  ["/study/tools/typing", "learn", "/study/tools/typing"], ["/study/typing", "learn", "/study/tools/typing"], ["/study/tools", "learn", "/study/tools"],
  ["/study/calc", "learn", "/study/tools"], ["/study/graph", "learn", "/study/tools"], ["/study/dict", "learn", "/study/tools"], ["/study/maths", "learn", "/study/tools"],
  ["/study/words", "learn", "/study/tools"], ["/study/focus", "learn", "/study"], ["/study", "learn", "/study/labs"], ["/studio", "learn", "/studio/design"], ["/dashboard/learning", "learn", "/dashboard/learn"],
  ["/dashboard/support", "me", "/dashboard/help", "", "page"], ["/dashboard/records", "me", "/dashboard/help", "", "page"],
  ["/dashboard/requests", "me", "/dashboard/help", "", "page"], ["/dashboard/more", "me", "/dashboard/me"],
  ["/community", "club", "/community"],
  /* The public site's pages a member reads from inside their own frame (app.jsx): what they agreed to and how to
     get help are Me's Help; the shop is Me's money. The rest of the public site lights no place (nggMemberPlace). */
  ["/policies", "me", "/dashboard/help"], ["/handbook", "me", "/dashboard/help"], ["/legal", "me", "/dashboard/help"], ["/support", "me", "/dashboard/help"],
  ["/contact", "me", "/dashboard/help"], ["/shop", "me", "/dashboard/account"], ["/shop-order", "me", "/dashboard/account"],
];
/* The simple view's plainer words (a member who chose it, or a young one): the same tab, the same place, a
   plainer name. Only the words change, so a child who moves to the full view never relearns where anything is. */
const NGG_SIMPLE_WORDS = { "/dashboard/timetable": "When to come", "/dashboard/learn": "My homework", "/learn": "My lessons", "/dashboard/results": "My school report",
  "/dashboard/saturday": "This Saturday", "/dashboard/mentor": "Talk to my mentor", "/dashboard/companion": "How my week went", "/dashboard/opportunities": "Things to apply for",
  "/dashboard/growth": "My goals", "/dashboard/achievements": "My medals", "/dashboard/record": "My certificates", "/dashboard/league": "My league", "/dashboard/journal": "My journal", "/dashboard/id": "My card", "/dashboard/help": "Get help",
  "/dashboard/support": "Ask the NGG team", "/study/tools/typing": "Learn to type" };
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
  for (const [pre, id, tab, sub, kind] of NGG_PLACE_EXTRA) if (p === pre || p.indexOf(pre + "/") === 0)
    return { place: NGG_MEMBER_PLACES.find(x => x.id === id), tab, sub: sub || "", deep: p !== pre || kind === "page" };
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
  nggAnnounceScreen();
}
/** A link that moves with nggGo (or the caller's own go) on a plain click and stays a real link for a new tab. */
function nggGoLink(path, go) {
  return { href: path, onClick: e => { if (e.metaKey || e.ctrlKey || e.shiftKey || e.button) return; e.preventDefault(); (go || nggGo)(path); } };
}
/** The frame for a member app that is not the portal (Learn, the study tools): the portal's own frame (NGG UI's
 *  UiApp: the five places as a sidebar with the open place's pages, a bottom bar on a phone), "‹ Place" on a page,
 *  the page's segments when it has views of the same thing, and the home's list of pages. */
/** A place's pages for this member: everything after its home. */
function nggPlacePages(place, who) { return nggPlaceTabs(place, who).slice(1); }
/** What the frame needs to draw where a member is (NAVIGATION-STACKS.md), from the one registry:
 *  { places (each with its pages when open), home (is this the place's home?), back ({label, href} on a page),
 *    title (the page's own name) }. `badges` is { [placeId]: n, tabs: { [path]: n } } from the portal. */
function nggPlaceNav(place, tab, who, outside, badges, deep) {
  const w = who || nggMemberWho(), bd = badges || {}, bt = bd.tabs || {};
  const home = !outside && !deep && (!tab || tab === place.tabs[0][1]);
  const cur = place.tabs.find(t => t[1] === tab);
  /* A page below a tab goes back to that tab ("‹ Help" from Ask NGG); a tab goes back to its place's home. */
  const up = deep && cur && tab !== place.tabs[0][1] ? { label: nggTabLabel(cur, w), href: tab } : { label: place.label, href: place.tabs[0][1] };
  const places = NGG_MEMBER_PLACES.map(pl => ({ id: pl.id, label: pl.label, icon: pl.icon, href: pl.tabs[0][1], badge: bd[pl.id] || "",
    pages: nggPlacePages(pl, w).map(t => ({ id: t[1], label: nggTabLabel(t, w), href: t[1], current: !outside && pl.id === place.id && t[1] === tab, badge: bt[t[1]] || "" })) }));
  return { places, home, back: !outside && !home ? up : null,
    title: cur && !home ? nggTabLabel(cur, w) : place.label };
}
/** A place's home lists the place's pages (a phone has no sidebar to show them). One list, from the registry. */
function NggPlaceIndex({ place, who, badges, go, frame }) {
  const w = who || nggMemberWho(), bt = (badges || {}).tabs || {};
  const pages = nggPlacePages(place, w);
  if (!pages.length) return null;
  /* Above the home's own content, as the Library tab of a phone's music app lists its sections before what was added
     recently: the way to every page is seen first. In the frame it takes the frame's padding; in the portal, the page's. */
  const groups = [];
  pages.forEach(t => { const g = t[6] || ""; if (g === "-") return; let G = groups.find(x => x.g === g); if (!G) groups.push(G = { g, rows: [] }); G.rows.push(t); });
  if (!groups.length) return null;
  return <div className={"ngg-index" + (frame ? " ui-apphead" : "")}>{groups.map(G => { const h = G.g || "In " + place.label;
    return <UiSection key={h} title={h}><UiCard flush>
      <UiList label={h} go={go || (p => nggGo(p))} rows={G.rows.map(t => ({ id: t[1], icon: t[4] || place.icon, title: nggTabLabel(t, w), meta: t[5] || "",
        href: t[1], badge: bt[t[1]] ? { tone: "warn", text: String(bt[t[1]]) } : null }))}/>
    </UiCard></UiSection>; })}</div>;
}
/** Who gets the member frame: an NGG member (not a Summer School account, not staff, not a family). One rule, used
 *  by the app's chrome (app.jsx) and the study tools alike. */
function nggIsMemberShell(m) {
  return !!m && String(m.type || "NGG").toUpperCase() === "NGG" && String(m.role || "member") === "member";
}
/* `title` names a public page the member is reading inside the frame (it has no place, so it has no tabs). */
function NggMemberFrame({ me, title, children }) {
  const { place, tab, sub, outside, deep } = nggMemberPlace(typeof location !== "undefined" ? location.pathname : "/");
  const who = nggMemberWho(), m = me || {};
  const nav = nggPlaceNav(place, tab, who, outside, null, deep);
  const segs = outside ? [] : nggTabSubs(place, tab, who);
  return <UiApp brand={{ name: "My NGG", line: "Next Generation Genius", logo: "/assets/logo.png", href: "/dashboard" }}
    places={nav.places} current={outside ? "" : place.id} onGo={p => nggGo(p)} crumbs={outside ? [title || "NGG"] : [nav.title]} back={nav.back}
    account={{ name: m.name || "Me", line: m.sub || "", onSignOut: () => nggPortalSignOut() }}>
    {segs.length ? <div className="ui-apphead"><UiTabs label={nav.title} current={sub || tab} onGo={p => nggGo(p)}
      items={segs.map(x => ({ id: x[1], label: nggTabLabel(x, who), href: x[1] }))}/></div> : null}
    {nav.home && !outside ? <NggPlaceIndex place={place} who={who} frame/> : null}
    <div className="ngg-frame-body">{children}</div>
  </UiApp>;
}
