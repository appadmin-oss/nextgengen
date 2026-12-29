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
  const [tab, setTab] = React.useState("status");
  const load = React.useCallback(() => {
    if (!pass || !pass.t) return;
    setErr("");
    NGGApi.public.applicant.status(pass.t).then(v => setView(v), e => {
      if ((e && (e.code || e.message)) === "pass_expired") { aprSave(APR_KEY, null); setPass(null); setView(null); }
      else setErr(aprWhy(e));
    });
  }, [pass]);
  React.useEffect(() => { load(); }, [load]);
  const forget = () => { aprSave(APR_KEY, null); setPass(null); setView(null); setTab("status"); };
  const opened = v => { const p = { t: v.t }; aprSave(APR_KEY, p); setPass(p); setView(v); };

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
          : <>
              <AprStatus v={view}/>
              {view.status === "member" ? null : <>
                <UiTabs label="While you wait" current={tab} onGo={setTab}
                  items={[["status", "What happens next"], ["labs", "Practise"], ["game", "Play"]].map(([id, label]) => ({ id, label, onClick: () => setTab(id) }))}/>
                {tab === "labs" ? <AprLabs t={pass.t}/> : tab === "game" ? (typeof AprCalcudoku === "function" ? <AprCalcudoku/> : null) : <AprNext v={view} go={setTab}/>}
              </>}
            </>}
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

/* ── Where the application is: one line, the current step alive ──────────── */
function AprStatus({ v }) {
  const at = v.steps.findIndex(s => s.state === "now");
  const done = at === -1 ? v.steps.length : at;
  const title = v.status === "closed" ? "Thank you for applying, " + v.first
    : v.status === "waitlist" ? "You’re on the waiting list, " + v.first
    : v.status === "member" ? "Welcome to NGG, " + v.first + "!"
    : "Hi " + v.first + ", your application is moving";
  return (
    <section className="apr-hero" aria-labelledby="apr-h">
      <h1 className="ui-h1" id="apr-h">{title}</h1>
      <ol className={"apr-line" + (v.status === "closed" ? " is-closed" : "")} aria-label={"Step " + Math.min(done + 1, v.steps.length) + " of " + v.steps.length}>
        {v.steps.map((s, i) => (
          <li key={s.key} className={"apr-step is-" + s.state} aria-current={s.state === "now" ? "step" : undefined} style={{ "--i": i }}>
            <span className="apr-dot" aria-hidden="true">{s.state === "done" ? <i className="ph-bold ph-check"/> : null}</span>
            <span className="apr-lbl">{s.state === "done" ? <span className="ui-sr">Done: </span> : null}{s.label}</span>
          </li>))}
      </ol>
      <p className="apr-next">{v.next}</p>
      {v.status === "member" ? <UiButton kind="primary" href="/dashboard">Sign in</UiButton> : null}
      <p className="apr-meta">{[v.ref, v.online ? "NGG Online" : v.centre].filter(Boolean).join(" · ")}</p>
    </section>
  );
}

function AprNext({ v, go }) {
  const rows = [];
  const step = (v.steps.find(s => s.state === "now") || {}).key;
  if (step === "review" || step === "accepted") rows.push({ icon: "ph ph-envelope-simple", title: "Watch your email", meta: "The answer comes by email, and shows here too. Check the spam folder once." });
  if (step === "agreement") rows.push({ icon: "ph ph-signature", title: "A parent signs the Membership Agreement", meta: "The link is in the parent’s email. About ten minutes on a phone." });
  if (step === "payment") rows.push({ icon: "ph ph-credit-card", title: "Make the first payment", meta: "The link to pay is in the acceptance email." });
  rows.push({ icon: "ph ph-function", title: "Practise in the Labs", meta: "Maths, English and Physics, at your level. Five questions at a time.", onClick: () => go("labs") });
  rows.push({ icon: "ph ph-puzzle-piece", title: "Play a two-minute puzzle", meta: "A number grid. No timer.", onClick: () => go("game") });
  return <UiSection label="What happens next"><UiList label="What happens next" rows={rows}/></UiSection>;
}

/* ── Labs lite ────────────────────────────────────────────────────────────── */
function AprLabs({ t }) {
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
      const l = (r.labs || [])[0]; if (l) { setLab(l.id); setBand(l.pick); }
    }, e => setErr(aprWhy(e)));
  }, [t]);
  React.useEffect(() => { first(); }, [first]);
  const start = () => {
    setErr(""); setRound({ loading: true });
    NGGApi.public.applicant.lite(t, lab, band).then(r => setRound({ items: r.items || [], i: 0, right: 0 }), e => { setRound(null); setErr(aprWhy(e)); });
  };
  const counted = ok => { const n = { answered: tally.answered + 1, right: tally.right + (ok ? 1 : 0) }; setTally(n); aprSave(APR_LITE_KEY, n); };
  if (err) return <UiState kind="error" title="The Labs didn’t load." onRetry={round ? start : first}>{err}</UiState>;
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
          <UiButton kind="primary" onClick={start} disabled={!lab || !band}>{round ? "Five more" : "Start five questions"}</UiButton>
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
