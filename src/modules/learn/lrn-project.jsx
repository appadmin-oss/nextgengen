/* ============================================================================
   NGG PROJECTS — /learn/project/<slug>/<mission>, and their cards on /learn/workshops
   ===========================================================================

   NGG's own open-ended projects (owner, 12 Dec 2026: "the solution could vary, it is
   only wrong when it is not principled, with reasons"). Owner: the NGG owner.
   Version date: 12 Dec 2026. How to write one: tools/ngg-projects/README.md.

   A workshop has one right next step. A project has many right answers. Each
   mission names a real problem and the principles a good answer keeps — every
   principle with WHY it matters. The checks never compare the learner's code
   with an answer: they run the learner's functions on cases they have not seen,
   or look at the page their code made (assets/sandbox/project-kit.js), and fail
   only when a principle is broken, saying what they saw. tests/ngg-projects.test.js
   proves it: at least two different right answers pass every mission, and each
   unprincipled attempt fails the principle it breaks.

   All of a mission's principles are shown at once, before and after a check —
   a learner who knows what "right" means can find their own way to it. Stuck?
   The think questions come one at a time, and never give the answer.

   A mission is finished in the learner's own words: once every principle holds,
   they write why they built it the way they did (at least 12 words; the server
   checks the count — domain/learn.php → member.learn.project.save). Missions are
   done in order: each one carries on from the learner's OWN code for the last
   one (its model answers stay in tools/ngg-projects/, never sent here).
   ========================================================================== */

const NPJ_KIT_URL = "/assets/sandbox/project-kit.js";
const NPJ_REASON_WORDS = 12;
let npjKitText = null;

function npjKit() {
  if (npjKitText) return Promise.resolve(npjKitText);
  return Promise.all([wsKit(), fetch(NPJ_KIT_URL, { credentials: "same-origin" }).then(r => { if (!r.ok) throw new Error("kit"); return r.text(); })])
    .then(([a, b]) => (npjKitText = a + "\n;" + b));
}
function npjHref(slug, n) { return "/learn/project/" + encodeURIComponent(slug) + (n ? "/" + n : ""); }
function npjWords(t) { return String(t || "").trim().split(/\s+/).filter(Boolean).length; }
const NPJ_LEVEL = { 1: "Starter", 2: "Getting harder", 3: "A real puzzle" };

/* The code a mission starts from: its own fresh files if it has them; otherwise the learner's own code for the
   mission before (as saved), with any new file the mission adds. Same rule as tools/ngg-projects/build.js startOf(). */
function npjStart(pj, n, saved) {
  const m = pj.missions[n - 1];
  if (m.files) return Object.assign({}, m.add || {}, m.files);
  return Object.assign({}, m.add || {}, npjWork(pj, n - 1, saved));
}
function npjWork(pj, n, saved) {
  const c = saved && saved.code && saved.code[String(n)];
  return c && typeof c === "object" ? c : npjStart(pj, n, saved);
}
function npjNames(files) {
  return WS_ORDER.filter(f => typeof files[f] === "string").concat(Object.keys(files).filter(f => WS_ORDER.indexOf(f) < 0).sort());
}

