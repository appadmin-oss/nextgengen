/* ============================================================================
   The Learn engine's player — a v2 lesson, one step at a time.

   WHY THIS SHAPE. Members finished courses meant to last a year in weeks: a lesson was a page of reading and
   two questions. Learning comes from DOING (each practice activity is worth several pages read — the "doer
   effect"), so a v2 lesson is a run of small steps and nearly every one asks something: guess first, learn
   one idea, answer, see a worked example, predict, trace, put lines in order, fix a bug, change working
   code, use a real resource and prove it, then make something real.

   HOW IT FEELS (owner: "like Duolingo", for every child — the struggling, the average and the genius):
     · one task on the screen, one big button at the bottom: Check, then Continue;
     · instant feedback with the REASON a wrong answer is tempting (authored per option);
     · no hearts and no lock-outs — a wrong answer is a try, never a punishment;
     · the engine adapts: two misses on one idea → the slower route and Guide; a run of first-try answers →
       the offer to jump straight to the task and the harder problems (domain/learn-engine.php).

   WHERE THE WORK IS MARKED. Formative steps carry their keys, so feedback is instant even on a slow phone;
   the answer is posted and marked AGAIN on the server, which is what knowledge tracing and XP count. The
   exit ticket and resource questions arrive with no keys and are marked only on the server. Code runs in
   the existing sandbox (an opaque origin with no network) and the tests report back by name.

   STYLE. The redesign's light look (docs/design/tokens-v2.css): #fafaf9 page, white cards with one hairline
   and one soft shadow, Epilogue 600 headings, Source Sans 3 body, one gold accent. Classes `.lp-*`, tokens on
   `.lp`; nothing inline but geometry and values that are data (a progress width).
   ========================================================================== */

const LP_ANSWERED = ["check", "predict", "trace", "parsons", "fix", "modify", "resource", "hook"];

/* Marking happens on the server, every try (learn-engine.php le_mark): forgiving of case, dashes and quotes, and of
   a value written without its explanation. The browser never holds a key (owner, 16 Dec 2026). */
/* A model answer is prose more often than code: read it in the body face, and keep the monospace for answers
   that ARE code (symbols, brackets, a line break), where the alignment of characters matters. */
function lpRevealCls(t) {
  const x = String(t == null ? "" : t);
  return "lp-reveal" + (/\n|[{};=\[\]]|\w\(|<\/?[a-z]|^\s*(def|for|if|while|print|let|const|var|function|return)\b/.test(x) ? " is-code" : "");
}

function lpEmpty(it, ans) {
  if (!it) return true;
  if (it.kind === "mcq" || it.kind === "predict") return ans === undefined || ans === null || ans === "";
  if (it.kind === "trace") return !Array.isArray(ans) || (it.table || []).some((_, k) => !String(ans[k] || "").trim());
  if (it.kind === "order") return false;
  return !String(ans || "").trim();
}

/* ── The sandbox, as a hook: one frame per editor, tests reported by name ─────── */
function useLpSandbox() {
  const frame = React.useRef(null), pending = React.useRef(null), resolve = React.useRef(null), errs = React.useRef([]);
  React.useEffect(() => {
    const on = ev => {
      const w = frame.current && frame.current.contentWindow;
      if (!w || ev.source !== w) return;                    // only our own sandbox
      const d = ev.data || {};
      if (d.type === "ngg-ready" && pending.current) { w.postMessage(pending.current, "*"); pending.current = null; }
      if (d.type === "ngg-console" && d.level === "error" && !errs.current.length) errs.current.push(String(d.text || ""));
      if (d.type === "ngg-tests" && resolve.current) { const r = resolve.current; resolve.current = null; const res = Array.isArray(d.results) ? d.results : []; res.error = errs.current[0] || ""; r(res); }
    };
    window.addEventListener("message", on); return () => window.removeEventListener("message", on);
  }, []);
  const run = (html, tests) => new Promise(res => {
    resolve.current = res; errs.current = [];
    pending.current = { type: "ngg-test", html: html, css: "", js: "", tests: tests || [] };
    if (frame.current) frame.current.src = "/assets/sandbox/code-sandbox.html?r=" + Date.now();
    setTimeout(() => { if (resolve.current === res) { resolve.current = null; res((tests || []).map(t => ({ name: t.name, pass: false, error: "The page took too long to run." }))); } }, 6000);
  });
  const el = <iframe ref={frame} className="lp-frame" title="Your page, running" sandbox="allow-scripts allow-forms" src="about:blank"/>;
  return { run, el };
}

/* The error a child's code raised, said plainly, with the browser's own words under it: "x is not defined" when
   the real problem is a missing bracket sent them hunting for the wrong thing. */
function lpErrorWords(e) {
  const t = String(e || "");
  if (!t) return "";
  if (/missing \) after argument list/i.test(t)) return "A bracket ( is opened but never closed with ).";
  if (/Unexpected end of input/i.test(t)) return "Something is opened and never closed. Count your { } and ( ) — each opening needs its closing.";
  if (/Unexpected token/i.test(t)) return "There is a character where JavaScript does not expect it. Look for a missing comma, bracket or quote just before it.";
  if (/Unterminated string|Invalid or unexpected token/i.test(t)) return "A piece of text in quotes is not closed. Each \" or ' needs its partner.";
  let m = /(\w+) is not defined/.exec(t); if (m) return "“" + m[1] + "” is not defined. Check the spelling (capitals count), and that it is made before it is used.";
  m = /(\S+) is not a function/.exec(t); if (m) return "“" + m[1] + "” is used like a function, but it is not one. Check the name and the brackets.";
  if (/Cannot read propert(y|ies) of (undefined|null)/i.test(t)) return "Your code used something that is empty (undefined or null). Check that it was given a value first.";
  if (/Assignment to constant variable/i.test(t)) return "A const was given a new value. Use let if it has to change.";
  return "Your code stopped with an error.";
}
function LpTests({ results }) {
  if (!results) return null;
  const n = results.filter(r => r.pass).length;
  return (
    <div className="lp-tests" role="status" aria-live="polite" data-ngg-paste-ok="">
      {results.error && n < results.length && <div className="lp-err"><p><i className="ph-fill ph-warning-circle" aria-hidden="true"/> {lpErrorWords(results.error)}</p><code>{results.error}</code></div>}
      <p className="lp-tests-h">{n} of {results.length} checks pass</p>
      <ul>{results.map(r => <li key={r.name} className={r.pass ? "is-ok" : "is-no"}>
        <i className={r.pass ? "ph-fill ph-check-circle" : "ph ph-x-circle"} aria-hidden="true"/>
        <span>{r.name}{r.error ? <small> — {r.error}</small> : null}</span>
        <span className="lp-sr">{r.pass ? "passes" : "does not pass yet"}</span></li>)}</ul>
    </div>);
}

function LpEditor({ value, onChange, label, rows }) {
  const onKey = e => {
    if (e.key === "Tab" && !e.shiftKey && !e.altKey && e.currentTarget.dataset.esc !== "1") {
      e.preventDefault(); const t = e.currentTarget, a = t.selectionStart, b = t.selectionEnd;
      onChange(t.value.slice(0, a) + "  " + t.value.slice(b)); setTimeout(() => { t.selectionStart = t.selectionEnd = a + 2; }, 0);
    }
    if (e.key === "Escape") e.currentTarget.dataset.esc = "1"; else if (e.key !== "Tab") e.currentTarget.dataset.esc = "";
  };
  return <textarea className="lp-editor" data-ngg-paste-own="" spellCheck="false" autoCapitalize="off" autoCorrect="off" aria-label={label}
    rows={rows || 8} value={value} onChange={e => onChange(e.target.value)} onKeyDown={onKey}/>;
}

/* A practice task tried on the spot (Coding): an editor and a live preview, no checks — practice is for trying.
   It starts from the learner's own work on the lesson's task, so "add a transition to the button" has a button. */
function LpPlay({ start, keyName }) {
  const [code, setCode] = React.useState(() => { try { return localStorage.getItem(keyName) || start || ""; } catch (_) { return start || ""; } });
  const [err, setErr] = React.useState("");
  const frame = React.useRef(null), pending = React.useRef(null);
  React.useEffect(() => {
    const on = ev => {
      const w = frame.current && frame.current.contentWindow;
      if (!w || ev.source !== w) return;
      const d = ev.data || {};
      if (d.type === "ngg-ready" && pending.current) { w.postMessage(pending.current, "*"); pending.current = null; }
      if (d.type === "ngg-console" && d.level === "error") setErr(e => e || String(d.text || ""));
    };
    window.addEventListener("message", on); return () => window.removeEventListener("message", on);
  }, []);
  const run = () => {
    setErr(""); pending.current = { type: "ngg-run", html: code, css: "", js: "" };
    if (frame.current) frame.current.src = "/assets/sandbox/code-sandbox.html?r=" + Date.now();
    try { localStorage.setItem(keyName, code); } catch (_) {}
  };
  React.useEffect(() => { run(); }, []); // eslint-disable-line
  return <div className="lp-play">
    <LpEditor value={code} onChange={setCode} label="Your practice code" rows={8}/>
    <div className="lp-row"><button type="button" className="lp-btn" onClick={run}><i className="ph ph-play" aria-hidden="true"/> Run</button>
      <button type="button" className="lp-btn is-ghost" onClick={() => setCode(start || "")}>Start again</button></div>
    {err && <div className="lp-err" data-ngg-paste-ok=""><p><i className="ph-fill ph-warning-circle" aria-hidden="true"/> {lpErrorWords(err)}</p><code>{err}</code></div>}
    <iframe ref={frame} className="lp-frame" title="Your practice page, running" sandbox="allow-scripts allow-forms" src="about:blank"/>
    <p className="lp-note">Kept on this device. Nothing here is marked — try things, break them, see what happens.</p>
  </div>;
}

