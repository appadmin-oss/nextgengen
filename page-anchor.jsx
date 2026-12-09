/* ================================================================
   NGG — Anchor 12 dashboard + Member Profile
   ================================================================ */

/* =================== ANCHOR 12 =================== */
/* The redesign (docs/design/site/anchor-v2.dc.html): the controller is
   San2AnchorPage in src/modules/site2/anchor-v2-app.jsx. It keeps everything
   this page did — the signed-in member's progress, the twelve weeks from the
   Anchor content, the verified-missions count, the apply flow — on real data. */
function AnchorPage({ setPage }) {
  return <San2AnchorPage setPage={setPage}/>;
}

// ─────────────────────────────────────────────────────────────────────────
// Helper components (Stat, MissionRow, HabitGrid, ProfilePage) are still
// referenced elsewhere, so they remain here.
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
function ProfilePage({ setPage }) {
  const m = MEMBERS.find(x => x.id === 2); // Tunde — illustrative sample only
  return (
    <div className="page" data-screen-label="05 Member Profile">
      {/* Honest labelling: this route renders a fixed SAMPLE profile from static
          data (there is no member id in the URL), so it must not read as a real
          member's page. A live per-member profile is a separate feature build. */}
      <div style={{background:"var(--gold-500)", color:"var(--navy-900)", textAlign:"center", padding:"8px 16px", fontFamily:"var(--font-mono)", fontSize:11, letterSpacing:"0.14em", textTransform:"uppercase", fontWeight:600}}>
        Sample profile · illustrative layout, not a real member
      </div>
      {/* Profile header */}
      <section className="dark-surface" style={{background:"var(--navy-900)", color:"white", padding:"56px 0 88px", position:"relative", overflow:"hidden"}}>
        <div style={{position:"absolute", inset:0, backgroundImage:"linear-gradient(135deg, rgba(245,176,38,0.18), transparent 50%), radial-gradient(circle at 20% 80%, rgba(208,255,58,0.12), transparent 60%)"}}/>
        <div className="container" style={{position:"relative"}}>
          <div style={{display:"flex", alignItems:"center", gap:8, marginBottom:24, fontSize:13, color:"rgba(255,255,255,0.6)"}}>
            <button onClick={() => setPage("club")} style={{background:"none", border:"none", color:"inherit", cursor:"pointer", fontSize:13}}>← NGGC Members</button>
            <span>/</span>
            <span style={{color:"white"}}>{m.first}</span>
          </div>
          <div style={{display:"grid", gridTemplateColumns:"var(--rs-gcolumns-66, auto 1fr auto)", gap:32, alignItems:"center"}}>
            <Avatar seed={m.id} name={m.first} size={140} ring/>
            <div>
              <div className="mono" style={{fontSize:11, letterSpacing:"0.2em", textTransform:"uppercase", color:"var(--gold-400)"}}>
                @{m.first.toLowerCase()}.ngg · NGGC MEMBER · {m.community.toUpperCase()}
              </div>
              <h1 className="display" style={{fontSize:"var(--rs-fsize-67, clamp(56px, 7vw, 104px))", margin:"10px 0 6px", color:"white", lineHeight:"var(--rs-lheight-52, 0.9)"}}>
                {m.first}.
              </h1>
              <div style={{fontSize:"var(--rs-fsize-1, 22px)", color:"var(--gold-500)", fontWeight:600}}>{m.title}</div>
              <p style={{fontSize:16, color:"rgba(255,255,255,0.7)", marginTop:14, maxWidth:540, fontStyle:"italic"}}>
                "{m.quote}"
              </p>
              <div style={{display:"flex", gap:6, marginTop:14, flexWrap:"wrap"}}>
                <span className="chip chip-on-dark">Tech</span>
                <span className="chip chip-on-dark">Robotics</span>
                <span className="chip chip-on-dark">Open-source</span>
                <span className="chip chip-on-dark">Mentor circle: Dr. Ade</span>
              </div>
            </div>
            <div style={{display:"flex", flexDirection:"column", alignItems:"center", textAlign:"center", padding:"24px 32px", borderLeft:"1px solid rgba(255,255,255,0.12)"}}>
              <div className="mono" style={{fontSize:10, letterSpacing:"0.18em", textTransform:"uppercase", color:"rgba(255,255,255,0.5)"}}>GENIUS LEVEL</div>
              <div className="display" style={{fontSize:"var(--rs-fsize-68, 108px)", color:"var(--lime)", lineHeight:"var(--rs-lheight-7, 1)", margin:"6px 0"}}>{String(m.level).padStart(2,"0")}</div>
              <div className="mono" style={{fontSize:11, color:"rgba(255,255,255,0.6)"}}>{fmtNum(m.xp)} XP</div>
            </div>
          </div>
        </div>
      </section>

      {/* Body */}
      <section className="section-tight">
        <div className="container">
          <div style={{display:"grid", gridTemplateColumns:"var(--rs-gcolumns-69, 1fr 1fr 1fr 1fr)", gap:14, marginTop:-50, marginBottom:32}}>
            {[
              { label: "WEEK", value: `${m.week}/12`, hint: "Anchor 12" },
              { label: "BADGES", value: m.badges, hint: "Earned" },
              { label: "STREAK", value: `${m.streak}d`, hint: "Daily habits" },
              { label: "PROJECTS", value: "07", hint: "Public output" },
            ].map(s => (
              <div key={s.label} className="card" style={{padding:22}}>
                <div className="mono" style={{fontSize:10, letterSpacing:"0.18em", color:"var(--ink-500)"}}>{s.label}</div>
                <div className="display" style={{fontSize:"var(--rs-fsize-26, 48px)", lineHeight:"var(--rs-lheight-7, 1)", marginTop:6}}>{s.value}</div>
                <div style={{fontSize:11, color:"var(--ink-500)", marginTop:6}}>{s.hint}</div>
              </div>
            ))}
          </div>

          <div style={{display:"grid", gridTemplateColumns:"var(--rs-gcolumns-62, 2fr 1fr)", gap:24}}>
            {/* Track progress */}
            <div style={{display:"flex", flexDirection:"column", gap:18}}>
              <div className="card" style={{padding:28}}>
                <div className="eyebrow" style={{color:"var(--ink-500)"}}>TRACK PROGRESS · TECH</div>
                <h3 style={{fontFamily:"var(--rs-ffamily-11, var(--font-display))", fontSize:"var(--rs-fsize-65, 32px)", margin:"6px 0 22px", letterSpacing:"-0.02em"}}>The road to vanguard.</h3>
                <div style={{display:"flex", flexDirection:"column", gap:14}}>
                  {[
                    { t: "Anchor 12", v: 83 },
                    { t: "Public projects", v: 70 },
                    { t: "Mentor sessions", v: 92 },
                    { t: "Cohort missions", v: 65 },
                    { t: "Community impact", v: 48 },
                  ].map(r => <Progress key={r.t} value={r.v} label={r.t} variant="lime"/>)}
                </div>
              </div>

              {/* Projects */}
              <div className="card" style={{padding:28}}>
                <div style={{display:"flex", justifyContent:"space-between", alignItems:"center", marginBottom:18}}>
                  <div>
                    <div className="eyebrow" style={{color:"var(--ink-500)"}}>PUBLIC PROJECTS · 07</div>
                    <h3 style={{fontFamily:"var(--rs-ffamily-11, var(--font-display))", fontSize:24, margin:"4px 0 0"}}>What I've put into the world.</h3>
                  </div>
                </div>
                <div style={{display:"grid", gridTemplateColumns:"var(--rs-gcolumns-302, repeat(3, 1fr))", gap:14}}>
                  {[
                    { t: "Lagos Bus Tracker", k: "Code · Civic",     img: "techLab" },
                    { t: "OCR for elders",    k: "Code · A11y",      img: "workshop" },
                    { t: "Genius FM ep. 4",   k: "Podcast · Co-host",img: "podcast" },
                  ].map((p, i) => (
                    <div key={i} style={{display:"flex", flexDirection:"column", gap:8}}>
                      <Photo name={p.img}/>
                      <div style={{fontWeight:600, fontSize:14}}>{p.t}</div>
                      <div className="mono" style={{fontSize:10, color:"var(--ink-500)", letterSpacing:"0.1em"}}>{p.k}</div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Mentor notes */}
              <div className="card-dark" style={{padding:28}}>
                <div className="eyebrow" style={{color:"var(--gold-400)"}}>MENTOR NOTES</div>
                <div style={{display:"flex", flexDirection:"column", gap:18, marginTop:18}}>
                  {[
                    { who: "Dr. Ade", when: "Wk 06", note: "Reflection was sharp. Asked the right uncomfortable question of himself. Watching." },
                    { who: "Aunty Funke", when: "Wk 04", note: "Showed up early. Stayed late. Helped Sefa debug instead of leaving. Quietly the leader of the room." },
                  ].map((n, i) => (
                    <div key={i} style={{paddingLeft:14, borderLeft:"2px solid var(--gold-500)"}}>
                      <div style={{display:"flex", alignItems:"baseline", gap:10}}>
                        <span style={{fontWeight:700}}>{n.who}</span>
                        <span className="mono" style={{fontSize:11, color:"rgba(255,255,255,0.5)"}}>{n.when}</span>
                      </div>
                      <p style={{fontSize:14, color:"rgba(255,255,255,0.78)", margin:"6px 0 0", lineHeight:1.5}}>{n.note}</p>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {/* Right column */}
            <div style={{display:"flex", flexDirection:"column", gap:18}}>
              <div className="card" style={{padding:24}}>
                <div className="eyebrow" style={{color:"var(--ink-500)"}}>BADGES · {m.badges}</div>
                <div style={{display:"grid", gridTemplateColumns:"var(--rs-gcolumns-302, repeat(3, 1fr))", gap:14, marginTop:16, justifyItems:"center"}}>
                  {BADGES.map(b => <BadgePin key={b.id} badge={b}/>)}
                </div>
              </div>

              <div className="card" style={{padding:24, background:"var(--gold-500)", color:"var(--navy-900)"}}>
                <div className="eyebrow">GRADUATION PATHWAY</div>
                <div style={{fontFamily:"var(--font-display)", fontSize:"var(--rs-fsize-1, 22px)", fontWeight:700, marginTop:8, lineHeight:1.1}}>
                  Two weeks from Vanguard invite.
                </div>
                <div className="progress mt-16" style={{background:"rgba(12,20,50,0.18)"}}><i style={{width:"83%", background:"var(--navy-900)"}}/></div>
                <div className="mono" style={{fontSize:11, marginTop:8}}>WK 10/12 · 1 PROJECT + 1 SHOWCASE LEFT</div>
              </div>

              <div className="card" style={{padding:24}}>
                <div className="eyebrow" style={{color:"var(--ink-500)"}}>FAVOURITE QUOTE</div>
                <p style={{fontFamily:"var(--font-display)", fontSize:24, fontWeight:600, margin:"12px 0", lineHeight:1.2, letterSpacing:"-0.01em"}}>
                  "If I can break it, I can build it."
                </p>
                <div style={{fontSize:12, color:"var(--ink-500)"}}>— {m.first}, on his own bio page</div>
              </div>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}

Object.assign(window, { AnchorPage, ProfilePage, MissionRow, HabitGrid });
