/* ============================================================================
   THE MEMBER SHELL (docs/design/PORTAL-STRUCTURE.md, owner 22 Dec 2026: "Fix").
   One menu for a member, drawn the same by the portal (/dashboard), Learn (/learn) and the study tools (/study):
   five places — Today · Learn · School · Club · Me — each with its own tabs, from ONE registry
   (NGG_MEMBER_PLACES). Moving between them is nggGo(): the address changes and the router follows, so the page
   never reloads. This file is in the public bundle because the portal (people) and Learn (study) both draw it.
   Below the registry is the chrome itself, moved here unchanged from member10/mp10-chrome.jsx.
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
  { id: "me",     label: "Me",     icon: "ph ph-user-circle", tabs: [["Progress", "/dashboard/growth"], ["Badges", "/dashboard/passport"], ["Journal", "/dashboard/journal", "", [["Entries", "/dashboard/journal"], ["Journey", "/dashboard/journal/journey"], ["Write", "/dashboard/journal/write"], ["Goals", "/dashboard/journal/goals"]]],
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
  return { place: NGG_MEMBER_PLACES[0], tab: p === "/dashboard" ? "/dashboard" : "", sub: "" };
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
/** One place's tabs: links, the current one marked. Its name is the place's, so a screen reader hears where. */
function NggPlaceTabs({ place, tab, who }) {
  const w = who || nggMemberWho(), tabs = nggPlaceTabs(place, w);
  if (tabs.length < 2) return null;
  return <nav className="ngg-ptabs" aria-label={place.label}>
    {tabs.map(t => <a key={t[1]} className={"ngg-ptab" + (t[1] === tab ? " is-on" : "")} aria-current={t[1] === tab ? "page" : undefined} {...nggGoLink(t[1])}>{nggTabLabel(t, w)}</a>)}
  </nav>;
}
/** The open tab's own pages, as a second, quieter row — the same in the portal, Learn and the study tools. */
function NggSubTabs({ place, tab, sub, who, go }) {
  const w = who || nggMemberWho(), subs = nggTabSubs(place, tab, w);
  if (!subs.length) return null;
  const t = place.tabs.find(x => x[1] === tab);
  return <nav className="ngg-psubs" aria-label={nggTabLabel(t, w)}>
    {subs.map(x => <a key={x[1]} className={"ngg-psub" + (x[1] === sub ? " is-on" : "")} aria-current={x[1] === sub ? "page" : undefined} {...nggGoLink(x[1], go)}>{nggTabLabel(x, w)}</a>)}
  </nav>;
}
/** The five places as the sidebar's and the tab bar's items (Mp10Side / Mp10Tabs below). */
function nggPlaceItems(here, badges, go) {
  return NGG_MEMBER_PLACES.map(pl => {
    const on = pl.id === here, b = (badges || {})[pl.id] || "";
    return { label: pl.label, icon: on ? pl.icon.replace("ph ", "ph-fill ") : pl.icon, cur: on ? "page" : undefined, badge: b, hasBadge: !!b,
      go: () => (go || nggGo)(pl.tabs[0][1]) };
  });
}
/** The frame for a member app that is not the portal (Learn, the study tools): the same sidebar on a wide
 *  screen, the same five-tab bar on a narrow one, and the place's tabs over the content. Which of the two shows
 *  is the frame's own width (container `nggf`), never the window's. */
function NggMemberFrame({ me, children }) {
  const { place, tab, sub } = nggMemberPlace(typeof location !== "undefined" ? location.pathname : "/");
  const items = nggPlaceItems(place.id);
  const who = me || {};
  return <div className="ngg-frame">
    <Mp10Side places={items} you={[]} me={{ ini: who.ini || "", name: who.name || "Me" }} sub={who.sub || ""}
      onProfile={() => nggGo("/dashboard/me")} onSignOut={() => nggPortalSignOut()}/>
    <div className="ngg-frame-col">
      <NggPlaceTabs place={place} tab={tab}/>
      <NggSubTabs place={place} tab={tab} sub={sub}/>
      <div className="ngg-frame-body">{children}</div>
      <Mp10Tabs tabs={items}/>
    </div>
  </div>;
}

/* ── The chrome (was member10/mp10-chrome.jsx) ──────────────────────────────

   THE PORTAL'S CHROME — the redesign's own (owner, 1 Dec 2026: "Fix the chrome. This layout is a bit faulty.
   Remember Emil's rules … Make it cleaner and sleek. Also, redesign the chrome. Think!").

   Drawn to docs/design/portals/member-portal-v10-913.dc.html and -phone: a 248px sidebar on the tray colour
   (one wordmark, the six places, a hairline, then the two that are about YOU — My Genius ID and Help — and the
   profile card at the foot); a sticky 64px top bar with the page's name, one search and one bell; on a phone a
   top bar of the three numbers a child checks (streak, XP, level) and a five-tab bar whose current tab sits in
   an amber pill. What it took out is as deliberate as what it kept: "Your apps" (the Journal and the Labs are
   one search or one tap away inside their own areas), a second "Get help" button under a Help that is already
   in the list, the centre's name under the wordmark, and a second bell in the page's title row.

   These are plain components fed by Mp9Portal.renderVals() (sideSlot / topSlot / tabSlot), so the compiled
   v9 view keeps its column and only its frame changes. The sidebar folds to a 76px rail when the PORTAL is
   narrower than 1240px — a container query on the frame, never the window's width (CLAUDE.md §11).

   Emil Kowalski's rules (docs/UX-PRINCIPLES.md): a press answers at once (scale .97, 160ms, ease-out); hover
   only where there is a pointer that hovers; nothing on the nav animates its position, because a child presses
   these a hundred times a day; reduced motion keeps the colour change and drops the movement. All of it is in
   styles-app.css under .mpc-*, none of it inline.
   ========================================================================== */