/* ── One item (a question) ─────────────────────────────────────────────────── */
function LpItem({ it, value, onChange, locked, verdict, name }) {
  const out = verdict && verdict.eliminate != null ? verdict.eliminate : null, rows = verdict && verdict.rows;
  if (!it) return null;
  const code = it.code ? <pre className="lp-code"><code>{it.code}</code></pre> : null;
  if (it.kind === "mcq" || it.kind === "predict") {
    return <fieldset className="lp-q" disabled={locked}>
      <legend className="lp-q-p">{it.prompt}</legend>{code}
      <div className="lp-opts" role="radiogroup" aria-label={it.prompt}>
        {(it.options || []).map((o, k) => {
          const on = Number(value) === k && value !== undefined && value !== "";
          const st = verdict && on ? (verdict.ok ? " is-right" : " is-wrong") : "";
          const gone = out === k;
          return <label key={k} className={"lp-opt" + (on ? " is-on" : "") + st + (gone ? " is-out" : "")}>
            <input type="radio" name={name} checked={on} onChange={() => onChange(k)} className="lp-sr" disabled={gone}/>
            <span className="lp-opt-k" aria-hidden="true">{k + 1}</span><span className="lp-opt-t">{o}</span>{gone && <span className="lp-sr"> (ruled out)</span>}</label>;
        })}
      </div></fieldset>;
  }
  if (it.kind === "short") {
    const long = String(it.prompt || "").length > 90 || /\b(why|explain|describe|how)\b/i.test(it.prompt || "");
    const p = { id: name, className: "lp-input", value: value || "", onChange: e => onChange(e.target.value), disabled: locked, autoComplete: "off", autoCapitalize: "off", spellCheck: "false" };
    return <div className="lp-q"><label className="lp-q-p" htmlFor={name}>{it.prompt}</label>{code}
      {long ? <textarea {...p} rows={3}/> : <input {...p}/>}
      <p className="lp-note">Give the answer first. A reason after it is fine.</p></div>;
  }
  if (it.kind === "trace") {
    const a = Array.isArray(value) ? value : [];
    return <div className="lp-q"><p className="lp-q-p">{it.prompt}</p>{code}
      <table className="lp-trace"><thead><tr><th scope="col">Line</th><th scope="col">What</th><th scope="col">Your answer</th></tr></thead>
        <tbody>{(it.table || []).map((r, k) => <tr key={k} className={rows ? (rows[k] ? "is-right" : "is-wrong") : ""}><td>{r.line}</td><td>{r.var}</td><td>
          <input className="lp-input is-sm" aria-label={r.line + ", " + r.var} value={a[k] || ""} disabled={locked}
            onChange={e => { const n = a.slice(); n[k] = e.target.value; onChange(n); }} autoComplete="off" autoCapitalize="off" spellCheck="false"/>
          {rows && <span className="lp-sr">{rows[k] ? "right" : "not yet"}</span>}{rows && <i className={rows[k] ? "ph-fill ph-check-circle" : "ph ph-circle"} aria-hidden="true"/>}</td></tr>)}</tbody></table></div>;
  }
  if (it.kind === "order") {
    const lines = Array.isArray(value) ? value : (it.lines || []);
    const move = (k, d) => { const n = lines.slice(); const j = k + d; if (j < 0 || j >= n.length) return; [n[k], n[j]] = [n[j], n[k]]; onChange(n); };
    return <div className="lp-q"><p className="lp-q-p">{it.prompt}</p>
      <ol className="lp-order" aria-label="Lines, in your order">{lines.map((l, k) => <li key={l}>
        <code>{l}</code>
        <span className="lp-order-btns">
          <button type="button" className="lp-icon" aria-label={"Move up: " + l} disabled={locked || k === 0} onClick={() => move(k, -1)}><i className="ph ph-caret-up" aria-hidden="true"/></button>
          <button type="button" className="lp-icon" aria-label={"Move down: " + l} disabled={locked || k === lines.length - 1} onClick={() => move(k, 1)}><i className="ph ph-caret-down" aria-hidden="true"/></button>
        </span></li>)}</ol></div>;
  }
  return null;
}

/* ── The player ─────────────────────────────────────────────────────────── */
function LearnPlayer({ unitId, units, onDone }) {
  const [d, setD] = React.useState(null);
  const [err, setErr] = React.useState("");
  const [i, setI] = React.useState(0);
  const [phase, setPhase] = React.useState("steps");          // steps | exit | make | end
  const [xp, setXp] = React.useState(0);
  const [adapt, setAdapt] = React.useState(null);
  const [saving, setSaving] = React.useState(0);
  const [saveErr, setSaveErr] = React.useState(false);
  const [skipped, setSkipped] = React.useState(false);
  const [finish, setFinish] = React.useState(null);
  const [pet, setPet] = React.useState(undefined);            // undefined: not asked; null: none yet
  const [react_, setReact] = React.useState(null);
  const head = React.useRef(null), queue = React.useRef(Promise.resolve());
  // Focus mode: while a lesson is open the board's header, title and tab bar step aside, so the lesson is the
  // only thing on a phone screen and its own bar (close, progress) is the one way out. CSS: html.ngg-lp-focus.
  React.useEffect(() => { const r = document.documentElement; r.classList.add("ngg-lp-focus"); return () => r.classList.remove("ngg-lp-focus"); }, []);
  React.useEffect(() => { NGGApi.member.pet.get().then(r => setPet(r.pet || null)).catch(() => setPet(null)); }, []);
  const petReact = kind => setReact(x => ({ kind, n: ((x && x.n) || 0) + 1 }));
  const load = React.useCallback(() => {
    setErr(""); setD(null);
    return NGGApi.member.engine.open(unitId).then(r => {
      setD(r); setXp(r.attempt.xp || 0);
      const left = r.attempt.stepsLeft || [];
      const start = left.length ? left[0] : Math.min(r.attempt.stepIdx || 0, r.lesson.steps.length - 1);
      if (!left.length && r.attempt.status === "open") setPhase(r.attempt.exitPassed ? "make" : "exit"); else setI(start);
      if (r.attempt.status === "awaiting" || r.attempt.status === "passed") setPhase("end");
    }).catch(e => setErr(e.code || e.message || "failed"));
  }, [unitId]);
  React.useEffect(() => { load(); setPhase("steps"); setFinish(null); setAdapt(null); window.scrollTo(0, 0); }, [load]);
  React.useEffect(() => { if (head.current) head.current.focus({ preventScroll: false }); }, [i, phase]);

  /* Posting keeps order (a queue) and never blocks the child: the next step shows at once. */
  const post = React.useCallback((body) => {
    setSaving(n => n + 1); setSaveErr(false);
    const p = queue.current.then(() => NGGApi.member.engine.step({ unitId, attemptId: d.attempt.attemptId, ...body }))
      .then(r => { setXp(x => x + (r.xp || 0)); if (r.adapt) setAdapt(r.adapt); if (r.firstCorrect) petReact("lesson"); return r; })
      .catch(e => { setSaveErr(true); throw e; })
      .finally(() => setSaving(n => n - 1));
    queue.current = p.catch(() => {});
    return p;
  }, [unitId, d]);

  if (err) return <ErrorState title="Couldn't open this lesson" code={err} onRetry={load}/>;
  if (!d) return <div className="lp"><div className="lrn-wait" role="status" aria-label="Loading the lesson"/></div>;
  const L = d.lesson, steps = L.steps, u = d.unit;
  const pct = phase === "end" ? 100 : phase === "make" ? 92 : phase === "exit" ? 80 : Math.round((i / Math.max(1, steps.length)) * 76);
  const back = u.course ? "/learn/course/" + lrnSlug(u.course) : "/learn";
  const next = () => {
    setAdapt(a => (a && a.action === "offer_skip") ? a : null);
    if (i + 1 < steps.length) setI(i + 1); else setPhase("exit");
  };
  const jump = () => { post({ idx: i, skipTo: true }).catch(() => {}); setSkipped(true); setAdapt(null); setPhase("exit"); };
  return (
    <div className="lp">
      <div className="lp-top">
        <a className="lp-icon" href={back} aria-label={"Leave the lesson — your place is saved. Back to " + (u.course || "Learn")}
           onClick={e => { e.preventDefault(); lrnGo(back); }}><i className="ph ph-x" aria-hidden="true"/></a>
        <div className="lp-bar" role="progressbar" aria-label="How far through the lesson" aria-valuemin="0" aria-valuemax="100" aria-valuenow={pct}><span style={{ transform: "scaleX(" + (pct / 100) + ")" }}/></div>
        <span className="lp-xp" aria-label={xp + " XP this lesson"}><i className="ph-fill ph-lightning" aria-hidden="true"/>{xp}</span>
        {d.learner && d.learner.streak > 0 && <span className="lp-streak" aria-label={d.learner.streak + " day streak"}><i className="ph-fill ph-fire" aria-hidden="true"/>{d.learner.streak}</span>}
        {pet && <a className="lp-pet" href="/learn/pet" onClick={e => { e.preventDefault(); lrnGo("/learn/pet"); }} aria-label={"Your pet, " + (pet.name || pet.speciesName)}><CompanionPet pet={pet} size={44} small reactTo={react_}/></a>}
      </div>
      <p className="lp-eyebrow">{u.course} · {L.module ? L.module.replace(/^mod\./, "").replace(/[.-]/g, " ") : "Week " + u.week}</p>
      <h1 className="lp-title" ref={phase === "steps" ? null : head} tabIndex={-1}>{u.title}</h1>
      {/* The lesson's own build (lrn-build.jsx): a link the whole way through, and a card on the last screen. */}
      {L.build && phase !== "end" && <LpBuildCard unitId={unitId} build={L.build} slim/>}
      {(saveErr || saving > 0) && <p className={"lp-save" + (saveErr ? " is-err" : "")} role="status">{saveErr ? "Your last answer didn't save — check your connection. It will try again with the next one." : "Saving…"}</p>}

      {adapt && adapt.action === "remediate" && <LpAdapt kind="slow" md={adapt.md} unitId={unitId} onClose={() => setAdapt(null)}/>}
      {adapt && adapt.action === "offer_skip" && phase === "steps" && <LpAdapt kind="fast" md={adapt.md} onJump={jump} onClose={() => setAdapt(null)}/>}

      {phase === "steps" && <LpStep key={i} n={i} total={steps.length} st={steps[i]} said={d.attempt.steps} unitId={unitId}
        headRef={head} onPost={post} onNext={next} band={d.learner && d.learner.band} routes={L.routes} resources={L.resources}/>}
      {phase === "exit" && <LpExit unitId={unitId} attemptId={d.attempt.attemptId} skipped={skipped} passMark={u.passMark}
        onBack={k => { if (k != null) { setI(k); setPhase("steps"); } }} onXp={n => setXp(x => x + n)}
        onPassed={r => { if (r.finished || !L.make) { setFinish(r); setPhase("end"); onDone && onDone(); } else setPhase("make"); }}/>}
      {phase === "make" && <LpMake unitId={unitId} attemptId={d.attempt.attemptId} make={L.make} onXp={n => setXp(x => x + n)}
        onFinished={r => { setFinish(r); setPhase("end"); petReact(d.learner && d.learner.streak && d.learner.streak % 7 === 0 ? "streak" : "lesson"); onDone && onDone(); }}/>}
      {phase === "end" && <LpEnd d={d} finish={finish} xp={xp} units={units} unitId={unitId} pet={pet} onPet={setPet} petReact={react_}/>}
    </div>);
}

