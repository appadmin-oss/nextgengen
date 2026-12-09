/* ============================================================================
   HOME ON A PHONE — the redesign's three phone boards (docs/design/portals/member-portal-v10-913-phone,
   -1415-phone, -1617-phone), one component (owner, 2 Dec 2026: "Improve the home on mobile, it is terrible,
   learn a bit from Duolingo (also for the nav)").

   What it takes from Duolingo is method, not styling (owner decision 9, HANDOFF-REDESIGN §1): ONE hero task
   with ONE big button at the top — Duolingo built its path because learners "weren't sure whether they were
   using Duolingo the correct or best way", and a child opening this screen should never have to wonder what to
   do next — then four round shortcuts, the week as a path of steps (done, now, next), short daily quests with
   their bars, and swipe rows for what to learn and what is coming. The streak is always in view, in the top bar.

   One screen for three ages, not three screens: a band (9–13 · 14–15 · 16+) only chooses WHICH sections show
   and what the hero is called (Mp10PhoneHome's MPH_BANDS), so a member who has a birthday keeps the same places
   and the same controls. Every value is the record's, built by Mp9Portal.phoneHomeVals(): nothing the boards
   drew as sample (a savings goal, mentees, a capstone) is shown where nothing records it.
   ========================================================================== */

/** Which sections each age band shows, in order. */
const MPH_BANDS = {
  // Four sections under the hero at most: the Saturday plan lives under Missions and the study plan under
  // Progress, one tap away, rather than in a fifth card on a screen a child scrolls with a thumb (owner, 2 Dec
  // 2026: "reduce clutter where necessary").
  a: ["path", "quests", "learn", "pet"],
  b: ["quests", "coming", "learn", "mentor"],
  c: ["needs", "opps", "learn", "mentor"],
};

function MphSection({ title, aside, children, label }) {
  return <section className="mph-card" aria-label={label || title}>
    {title ? <div className="mph-head"><h2 className="mph-h">{title}</h2>{aside || null}</div> : null}
    {children}
  </section>;
}

/** The one thing to do now. */
function MphHero({ hero }) {
  if (!hero) return null;
  return <section className="mph-hero" aria-labelledby="mph-hero-t">
    <div className="mph-hero-top"><span className="mph-eyebrow">{hero.eyebrow}</span>{hero.pill ? <span className={"mph-pill " + (hero.pillTone || "")}>{hero.pill}</span> : null}</div>
    <h2 id="mph-hero-t" className="mph-hero-t">{hero.t}</h2>
    {hero.d ? <p className="mph-hero-d">{hero.d}</p> : null}
    {hero.steps && hero.steps.length > 1 ? <div className="mph-steps" role="img" aria-label={hero.stepsLabel}>{hero.steps.map((s, i) => <span key={i} className={"mph-step is-" + s}/>)}</div> : null}
    {hero.cta ? <button type="button" className="mph-go" onClick={hero.go}>{hero.cta}<i className="ph-bold ph-arrow-right" aria-hidden="true"/></button> : null}
  </section>;
}

function MphShortcuts({ items }) {
  return <nav className="mph-shorts" aria-label="Shortcuts">{items.map(s => <button key={s.l} type="button" className="mph-short" onClick={s.go}>
    <span className={"mph-short-i is-" + s.tone}><i className={s.icon} aria-hidden="true"/></span><span className="mph-short-l">{s.l}</span>
  </button>)}</nav>;
}

/** The week as a path: done, now, next — and where it leads. */
function MphPath({ path }) {
  return <MphSection title="This week" aside={path.count ? <span className="mph-chip is-ok">{path.count}</span> : null}>
    <ol className="mph-path">{path.nodes.map((n, i) => <li key={i} className={"mph-node is-" + n.state}>
      <span className="mph-dot" aria-hidden="true">{n.state === "done" ? <i className="ph-bold ph-check"/> : n.state === "now" ? <i className="ph-fill ph-star"/> : n.state === "goal" ? <i className="ph-fill ph-trophy"/> : null}</span>
      <span className="mph-node-txt"><b>{n.t}</b><small>{n.s}</small></span>
      <span className="sr-only">{n.state === "done" ? "Done" : n.state === "now" ? "Up now" : n.state === "goal" ? "Where this leads" : "Next"}</span>
    </li>)}</ol>
  </MphSection>;
}

function MphQuests({ quests, title }) {
  return <MphSection title={title} aside={<span className="mph-chip">Resets at midnight</span>}>
    <ul className="mph-quests">{quests.map(q => <li key={q.t} className="mph-quest">
      <span className={"mph-q-i is-" + q.tone}><i className={q.icon} aria-hidden="true"/></span>
      <span className="mph-q-body">
        <span className="mph-q-row"><b>{q.t}</b><span className={"mph-q-n" + (q.done ? " is-done" : "")}>{q.done ? <><i className="ph-bold ph-check" aria-hidden="true"/> Done</> : q.n}</span></span>
        <span className="mph-bar" role="progressbar" aria-label={q.t} aria-valuemin="0" aria-valuemax="100" aria-valuenow={q.pct}><span className={q.done ? "is-done" : ""} style={{ width: q.pct + "%" }}/></span>
      </span>
    </li>)}</ul>
  </MphSection>;
}