/* ── The cards, first on /learn/workshops ─────────────────────────────────── */
function NpjCards({ ix, mine, first }) {
  return (
    <section className="ws-group is-npj" aria-labelledby="ws-g-npj">
      <h2 id="ws-g-npj" className="ws-group-h">Think it through: NGG projects</h2>
      <p className="ws-group-sub">Real problems with no single right answer. Build it your way — the checks only stop you when your work breaks a principle, and they tell you why. Then you explain your choices.</p>
      <ol className="ws-cards">
        {ix.map((p, k) => {
          const s = mine[p.slug] || {}, done = s.passed || 0, built = done >= p.missions;
          const isFirst = first && k === 0;
          return (
            <li key={p.slug}>
              <a className={"ws-card" + (isFirst ? " is-first" : "") + (built ? " is-built" : "")} {...wsLink(npjHref(p.slug, built ? 1 : Math.min(p.missions, done + 1)))}>
                <span className="ws-card-top">
                  <span className="ws-ico" aria-hidden="true"><i className={"ph " + (built ? "ph-check-fat" : p.icon || "ph-lightbulb")}/></span>
                  {isFirst ? <span className="ws-chip">Start here</span> : built ? <span className="ws-chip is-ok">Done</span> : null}
                </span>
                <span className="ws-card-t">{p.title}</span>
                <span className="ws-card-s">{p.skill}</span>
                <span className="ws-card-m">{NPJ_LEVEL[p.level] || "Project"} · {p.missions} missions{done && !built ? " · " + done + " done" : ""}</span>
                {done > 0 && !built && <span className="ws-bar" aria-hidden="true"><span style={{ width: Math.round(done * 100 / p.missions) + "%" }}/></span>}
                <span className="ws-card-go">{built ? "Look again" : done || s.at ? "Carry on" : "Start"} <i className="ph ph-arrow-right" aria-hidden="true"/></span>
              </a>
            </li>);
        })}
      </ol>
    </section>
  );
}

/* ── One project ──────────────────────────────────────────────────────────── */
function LearnProject({ slug, n }) {
  const [pj, setPj] = React.useState(null);
  const [saved, setSaved] = React.useState(null);
  const [err, setErr] = React.useState("");
  const load = React.useCallback(() => {
    setErr("");
    return Promise.all([wsFetchJson("/assets/projects/" + encodeURIComponent(slug) + ".json"), NGGApi.member.project(slug)])
      .then(([p, s]) => { setPj(p); setSaved(s && s.ok ? s : { passedMissions: "", reasons: {}, code: {}, at: 0 }); })
      .catch(e => setErr(e && e.message === "http_404" ? "not_found" : "failed"));
  }, [slug]);
  React.useEffect(() => { setPj(null); setSaved(null); load(); }, [load]);
  React.useEffect(() => { if (pj) document.title = pj.title + " · Projects · NGG"; }, [pj]);
  /* No mission in the address (a Coding lesson's link, or a card): the first mission not yet done. Replaced, so Back
     returns to where they came from. */
  React.useEffect(() => {
    if (n || !pj || !saved) return;
    const bits = String(saved.passedMissions || ""), total = pj.missions.length;
    let to = 1; while (to < total && bits[to - 1] === "1") to++;
    lrnGo(npjHref(slug, to), true);
  }, [slug, n, pj, saved]);
  if (err === "not_found") return (
    <div className="lrn-empty"><i className="ph ph-question" aria-hidden="true"/><h2>That project isn’t here.</h2>
      <a className="lrn-btn" {...wsLink("/learn/workshops")}>All builds</a></div>);
  if (err) return <ErrorState title="Couldn't load the project" code={err} onRetry={load}/>;
  if (!pj || !saved || !n) return <div className="lrn-wait" role="status" aria-label="Loading the project"/>;
  const total = pj.missions.length, at = Math.min(total, Math.max(1, n));
  const bits = String(saved.passedMissions || "");
  if (at > 1 && bits[at - 2] !== "1") {
    let open = 1; while (open < total && bits[open - 1] === "1") open++;
    return (
      <div className="ws-step">
        <NpjTop pj={pj} n={at} bits={bits}/>
        <div className="lrn-empty npj-locked"><i className="ph ph-lock-simple" aria-hidden="true"/>
          <h2>Mission {at} builds on mission {at - 1}</h2>
          <p>Each mission carries on from your own code for the one before. Finish mission {open} first.</p>
          <a className="lrn-btn" {...wsLink(npjHref(pj.slug, open))}>Go to mission {open}</a></div>
      </div>);
  }
  return <NpjMission key={slug + "/" + at} pj={pj} n={at} saved={saved} onSaved={s => setSaved(s)}/>;
}