function LpAdapt({ kind, md, unitId, onJump, onClose }) {
  const [g, setG] = React.useState({ busy: false, text: "", err: "" });
  const ask = () => {
    setG({ busy: true, text: "", err: "" });
    NGGApi.member.curriculumAsk(unitId, "I got this part wrong twice. Explain the idea again in very simple words, with one everyday example from Nigeria, and give me one small question to check I understand. Do not give me the answers to the lesson’s questions.", [])
      .then(r => setG({ busy: false, text: r.answer || "", err: "" }))
      .catch(e => setG({ busy: false, text: "", err: e && e.code === "ai_disabled" ? "Guide isn’t switched on yet — ask your instructor." : e && e.code === "daily_limit" ? "You’ve used today’s questions to Guide. Ask your instructor." : "Guide couldn’t answer just now." }));
  };
  return (
    <aside className={"lp-adapt is-" + kind} aria-live="polite">
      <div className="lp-adapt-h"><i className={kind === "slow" ? "ph ph-lifebuoy" : "ph ph-rocket-launch"} aria-hidden="true"/>
        <b>{kind === "slow" ? "Let’s take this part slowly" : "You’re flying"}</b>
        <button type="button" className="lp-icon is-sm" aria-label="Close" onClick={onClose}><i className="ph ph-x" aria-hidden="true"/></button></div>
      {md && <CurriculumText text={md}/>}
      {kind === "slow" && !g.text && <button type="button" className="lp-btn is-ghost" onClick={ask} disabled={g.busy}>{g.busy ? "Asking Guide…" : "Explain it another way"}</button>}
      {g.text && <div className="lp-guide"><p className="lp-guide-h"><i className="ph ph-sparkle" aria-hidden="true"/> Guide</p>{g.text.split(/\n{2,}/).map((t, k) => <p key={k}>{t}</p>)}</div>}
      {g.err && <p className="lp-note" role="alert">{g.err}</p>}
      {kind === "fast" && <button type="button" className="lp-btn" onClick={onJump}>Jump to the questions and the task <i className="ph ph-arrow-right" aria-hidden="true"/></button>}
    </aside>);
}

/* ── One step ─────────────────────────────────────────────────────────────── */
function LpStep({ n, total, st, said, unitId, headRef, onPost, onNext, band, routes, resources }) {
  const [ans, setAns] = React.useState(st.item && st.item.kind === "order" ? st.item.lines : undefined);
  const [first, setFirst] = React.useState(undefined);
  const [tries, setTries] = React.useState(0);
  const [verdict, setVerdict] = React.useState(null);       // { ok, why }
  const [part, setPart] = React.useState(0);                // worked example: parts shown
  const [code, setCode] = React.useState(st.code || "");
  const [tests, setTests] = React.useState(null);
  const [running, setRunning] = React.useState(false);
  const [hint, setHint] = React.useState(false);
  const [rAns, setRAns] = React.useState({});
  const [rRes, setRRes] = React.useState(null);
  const [busy, setBusy] = React.useState(false);
  const box = useLpSandbox();
  const done = verdict && (verdict.ok || verdict.done || verdict.stuck);
  const item = st.item;
  const answered = LP_ANSWERED.includes(st.type);

  /* Every try is marked on the server: a hint after the second miss, the answer and why after the third, and the
     step is then done. A network failure says so and keeps the answer, rather than calling it wrong. */
  const [checking, setChecking] = React.useState(false);
  const [moveOn, setMoveOn] = React.useState(false);
  const check = () => {
    if (!item || lpEmpty(item, ans) || checking) return;
    if (first === undefined) setFirst(ans);
    setChecking(true);
    onPost({ idx: n, answer: ans })
      .then(r => {
        if (r.compare) { setVerdict({ ok: false, compare: r.compare, why: "" }); return; }
        setTries(r.tries || (tries + 1)); setVerdict({ ok: !!r.correct, close: !!r.close, why: r.why || "", rows: r.rows, hint: r.hint || null, eliminate: r.hint ? r.hint.eliminate : null, reveal: r.reveal || null, done: !!r.done });
      })
      .catch(() => setVerdict({ ok: false, offline: true, why: "" }))
      .finally(() => setChecking(false));
  };
  /* An open question ("say the headings…") has many right answers. When theirs does not carry the model's key words,
     they see the model and say honestly whether theirs means the same. Either way the step is done: they have seen it. */
  const judge = same => {
    setChecking(true);
    onPost({ idx: n, answer: ans, selfJudge: same ? "same" : "different" })
      .then(r => { setTries(t => t + 1); setVerdict(v => ({ ok: !!r.correct, why: "", judged: same ? "same" : "different", compare: v && v.compare, done: true })); })
      .catch(() => toast.error("Couldn’t reach NGG. Your answer is kept — try again."))
      .finally(() => setChecking(false));
  };
  const retry = () => { setVerdict(v => (v && v.eliminate != null) ? { eliminate: v.eliminate, retrying: true } : null); };
  const runTests = async () => {
    setRunning(true);
    const r = await box.run(code, st.tests);
    setRunning(false); setTests(r); setTries(t => t + 1);
    const ok = r.length && r.every(x => x.pass);
    if (ok) setVerdict({ ok: true, why: "" });
    // Every run is reported, so after three that do not pass the server lets them move on (their instructor sees it).
    onPost({ idx: n, results: r }).then(x => { if (x && x.canMoveOn) setMoveOn(true); }).catch(() => {});
  };
  const stuckOn = () => { setBusy(true); onPost({ idx: n, results: tests || [], stuck: true }).then(x => { if (x && x.done) setVerdict({ ok: false, stuck: true, why: "" }); }).catch(() => {}).finally(() => setBusy(false)); };
  const sendResource = () => {
    setBusy(true);
    onPost({ idx: n, answers: rAns }).then(r => { setRRes(r); if (r.correct) setVerdict({ ok: true, why: "" }); }).catch(() => {}).finally(() => setBusy(false));
  };
  const cont = () => {
    if (!answered || st.type === "hook") onPost({ idx: n, answer: st.type === "hook" ? ans : undefined }).catch(() => {});
    onNext();
  };
  // Enter: Check, then Continue — the one key a child learns.
  const onKey = e => {
    if (e.key !== "Enter" || e.shiftKey || e.target.tagName === "TEXTAREA" || e.target.tagName === "BUTTON" || e.target.tagName === "A") return;
    e.preventDefault();
    if (["check", "predict", "trace", "parsons"].includes(st.type)) { if (done) onNext(); else if (!verdict) check(); else if (!verdict.compare) retry(); }
    else if (!answered || st.type === "hook" || done) cont();
  };
  const said0 = st.type === "reveal" && said && said[String(st.refers)] && said[String(st.refers)].said;
  const res = st.type === "resource" ? (resources || []).find(r => r.id === st.ref) : null;
  const label = { hook: "Guess first", teach: "Learn", check: "Quick check", worked: "Worked example", predict: "Predict", trace: "Trace it", parsons: "Put it in order",
    fix: "Find the bug", modify: "Change it", resource: "Use the resource", reveal: "What really happens", ai: "With AI" }[st.type] || "";

  let body = null, action = null;
  if (st.type === "teach") {
    body = <>{band === "support" && n <= 2 && routes && routes.new && <details className="lp-route"><summary>Take it slowly</summary><CurriculumText text={routes.new}/></details>}
      <CurriculumText text={st.md}/><LearnSimpler unitId={unitId} h={st.title || "this part"}/></>;
    action = <button type="button" className="lp-btn is-big" onClick={cont}>Continue <i className="ph ph-arrow-right" aria-hidden="true"/></button>;
  } else if (st.type === "hook") {
    body = <div className="lp-q"><p className="lp-q-p">{st.prompt}</p>{st.code && <pre className="lp-code"><code>{st.code}</code></pre>}
      {st.options && st.options.length ? <div className="lp-opts" role="radiogroup" aria-label={st.prompt}>{st.options.map((o, k) =>
        <label key={k} className={"lp-opt" + (ans === o ? " is-on" : "")}><input type="radio" className="lp-sr" name={"hook" + n} checked={ans === o} onChange={() => setAns(o)}/>
          <span className="lp-opt-k" aria-hidden="true">{k + 1}</span><span className="lp-opt-t">{o}</span></label>)}</div>
        : <textarea className="lp-input" rows={3} aria-label="Your guess" value={ans || ""} onChange={e => setAns(e.target.value)}/>}
      <p className="lp-note">There is no wrong answer here. We will come back to your guess at the end.</p></div>;
    action = <button type="button" className="lp-btn is-big" onClick={cont} disabled={!ans}>Continue <i className="ph ph-arrow-right" aria-hidden="true"/></button>;
  } else if (["check", "predict", "trace", "parsons"].includes(st.type)) {
    const open = !verdict || verdict.retrying;
    body = <LpItem it={item} value={ans} onChange={v => { if (open) setAns(v); }} locked={!open} verdict={verdict} name={"s" + n}/>;
    action = verdict && verdict.compare && !verdict.judged ? <div className="lp-judge" role="group" aria-label="Compare your answer">
        <button type="button" className="lp-btn is-big" onClick={() => judge(true)} disabled={checking}>Mine says the same thing</button>
        <button type="button" className="lp-btn is-big is-ghost" onClick={() => judge(false)} disabled={checking}>Mine is different</button></div>
      : done ? <button type="button" className="lp-btn is-big" onClick={onNext}>Continue <i className="ph ph-arrow-right" aria-hidden="true"/></button>
      : !open ? <button type="button" className="lp-btn is-big is-ghost" onClick={verdict.offline ? check : retry}>{verdict.offline ? "Check again" : "Try again"}</button>
      : <button type="button" className="lp-btn is-big" onClick={check} disabled={lpEmpty(item, ans) || checking}>{checking ? "Checking…" : "Check"}</button>;
  } else if (st.type === "worked") {
    body = <div className="lp-worked">{st.goal && <p className="lp-goal">{st.goal}</p>}
      <ol className="lp-parts">{st.parts.slice(0, part + 1).map((p, k) => <li key={k} className="lp-part">
        <p className="lp-part-l"><span aria-hidden="true">{k + 1}</span>{p.label}</p><CurriculumText text={p.md}/>
        {p.code && <pre className="lp-code"><code>{p.code}</code></pre>}</li>)}</ol></div>;
    action = part + 1 < st.parts.length ? <button type="button" className="lp-btn is-big is-ghost" onClick={() => setPart(part + 1)}>Next part ({part + 2} of {st.parts.length})</button>
      : <button type="button" className="lp-btn is-big" onClick={cont}>Continue <i className="ph ph-arrow-right" aria-hidden="true"/></button>;
  } else if (st.type === "fix" || st.type === "modify") {
    body = <div className="lp-q"><p className="lp-q-p">{st.brief}</p>
      <LpEditor value={code} onChange={setCode} label="Your code" rows={Math.min(14, Math.max(5, code.split("\n").length + 2))}/>
      <div className="lp-row"><button type="button" className="lp-btn is-ghost" onClick={runTests} disabled={running}><i className="ph ph-play" aria-hidden="true"/>{running ? "Running…" : "Run the checks"}</button>
        {st.hint && !hint && <button type="button" className="lp-link" onClick={() => setHint(true)}>Show a hint</button>}
        <button type="button" className="lp-link" onClick={() => { setCode(st.code); setTests(null); }}>Start again</button></div>
      {hint && <p className="lp-hint"><i className="ph ph-lightbulb" aria-hidden="true"/> {st.hint}</p>}
      <LpTests results={tests}/>{box.el}</div>;
    action = <>{!done && moveOn && <button type="button" className="lp-btn is-ghost" onClick={stuckOn} disabled={busy}>Move on for now — my instructor will see I was stuck</button>}
      <button type="button" className="lp-btn is-big" onClick={onNext} disabled={!done}>{done ? "Continue" : "Make every check pass"} <i className="ph ph-arrow-right" aria-hidden="true"/></button></>;
  } else if (st.type === "resource") {
    body = <div className="lp-q">
      {res && <a className="lp-res" href={res.url} target="_blank" rel="noopener noreferrer">
        <i className="ph ph-book-open" aria-hidden="true"/><span><b>{res.title}</b><small>{res.owner}{res.section ? " · read: " + res.section : ""}{res.mb ? " · about " + res.mb + " MB" : ""}</small></span>
        <i className="ph ph-arrow-square-out" aria-hidden="true"/><span className="lp-sr">(opens in a new tab)</span></a>}
      <p className="lp-q-p">{st.do}</p>
      {(st.anchorItems || []).map(it => <div key={it.id} className={"lp-anchor" + (rRes && rRes.items && rRes.items[it.id] ? (rRes.items[it.id].correct ? " is-right" : " is-wrong") : "")}>
        <LpItem it={it} value={rAns[it.id]} onChange={v => setRAns(a => ({ ...a, [it.id]: v }))} locked={done} name={"r" + n + it.id}/>
        {rRes && rRes.items && rRes.items[it.id] && !rRes.items[it.id].correct && <p className="lp-why">{rRes.items[it.id].why || "Not yet — find it on the page."}</p>}</div>)}
      {rRes && !rRes.correct && <p className="lp-note" role="alert">{rRes.message}</p>}</div>;
    const all = (st.anchorItems || []).every(it => !lpEmpty(it, rAns[it.id]));
    action = done ? <button type="button" className="lp-btn is-big" onClick={onNext}>Continue <i className="ph ph-arrow-right" aria-hidden="true"/></button>
      : <button type="button" className="lp-btn is-big" onClick={sendResource} disabled={!all || busy}>{busy ? "Checking…" : "Check my answers"}</button>;
  } else if (st.type === "reveal") {
    body = <>{said0 && <p className="lp-said"><span>You guessed</span>“{said0}”</p>}<CurriculumText text={st.md || ""}/></>;
    action = <button type="button" className="lp-btn is-big" onClick={cont}>Continue <i className="ph ph-arrow-right" aria-hidden="true"/></button>;
  } else if (st.type === "ai") {
    body = <><p className="lp-q-p">{st.ask}</p><LearnSimpler unitId={unitId} h={st.title || "this part"}/>{st.verify && <p className="lp-hint"><i className="ph ph-magnifying-glass" aria-hidden="true"/> Check it: {st.verify}</p>}</>;
    action = <button type="button" className="lp-btn is-big" onClick={cont}>Continue <i className="ph ph-arrow-right" aria-hidden="true"/></button>;
  }
  return (
    <section className="lp-card" onKeyDown={onKey} aria-labelledby={"lp-h-" + n}>
      <p className="lp-step-n">{st.title ? <>{label} <span>· step {n + 1} of {total}</span></> : <span>Step {n + 1} of {total}</span>}</p>
      <h2 className="lp-h" id={"lp-h-" + n} ref={headRef} tabIndex={-1}>{st.title || label}</h2>
      {body}
      {verdict && !verdict.retrying && ["check", "predict", "trace", "parsons"].includes(st.type) && <div className={"lp-fb " + (verdict.ok ? "is-ok" : verdict.compare && !verdict.judged ? "is-cmp" : "is-no")} role="status" aria-live="assertive">
        <p className="lp-fb-h"><i className={verdict.ok ? "ph-fill ph-check-circle" : "ph-fill ph-info"} aria-hidden="true"/>
          {verdict.offline ? "Couldn’t reach NGG to check that" : verdict.compare && !verdict.judged ? "Compare yours with this answer"
            : verdict.judged ? (verdict.judged === "same" ? "Good — you said it your way" : "Thanks for being honest")
            : verdict.ok ? (tries === 1 ? "Right first time" : "That’s it") : verdict.reveal ? "Here is the answer" : lpMissHead(verdict, tries)}</p>
        {verdict.compare && <><p className={lpRevealCls(verdict.compare.model)}>{verdict.compare.model}</p>{verdict.compare.explain && <p>{verdict.compare.explain}</p>}
          {!verdict.judged && <p className="lp-note">There is more than one right way to say this. Does yours mean the same as this one? Be honest — this is for you, not a score.</p>}
          {verdict.judged === "different" && <p className="lp-note">Read the answer above once more. The exit ticket will ask about this idea again.</p>}</>}
        {verdict.offline && <p>Your answer is kept. Check your connection and press Check again.</p>}
        {verdict.why && !verdict.reveal && <p>{verdict.why}</p>}
        {verdict.hint && verdict.hint.text && <p className="lp-hint"><i className="ph ph-lightbulb" aria-hidden="true"/> {verdict.hint.text}</p>}
        {verdict.reveal && <><p className={lpRevealCls(verdict.reveal.answer)}>{verdict.reveal.answer}</p>{verdict.reveal.explain && <p>{verdict.reveal.explain}</p>}
          <p className="lp-note">That is fine — this is how learning goes. The exit ticket will ask you about this idea again, in a new way.</p></>}</div>}
      {verdict && verdict.stuck && <div className="lp-fb is-no" role="status"><p>Moved on. Your instructor will see this one, and you can come back to it any time.</p></div>}
      <div className="lp-act">{action}</div>
    </section>);
}

