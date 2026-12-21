/* ============================================================================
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
    <div className="mpc-rule" aria-hidden="true"/>
    <nav aria-label="You" className="mpc-nav">{you.map(it => <Mp10SideItem key={it.label} it={it}/>)}</nav>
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
