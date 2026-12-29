/* ============================================================================
   The applicant's waiting room — /applied (owner, 29 Dec 2026: "members that applied and try to sign in should …
   get the portal with no chrome but an animation … showing their application status with access to the lite labs
   so they do not seem stuck").

   An applicant has no account until they are accepted. Their reference and email open a pass (domain/applicant.php)
   that reads one application's progress and serves Labs practice — nothing else. The pass lives in this browser
   only (localStorage); "Not you?" forgets it. Progress in Labs lite is kept on the device: there is no record of an
   applicant to keep it in, and nothing here is graded.

   In the study bundle (build.js STUDY) because it draws Lab questions with the Labs' own pieces (MlbMath, MlbInput);
   the route waits for the bundle (NGG_STUDY_ROUTES).
   ========================================================================== */

const APR_KEY = "ngg.applicant";
const APR_LITE_KEY = "ngg.applicant.lite";

function aprLoad(k, d) { try { const v = JSON.parse(localStorage.getItem(k) || "null"); return v == null ? d : v; } catch (_) { return d; } }
function aprSave(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (_) {} }
function aprWhy(e) {
  const c = (e && (e.code || e.message)) || "";
  if (c === "not_found" || c === "bad_ref") return (e && e.detail) || "We couldn’t find an application with that reference and email.";
  if (c === "rate_limited") return "Too many tries. Wait five minutes, then try again.";
  if (c === "bad_email") return "Check the email address.";
  return "We couldn’t reach NGG just now. Check your connection and try again.";
}

function ApplicantRoom({ setPage }) {
  const [pass, setPass] = React.useState(() => aprLoad(APR_KEY, null));
  const [view, setView] = React.useState(null);
  const [err, setErr] = React.useState("");
  /* A home and two pushed pages (NAVIGATION-STACKS.md): practice and the puzzle each get the whole screen, and
     "‹ Your application" comes back. `go` is the one way between them; it scrolls to the top like a new page. */
  const [page, setPage2] = React.useState({ id: "home" });
  const go = (id, opts) => { setPage2(Object.assign({ id }, opts || {})); try { window.scrollTo(0, 0); } catch (_) {} };
  const load = React.useCallback(() => {
    if (!pass || !pass.t) return;
    setErr("");
    NGGApi.public.applicant.status(pass.t).then(v => setView(v), e => {
      if ((e && (e.code || e.message)) === "pass_expired") { aprSave(APR_KEY, null); setPass(null); setView(null); }
      else setErr(aprWhy(e));
    });
  }, [pass]);
  React.useEffect(() => { load(); }, [load]);
  const forget = () => { aprSave(APR_KEY, null); setPass(null); setView(null); go("home"); };
  const opened = v => { const p = { t: v.t }; aprSave(APR_KEY, p); setPass(p); setView(v); };
  const back = <a className="apr-back" href="/applied" onClick={e => { e.preventDefault(); go("home"); }}><i className="ph ph-caret-left" aria-hidden="true"/>Your application</a>;

  return (
    <div className="apr">
      <header className="apr-top">
        <a className="apr-brand" href="/" onClick={e => { e.preventDefault(); setPage && setPage("home"); }}>
          <img src="/assets/logo.png" alt="" width="28" height="28"/><span>Next Generation Genius</span></a>
        {pass ? <button type="button" className="apr-forget" onClick={forget}>Not you?</button> : null}
      </header>
      <main className="apr-main" id="main">
        {!pass ? <AprOpen onOpen={opened}/>
          : err ? <UiState kind="error" title="This didn’t load." onRetry={load}>{err}</UiState>
          : !view ? <UiState kind="loading" title="Opening your application"/>
          : page.id === "labs" && view.status !== "member" ? <>{back}<AprLabs t={pass.t} autostart={!!page.start}/></>
          : page.id === "game" && view.status !== "member" ? <>{back}{typeof AprCalcudoku === "function" ? <AprCalcudoku/> : null}</>
          : <AprHome v={view} t={pass.t} go={go}/>}
      </main>
    </div>
  );
}