/* A miss is never told the same thing twice (owner, 17 Dec 2026: "the not quite, not quite issue"). The first miss
   says so; an answer with part of the idea is told it is close; the second miss says a hint is coming. */
function lpMissHead(v, tries) {
  if (v.close) return "Close — you have part of it";
  if (tries >= 2) return "Not yet — here is a hint";
  return "Not quite — have another go";
}

/* One exit question's result. An answer in the learner's own words is judged for meaning, or, when nobody could
   judge it, shown beside the model and not counted — never "wrong" for its wording. */
function LpExitVerdict({ v, onBack }) {
  const look = v.review && v.review.idx != null && <button type="button" className="lp-link" onClick={() => onBack(v.review.idx)}>Look again: {v.review.title}</button>;
  if (v.correct) return <div className="lp-xv"><p className="lp-ok"><i className="ph-fill ph-check-circle" aria-hidden="true"/> {v.byMeaning ? "Right — said your way" : "Right"}</p></div>;
  if (v.unmarked) return <div className="lp-xv"><p className="lp-cmp"><i className="ph-fill ph-scales" aria-hidden="true"/> Compare yours with this answer — it was not counted either way</p>
    <p className={lpRevealCls(v.model)}>{v.model}</p><p className="lp-note">There is more than one right way to say it. If yours means something different, read the answer again.</p></div>;
  if (v.partly) return <div className="lp-xv"><p className="lp-cmp"><i className="ph-fill ph-circle-half" aria-hidden="true"/> Partly right — half a mark</p>
    <p className={lpRevealCls(v.model)}>{v.model}</p>{look}</div>;
  return <div className="lp-xv"><p className="lp-no"><i className="ph-fill ph-x-circle" aria-hidden="true"/> {v.close ? "Close, not yet" : "Not yet"}{v.why ? " — " + v.why : ""}</p>{look}</div>;
}