/** One place in the sidebar. The label hides in the rail, so the name is always the button's own. */
function Mp10SideItem({ it }) {
  const name = it.label + (it.badge ? ", " + it.badge + " new" : "");
  return <button type="button" className={"mpc-item" + (it.cur ? " is-on" : "")} onClick={it.go} aria-current={it.cur || undefined} aria-label={name} title={it.label}>
    <i className={it.icon} aria-hidden="true"/>
    <span className="mpc-lbl">{it.label}</span>
    {it.badge ? <span className="mpc-badge" aria-hidden="true">{it.badge}</span> : null}
  </button>;
}

/** The desktop sidebar. `places` and `you` are navVals' items (label, icon, cur, badge, go). */
function Mp10Side({ places, you, me, sub, onProfile, onSignOut }) {
  return <aside aria-label="My NGG" className="mpc-side">
    <a className="mpc-brand" href="/" title="Next Generation Genius: website home"><img src="/assets/logo.png" alt="" width="30" height="30"/><span className="mpc-lbl">My NGG</span></a>
    <nav aria-label="Sections" className="mpc-nav">{places.map(it => <Mp10SideItem key={it.label} it={it}/>)}</nav>
    {you && you.length ? <><div className="mpc-rule" aria-hidden="true"/>
      <nav aria-label="You" className="mpc-nav">{you.map(it => <Mp10SideItem key={it.label} it={it}/>)}</nav></> : null}
    <div className="mpc-me">
      <button type="button" className="mpc-me-open" onClick={onProfile} aria-label={"Your profile and Genius ID: " + me.name} title="Your profile and Genius ID">
        <span className="mpc-ava" aria-hidden="true">{me.ini}</span>
        <span className="mpc-lbl mpc-me-txt"><b>{me.name}</b><small>{sub}</small></span>
      </button>
      <button type="button" className="mpc-out" onClick={onSignOut} aria-label="Sign out" title="Sign out"><i className="ph ph-sign-out" aria-hidden="true"/></button>
    </div>
  </aside>;
}

/** The bell: one per screen. Its name stays "Notifications"; how many are new is said, not only drawn. */
function Mp10Bell({ open, unread, onToggle }) {
  const id = "mpc-bell-n";
  return <button type="button" className="mpc-bell" onClick={onToggle} aria-label="Notifications" aria-expanded={open ? "true" : "false"} aria-describedby={unread ? id : undefined} title="Notifications">
    <i className="ph ph-bell" aria-hidden="true"/>
    {unread ? <><span className="mpc-dot" aria-hidden="true"/><span id={id} className="sr-only">{unread === 1 ? "1 new" : unread + " new"}</span></> : null}
  </button>;
}

/** The desktop top bar: the page's name, one search (the palette, ⌘K), one bell. */
function Mp10Top({ title, onSearch, bell }) {
  return <header className="mpc-top">
    <span className="mpc-top-t">{title}</span>
    <button type="button" className="mpc-search" onClick={onSearch} title="Search or jump to (⌘K)">
      <i className="ph ph-magnifying-glass" aria-hidden="true"/><span>Search or jump to</span><kbd>⌘K</kbd>
    </button>
    <Mp10Bell {...bell}/>
  </header>;
}

/** The phone's top bar. On Home: who you are and your three numbers. Anywhere else: the way back, where you
 *  are, and search — a page reached from "Me" needs a back button more than it needs a streak. */
function Mp10PhoneTop({ home, me, nums, title, showBack, onBack, onProfile, onSearch, bell }) {
  if (home) return <header className="mpc-ptop">
    <button type="button" className="mpc-ptop-me" onClick={onProfile} aria-label="Your profile and Genius ID"><span className="mpc-ava is-lg" aria-hidden="true">{me.ini}</span></button>
    <div className="mpc-nums">{nums.map(n => <span key={n.k} className="mpc-num" role="img" aria-label={n.k + ": " + n.v} title={n.k + ": " + n.v}><i className={n.icon} aria-hidden="true"/>{n.short}</span>)}</div>
    <Mp10Bell {...bell}/>
  </header>;
  return <header className="mpc-ptop">
    {showBack ? <button type="button" className="mpc-icon" onClick={onBack} aria-label="Back"><i className="ph ph-caret-left" aria-hidden="true"/></button> : null}
    <span className="mpc-ptop-t">{title}</span>
    <button type="button" className="mpc-icon" onClick={onSearch} aria-label="Search or jump to"><i className="ph ph-magnifying-glass" aria-hidden="true"/></button>
    <Mp10Bell {...bell}/>
  </header>;
}

/** The phone's tab bar: the design's five, the current one in an amber pill. Labels always show (a child reads
 *  the word, not the icon). Its name stays "My NGG": the portal measures and scrolls against it. */
function Mp10Tabs({ tabs }) {
  return <nav aria-label="My NGG" className="mpc-tabs">{tabs.map(t => <button key={t.label} type="button" className={"mpc-tab" + (t.cur ? " is-on" : "")} onClick={t.go} aria-current={t.cur || undefined}>
    <span className="mpc-tab-box"><i className={t.icon} aria-hidden="true"/>{t.hasBadge ? <span className="mpc-dot" aria-hidden="true"/> : null}</span>
    <span className="mpc-tab-l">{t.label}</span>{t.hasBadge ? <span className="sr-only">, something new</span> : null}
  </button>)}</nav>;
}