/* ── Opening the application ──────────────────────────────────────────────── */
function AprOpen({ onOpen }) {
  const q = (() => { try { return new URLSearchParams(location.search); } catch (_) { return null; } })();
  const [ref, setRef] = React.useState((q && q.get("ref")) || "");
  const [email, setEmail] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  const [err, setErr] = React.useState("");
  const go = e => {   // the form's Enter and the button both come here (the kit's buttons are type="button")
    if (e) e.preventDefault(); if (busy || !ref.trim() || !email.trim()) return;
    setBusy(true); setErr("");
    NGGApi.public.applicant.pass(ref.trim().toUpperCase(), email.trim()).then(v => { setBusy(false); onOpen(v); }, x => { setBusy(false); setErr(aprWhy(x)); });
  };
  return (
    <div className="apr-open">
      <h1 className="ui-h1">Applied to NGG?</h1>
      <p className="ui-lead">See where your application is, and practise in the Labs while you wait. Use the reference from the email we sent when you applied.</p>
      <form className="apr-form" onSubmit={go} noValidate>
        <UiField label="Application reference" value={ref} onChange={e => setRef(e.target.value)} placeholder="NGG-A-1F2E3D" autoCapitalize="characters" autoComplete="off" required/>
        <UiField label="Email you applied with" type="email" value={email} onChange={e => setEmail(e.target.value)} autoComplete="email" inputMode="email" required error={err || undefined}/>
        <UiButton kind="primary" onClick={go} disabled={busy || !ref.trim() || !email.trim()}>{busy ? "Opening…" : "Open my application"}</UiButton>
      </form>
      <p className="apr-small">Already a member? <a href="/dashboard">Sign in</a>. Not applied yet? <a href="/join">Apply</a>.</p>
    </div>
  );
}

/* ── The home: who, where it is, your turn, then what to do while you wait ─────────────────────────────────────
   The status is one slim bar, not a tall list: a family checks it in a glance and the full list is a tap away. The
   wait itself is the screen's job (Maister, "The Psychology of Waiting Lines": occupied time feels shorter than
   unoccupied time), so practice is the one primary action, one tap from five questions. */
function AprHome({ v, t, go }) {
  const at = v.steps.findIndex(s => s.state === "now");
  const now = at === -1 ? null : v.steps[at];
  const title = v.status === "closed" ? "Thank you for applying, " + v.first
    : v.status === "waitlist" ? "You’re on the waiting list, " + v.first
    : v.status === "member" ? "Welcome to NGG, " + v.first + "!"
    : "Hi " + v.first;
  const turn = now && now.key === "agreement" ? { icon: "ph-fill ph-signature", title: "Your turn: a parent signs the Membership Agreement", body: "The link is in the parent’s email. It takes about ten minutes on a phone." }
    : now && now.key === "payment" ? { icon: "ph-fill ph-credit-card", title: "Your turn: make the first payment", body: "The link to pay is in the acceptance email." }
    : v.agreementDue ? { icon: "ph-fill ph-signature", title: "Your turn: a parent signs the NGG Online agreement", body: "The link is in the parent’s email. About ten minutes on a phone, and nothing to print." }
    : null;
  const live = v.status !== "member" && v.status !== "closed";
  const tally = aprLoad(APR_LITE_KEY, { answered: 0, right: 0 });
  return (
    <>
      <section className="apr-hero" aria-labelledby="apr-h">
        <h1 className="ui-h1" id="apr-h">{title}</h1>
        <AprProgress v={v} at={at}/>
        {turn ? null : <p className="apr-next">{v.next}</p>}
        {v.status === "member" ? <UiButton kind="primary" href="/dashboard">Sign in</UiButton> : null}
      </section>
      {turn ? <UiNotice tone="warn" icon={turn.icon} title={turn.title}>{turn.body}</UiNotice> : null}
      {live ? <section className="apr-wait" aria-labelledby="apr-wait-h">
        <h2 className="ui-h2" id="apr-wait-h">While you wait</h2>
        <div className="apr-tile is-main">
          <i className="ph-fill ph-function apr-tile-ic" aria-hidden="true"/>
          <div className="apr-tile-body">
            <h3 className="apr-tile-h">Practise in the Labs</h3>
            <p className="apr-tile-p">Five questions in Maths, English or Physics, at your class’s level. Every answer is marked, and a wrong one shows how it’s done.</p>
            {tally.answered ? <p className="apr-small">So far on this phone: {tally.right} of {tally.answered} right.</p> : null}
          </div>
          {/* The page's one solid button: the wait is spent here. */}
          <UiButton kind="primary" onClick={() => go("labs", { start: true })}>Start five questions</UiButton>
          <button type="button" className="apr-link" onClick={() => go("labs")}>Choose a different Lab or level</button>
        </div>
        <button type="button" className="apr-tile is-row" onClick={() => go("game")}>
          <i className="ph ph-puzzle-piece apr-tile-ic" aria-hidden="true"/>
          <span className="apr-tile-body"><span className="apr-tile-h">Play Number Cages</span>
            <span className="apr-tile-p">A two-minute number puzzle. No timer, free hints.</span></span>
          <i className="ph ph-caret-right apr-tile-go" aria-hidden="true"/>
        </button>
      </section> : null}
      <p className="apr-meta">{[v.ref, v.online ? "NGG Online" : v.centre].filter(Boolean).join(" · ")}</p>
    </>
  );
}