/* ── The exit ticket: fresh questions, marked on the server ─────────────────── */
function LpExit({ unitId, attemptId, passMark, onPassed, onBack, onXp }) {
  const [x, setX] = React.useState(null);
  const [ans, setAns] = React.useState({});
  const [res, setRes] = React.useState(null);
  const [busy, setBusy] = React.useState(false);
  const [err, setErr] = React.useState("");
  const [k, setK] = React.useState(0);
  const qHead = React.useRef(null);
  const draw = React.useCallback(() => {
    setErr(""); setX(null); setRes(null); setAns({}); setK(0);
    NGGApi.member.engine.exit(unitId, attemptId).then(r => {
      setX(r); const init = {}; r.items.forEach(it => { if (it.kind === "order") init[it.id] = it.lines; }); setAns(init);
    }).catch(e => setErr(e.code || "failed"));
  }, [unitId, attemptId]);
  React.useEffect(() => { draw(); }, [draw]);
  // Each question gets the reader's attention: focus moves to it, so a screen reader reads the new question.
  const moved = React.useRef(false);
  React.useEffect(() => { if (moved.current && qHead.current) qHead.current.focus(); moved.current = true; }, [k]);
  if (err === "steps_left") return <div className="lp-card"><h2 className="lp-h">A few steps are still open</h2><p>Answer every step first — they are what the questions are about.</p>
    <button type="button" className="lp-btn" onClick={() => onBack(0)}>Back to the lesson</button></div>;
  if (err) return <ErrorState title="Couldn't load the questions" code={err} onRetry={draw}/>;
  if (!x) return <div className="lrn-wait" role="status" aria-label="Choosing your questions"/>;
  const submit = () => {
    setBusy(true);
    NGGApi.member.engine.exitAnswer(unitId, attemptId, ans).then(r => { setRes(r); onXp(r.xp || 0); window.scrollTo(0, 0); })
      .catch(e => toast.error(humanizeError(e.code, "Couldn’t mark that — try again."))).finally(() => setBusy(false));
  };
  const n = x.items.length, it = x.items[k];
  const answered = x.items.map(q => !lpEmpty(q, ans[q.id]));
  const firstOpen = answered.indexOf(false);
  const by = {}; (res && res.items || []).forEach(v => { by[v.id] = v; });

  /* Handed in: the score first, then each question — the right ones folded to a line, the rest open with why. */
  if (res) return (
    <section className="lp-card" aria-labelledby="lp-exit-h">
      <p className="lp-step-n">Show what you know <span>· round {x.round}</span></p>
      <h2 className="lp-h" id="lp-exit-h" tabIndex={-1}>{res.passed ? "Passed — " + res.pct + "%" : res.pct + "% — not yet"}</h2>
      <div className={"lp-fb " + (res.passed ? "is-ok" : "is-no")} role="status" aria-live="assertive">
        <p className="lp-fb-h">{res.passed ? "You know this" : "Not yet — you need " + passMark + "%"}</p>
        <p>{res.passed ? (res.finished ? "That finishes the lesson." : "Now the real thing: make it.") + (res.items && res.items.some(v => !v.correct) ? " Read the one you missed first — it is below." : "")
          : "Look again at the parts named below, then try a new round. The new round asks different questions on the same ideas."}</p></div>
      <ol className="lp-xres">{x.items.map((q, j) => { const v = by[q.id]; const ok = v && v.correct;
        return <li key={q.id} className={"lp-xq" + (v ? (ok ? " is-right" : v.unmarked || v.partly ? " is-cmp" : " is-wrong") : "")}>
          <span className="lp-xq-n" aria-hidden="true">{j + 1}</span>
          {ok ? <p className="lp-q-p is-done">{q.prompt}</p> : <LpItem it={q} value={ans[q.id]} onChange={() => {}} locked name={"x" + q.id}/>}
          {v && <LpExitVerdict v={v} onBack={onBack}/>}</li>; })}</ol>
      <div className="lp-act">{!res.passed ? <button type="button" className="lp-btn is-big" onClick={draw}>New questions</button>
        : <button type="button" className="lp-btn is-big" onClick={() => onPassed(res)}>Continue <i className="ph ph-arrow-right" aria-hidden="true"/></button>}</div>
    </section>);

  /* Answering: one question at a time, as the lesson's steps are — never a wall of five on a phone. */
  return (
    <section className="lp-card" aria-labelledby="lp-exit-h">
      <p className="lp-step-n">Show what you know <span>· round {x.round} · you pass with {passMark}%</span></p>
      <h2 className="lp-h" id="lp-exit-h" tabIndex={-1}>{n} questions, no notes</h2>
      {k === 0 && !answered.some(Boolean) && <p className="lp-note">Not yet? You will get different questions on the same ideas — so learn the idea, not the answer.</p>}
      <nav className="lp-xdots" aria-label="Questions">{x.items.map((q, j) =>
        <button key={q.id} type="button" className={"lp-xdot" + (j === k ? " is-on" : "") + (answered[j] ? " is-done" : "")} aria-current={j === k ? "step" : undefined}
          aria-label={"Question " + (j + 1) + (answered[j] ? ", answered" : ", not answered yet")} onClick={() => setK(j)}>{j + 1}</button>)}</nav>
      <div className="lp-xq is-one">
        <p className="lp-xq-of" ref={qHead} tabIndex={-1}>Question {k + 1} of {n}</p>
        <LpItem key={it.id} it={it} value={ans[it.id]} onChange={v => setAns(a => ({ ...a, [it.id]: v }))} locked={busy} name={"x" + it.id}/>
      </div>
      <div className="lp-act lp-xact">
        {k > 0 && <button type="button" className="lp-link lp-xback" onClick={() => setK(k - 1)}><i className="ph ph-arrow-left" aria-hidden="true"/> Back</button>}
        {k + 1 < n ? <button type="button" className="lp-btn is-big lp-x-go" onClick={() => setK(k + 1)} disabled={!answered[k]}>Next question <i className="ph ph-arrow-right" aria-hidden="true"/></button>
          : <button type="button" className="lp-btn is-big lp-x-go" onClick={firstOpen < 0 ? submit : () => setK(firstOpen)} disabled={busy || !answered[k]}>
              {busy ? "Marking…" : firstOpen < 0 ? "Hand it in" : "Answer question " + (firstOpen + 1) + " first"}</button>}
      </div>
    </section>);
}

/* ── The task: make it, test it, say why ────────────────────────────────── */
function LpMake({ unitId, attemptId, make, onFinished, onXp }) {
  const key = "ngg.lp.make." + unitId;
  const [code, setCode] = React.useState(() => { try { return localStorage.getItem(key) || make.starter || ""; } catch (_) { return make.starter || ""; } });
  const [reason, setReason] = React.useState("");
  const [evidence, setEvidence] = React.useState("");
  const [tests, setTests] = React.useState(null);
  const [running, setRunning] = React.useState(false);
  const [busy, setBusy] = React.useState(false);
  const [res, setRes] = React.useState(null);
  const box = useLpSandbox();
  React.useEffect(() => { try { localStorage.setItem(key, code); } catch (_) {} }, [code]);
  const sandbox = make.kind === "sandbox";
  const [runs, setRuns] = React.useState(0);
  const run = async () => { setRunning(true); setTests(await box.run(code, make.tests)); setRunning(false); setRuns(r => r + 1); };
  const passing = tests && tests.length && tests.every(t => t.pass);
  const send = (stuck) => {
    setBusy(true);
    NGGApi.member.engine.make({ unitId, attemptId, code: sandbox ? code : "", results: tests || [], reasoning: reason, evidence, stuck: !!stuck, runs })
      .then(r => { setRes(r); onXp(r.xp || 0); if (r.finished || r.status === "awaiting") { try { localStorage.removeItem(key); } catch (_) {} onFinished(r); } })
      .catch(e => toast.error(e.message && e.code === "reasoning_required" ? "Say why you made your choices — a sentence or two." : humanizeError(e.code, "Couldn’t hand it in.")))
      .finally(() => setBusy(false));
  };
  return (
    <section className="lp-card" aria-labelledby="lp-make-h">
      <p className="lp-step-n">Now you make it <span>· this goes in your portfolio</span></p>
      <h2 className="lp-h" id="lp-make-h" tabIndex={-1}>Your task</h2>
      <CurriculumText text={make.brief}/>
      {sandbox ? <>
        <LpEditor value={code} onChange={setCode} label="Your page's code" rows={14}/>
        <div className="lp-row"><button type="button" className="lp-btn is-ghost" onClick={run} disabled={running}><i className="ph ph-play" aria-hidden="true"/>{running ? "Running…" : "Run the checks"}</button></div>
        <LpTests results={tests}/>{box.el}
      </> : <>
        <label className="lp-q-p" htmlFor="lp-ev">{make.kind === "observed" ? "What you did in class (your instructor confirms it)" : "Your evidence: a link to your work, or a note for your instructor"}</label>
        <textarea id="lp-ev" className="lp-input" rows={3} value={evidence} onChange={e => setEvidence(e.target.value)}/>
      </>}
      <label className="lp-q-p" htmlFor="lp-why">{make.explain}</label>
      <textarea id="lp-why" className="lp-input" rows={4} value={reason} onChange={e => setReason(e.target.value)} aria-describedby="lp-why-n"/>
      <p className="lp-note" id="lp-why-n">In your own words. A person who teaches you may read it, and so might the Guide, which gives you a tip — never your mark.</p>
      {res && !res.finished && res.make && res.make.status === "failing" && <p className="lp-note" role="alert">Some checks still fail. Fix them and hand it in again.</p>}
      {sandbox && !passing && runs >= 3 && <p className="lp-note">Stuck after trying? Send it to your instructor as it is. They will go through it with you — that is what they are for.</p>}
      <div className="lp-act">{sandbox && !passing && runs >= 3 && <button type="button" className="lp-btn is-ghost" onClick={() => send(true)} disabled={busy || reason.trim().length < 20}>Send it to my instructor — I’m stuck</button>}
        <button type="button" className="lp-btn is-big" onClick={() => send(false)}
        disabled={busy || reason.trim().length < 20 || (sandbox ? !passing : (make.kind !== "observed" && !evidence.trim()))}>
        {busy ? "Handing in…" : sandbox && !passing ? "Make every check pass first" : reason.trim().length < 20 ? "Say why, then hand it in" : "Hand it in"}</button></div>
    </section>);
}