function NpjTop({ pj, n, bits }) {
  const total = pj.missions.length, done = (String(bits).match(/1/g) || []).length;
  return (
    <nav className="ws-top" aria-label="Project">
      <a className="ws-back" {...wsLink("/learn/workshops")}><i className="ph ph-caret-left" aria-hidden="true"/> All builds</a>
      <span className="ws-top-n"><b>{pj.title}</b> · Mission <b>{n}</b> of {total}</span>
      <ol className="npj-dots" aria-label={done + " of " + total + " missions done"}>
        {pj.missions.map((m, i) => {
          const ok = bits[i] === "1", here = i + 1 === n;
          return <li key={i} className={(ok ? "is-ok" : "") + (here ? " is-here" : "")}>
            {ok || i === 0 || bits[i - 1] === "1"
              ? <a {...wsLink(npjHref(pj.slug, i + 1))} aria-current={here ? "step" : undefined} title={m.title}>
                  <span aria-hidden="true">{ok ? <i className="ph ph-check"/> : i + 1}</span><span className="sr-only">Mission {i + 1}: {m.title}{ok ? " (done)" : ""}</span></a>
              : <span title={m.title}><span aria-hidden="true">{i + 1}</span><span className="sr-only">Mission {i + 1}: {m.title} (opens after mission {i})</span></span>}
          </li>;
        })}
      </ol>
    </nav>
  );
}