/* One slim bar of the steps, the current one named; every step a tap away. Nothing on it waits for an animation to
   be seen: on a slow phone a fade-in is a blank screen. */
function AprProgress({ v, at }) {
  const n = v.steps.length, cur = at === -1 ? n - 1 : at, now = v.steps[cur] || {};
  return (
    <div className={"apr-prog" + (v.status === "closed" ? " is-closed" : "")}>
      <p className="apr-prog-lbl"><b>{now.label}</b><span> · Step {cur + 1} of {n}</span></p>
      <div className="apr-bar" aria-hidden="true">{v.steps.map(s => <span key={s.key} className={"apr-seg is-" + s.state}/>)}</div>
      <details className="apr-all">
        <summary>See every step</summary>
        <ol className="apr-line" aria-label={"Step " + (cur + 1) + " of " + n}>
          {v.steps.map(s => (
            <li key={s.key} className={"apr-step is-" + s.state} aria-current={s.state === "now" ? "step" : undefined}>
              <span className="apr-dot" aria-hidden="true">{s.state === "done" ? <i className="ph-bold ph-check"/> : null}</span>
              <span className="apr-lbl">{s.state === "done" ? <span className="ui-sr">Done: </span> : null}{s.label}</span>
            </li>))}
        </ol>
      </details>
    </div>
  );
}

/* ── Labs lite ────────────────────────────────────────────────────────────── */
function AprLabs({ t, autostart }) {
  const [labs, setLabs] = React.useState(null);
  const [lab, setLab] = React.useState("");
  const [band, setBand] = React.useState("");
  const [round, setRound] = React.useState(null);
  const [err, setErr] = React.useState("");
  const [tally, setTally] = React.useState(() => aprLoad(APR_LITE_KEY, { answered: 0, right: 0 }));
  const first = React.useCallback(() => {
    setErr("");
    NGGApi.public.applicant.lite(t, "", "").then(r => {
      setLabs(r.labs || []);
      const l = (r.labs || [])[0]; if (l) { setLab(l.id); setBand(l.pick); if (autostart) start(l.id, l.pick); }
    }, e => setErr(aprWhy(e)));
  }, [t]);
  React.useEffect(() => { first(); }, [first]);
  const start = (l2, b2) => {
    setErr(""); setRound({ loading: true });
    NGGApi.public.applicant.lite(t, l2 || lab, b2 || band).then(r => setRound({ items: r.items || [], i: 0, right: 0 }), e => { setRound(null); setErr(aprWhy(e)); });
  };
  const counted = ok => { const n = { answered: tally.answered + 1, right: tally.right + (ok ? 1 : 0) }; setTally(n); aprSave(APR_LITE_KEY, n); };
  if (err) return <UiState kind="error" title="The Labs didn’t load." onRetry={round ? () => start() : first}>{err}</UiState>;
  if (!labs) return <UiState kind="loading" title="Loading the Labs"/>;
  if (round && round.loading) return <UiState kind="loading" title="Getting five questions"/>;
  if (round && round.items && round.i < round.items.length) return <AprQuestion t={t} round={round} setRound={setRound} counted={counted}/>;
  const cur = labs.find(l => l.id === lab) || labs[0];
  return (
    <UiSection label="Practise">
      {round && round.items ? <UiNotice tone="ok" icon="ph-fill ph-confetti" title={round.right + " of " + round.items.length + " right"}>
        {round.right === round.items.length ? "Every one. Try the next level up?" : round.right >= 3 ? "Good work. Another five?" : "Each one you get wrong shows how it’s done. Another five?"}</UiNotice> : null}
      <UiCard>
        <div className="ui-stack">
          <UiChoice one label="Which Lab?" ask options={labs.map(l => ({ id: l.id, label: l.title, icon: "ph " + l.icon, on: l.id === lab, onClick: () => { setLab(l.id); setBand(l.pick); } }))}/>
          {cur ? <UiField as="select" label="Level" value={band} onChange={e => setBand(e.target.value)}>
            {cur.bands.map(b => <option key={b.id} value={b.id}>{b.name + " · " + b.level}</option>)}</UiField> : null}
          <UiButton kind="primary" onClick={() => start()} disabled={!lab || !band}>{round ? "Five more" : "Start five questions"}</UiButton>
          {tally.answered ? <p className="apr-small">On this phone: {tally.right} of {tally.answered} right so far.</p> : null}
        </div>
      </UiCard>
    </UiSection>
  );
}