/* ── The end: what you did, what you know, where to go next ──────────────── */
function LpEnd({ d, finish, xp, units, unitId, pet, onPet, petReact }) {
  const [fb, setFb] = React.useState(null);
  const [choices, setChoices] = React.useState(null);
  const [adopting, setAdopting] = React.useState(false);
  const startAdopt = () => NGGApi.member.pet.get().then(r => { setChoices(r.choices || []); setAdopting(true); }).catch(() => {});
  const L = d.lesson, u = d.unit;
  const awaiting = finish ? finish.status === "awaiting" : d.attempt.status === "awaiting";
  React.useEffect(() => {
    if (!L.make || awaiting) return;
    NGGApi.member.engine.feedback(unitId, d.attempt.attemptId).then(r => setFb(r.feedback || null)).catch(() => {});
  }, []);
  const course = (units || []).filter(x => (x.course || "") === (u.course || "")).sort((a, b) => a.week - b.week || a.position - b.position);
  const at = course.findIndex(x => x.unitId === unitId), next = at >= 0 ? course[at + 1] : null;
  const band = d.learner && d.learner.band;
  const tiers = band === "stretch" ? ["contest", "stretch", "core"] : band === "support" ? ["core", "stretch"] : ["core", "stretch", "contest"];
  // Coding practice can be tried here, on the learner's own page from the task (or its starter).
  const canPlay = (u.course || "") === "Coding" && L.make && L.make.kind === "sandbox";
  const playStart = (() => { try { return localStorage.getItem("ngg.lp.make." + unitId) || L.make.starter || ""; } catch (_) { return (L.make && L.make.starter) || ""; } })();
  const [playing, setPlaying] = React.useState("");
  const tierName = { core: "Practise", stretch: "Stretch yourself", contest: "Compete", more: "More practice, one small step at a time" };
  return (
    <section className="lp-card lp-end" aria-labelledby="lp-end-h">
      <i className={awaiting ? "ph-fill ph-hourglass-medium lp-end-i" : "ph-fill ph-seal-check lp-end-i"} aria-hidden="true"/>
      <h2 className="lp-h" id="lp-end-h" tabIndex={-1}>{awaiting ? "Handed in — your instructor will check it" : "Lesson complete"}</h2>
      <div className="lp-kpis">
        <div><b>{xp}</b><small>XP</small></div>
        {d.learner && <div><b>{d.learner.streak || 1}</b><small>day streak</small></div>}
        {L.make && !awaiting && <div><b><i className="ph-fill ph-folder-star" aria-hidden="true"/></b><small>added to your portfolio</small></div>}
      </div>
      {/* The way on comes first: what to do next should never sit under five screens of extras. */}
      <div className="lp-end-go">
        {next ? <a className="lp-btn is-big" href={"/learn/lesson/" + encodeURIComponent(next.unitId)} onClick={e => { e.preventDefault(); lrnGo("/learn/lesson/" + encodeURIComponent(next.unitId)); }}>Next: {next.title} <i className="ph ph-arrow-right" aria-hidden="true"/></a>
          : <a className="lp-btn is-big" href="/learn" onClick={e => { e.preventDefault(); lrnGo("/learn"); }}>Back to this week</a>}
        <a className="lp-link" href="/learn/portfolio" onClick={e => { e.preventDefault(); lrnGo("/learn/portfolio"); }}>My portfolio</a>
      </div>
      {pet && !awaiting && <div className="lp-pet-end"><NggBundleGate need={["people"]} render={() => <CompanionPet pet={pet} size={140} reactTo={petReact}/>}/><p><b>{pet.name || "Your " + pet.speciesName}</b> is fed — finishing a lesson is what feeds it.</p></div>}
      {pet === null && !adopting && <div className="lp-pet-end is-offer"><p><b>Get a pet that grows when you show up.</b> Finishing lessons feeds it.</p><button type="button" className="lp-btn is-ghost" onClick={startAdopt}>Choose your pet</button></div>}
      {adopting && <NggBundleGate need={["people"]} render={() => <PetOnboarding choices={choices} onDone={p => { setAdopting(false); onPet(p); }} onClose={() => setAdopting(false)}/>}/>}
      {finish && (finish.announced || []).length > 0 && <div className="lp-ach" role="status">
        <p className="lp-ach-h"><i className="ph-fill ph-medal" aria-hidden="true"/> New {finish.announced.length === 1 ? "achievement" : "achievements"}</p>
        <ul>{finish.announced.slice(0, 3).map(a => <li key={a.key}><b>{a.title}</b><small>{a.body}</small></li>)}</ul>
        {finish.announced.length > 3 && <details className="lp-more"><summary>{finish.announced.length - 3} more</summary>
          <ul>{finish.announced.slice(3).map(a => <li key={a.key}><b>{a.title}</b><small>{a.body}</small></li>)}</ul></details>}
        <p className="lp-note">Your family has been told{finish.announced.some(a => a.level === "big") ? ", and so has your centre" : ""}.</p></div>}
      {fb && <div className="lp-guide"><p className="lp-guide-h"><i className="ph ph-sparkle" aria-hidden="true"/> A tip on your reasoning (from Guide — not your mark)</p><p>{fb}</p></div>}
      {L.build && <LpBuildCard unitId={unitId} build={L.build}/>}
      <h3 className="lp-h3">Keep going — this is where it gets deep</h3>
      <p className="lp-note">Optional. Open a level to see its tasks.</p>
      {/* Linked practice (freeCodeCamp) comes after the lesson's own tiers: extra, not part of the session's time. */}
      {tiers.concat(["more"]).filter(t => (L.practice[t] || []).length).map((t, ti) => <details key={t} className="lp-tier" open={ti === 0}>
        <summary className="lp-tier-h">{tierName[t]} <span className="lp-tier-n">{L.practice[t].length}</span>{t === "contest" ? <span className="lp-chip">competition level</span> : t === "more" ? <span className="lp-chip">optional</span> : null}</summary>
        {t === "more" && <p className="lp-note">Free exercises on another website that check your work as you go. Do them on a phone or computer, whenever you like.</p>}
        <ul>{L.practice[t].map((p, k) => <li key={k}>{p.title && <b>{p.title}</b>}<CurriculumText text={p.md}/>
          {canPlay && !p.url && (playing === t + k
            ? <LpPlay start={playStart} keyName={"ngg.lp.play." + unitId + "." + t + k}/>
            : <button type="button" className="lp-link" onClick={() => setPlaying(t + k)}><i className="ph ph-code" aria-hidden="true"/> Try it here</button>)}
          {(p.est > 0 || p.source) && <small className="lp-note">{p.est > 0 ? "About " + p.est + " minutes" : ""}{p.est > 0 && p.source ? " · " : ""}{p.source ? "On " + p.source : ""}</small>}
          {p.url && /^\/learn\//.test(p.url)
            ? <a href={p.url} onClick={e => { if (e.metaKey || e.ctrlKey || e.shiftKey) return; e.preventDefault(); lrnGo(p.url); }} className="lp-link">Build it here</a>
            : p.url && <a href={p.url} target="_blank" rel="noopener noreferrer" className="lp-link">Open it <span className="lp-sr">(opens in a new tab)</span></a>}
          {p.benchmark && <small className="lp-note">Benchmark: {p.benchmark}{p.level ? " · " + p.level : ""}</small>}</li>)}</ul></details>)}
      {/* Whose work the lesson links to, said where the links are (owner, 11 Dec 2026: "We'll cite them"). */}
      {(L.credits || []).filter(c => c && c.owner).length > 0 && <p className="lp-note lp-credits">
        {(L.credits || []).filter(c => c && c.owner).map((c, k) => <span key={k}>{k > 0 ? " · " : "With thanks to "}{c.url ? <a href={c.url} target="_blank" rel="noopener noreferrer">{c.owner}</a> : c.owner}{c.licence ? " (" + c.licence + ")" : ""}{c.note ? ". " + c.note : ""}</span>)}
      </p>}
    </section>);
}

/* ── Review: mistakes that are due, then ideas fading from memory ─────────── */
function LpReview() {
  const [s, setS] = React.useState(null);
  const [k, setK] = React.useState(0);
  const [ans, setAns] = React.useState(undefined);
  const [v, setV] = React.useState(null);
  const [right, setRight] = React.useState(0);
  const [err, setErr] = React.useState("");
  const start = () => { setErr(""); setK(0); setV(null); setRight(0); NGGApi.member.engine.review().then(r => { setS(r); const it = r.items[0]; setAns(it && it.kind === "order" ? it.lines : undefined); }).catch(e => setErr(e.code || "failed")); };
  if (err) return <ErrorState title="Couldn't start the review" code={err} onRetry={start}/>;
  if (!s) return (
    <section className="lp-card lp-rv-start" aria-label="Practise what's fading">
      <h2 className="lp-h">Practise what’s fading</h2>
      <p>Questions you got wrong, and ideas you have not seen for a while — a few minutes, and they stay.</p>
      <button type="button" className="lp-btn" onClick={start}>Start review</button></section>);
  if (!s.items.length) return <section className="lp-card"><h2 className="lp-h">All fresh</h2><p>{s.message}</p></section>;
  if (k >= s.items.length) return <section className="lp-card lp-end"><i className="ph-fill ph-seal-check lp-end-i" aria-hidden="true"/>
    <h2 className="lp-h">Review done</h2><p>{right} of {s.items.length} right. The ones you missed come back tomorrow.</p>
    <button type="button" className="lp-btn" onClick={start}>Another round</button></section>;
  const it = s.items[k];
  const check = () => NGGApi.member.engine.reviewAnswer(s.reviewId, it.n, ans).then(r => { setV(r); if (r.correct) setRight(n => n + 1); }).catch(e => toast.error(humanizeError(e.code, "Couldn’t mark that.")));
  const nextQ = () => { const n = s.items[k + 1]; setK(k + 1); setV(null); setAns(n && n.kind === "order" ? n.lines : undefined); };
  const shown = v && !v.correct && v.reveal ? (v.reveal.answer != null ? (it.options || [])[v.reveal.answer] : v.reveal.accept || (v.reveal.lines || v.reveal.answers || []).join(" · ")) : "";
  return (
    <section className="lp-card" aria-labelledby="lp-rv-h">
      <p className="lp-step-n">{it.why === "mistake" ? "You missed this before" : "Fading — let’s keep it"} <span>· {k + 1} of {s.items.length} · {it.lesson}</span></p>
      <h2 className="lp-h" id="lp-rv-h" tabIndex={-1}>Review</h2>
      <LpItem it={it} value={ans} onChange={x => { if (!v) setAns(x); }} locked={!!v} verdict={v ? { ok: v.correct } : null} name={"rv" + k}/>
      {v && <div className={"lp-fb " + (v.correct ? "is-ok" : "is-no")} role="status" aria-live="assertive">
        <p className="lp-fb-h">{v.correct ? "Right" : "Not quite"}</p>{shown && <p>The answer: <b>{shown}</b></p>}{v.why && <p>{v.why}</p>}</div>}
      <div className="lp-act">{v ? <button type="button" className="lp-btn is-big" onClick={nextQ}>Continue</button>
        : <button type="button" className="lp-btn is-big" onClick={check} disabled={lpEmpty(it, ans)}>Check</button>}</div>
    </section>);
}