/** A swipe row: cards that scroll sideways, with a heading and a "see all". */
function MphRow({ title, more, onMore, items, render }) {
  return <section className="mph-rowsec" aria-label={title}>
    <div className="mph-head is-out"><h2 className="mph-h">{title}</h2>{onMore ? <button type="button" className="mph-link" onClick={onMore}>{more || "See all"}</button> : null}</div>
    <div className="mph-row">{items.map(render)}</div>
  </section>;
}

function MphPet({ pet, PetMini }) {
  return <section className="mph-card is-warm" aria-labelledby="mph-mood-h">
    {pet.line ? <div className="mph-pet">{PetMini ? <PetMini size={64}/> : null}<p>{pet.line}</p></div> : null}
    <h2 id="mph-mood-h" className="mph-h">How are you today?</h2>
    <div className="mph-moods" role="group" aria-label="How are you today">{pet.moods.map(o => <button key={o.l} type="button" className="mph-mood" aria-pressed={o.on} onClick={o.pick}><span aria-hidden="true">{o.e}</span>{o.l}</button>)}</div>
    <p className="mph-note">{pet.note}</p>
  </section>;
}

function MphList({ title, items, empty, count }) {
  return <MphSection title={title} aside={count ? <span className="mph-chip">{count}</span> : null}>
    {items.length ? <ul className="mph-list">{items.map((x, i) => <li key={i}><button type="button" className="mph-li" onClick={x.go}>
      <span className="mph-li-i"><i className={x.icon} aria-hidden="true"/></span>
      <span className="mph-li-txt"><b>{x.t}</b>{x.s ? <small>{x.s}</small> : null}</span>
      {x.tag ? <span className={"mph-chip " + (x.tagTone || "")}>{x.tag}</span> : <i className="ph ph-caret-right mph-li-go" aria-hidden="true"/>}
    </button></li>)}</ul> : <p className="mph-note">{empty}</p>}
  </MphSection>;
}

function MphMentor({ m }) {
  return <MphSection title="My mentor">
    <div className="mph-mentor"><span className="mph-ava" aria-hidden="true">{m.ini}</span><span className="mph-li-txt"><b>{m.name}</b><small>{m.sub}</small></span></div>
    <button type="button" className="mph-ghost" onClick={m.go}>Send a message<i className="ph ph-chat-circle" aria-hidden="true"/></button>
  </MphSection>;
}

/** The home screen on a phone. `h` is Mp9Portal.phoneHomeVals(). */
function Mp10PhoneHome({ h, PetMini }) {
  const S = {
    path: () => h.path ? <MphPath key="path" path={h.path}/> : null,
    quests: () => <MphQuests key="quests" quests={h.quests} title={h.band === "a" ? "Daily quests" : "Today’s goals"}/>,
    learn: () => <MphRow key="learn" title={h.band === "a" ? "Keep learning" : "Study"} onMore={h.goLearn} items={h.lessons} render={(l, i) =>
      <button key={i} type="button" className="mph-tile" onClick={l.open}><span className="mph-tile-i"><i className="ph ph-book-open-text" aria-hidden="true"/></span><b>{l.t}</b><small>{l.s}</small>{l.tag ? <span className="mph-chip">{l.tag}</span> : null}</button>}/>,
    pet: () => <MphPet key="pet" pet={h.pet} PetMini={PetMini}/>,
    coming: () => h.coming.length ? <MphRow key="coming" title="Coming up" onMore={h.goTimetable} more="Timetable" items={h.coming} render={(c, i) =>
      <button key={i} type="button" className="mph-tile is-date" onClick={c.go}><span className="mph-date"><small>{c.mon}</small>{c.day}</span><b>{c.t}</b><small>{c.s}</small></button>}/> : null,
    mentor: () => <MphMentor key="mentor" m={h.mentor}/>,
    needs: () => <MphList key="needs" title="Needs you" items={h.needs} count={h.needs.length ? String(h.needs.length) : ""} empty="Nothing is waiting on you. Nice."/>,
    opps: () => h.opps.length ? <MphRow key="opps" title="Opportunities for you" onMore={h.goOpps} items={h.opps} render={(o, i) =>
      <button key={i} type="button" className="mph-tile is-opp" onClick={o.go}><span className="mph-chip is-info">{o.type}</span><b>{o.t}</b><small>{o.s}</small></button>}/> : null,
  };
  return <div className="mph">
    <header className="mph-greet"><h1>{h.greeting}</h1><p>{h.sub}</p></header>
    <MphHero hero={h.hero}/>
    <MphShortcuts items={h.shortcuts}/>
    {(MPH_BANDS[h.band] || MPH_BANDS.b).map(k => S[k]())}
  </div>;
}