function NpjMission({ pj, n, saved, onSaved }) {
  const m = pj.missions[n - 1], total = pj.missions.length;
  const bits = String(saved.passedMissions || "");
  const wasDone = bits[n - 1] === "1";
  const start = React.useMemo(() => npjStart(pj, n, saved), [pj, n]); // eslint-disable-line react-hooks/exhaustive-deps
  const keep = "ngg.npj." + pj.slug + "." + n;
  const [files, setFiles] = React.useState(() => {
    const server = saved.code && saved.code[String(n)];
    try {
      const d = JSON.parse(localStorage.getItem(keep) || "null");
      // A draft on this device wins only if it is newer than what the account holds.
      if (d && d.files && typeof d.files === "object" && (!server || String(d.t || "") > String(saved.updatedAt || ""))) return d.files;
    } catch (_) {}
    return server && typeof server === "object" ? server : start;
  });
  const names = npjNames(files);
  const hasPage = names.includes("index.html");
  // A mission that adds a file opens on it — that is where its new work goes.
  const [tab, setTab] = React.useState(() => { const a = Object.keys(m.add || {}).find(f => names.includes(f)); return a || names[0]; });
  const [askReset, setAskReset] = React.useState(false);
  const [res, setRes] = React.useState(null);
  const [busy, setBusy] = React.useState(false);
  const [pane, setPane] = React.useState(hasPage ? "page" : "console");
  const [side, setSide] = React.useState("code");
  const [think, setThink] = React.useState(0);
  const [reason, setReason] = React.useState(() => String((saved.reasons && saved.reasons[String(n)]) || ""));
  const [saving, setSaving] = React.useState(false);
  const [saveErr, setSaveErr] = React.useState("");
  const [done, setDone] = React.useState(wasDone);
  const preview = useWsFrame("Your page, as it looks now", false);
  const checker = useWsFrame("Checker", true);
  const reasonBox = React.useRef(null), nextBtn = React.useRef(null);
  const hasJs = names.includes("script.js");

  React.useEffect(() => { NGGApi.member.projectMission(pj.slug, n).catch(() => {}); }, [pj.slug, n]);
  React.useEffect(() => { try { localStorage.setItem(keep, JSON.stringify({ t: new Date().toISOString(), files })); } catch (_) {} }, [keep, files]);
  React.useEffect(() => {
    const t = setTimeout(() => preview.send({ type: "ngg-page", files }), 450);
    return () => clearTimeout(t);
  }, [files]); // eslint-disable-line react-hooks/exhaustive-deps
  const errs = preview.logs.filter(l => l.level === "error").length;
  React.useEffect(() => { if (errs && hasJs) setPane("console"); }, [errs, hasJs]);

  const byId = {};
  if (res && res.out) res.out.forEach(r => { byId[r.name] = r; });
  const held = res && res.out ? m.principles.filter(p => byId[p.id] && byId[p.id].pass).length : 0;
  const allHold = !!(res && res.out && held === m.principles.length);

  // When every principle first holds, the next thing to do is say why: the reasons box takes focus once it is drawn.
  React.useEffect(() => { if (allHold && reasonBox.current) reasonBox.current.focus(); }, [allHold]);

  const check = () => {
    if (busy) return;
    setBusy(true); setRes(null); setSaveErr("");
    npjKit().then(kit => checker.send({ type: "ngg-page", files, kit, timeout: 6000,
      tests: m.principles.map(p => ({ name: p.id, js: p.js })) }, 8000 + 1500 * m.principles.length))
      .then(out => {
        if (!out) { setRes({ error: "The checker took too long. If your code has a loop that never ends, fix it and check again." }); return; }
        const pass = out.length === m.principles.length && out.every(x => x.pass);
        setRes({ out, pass });
        // Their work is kept on the account at every check, so another device carries on from here.
        NGGApi.member.projectMission(pj.slug, n, { files }).catch(() => {});
      })
      .catch(() => setRes({ error: "The checker could not load. Check your connection and try again." }))
      .then(() => setBusy(false));
  };
  const finish = () => {
    if (saving) return;
    if (npjWords(reason) < NPJ_REASON_WORDS) { setSaveErr("Write at least " + NPJ_REASON_WORDS + " words: what you chose, and why."); return; }
    setSaving(true); setSaveErr("");
    NGGApi.member.projectMission(pj.slug, n, { passed: true, reason, files })
      .then(r => {
        if (!r || !r.ok) throw new Error((r && r.error) || "failed");
        const next = Object.assign({}, saved, { passedMissions: r.passedMissions, at: r.at, updatedAt: new Date().toISOString(),
          reasons: Object.assign({}, saved.reasons, { [String(n)]: reason.trim() }), code: Object.assign({}, saved.code, { [String(n)]: files }) });
        try { localStorage.removeItem(keep); } catch (_) {}
        setDone(true);
        onSaved(next);
        if (!wasDone && window.NGGEditor) window.NGGEditor.confetti(n === total ? { particleCount: 220, spread: 120, startVelocity: 45 } : { particleCount: 70, spread: 60 });
        setTimeout(() => { if (nextBtn.current) nextBtn.current.focus(); }, 60);
      })
      .catch(e => setSaveErr(({ reason_short: "Write at least " + NPJ_REASON_WORDS + " words: what you chose, and why.",
        reason_too_long: "That is more than 2,000 characters. Say it in fewer words.", too_large: "Your code is too big to save (over 30 KB). Take out what the page does not need.",
        locked: "Finish the mission before this one first." })[e && e.message] || "Couldn't save just now. Your words are still here — try again."))
      .then(() => setSaving(false));
  };
  const setFile = (name, v) => setFiles(f => (f[name] === v ? f : Object.assign({}, f, { [name]: v })));
  const reset = () => { setFiles(start); setRes(null); setAskReset(false); try { localStorage.removeItem(keep); } catch (_) {} };
  const words = npjWords(reason);

  return (
    <div className="ws-step npj">
      <NpjTop pj={pj} n={n} bits={bits}/>

      <section className="ws-brief npj-brief" aria-labelledby="npj-h">
        {n === 1 && pj.intro && <div className="npj-intro"><CurriculumText text={pj.intro}/></div>}
        <h2 id="npj-h" className="ws-step-h"><span className="ws-step-n" aria-hidden="true">{n}</span>{m.title}</h2>
        <CurriculumText text={wsMd(m.problem)}/>
        {!m.files && n > 1 && <p className="ws-where"><i className="ph ph-arrow-bend-down-right" aria-hidden="true"/><span>You carry on from <b>your own code</b> for mission {n - 1}.</span></p>}
      </section>

      <section className="npj-rules" aria-labelledby="npj-rules-h">
        <h3 id="npj-rules-h" className="npj-rules-h">What makes it right <small>— any way you build it, these must hold</small></h3>
        <ol className="npj-list">
          {m.principles.map(p => {
            const r = byId[p.id], st = !r ? "" : r.pass ? "is-ok" : "is-no";
            return (
              <li key={p.id} className={"npj-rule " + st}>
                <span className="npj-mark" aria-hidden="true"><i className={"ph " + (!r ? "ph-circle" : r.pass ? "ph-check" : "ph-x")}/></span>
                <span className="npj-rule-t">
                  <b>{p.name}</b>{r && <span className="sr-only">{r.pass ? " — holds" : " — not yet"}</span>}
                  <span className="npj-why">{p.why}</span>
                  {r && !r.pass && <span className="npj-saw"><b>What we saw:</b> {r.error || "This check did not pass."}</span>}
                </span>
              </li>);
          })}
        </ol>
        {m.think && m.think.length > 0 && <div className="npj-think">
          {think > 0 && <ol className="npj-think-q">{m.think.slice(0, think).map((q, i) => <li key={i}><CurriculumText text={wsMd(q)}/></li>)}</ol>}
          {think < m.think.length && <button type="button" className="lp-link" onClick={() => setThink(t => t + 1)}>
            <i className="ph ph-lightbulb" aria-hidden="true"/> {think ? "Another question to think about" : "Stuck? A question to think about"}</button>}
        </div>}
      </section>

      <div className="ws-switch" role="tablist" aria-label="Show">
        <button type="button" role="tab" aria-selected={side === "code"} className={"ws-sw" + (side === "code" ? " is-on" : "")} onClick={() => setSide("code")}><i className="ph ph-code" aria-hidden="true"/> Code</button>
        {hasPage && <button type="button" role="tab" aria-selected={side === "out" && pane === "page"} className={"ws-sw" + (side === "out" && pane === "page" ? " is-on" : "")} onClick={() => { setSide("out"); setPane("page"); }}><i className="ph ph-browser" aria-hidden="true"/> Your page</button>}
        {hasJs && <button type="button" role="tab" aria-selected={side === "out" && pane === "console"} className={"ws-sw" + (side === "out" && pane === "console" ? " is-on" : "")} onClick={() => { setSide("out"); setPane("console"); }}><i className="ph ph-terminal-window" aria-hidden="true"/> Console{errs ? <span className="ws-pane-n is-err">{errs}</span> : null}</button>}
      </div>
      <div className={"ws-work is-" + side}>
        <div className="ws-code">
          {names.length > 1 && <div className="ws-tabs" role="tablist" aria-label="Files">
            {names.map(f => <button key={f} type="button" role="tab" aria-selected={tab === f} className={"ws-tab" + (tab === f ? " is-on" : "")} onClick={() => setTab(f)}>{f}</button>)}
          </div>}
          <WsCode key={tab} name={tab} text={files[tab]} region={null} onChange={v => setFile(tab, v)} onRun={check}/>
        </div>
        <div className="ws-view">
          <div className="ws-panes" role="tablist" aria-label="Output">
            {hasPage && <button type="button" role="tab" aria-selected={pane === "page"} className={"ws-pane" + (pane === "page" ? " is-on" : "")} onClick={() => setPane("page")}>Your page</button>}
            <button type="button" role="tab" aria-selected={pane === "console"} className={"ws-pane" + (pane === "console" ? " is-on" : "")} onClick={() => setPane("console")}>
              Console{preview.logs.length ? <span className={"ws-pane-n" + (errs ? " is-err" : "")}>{preview.logs.length}</span> : null}</button>
          </div>
          <div className={"ws-pagebox" + (pane === "page" && hasPage ? "" : " is-hidden")}>{preview.el}</div>
          {(pane === "console" || !hasPage) && <div className="ws-console" role="log" aria-label="Console">
            {preview.logs.length ? preview.logs.map((l, i) => <p key={i} className={"ws-log is-" + l.level}><i className={"ph " + (l.level === "error" ? "ph-x-circle" : l.level === "warn" ? "ph-warning" : "ph-caret-right")} aria-hidden="true"/>{l.text}</p>)
              : <p className="ws-log is-empty">Nothing printed yet. Try your function: <code>console.log(yourFunction(…))</code> in script.js, and what it gives back shows here.</p>}
          </div>}
          {checker.el}
        </div>
      </div>

      <div className="lp-row ws-acts">
        <button type="button" className="lp-btn ws-check" onClick={check} disabled={busy} aria-keyshortcuts="Control+Enter"><i className={"ph " + (busy ? "ph-circle-notch ws-spin" : "ph-check")} aria-hidden="true"/> {busy ? "Checking…" : "Check my work"}</button>
        {/* A mission is real work: starting again asks once, in place, before it throws anything away. */}
        {!askReset ? <button type="button" className="lp-btn is-ghost" onClick={() => setAskReset(true)}><i className="ph ph-arrow-counter-clockwise" aria-hidden="true"/> Start again</button>
          : <span className="npj-ask" role="group" aria-label="Start again?">
              <span>Go back to {m.files ? "the starting code" : "your code for mission " + (n - 1)}? Your changes here go.</span>
              <button type="button" className="lp-btn is-ghost" onClick={reset}>Yes, start again</button>
              <button type="button" className="lp-btn is-ghost" onClick={() => setAskReset(false)}>Keep my code</button></span>}
        <span className="ws-keys"><kbd>Ctrl</kbd> + <kbd>Enter</kbd> checks</span>
      </div>

      <div role="status" aria-live="polite">
        {res && res.error && <div className="lp-fb is-no"><p className="lp-fb-h"><i className="ph ph-warning" aria-hidden="true"/> Not checked</p><p>{res.error}</p></div>}
        {res && res.out && !allHold && <div className="lp-fb is-no">
          <p className="lp-fb-h"><i className="ph ph-lightbulb" aria-hidden="true"/> {held} of {m.principles.length} principles hold</p>
          <p>Look at the ones marked with a cross above: each says what we saw and why it matters. There is more than one way to fix it — choose yours.</p>
        </div>}
        {res && allHold && !done && <p className="lp-fb is-ok npj-holds"><i className="ph-fill ph-check-circle" aria-hidden="true"/> Every principle holds. Now say why you built it this way.</p>}
      </div>

      {(allHold || done) && <section className="npj-reason" aria-labelledby="npj-reason-h">
        <h3 id="npj-reason-h" className="npj-rules-h">Your reasons</h3>
        <label htmlFor="npj-reason-in" className="npj-reason-q">{m.reason}</label>
        <textarea id="npj-reason-in" ref={reasonBox} className="npj-reason-in" rows={4} maxLength={2000} value={reason}
          onChange={e => { setReason(e.target.value); setSaveErr(""); }} aria-describedby="npj-reason-n"/>
        <p id="npj-reason-n" className={"npj-reason-n" + (words >= NPJ_REASON_WORDS ? " is-ok" : "")}>{words} {words === 1 ? "word" : "words"}{words < NPJ_REASON_WORDS ? " — at least " + NPJ_REASON_WORDS : ""}</p>
        {saveErr && <p className="npj-err" role="alert">{saveErr}</p>}
        <div className="lp-row ws-acts">
          <button type="button" className="lp-btn" onClick={finish} disabled={saving || (!allHold && !done)}>
            <i className={"ph " + (saving ? "ph-circle-notch ws-spin" : "ph-flag-checkered")} aria-hidden="true"/> {saving ? "Saving…" : done ? "Save my reasons" : "Finish mission " + n}</button>
          {done && (n < total
            ? <a ref={nextBtn} className="lp-btn is-ghost" {...wsLink(npjHref(pj.slug, n + 1))}>Mission {n + 1} <i className="ph ph-arrow-right" aria-hidden="true"/></a>
            : <a ref={nextBtn} className="lp-btn is-ghost" {...wsLink("/learn/workshops")}>Choose your next build</a>)}
        </div>
        {done && !allHold && <p className="npj-note">You finished this mission. If you change your code, check it again before you save new reasons.</p>}
      </section>}

      <nav className="ws-pager" aria-label="Missions">
        {n > 1 ? <a className="ws-pg" {...wsLink(npjHref(pj.slug, n - 1))}><i className="ph ph-caret-left" aria-hidden="true"/> Mission {n - 1}</a> : <span/>}
        <span/>
      </nav>
      <footer className="ws-credit"><p>{pj.licence}</p></footer>
    </div>
  );
}