function AprQuestion({ t, round, setRound, counted }) {
  const it = round.items[round.i], q = it.q;
  const choice = q.kind === "mcq" || q.kind === "error";
  const [val, setVal] = React.useState(choice ? -1 : "");
  const [fb, setFb] = React.useState(null);
  const [busy, setBusy] = React.useState(false);
  const [err, setErr] = React.useState("");
  const qRef = React.useRef(null);
  React.useEffect(() => { setVal(choice ? -1 : ""); setFb(null); setErr(""); if (qRef.current) qRef.current.focus(); }, [round.i]);
  const empty = choice ? val < 0 : q.kind === "pair" ? !(Array.isArray(val) && val[0] && val[1]) : !String(val || "").trim();
  const check = () => {
    if (busy || fb || empty) return;
    setBusy(true); setErr("");
    NGGApi.public.applicant.mark(t, it.id, val).then(r => { setBusy(false); setFb(r); counted(!!r.right); if (r.right) setRound(x => ({ ...x, right: x.right + 1 })); },
      e => { setBusy(false); setErr(aprWhy(e)); });
  };
  const next = () => setRound(x => ({ ...x, i: x.i + 1 }));
  return (
    <UiSection label="Practice question">
      <UiCard>
        <div className="apr-q">
          <UiProgress value={round.i} max={round.items.length} text={"Question " + (round.i + 1) + " of " + round.items.length}/>
          <p className="apr-topic" ref={qRef} tabIndex={-1}>{it.topic}</p>
          <MlbMath as="p" className="mlb-stem" text={q.stem}/>
          {q.lines ? <ol className="mlb-lines">{q.lines.map((l, k) => <li key={k}><MlbMath text={l}/></li>)}</ol> : null}
          {choice ? <div className="mlb-opts" role="radiogroup" aria-label="Choose an answer">{q.options.map((o, k) => (
            <button key={k} type="button" role="radio" aria-checked={val === k} disabled={!!fb}
              className={"mlb-opt" + (val === k ? " is-on" : "") + (fb && fb.answerIndex === k ? " is-right" : "") + (fb && !fb.right && val === k ? " is-wrong" : "")}
              onClick={() => setVal(k)}><span className="mlb-opt-l" aria-hidden="true">{k + 1}</span><MlbMath text={o}/></button>))}</div>
            : <MlbInput item={q} value={val} onChange={setVal} onEnter={check} disabled={!!fb}/>}
          <div aria-live="polite">
            {fb ? <div className={"apr-fb" + (fb.right ? " is-right" : " is-wrong")}>
              <b>{fb.right ? "Right!" : "Not this time."}</b>
              {!fb.right && fb.answer ? <span> The answer is <MlbMath text={fb.answer}/>.</span> : null}
              {!fb.right && fb.why ? <span> {fb.why}</span> : null}
              {!fb.right && fb.steps && fb.steps.length ? <ol className="apr-steps">{fb.steps.map((s, k) => <li key={k}><MlbMath text={s}/></li>)}</ol> : null}
            </div> : null}
            {err ? <p className="apr-err" role="alert">{err}</p> : null}
          </div>
          <div className="apr-acts">
            {fb ? <UiButton kind="primary" onClick={next}>{round.i + 1 < round.items.length ? "Next question" : "See how you did"}</UiButton>
              : <UiButton kind="primary" onClick={check} disabled={busy || empty}>{busy ? "Checking…" : "Check"}</UiButton>}
            <UiButton onClick={() => setRound(x => ({ ...x, i: x.items.length }))}>Stop</UiButton>
          </div>
        </div>
      </UiCard>
    </UiSection>
  );
}
