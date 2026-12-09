/* ================================================================
   NGG — Anchor 12 dashboard + Member Profile
   ================================================================ */

/* =================== ANCHOR 12 — cinematic rebuild =================== */
function AnchorPage({ setPage }) {
  const auth = (typeof useAuth === "function") ? useAuth() : { isSignedIn: false };
  const [live, setLive] = React.useState(null);
  const [liveErr, setLiveErr] = React.useState(false);

  React.useEffect(() => {
    if (!auth.isSignedIn) { setLive(null); setLiveErr(false); return; }
    let alive = true;
    setLiveErr(false);
    NGGApi.member.dashboard()
      .then(d => { if (alive) setLive({
        week: (d.session && d.session.weekOf) || 1,
        session: d.session,
        name: d.member.fullName,
        totalWeeks: (d.session && d.session.totalWeeks) || 12,
        xp: d.stats.xp,
        completed: d.stats.completedThisSession,
      }); })
      // Don't strand the banner on "LOADING…" forever — record the failure
      // so it can degrade to an actionable state.
      .catch(() => { if (alive) setLiveErr(true); });
    return () => { alive = false; };
  }, [auth.isSignedIn]);

  return (
    <div className="page anchor-v2" data-screen-label="04 Anchor 12">
      <AnchorMemberBanner auth={auth} live={live} liveErr={liveErr} setPage={setPage}/>
      <AnchorHero setPage={setPage}/>
      <AnchorManifesto/>
      <AnchorBookSpread setPage={setPage}/>
      <AnchorWeeksMap live={live}/>
      <AnchorWeekDeepDive/>
      <AnchorStories/>
      <AnchorProof/>
      <AnchorCta setPage={setPage} auth={auth}/>
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────
// IMAGE PLACEHOLDER — drop a real <img> in here when book photos arrive.
// All `<BookImage slot="..."/>` are search-replaceable.
// ─────────────────────────────────────────────────────────────────────────

function BookImage({ slot, ratio = "4/5", label, dark = false, src, alt }) {
  if (src) {
    return (
      <div className="anch-img" style={{aspectRatio: ratio}}>
        <img src={src} alt={alt || label || slot} loading="lazy" decoding="async"/>
      </div>
    );
  }
  return (
    <div className={"anch-img anch-img-placeholder" + (dark ? " is-dark" : "")} style={{aspectRatio: ratio}}>
      <div className="anch-img-grid" aria-hidden="true"/>
      <div className="anch-img-meta">
        <div className="mono anch-img-slot">{slot}</div>
        <div className="anch-img-label">{label || "Book photo"}</div>
      </div>
      <div className="anch-img-cross" aria-hidden="true">
        <span/><span/>
      </div>
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────
// 1 · HERO — cinematic opening with the book as co-star
// ─────────────────────────────────────────────────────────────────────────

function AnchorHero({ setPage }) {
  return (
    <section className="anch-hero">
      <div className="anch-hero-bg" aria-hidden="true">
        <div className="anch-hero-bg-grad"/>
        <div className="anch-hero-bg-glow"/>
      </div>
      <div className="container anch-hero-inner">
        <div className="anch-hero-text">
          <div className="mono anch-hero-eyebrow reveal" data-reveal>THE FLAGSHIP EXPERIENCE · A 12-WEEK BUILD</div>
          <h1 className="anch-hero-h1">
            <Kinetic as="span" text="Twelve weeks." by="word"/><br/>
            <span className="anch-hero-h1-em">
              <Kinetic as="span" text="One Anchor." by="word" delay={280}/>
            </span><br/>
            <Kinetic as="span" text="A generation" by="word" delay={520}/><br/>
            <Kinetic as="span" text="built on purpose." by="word" delay={760}/>
          </h1>
          <p className="anch-hero-p reveal" data-reveal style={{"--reveal-delay":"600ms"}}>
            Anchor 12 is the heart of NGG. Every member walks the same twelve weeks —
            structured missions from <em>The Anchor</em>, weekly mentor sessions at
            Egbeda or Ayobo, and a record of every promise kept.
          </p>
          <div className="anch-hero-ctas reveal" data-reveal style={{"--reveal-delay":"800ms"}}>
            <Magnetic strength={10}>
              <button className="btn btn-gold btn-lg" onClick={() => setPage("book")}>
                Read the Anchor book →
              </button>
            </Magnetic>
            <button className="btn btn-on-dark-ghost btn-lg" onClick={() => setPage("join")}>
              Apply for the next session
            </button>
          </div>
          <div className="anch-hero-meta reveal" data-reveal style={{"--reveal-delay":"1000ms"}}>
            <div>
              <div className="mono anch-hero-meta-l">PUBLISHED IN</div>
              <div className="anch-hero-meta-v">Lagos · 2024</div>
            </div>
            <div>
              <div className="mono anch-hero-meta-l">CHAPTERS</div>
              <div className="anch-hero-meta-v">12</div>
            </div>
            <div>
              <div className="mono anch-hero-meta-l">FOR AGES</div>
              <div className="anch-hero-meta-v">10 – 17</div>
            </div>
          </div>
        </div>
        <div className="anch-hero-art">
          <BookImage slot="HERO-01" ratio="3/4" label="The Anchor — front cover" dark/>
          <div className="anch-hero-art-shadow" aria-hidden="true"/>
        </div>
      </div>
    </section>
  );
}

// ─────────────────────────────────────────────────────────────────────────
// 2 · MANIFESTO — three pillars, restrained, editorial
// ─────────────────────────────────────────────────────────────────────────

const PILLARS = [
  { n: "01", verb: "Identity",   line: "Define who you are before others define you.",      detail: "Weeks 1 – 4. You will write the line you stand on. You will rehearse it until it stops sounding strange in your own mouth." },
  { n: "02", verb: "Discipline", line: "The promises you keep when nobody is watching.",    detail: "Weeks 5 – 8. Daily structure. Reading, reflection, movement, mentor check-in. The streak is the point." },
  { n: "03", verb: "Influence",  line: "Build a room. Bring people who weren't invited.",   detail: "Weeks 9 – 12. Public work, in front of real audiences. Showcase your craft. Earn a Vanguard pin." },
];

function AnchorManifesto() {
  return (
    <section className="anch-section anch-manifesto">
      <div className="container">
        <div className="anch-section-head reveal" data-reveal>
          <div className="mono anch-section-eyebrow">THE ARC</div>
          <h2 className="anch-section-h">Three movements,<br/>twelve weeks, one runway.</h2>
        </div>
        <ol className="anch-pillars">
          {PILLARS.map((p, i) => (
            <li key={p.n} className="anch-pillar reveal" data-reveal style={{"--reveal-delay": (i * 120) + "ms"}}>
              <span className="anch-pillar-n">{p.n}</span>
              <div className="anch-pillar-body">
                <h3 className="anch-pillar-verb">{p.verb}.</h3>
                <p className="anch-pillar-line">{p.line}</p>
                <p className="anch-pillar-detail">{p.detail}</p>
              </div>
              <span className="anch-pillar-tick" aria-hidden="true"/>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}

// ─────────────────────────────────────────────────────────────────────────
// 3 · THE BOOK — editorial spread, multiple image slots
// ─────────────────────────────────────────────────────────────────────────

function AnchorBookSpread({ setPage }) {
  return (
    <section className="anch-section anch-book">
      <div className="container">
        <div className="anch-book-grid">
          <div className="anch-book-art reveal" data-reveal>
            <BookImage slot="BOOK-01" ratio="3/4" label="The Anchor — front cover"/>
            <div className="anch-book-art-stack">
              <BookImage slot="BOOK-02" ratio="3/4" label="Stacked spines"/>
            </div>
          </div>
          <div className="anch-book-copy reveal" data-reveal style={{"--reveal-delay":"160ms"}}>
            <div className="mono anch-section-eyebrow">THE FIELD MANUAL</div>
            <h2 className="anch-section-h">Every mission lives <em>inside the book.</em></h2>
            <p className="anch-book-lede">
              The Anchor is the printed companion to the program. Twelve chapters,
              one per week. Read the chapter, then run the missions in your
              dashboard. The work is the point.
            </p>
            <ul className="anch-book-list">
              <li><span/>Read the chapter on Saturday at your centre.</li>
              <li><span/>Run the missions Monday – Friday.</li>
              <li><span/>Verify with your mentor on Saturday.</li>
              <li><span/>Reflect — privately or with the cohort.</li>
            </ul>
            <div className="anch-book-ctas">
              <button className="btn btn-primary btn-lg" onClick={() => setPage("book")}>Open the book page →</button>
              <button className="btn btn-ghost btn-lg" onClick={() => setPage("join")}>Apply for a session</button>
            </div>
          </div>
        </div>
        <div className="anch-book-strip">
          <BookImage slot="BOOK-03" ratio="3/4" label="Sample chapter"/>
          <BookImage slot="BOOK-04" ratio="3/4" label="Mission prompt"/>
          <BookImage slot="BOOK-05" ratio="3/4" label="Reflection page"/>
          <BookImage slot="BOOK-06" ratio="3/4" label="End of week"/>
        </div>
      </div>
    </section>
  );
}

// ─────────────────────────────────────────────────────────────────────────
// 4 · THE 12 WEEKS — clean two-column map
// ─────────────────────────────────────────────────────────────────────────

function AnchorWeeksMap({ live }) {
  const currentWeek = live ? Math.min(12, live.week) : 0;
  const items = WEEKS.map(w => ({
    n: w.n,
    theme: w.theme,
    verb: w.verb,
    missions: w.missions,
    status: currentWeek === 0
      ? "future"
      : (w.n < currentWeek ? "done" : w.n === currentWeek ? "current" : "future"),
  }));
  const colA = items.slice(0, 6);
  const colB = items.slice(6, 12);
  return (
    <section className="anch-section anch-weeks">
      <div className="container">
        <div className="anch-section-head reveal" data-reveal>
          <div className="mono anch-section-eyebrow">THE 12-WEEK MAP</div>
          <h2 className="anch-section-h">{currentWeek ? <>You are on <span className="anch-current-mark">Week {currentWeek}</span>. Here's where you've been, and where you're going.</> : <>Every week has a theme.<br/>Every theme is a building block.</>}</h2>
        </div>
        <div className="anch-weeks-grid">
          <ul className="anch-weeks-col">
            {colA.map((w, i) => <AnchorWeekRow key={w.n} w={w} idx={i}/>)}
          </ul>
          <ul className="anch-weeks-col">
            {colB.map((w, i) => <AnchorWeekRow key={w.n} w={w} idx={i + 6}/>)}
          </ul>
        </div>
        <div className="anch-weeks-legend reveal" data-reveal>
          <span><span className="anch-pip done"/> Completed</span>
          <span><span className="anch-pip current"/> Active week</span>
          <span><span className="anch-pip future"/> Ahead</span>
        </div>
      </div>
    </section>
  );
}

function AnchorWeekRow({ w, idx }) {
  return (
    <li className={"anch-week-row is-" + w.status + " reveal"} data-reveal style={{"--reveal-delay": (idx * 40) + "ms"}}>
      <div className="anch-week-n">{String(w.n).padStart(2, "0")}</div>
      <div className="anch-week-body">
        <div className="anch-week-theme">{w.theme}</div>
        <div className="anch-week-verb">{w.verb}</div>
      </div>
      <div className="anch-week-side">
        <span className="anch-week-missions">{w.missions} missions</span>
        <span className={"anch-pip " + w.status}/>
      </div>
    </li>
  );
}

// ─────────────────────────────────────────────────────────────────────────
// 5 · A WEEK INSIDE — editorial deep-dive on one week
// ─────────────────────────────────────────────────────────────────────────

// Week 3 of the canonical curriculum (see data.js WEEKS / anchor-content.php).
// The missions below are the week's real home/school/peer actions, not
// marketing invention — keep this consistent with the twelve-week map above.
const SAMPLE_WEEK = {
  n: 3,
  theme: "Personal Hygiene",
  verb: "Clean body, clear mind.",
  missions: [
    { id: 1, t: "Build a morning & night wash routine — and hold it all week.", type: "System", min: 10 },
    { id: 2, t: "Turn up to school neat: clean uniform, materials ready.",       type: "School", min: 5 },
    { id: 3, t: "Tidy your own space each night before you sleep.",              type: "Home",   min: 10 },
    { id: 4, t: "Model care, not vanity — help a peer without making it a show.", type: "Peer",  min: 0 },
  ],
  reflection: "What does self-respect look like today?",
};

function AnchorWeekDeepDive() {
  return (
    <section className="anch-section anch-deep">
      <div className="container">
        <div className="anch-section-head reveal" data-reveal>
          <div className="mono anch-section-eyebrow">A WEEK INSIDE · WK 03</div>
          <h2 className="anch-section-h">What a Monday-to-Saturday looks like.</h2>
        </div>
        <div className="anch-deep-grid">
          <div className="anch-deep-theme reveal" data-reveal>
            <div className="mono anch-deep-week">WEEK 03</div>
            <h3 className="anch-deep-h">{SAMPLE_WEEK.theme}.</h3>
            <p className="anch-deep-verb">"{SAMPLE_WEEK.verb}"</p>
            <div className="anch-deep-stats">
              <div><div className="anch-deep-n">{SAMPLE_WEEK.missions.length}</div><div className="mono anch-deep-l">MISSIONS</div></div>
              <div><div className="anch-deep-n">~3h</div><div className="mono anch-deep-l">YOUR TIME</div></div>
              <div><div className="anch-deep-n">+420</div><div className="mono anch-deep-l">XP / WEEK</div></div>
            </div>
          </div>
          <ol className="anch-deep-missions">
            {SAMPLE_WEEK.missions.map((m, i) => (
              <li key={m.id} className="anch-deep-mission reveal" data-reveal style={{"--reveal-delay": (i * 80) + "ms"}}>
                <div className="anch-deep-mission-n">M{String(i + 1).padStart(2, "0")}</div>
                <div className="anch-deep-mission-body">
                  <div className="anch-deep-mission-t">{m.t}</div>
                  <div className="mono anch-deep-mission-meta">{m.type.toUpperCase()}{m.min ? " · " + m.min + " MIN" : ""}</div>
                </div>
              </li>
            ))}
          </ol>
        </div>
        <div className="anch-deep-reflect reveal" data-reveal>
          <div className="mono anch-deep-reflect-l">SATURDAY REFLECTION PROMPT</div>
          <p className="anch-deep-reflect-q">"{SAMPLE_WEEK.reflection}"</p>
        </div>
        <div className="anch-deep-photos">
          <BookImage slot="WEEK-01" ratio="3/2" label="Saturday session — Egbeda"/>
          <BookImage slot="WEEK-02" ratio="3/2" label="Mission in the field"/>
        </div>
      </div>
    </section>
  );
}

// ─────────────────────────────────────────────────────────────────────────
// 6 · STORIES — three portrait cards
// ─────────────────────────────────────────────────────────────────────────

const STORIES = [
  { id: 1, name: "Adaeze, 15", centre: "Egbeda", track: "Music",          quote: "Week three was the one. I argued one idea in 90 seconds. People stopped scrolling.", badge: "Identity" },
  { id: 2, name: "Tunde, 16",  centre: "Ayobo",  track: "Tech",           quote: "Mentor said: 'submit it Friday'. I sent it. The CTO replied on Monday. NGG made me unembarrassed.", badge: "Influence" },
  { id: 3, name: "Zara, 14",   centre: "Egbeda", track: "Public Speaking", quote: "I read aloud to my grandmother for ten minutes every night. My voice changed.", badge: "Discipline" },
];

function AnchorStories() {
  return (
    <section className="anch-section anch-stories">
      <div className="container">
        <div className="anch-section-head reveal" data-reveal>
          <div className="mono anch-section-eyebrow">FROM THE COHORT</div>
          <h2 className="anch-section-h">Three teenagers.<br/>One Anchor.</h2>
        </div>
        <div className="anch-stories-grid">
          {STORIES.map((s, i) => (
            <article key={s.id} className="anch-story reveal" data-reveal style={{"--reveal-delay": (i * 140) + "ms"}}>
              <BookImage slot={"STORY-0" + (i + 1)} ratio="4/5" label={s.name + " portrait"}/>
              <div className="anch-story-body">
                <div className="anch-story-head">
                  <div className="anch-story-name">{s.name}</div>
                  <div className="mono anch-story-meta">{s.track.toUpperCase()} · {s.centre.toUpperCase()}</div>
                </div>
                <p className="anch-story-q">"{s.quote}"</p>
                <div className="anch-story-badge">
                  <span className="anch-story-badge-dot"/>
                  <span className="mono">{s.badge.toUpperCase()} CHAPTER</span>
                </div>
              </div>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}

// ─────────────────────────────────────────────────────────────────────────
// 7 · PROOF — numbers in a wide cinematic band
// ─────────────────────────────────────────────────────────────────────────

function AnchorProof() {
  const [stats, setStats] = React.useState(null);
  const [err, setErr] = React.useState(false);

  React.useEffect(() => {
    let alive = true;
    NGGApi.public.stats()
      .then(r => { if (alive) setStats(r.stats || {}); })
      .catch(() => { if (alive) setErr(true); });
    return () => { alive = false; };
  }, []);

  // While loading we render the cells with em-dashes so the layout doesn't
  // jump when real numbers arrive. If the upstream is unreachable we hide
  // the section entirely rather than show fake numbers.
  if (err) return null;

  const fmt = (n) => (n === undefined || n === null) ? "—" : new Intl.NumberFormat("en").format(n);
  const cells = stats ? [
    { n: stats.completionRate ? stats.completionRate + "%" : "—", l: "Cohort completion rate" },
    { n: fmt(stats.missionsVerified),                              l: "Anchor missions verified" },
    { n: fmt(stats.activeMembers),                                 l: "Active members today" },
    { n: String(stats.centres || 0).padStart(2, "0"),              l: "Centres · Alimosho, Lagos" },
  ] : [
    { n: "—", l: "Cohort completion rate" },
    { n: "—", l: "Anchor missions verified" },
    { n: "—", l: "Active members today" },
    { n: "—", l: "Centres · Alimosho, Lagos" },
  ];

  return (
    <section className="anch-proof">
      <div className="container">
        <div className="anch-proof-grid" aria-busy={!stats}>
          {cells.map((p, i) => (
            <div key={i} className="anch-proof-cell reveal" data-reveal style={{"--reveal-delay": (i * 100) + "ms"}}>
              <div className="anch-proof-n">{p.n}</div>
              <div className="mono anch-proof-l">{p.l}</div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

// ─────────────────────────────────────────────────────────────────────────
// 8 · CTA — final cinematic push
// ─────────────────────────────────────────────────────────────────────────

function AnchorCta({ setPage, auth }) {
  return (
    <section className="anch-cta">
      <div className="container anch-cta-inner">
        <div className="mono anch-cta-eyebrow">YOUR MOVE</div>
        <h2 className="anch-cta-h">
          <Kinetic as="span" text="Twelve weeks" by="word"/><br/>
          <span className="anch-cta-h-em">
            <Kinetic as="span" text="from today." by="word" delay={260}/>
          </span>
        </h2>
        <p className="anch-cta-p">
          Applications close two weeks before each session begins.
          Two centres, four sessions a year, one cohort at a time.
        </p>
        <div className="anch-cta-actions">
          <Magnetic strength={14}>
            <button className="btn btn-gold btn-lg" onClick={() => goApply(setPage, "anchor")}>Apply now →</button>
          </Magnetic>
          {auth && auth.isSignedIn ? (
            <button className="btn btn-on-dark-ghost btn-lg" onClick={() => setPage("dashboard")}>Open my dashboard</button>
          ) : (
            <button className="btn btn-on-dark-ghost btn-lg" onClick={() => setPage("book")}>Read the book first</button>
          )}
        </div>
      </div>
    </section>
  );
}

// ─────────────────────────────────────────────────────────────────────────
// LEGACY — the old in-line dashboard sections below are no longer used by
// the rebuilt AnchorPage above, but the helper components (Stat, MissionRow,
// HabitGrid, ProfilePage) are still referenced elsewhere so they remain.
// ─────────────────────────────────────────────────────────────────────────


function Stat({ label, value }) {
  return (
    <div>
      <div className="mono" style={{fontSize:10, letterSpacing:"0.15em", opacity:0.6}}>{label}</div>
      <div style={{fontFamily:"var(--font-display)", fontWeight:800, fontSize:"var(--rs-fsize-65, 32px)", lineHeight:1, marginTop:4}}>{value}</div>
    </div>
  );
}

function MissionRow({ m }) {
  const [done, setDone] = useState(m.done);
  const typeColor = { Reflect: "chip-plum", Field: "chip-lime", Lead: "chip-coral", Make: "chip-gold" }[m.type] || "";
  return (
    <div style={{display:"flex", alignItems:"center", gap:14, padding:"14px 16px", borderRadius:12, background: done ? "rgba(208,255,58,0.12)" : "var(--cream-50)", border: done ? "1px solid rgba(208,255,58,0.5)" : "1px solid rgba(12,20,50,0.06)"}}>
      <button onClick={() => setDone(!done)} style={{
        width:28, height:28, flexShrink:0,
        borderRadius:"50%",
        border: done ? "none" : "2px solid var(--ink-400)",
        background: done ? "var(--navy-900)" : "white",
        color:"white", cursor:"pointer", fontWeight:700, fontSize:14,
        display:"grid", placeItems:"center",
      }}>{done ? "✓" : ""}</button>
      <div style={{flex:1}}>
        <div style={{fontSize:15, fontWeight: done ? 500 : 600, textDecoration: done ? "line-through" : "none", color: done ? "var(--ink-500)" : "var(--ink-900)"}}>{m.name}</div>
        <div style={{display:"flex", alignItems:"center", gap:8, marginTop:4}}>
          <span className={"chip " + typeColor} style={{fontSize:10, padding:"2px 8px"}}>{m.type}</span>
          <span className="mono" style={{fontSize:11, color:"var(--ink-500)"}}>Due {m.due}</span>
        </div>
      </div>
      <div className="mono" style={{fontWeight:700, fontSize:14, color: done ? "var(--ink-400)" : "var(--coral)"}}>+{m.xp} XP</div>
    </div>
  );
}

function HabitGrid() {
  // 8 weeks × 7 days = 56 cells. Deterministic so the grid doesn't re-shuffle
  // on every re-render (which used to flash a different "history" each time).
  // A simple LCG seeded from the cell index gives us a stable mock pattern.
  const cells = React.useMemo(() => {
    return Array.from({length: 56}, (_, i) => {
      const r = ((i * 9301 + 49297) % 233280) / 233280;
      const filled = i > 14 && (i % 7 !== 0 || r > 0.3);
      return filled ? (i > 35 ? 1 : 0.55) : 0;
    });
  }, []);
  return (
    <div className="anchor-weeks-track" style={{display:"grid", gridTemplateColumns:"var(--rs-gcolumns-304, repeat(14, 1fr))", gap:4, marginTop:16}} aria-hidden="true">
      {cells.map((intensity, i) => (
        <div key={i} style={{
          aspectRatio:"1/1",
          borderRadius:3,
          background: intensity > 0.7 ? "var(--coral)" : intensity > 0 ? "rgba(255,90,60,0.4)" : "rgba(12,20,50,0.06)"
        }}/>
      ))}
    </div>
  );
}

/* =================== MEMBER PROFILE =================== */
/* /profile carries no member in its address, so there is no one to show. It
   used to draw a fixed sample member ("Tunde") under an "illustrative" banner,
   even to a signed-in member: sample data on a live page. A member's own
   record is the dashboard, so a signed-in member is taken there; a member's
   public page is the address on their card (/q/<code>, /s/<handle>), which
   this page says, plainly, to everybody else. */
function ProfilePage({ setPage }) {
  const auth = useAuth() || {};
  React.useEffect(() => {
    if (!auth.loading && auth.isSignedIn) setPage("dashboard");
  }, [auth.loading, auth.isSignedIn]);
  if (auth.loading || auth.isSignedIn) return <div className="ngg-chunk-wait" role="status" aria-live="polite"><span className="ngg-chunk-spin" aria-hidden="true"/>Opening your profile…</div>;
  return (
    <div className="page" data-screen-label="05 Member Profile">
      <section className="container profile-none">
        <h1 className="display">Member profiles</h1>
        <p>A member’s profile is private to them and their family. Each member’s public page opens from the QR code on their Genius ID card.</p>
        <div className="profile-none-act">
          <button type="button" className="btn btn-primary" onClick={() => auth.openSignIn && auth.openSignIn()}>Sign in to see your profile</button>
          <button type="button" className="btn btn-ghost" onClick={() => setPage("club")}>About the Club</button>
        </div>
      </section>
    </div>
  );
}

// ----------------------------------------------------------------------------
// Member-aware banner: shows live progress for signed-in members,
// invites sign-in for everyone else.
// ----------------------------------------------------------------------------
function AnchorMemberBanner({ auth, live, liveErr, setPage }) {
  if (auth.loading) return null;
  if (!auth.isSignedIn) {
    return (
      <div className="anchor-banner anchor-banner-cta">
        <div className="container anchor-banner-row">
          <div>
            <span className="mono anchor-banner-eyebrow">PREVIEW · NOT YOUR DATA</span>
            <span className="anchor-banner-text">You're viewing a demo. Sign in to track your real Anchor 12 progress.</span>
          </div>
          <div className="anchor-banner-actions">
            <button className="btn btn-primary btn-sm" onClick={() => auth.openSignIn && auth.openSignIn()}>Sign in →</button>
          </div>
        </div>
      </div>
    );
  }
  // Signed in but the live fetch failed — degrade to an actionable banner
  // instead of an endless "LOADING…" that never resolves.
  if (liveErr && !live) {
    return (
      <div className="anchor-banner anchor-banner-cta">
        <div className="container anchor-banner-row">
          <div>
            <span className="mono anchor-banner-eyebrow">SIGNED IN</span>
            <span className="anchor-banner-text">We couldn't load your live progress right now. Your dashboard has the latest.</span>
          </div>
          <div className="anchor-banner-actions">
            <button className="btn btn-gold btn-sm" onClick={() => setPage("dashboard")}>Open dashboard →</button>
          </div>
        </div>
      </div>
    );
  }
  if (!live) {
    return (
      <div className="anchor-banner">
        <div className="container anchor-banner-row">
          <span className="mono">LOADING YOUR PROGRESS…</span>
        </div>
      </div>
    );
  }
  const sessionLabel = live.session ? (live.session.code + " · " + live.session.year) : "OFF-SESSION";
  return (
    <div className="anchor-banner anchor-banner-live">
      <div className="container anchor-banner-row">
        <div>
          <span className="mono anchor-banner-eyebrow">LIVE · {sessionLabel}</span>
          <span className="anchor-banner-text">
            {(live.name || "Member").split(" ")[0]} — you're on Week {live.week} of {live.totalWeeks || 12}. {live.completed} missions verified this session · {live.xp} XP.
          </span>
        </div>
        <div className="anchor-banner-actions">
          <button className="btn btn-gold btn-sm" onClick={() => setPage("dashboard")}>Open dashboard →</button>
        </div>
      </div>
    </div>
  );
}

Object.assign(window, { AnchorPage, ProfilePage, MissionRow, HabitGrid });