/* ── The portfolio: verified work, the member's to show ──────────────────── */
function LpPortfolio() {
  const [p, setP] = React.useState(null);
  const [err, setErr] = React.useState("");
  const [open, setOpen] = React.useState(null);
  const load = () => { setErr(""); NGGApi.member.engine.portfolio().then(setP).catch(e => setErr(e.code || "failed")); };
  React.useEffect(load, []);
  if (err) return <ErrorState title="Couldn't load your portfolio" code={err} onRetry={load}/>;
  if (!p) return <div className="lrn-wait" role="status" aria-label="Loading your portfolio"/>;
  const vis = (e, to) => NGGApi.member.engine.visibility(e.entryId, to).then(() => { toast.success(to === "private" ? "Only you can see it now." : "Your family can see it in their NGG family app."); load(); })
    .catch(x => toast.error(humanizeError(x.code, "Couldn’t change that.")));
  return (
    <div className="lp lp-pf">
      <h1 className="lp-title">My portfolio</h1>
      <p className="lp-note">Everything here is work you made in your lessons and that was <b>verified</b> — it passed every check, or an instructor confirmed it. Private until you choose to share it with your family.</p>
      {!p.entries.length ? <div className="lrn-empty"><i className="ph ph-folder-star" aria-hidden="true"/><h2>Nothing yet.</h2><p>Finish a lesson’s task and it appears here.</p></div>
        : <ul className="lp-pf-list">{p.entries.map(e => <li key={e.entryId} className="lp-card lp-pf-e">
          <p className="lp-eyebrow">{e.course}{e.module ? " · " + e.module.replace(/^mod\./, "").replace(/[.-]/g, " ") : ""}</p>
          <h2 className="lp-h">{e.title}</h2>
          <p className="lp-pf-v"><i className="ph-fill ph-seal-check" aria-hidden="true"/> {e.verified} · {String(e.verifiedAt).slice(0, 10)}</p>
          <p>{e.brief}</p>
          {e.benchmark && <p className="lp-note">Benchmark: {e.benchmark}</p>}
          <button type="button" className="lp-link" aria-expanded={open === e.entryId} onClick={() => setOpen(open === e.entryId ? null : e.entryId)}>{open === e.entryId ? "Hide the work" : "Show the work and my reasoning"}</button>
          {open === e.entryId && <>{e.work && <pre className="lp-code"><code>{e.work}</code></pre>}{e.reasoning && <blockquote className="lp-quote">{e.reasoning}</blockquote>}
            {e.tests.length > 0 && <LpTests results={e.tests}/>}</>}
          <div className="lp-seg" role="radiogroup" aria-label={"Who can see " + e.title}>
            {[["private", "Only me"], ["family", "My family"]].map(([k, l]) =>
              <button key={k} type="button" role="radio" aria-checked={e.visibility === k} className={"lp-seg-b" + (e.visibility === k ? " is-on" : "")} onClick={() => e.visibility !== k && vis(e, k)}>{l}</button>)}
          </div></li>)}</ul>}
    </div>);
}

/* ══ The Learn v2 board, on real data ═══════════════════════════════════════════════════════════════
   The redesign's Learn board (docs/design/portals/learn-v2*.dc.html, compiled by tools/dc-compile.js into
   Ln2View / Ln2pView, bound by tools/bind-ln2.py) is the frame for every Learn screen: its sidebar, header
   and phone tab bar, with "This week" as its own content and every other screen in its Main slot. These are
   the values it reads — every one from the single first-screen request (member.learn.boot), never a sample. */
const LN2_DAY = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const LN2_TITLES = { week: "This week", courses: "My courses", course: "My courses", timetable: "Timetable", plan: "School", drill: "School", hour: "School", syllabus: "School", myschool: "School",
  review: "Review", notes: "Notes", helper: "Helper", portfolio: "Portfolio", lesson: "Lesson", more: "More", pet: "My pet", workshops: "Lesson", workshop: "Lesson", project: "Lesson" };
function ln2Go(path, hard) {
  return e => { if (e && (e.metaKey || e.ctrlKey || e.shiftKey)) return; if (e) e.preventDefault(); if (hard) window.location.assign(path); else lrnGo(path); };
}
function ln2Vals({ view, here, route, d, plan, me, tt, eng, exams }) {
  const units = (d && d.units) || [];
  const navKeys = { week: "/learn", courses: "/learn/courses", timetable: "/learn/timetable", plan: "/learn/school", review: "/learn/review",
    notes: "/learn/notes", helper: "/learn/helper", portfolio: "/learn/portfolio", labs: "/study/lab", portal: "/dashboard", more: "/learn/more", pet: "/learn/pet" };
  const nav = {};
  Object.keys(navKeys).forEach(k => { nav[k] = { go: ln2Go(navKeys[k], k === "labs" || k === "portal"), cur: here === k ? "page" : undefined }; });
  // What to do next: started first, then late, then the lowest week not begun.
  const open = units.filter(u => !lrnDone(u));
  /* What to do next: a lesson they opened and have not finished leads (pick up where you left off), then
     anything late, then the lowest week not begun. */
  const pick = open.find(u => u.progress) || open.find(u => u.overdueDays > 0)
    || open.slice().sort((a, b) => (a.year || 0) - (b.year || 0) || a.week - b.week || a.position - b.position)[0];
  const weekNow = me && me.weekNow ? me.weekNow : null, termWeeks = (me && me.termWeeks) || 12;
  const thisWeek = weekNow ? units.filter(u => u.week === weekNow) : [];
  const doneWeek = thisWeek.filter(lrnDone).length;
  const e = eng || {};
  const todayIdx = (new Date().getDay() + 6) % 7;
  const days = LN2_DAY.map((l, i) => {
    const did = !!(e.week && e.week[i] && e.week[i].did);
    return { l, done: did, today: !did && i === todayIdx, off: !did && i !== todayIdx && i === 6, todo: !did && i !== todayIdx && i !== 6 };
  });
  const by = {};
  units.forEach(u => { const c = u.course || "Whole Club"; (by[c] = by[c] || []).push(u); });
  const courses = Object.keys(by).sort().map(c => {
    const us = by[c], done = us.filter(lrnDone).length, path = "/learn/course/" + lrnSlug(c);
    return { name: c, sub: "Lesson " + Math.min(us.length, done + 1) + " of " + us.length, pct: Math.round(done / us.length * 100), href: path, go: ln2Go(path) };
  });
  const termPct = weekNow ? Math.min(100, Math.round(Math.min(weekNow, termWeeks) / termWeeks * 100)) : 0;
  const mine = tt ? (tt.slots || []).filter(s => s.mine) : [];
  const nc = lrnNextClass(mine);
  const items = (plan && plan.items) || [];
  const first = (me && me.first) || "";
  const name = (me && me.name) || first;
  const ini = name.split(/\s+/).filter(Boolean).slice(0, 2).map(w => w[0]).join("").toUpperCase() || "?";
  const lessonUnit = view === "lesson" ? units.find(u => u.unitId === route.unitId) : null;
  const reviewDue = e.reviewDue || 0;
  const now = new Date();
  /* A session exam waiting is never something to discover by opening the right lesson. With its clock running it
     leads "Up next"; skipped, it leads unless a lesson they opened is unfinished (picking up stays first), and then
     that card names it. */
  const exDue = ((exams && exams.due) || [])[0] || null;
  const ex = exDue && (exDue.begun || !(pick && pick.progress)) ? exDue : null;
  const exAlso = exDue && !ex ? " Also waiting: the session exam on “" + exDue.title + "” — it opens with " + "your next " + (exDue.course || "Club") + " lesson." : "";
  const exLeft = ex && ex.begun ? Math.max(0, Math.round((Date.parse(ex.deadline) - Date.now()) / 60000)) : 0;
  const exNext = ex ? { mins: ex.begun ? (exLeft ? exLeft + " min left" : "Time nearly up") : "About " + ex.minutes + " min",
    where: "Session exam · " + (ex.course || "Club") + " · Week " + ex.week, title: "Exam waiting: " + ex.title,
    why: ex.begun ? "You started it and the clock is running. Go back and finish — your answers are saved."
      : "It checks last session’s lesson from memory. The clock starts only when you press Start.",
    cta: ex.begun ? "Finish the exam" : "Take the exam", go: ln2Go("/learn/lesson/" + encodeURIComponent(ex.opensUnitId)) } : null;
  return {
    nav,
    me: { ini, name: name || "Member", sub: [d && d.track, weekNow ? "Week " + weekNow : ""].filter(Boolean).join(" · ") || "NGG member" },
    title: lessonUnit ? (lessonUnit.course || "Lesson") : (LN2_TITLES[view] || "Learn"),
    sub: view === "week" ? now.toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long" }) + (thisWeek.length ? " · " + Math.max(0, thisWeek.length - doneWeek) + " to go this week" : "")
      : lessonUnit ? "Week " + lessonUnit.week + (route.build ? " · " + lessonUnit.title + " · Build it" : "") + " · your place is saved" : "",
    isWeek: view === "week", notWeek: view !== "week",
    cont: !!(ex || pick) && view === "week", goCont: ex ? exNext.go : pick ? ln2Go("/learn/lesson/" + encodeURIComponent(pick.unitId)) : null,
    hasNext: !!(ex || pick),
    /* Up next is never empty. Nothing left to start? Say so, and give the best next step: review if anything
       is due, the pet if they have none, otherwise the courses to look ahead (empty states: status, learning cue, a path). */
    next: exNext ? exNext : pick ? { mins: (pick.durationMins || 0) + " min", where: (pick.course || "Club") + " · Week " + pick.week, title: pick.title, cta: pick.progress ? "Continue lesson" : "Start lesson",
      go: ln2Go("/learn/lesson/" + encodeURIComponent(pick.unitId)),
      why: pick.progress ? "Picks up where you stopped." + exAlso : pick.overdueDays > 0 ? "It was due " + pick.overdueDays + " day" + (pick.overdueDays === 1 ? "" : "s") + " ago — start here." : "Next in " + (pick.course || "your course") + "." }
      : reviewDue ? { mins: "About " + reviewDue + " min", where: "All caught up", title: "Keep what you’ve learned", why: reviewDue + " question" + (reviewDue === 1 ? "" : "s") + " you missed or are starting to forget. A short review keeps them.", cta: "Start review", go: ln2Go("/learn/review") }
      : { mins: "Done", where: "All caught up", title: units.length ? "Every lesson so far is done" : "Your lessons are on their way",
          why: units.length ? "New lessons appear as your instructors publish them. Go deeper meanwhile: every finished lesson ends with stretch and competition problems." : "Your instructors publish lessons here. Nothing is missing on your side.",
          cta: units.length ? "See my courses" : "Open the Helper", go: ln2Go(units.length ? "/learn/courses" : "/learn/helper") },
    k: { streak: (e.streak || 0) + (e.streak === 1 ? " day" : " days"), streakN: String(e.streak || 0), best: "Best: " + (e.best || 0),
      lessonsL: weekNow ? "Lessons this week" : "Lessons done", lessons: thisWeek.length ? doneWeek + " of " + thisWeek.length : units.filter(lrnDone).length + " of " + units.length,
      toGo: thisWeek.length ? (thisWeek.length - doneWeek ? (thisWeek.length - doneWeek) + " to go" : "All done")
        : (units.length - units.filter(lrnDone).length ? (units.length - units.filter(lrnDone).length) + " to go" : units.length ? "All done" : "None yet"),
      review: reviewDue + (reviewDue === 1 ? " question" : " questions"), reviewMin: reviewDue ? "About " + Math.max(1, reviewDue) + " min" : "All fresh",
      reviewDue: reviewDue + " due", reviewN: String(reviewDue), xp: (e.todayXp || 0) + " XP", goal: "Goal " + (e.goal || 40) + " XP" },
    days,
    weekLine: days.filter(x => x.done).length + " of 7 days with learning. " + (thisWeek.length ? doneWeek + " of " + thisWeek.length + " lessons done this week." : "Sundays never break your streak."),
    courses,
    /* No term on the calendar: the ring shows their course progress instead of a zero that means nothing. */
    term: weekNow ? { h: "This term", l: "Term progress", pct: termPct + "%", off: (301.6 * (1 - termPct / 100)).toFixed(1), label: termPct + "% Term progress", week: "Week " + Math.min(weekNow, termWeeks) + " of " + termWeeks }
      : (() => { const done = units.filter(lrnDone).length, pc = units.length ? Math.round(done / units.length * 100) : 0;
          return { h: "Your progress", l: "Course progress", pct: pc + "%", off: (301.6 * (1 - pc / 100)).toFixed(1), label: pc + "% of your lessons done", week: done + " of " + units.length + " lessons" }; })(),
    rev: { text: reviewDue ? reviewDue + " question" + (reviewDue === 1 ? "" : "s") + " you missed or are starting to forget. A few minutes keeps them for good."
                           : "Nothing due. Everything you’ve learned is still fresh — questions you miss come back here by themselves.",
           cta: reviewDue ? "Start review" : "How review works" },
    cls: nc ? { day: LRN_DAYS[nc.when.getDay()].slice(0, 3).toUpperCase(), date: String(nc.when.getDate()), title: nc.slot.course + (nc.slot.room ? ", " + nc.slot.room : ""),
      where: [tt.centre, lrnClock(nc.slot.startTime)].filter(Boolean).join(" · ") }
      : { day: "—", date: "", title: "Not on the timetable yet", where: "Your centre has not set a time" },
    school: { has: items.length > 0, empty: !items.length,
      none: "No study plan yet. Your mentor makes one from your school results — then your subjects and this week’s practice sessions show here.",
      term: (plan && plan.term) || "No plan yet", week: items.length ? items.reduce((n, it) => n + Math.min(it.doneThisWeek, it.planned), 0) + " of " + items.reduce((n, it) => n + it.planned, 0) + " sessions" : "—",
      focus: items.length ? items.map(it => it.subject).slice(0, 3).join(", ") : "Set with your mentor" },
  };
}

