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

Object.assign(window, { AnchorPage, ProfilePage, MissionRow, HabitGrid });