/* The header's search: every lesson of theirs, by title, summary or course. */
function Ln2Search({ units }) {
  const [q, setQ] = React.useState("");
  const words = q.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const hits = words.length ? (units || []).filter(u => { const hay = (u.title + " " + (u.summary || "") + " " + (u.course || "")).toLowerCase(); return words.every(w => hay.includes(w)); }).slice(0, 8) : [];
  return (
    <div className="ln2-search" role="search">
      <label className="ln2-search-box"><i className="ph ph-magnifying-glass" aria-hidden="true"/>
        <input type="search" aria-label="Search lessons" placeholder="Search lessons" value={q} onChange={e => setQ(e.target.value)}
          onKeyDown={e => { if (e.key === "Escape") setQ(""); }}/></label>
      <p className="lp-sr" role="status" aria-live="polite">{words.length ? hits.length + " lessons match" : ""}</p>
      {hits.length > 0 && <ul className="ln2-search-hits">{hits.map(u => <li key={u.unitId}>
        <a href={"/learn/lesson/" + encodeURIComponent(u.unitId)} onClick={e => { e.preventDefault(); setQ(""); lrnGo("/learn/lesson/" + encodeURIComponent(u.unitId)); }}>
          <b>{u.title}</b><small>{u.course} · Week {u.week}</small></a></li>)}</ul>}
    </div>);
}

/* The board's own width decides desktop or phone (the handoff: phone below 760px of the PANEL, not the window). */
function useLn2Phone(ref) {
  const [phone, setPhone] = React.useState(() => (window.innerWidth || 1024) < 760);
  React.useEffect(() => {
    if (!ref.current || typeof ResizeObserver !== "function") return;
    const ro = new ResizeObserver(es => { const w = es[0] && es[0].contentRect.width; if (w) setPhone(w < 760); });
    ro.observe(ref.current); return () => ro.disconnect();
  }, []);
  return phone;
}

/* The phone tab bar's "More": every place that is not on the bar. */
function LearnMore() {
  const rows = [["/learn/school", "School: this week, curriculum, my school, my plan", "ph-exam"], ["/learn/timetable", "Timetable", "ph-clock"], ["/learn/notes", "Notes", "ph-note-pencil"],
    ["/learn/portfolio", "Portfolio", "ph-folder-star"], ["/learn/pet", "My pet", "ph-paw-print"], ["/study/lab", "Labs", "ph-plant", true], ["/dashboard", "Back to My NGG", "ph-house", true]];
  return (
    <nav className="ln2-more" aria-label="More in Learn">
      {rows.map(([p, l, i, hard]) => <a key={p} href={p} onClick={ln2Go(p, hard)}><i className={"ph " + i} aria-hidden="true"/><span>{l}</span><i className="ph ph-caret-right" aria-hidden="true"/></a>)}
    </nav>);
}

/* The left column's lower half: their pet and their latest verified work — so a member who has finished
   everything sees what they have built, not a short column and white space. Each card has its own honest
   empty state with a next step. */
function Ln2Extra({ units, aw }) {
  const [pet, setPet] = React.useState(undefined);
  const [pf, setPf] = React.useState(undefined);
  React.useEffect(() => {
    NGGApi.member.pet.get().then(r => setPet(r.pet || null)).catch(() => setPet(null));
    NGGApi.member.engine.portfolio().then(r => setPf(r.entries || [])).catch(() => setPf(null));
  }, []);
  const go = p => ln2Go(p);
  return (
    <div className="ln2x">
      {/* Builds are part of their lessons (lrn-build.jsx): this names the next one, in the lesson that holds it. */}
      <Ln2Build units={units}/>
      <section className="ln2x-card" aria-label="Your pet">
        <div className="ln2x-h"><h2>Your pet</h2>{pet && <a href="/learn/pet" onClick={go("/learn/pet")}>Look after it</a>}</div>
        {pet === undefined ? <div className="ln2x-skel" role="status" aria-label="Loading your pet"><span/><span/></div>
          : pet ? <NggBundleGate need={["people"]} render={() => <div className="ln2x-pet">
              <CompanionPet pet={pet} size={96} small/>
              <div className="ln2x-pet-t"><b>{pet.name || "Your " + pet.speciesName}</b><span>Stage {PET_STAGE_NO[pet.stage] || 1} · {pet.stageName} · {(PET_MOOD_SAY[pet.mood] || pet.mood)}</span>
                <div className="ln2x-meters">{[["Fed", pet.meters.fed], ["Happy", pet.meters.happy], ["Rested", pet.meters.rested]].map(([l, v]) =>
                  <span key={l}><small>{l}</small><i role="img" aria-label={l + ": " + petSeg(v) + " of 5"}><em style={{ width: (petSeg(v) * 20) + "%" }}/></i></span>)}</div></div></div>}/>
          : <div className="ln2x-empty"><p>Get a pet that grows when you show up. Finishing a lesson feeds it; Saturdays make it grow.</p>
              <a className="ln2x-btn" href="/learn/pet" onClick={go("/learn/pet")}>Choose your pet</a></div>}
      </section>
      {/* Credentials: what their centre recorded them as holding — the recognised certificates their courses lead
          to — and what they are going for. A credential is the biggest thing a child earns; it is never hidden. */}
      {aw && <section className="ln2x-card lrn-earned" aria-label="What you hold">
        <div className="ln2x-h"><h2>What you hold</h2><a href="/learn/courses" onClick={go("/learn/courses")}>Where courses lead</a></div>
        {(aw.held || []).filter(h => h.state === "earned").length ? <>
          <p className="ln2x-sum"><b>{aw.earned} {aw.earned === 1 ? "credential" : "credentials"}</b> from outside NGG, recorded by your centre</p>
          <ul className="ln2x-list">{(aw.held || []).filter(h => h.state === "earned").slice(0, 4).map((h, k) => <li key={k}><span className="ln2x-row">
            <span className="ln2x-ic is-gold" aria-hidden="true"><i className="ph-fill ph-seal-check"/></span>
            <span className="ln2x-t"><b>{h.title}</b><small>{[h.grade, h.awardedOn].filter(Boolean).join(" · ") || "Earned"}</small></span></span></li>)}</ul></>
          : (aw.held || []).some(h => h.state === "aiming")
            ? <div className="ln2x-empty"><p>You’re going for {(aw.held || []).filter(h => h.state === "aiming").map(h => h.title).slice(0, 2).join(" and ")}. When your centre records the result, it shows here — and your family is told.</p></div>
            : <div className="ln2x-empty"><p>Your courses lead to recognised certificates — music grades, coding and digital certificates. Pick one to go for, and it shows here when you earn it.</p>
                <a className="ln2x-btn" href="/learn/courses" onClick={go("/learn/courses")}>See where my courses lead</a></div>}
      </section>}
      <section className="ln2x-card" aria-label="Recent work">
        <div className="ln2x-h"><h2>Recent work</h2>{pf && pf.length > 0 && <a href="/learn/portfolio" onClick={go("/learn/portfolio")}>Portfolio</a>}</div>
        {pf === undefined ? <div className="ln2x-skel" role="status" aria-label="Loading your work"><span/><span/></div>
          : pf && pf.length ? <ul className="ln2x-list">{pf.slice(0, 3).map(e => <li key={e.entryId}><a href="/learn/portfolio" onClick={go("/learn/portfolio")}>
              <span className="ln2x-ic" aria-hidden="true"><i className="ph ph-seal-check"/></span>
              <span className="ln2x-t"><b>{e.title}</b><small>{e.course} · {e.verified}</small></span></a></li>)}</ul>
          : <div className="ln2x-empty"><p>Work you make in lessons lands here once it passes its checks — a portfolio you can show a school, a contest or an employer.</p>
              {(units || []).length > 0 && <a className="ln2x-btn" href="/learn/courses" onClick={go("/learn/courses")}>Find a lesson</a>}</div>}
      </section>
    </div>);
}
