/* ============================================================================
   LEARNER STUDIOS — the shell every studio shares (/studio/design today).

   A member's files: private, per studio, kept on the device (IndexedDB) and on the server
   (domain/studio-files.php). An assignment opened here hands in through the assignment desk
   (AsdHandIn); a timed one runs on the server's clock (studio_attempt).

   ULTRA-LIGHT SAVING (owner, 2 Dec 2026: "Ultra-light. Research please"). After the first save a
   device sends only what changed — studioDelta(), the idea of JSON Patch (RFC 6902) at the grain of
   this document: the fields that changed on the layers that changed — against the revision the
   server last confirmed. A photo travels once, when it is added; moving it sends two numbers. An
   exam checkpoint is the same delta against the last checkpoint the centre accepted, and carries no
   picture: marking draws the poster from its file (StudioReadOnly). Anything the server cannot apply
   (a stale base, a malformed delta) falls back to the whole document once.

   The specs (design.jsx) register in `studioSpecs`; this file draws the frame around them.
   ========================================================================== */

/* One document and one save queue per open file. The base revision travels with the offline copy. */
const studioDB = (() => {
  let pending;
  function open() {
    if (!pending) pending = new Promise((resolve, reject) => {
      const req = indexedDB.open("ngg-studio-files", 1);
      req.onupgradeneeded = () => req.result.createObjectStore("files", { keyPath: "key" }).createIndex("owner", "owner");
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => { pending = null; reject(req.error); };
    });
    return pending;
  }
  async function run(mode, fn) {
    const db = await open();
    return new Promise((resolve, reject) => {
      const tx = db.transaction("files", mode), req = fn(tx.objectStore("files"));
      tx.oncomplete = () => resolve(req.result);
      tx.onabort = tx.onerror = () => reject(tx.error || new Error("Device storage failed"));
    });
  }
  return {
    list: owner => run("readonly", store => store.index("owner").getAll(owner)),
    put: record => run("readwrite", store => store.put(record)),
  };
})();

/** A random id. crypto.randomUUID is missing from the older Android browsers many members use. */
function studioUuid() {
  if (window.crypto && crypto.randomUUID) return crypto.randomUUID();
  const b = crypto.getRandomValues(new Uint8Array(16));
  b[6] = (b[6] & 15) | 64; b[8] = (b[8] & 63) | 128;
  const h = Array.from(b, x => x.toString(16).padStart(2, "0")).join("");
  return h.slice(0, 8) + "-" + h.slice(8, 12) + "-" + h.slice(12, 16) + "-" + h.slice(16, 20) + "-" + h.slice(20);
}

function studioDownload(blob, name) {
  const url = URL.createObjectURL(blob), link = document.createElement("a");
  link.href = url; link.download = name; link.click(); setTimeout(() => URL.revokeObjectURL(url), 10000);
}

const studioSame = (a, b) => a === b || JSON.stringify(a) === JSON.stringify(b);
const studioIsIdList = v => Array.isArray(v) && v.every(x => x && typeof x === "object" && typeof x.id === "string");

/**
 * What changed between two documents, in the shape studio_delta_apply() (studio-files.php) applies — or null when
 * nothing did. `{full: true}` when a change cannot be said as a delta (a field removed), so the caller sends the file.
 */
function studioDelta(from, to) {
  if (!from || !to || !from.data || !to.data) return { full: true };
  const out = {}; let any = false;
  if (from.title !== to.title) { out.title = to.title; any = true; }
  const data = {}, lists = {};
  for (const k of Object.keys(from.data)) if (!(k in to.data)) return { full: true };
  for (const k of Object.keys(to.data)) {
    const x = from.data[k], y = to.data[k];
    if (x === y) continue;
    if (studioIsIdList(x) && studioIsIdList(y)) {
      const before = new Map(x.map(l => [l.id, l])), after = new Map(y.map(l => [l.id, l]));
      const del = x.filter(l => !after.has(l.id)).map(l => l.id);
      const add = y.filter(l => !before.has(l.id));
      const upd = {};
      for (const l of y) {
        const was = before.get(l.id);
        if (!was || was === l) continue;
        for (const f of Object.keys(was)) if (!(f in l)) return { full: true };
        const fields = {};
        for (const f of Object.keys(l)) if (f !== "id" && !studioSame(was[f], l[f])) fields[f] = l[f];
        if (Object.keys(fields).length) upd[l.id] = fields;
      }
      const expect = x.map(l => l.id).filter(id => after.has(id)).concat(add.map(l => l.id));
      const order = y.map(l => l.id);
      const ch = {};
      if (del.length) ch.del = del;
      if (add.length) ch.add = add;
      if (Object.keys(upd).length) ch.upd = upd;
      if (expect.join("\n") !== order.join("\n")) ch.order = order;
      if (Object.keys(ch).length) { lists[k] = ch; any = true; }
    } else if (!studioSame(x, y)) { data[k] = y; any = true; }
  }
  if (Object.keys(data).length) out.data = data;
  if (Object.keys(lists).length) out.lists = lists;
  return any ? out : null;
}

function StudioShell({ spec }) {
  const auth = useAuth();
  if (auth.loading) return <main className="dsn-room std-room"><p className="std-quiet" role="status">Checking your course…</p></main>;
  if (!auth.isSignedIn) return <main className="dsn-room std-room"><section className="std-empty">
    <span className="std-empty-i" aria-hidden="true"><i className="ph ph-paint-brush-broad"/></span>
    <h1 className="std-h1">{spec.title}</h1><p>Sign in to open your files.</p>
    <button type="button" className="std-btn is-live" onClick={() => auth.openSignIn()}>Sign in</button></section></main>;
  return <StudioFiles key={auth.member.memberId + spec.kind} member={auth.member.memberId} spec={spec}/>;
}

const studioWhen = t => { try { return new Date(t * 1000).toLocaleDateString("en-GB", { day: "numeric", month: "short" }); } catch (_) { return ""; } };

function StudioFiles({ member, spec }) {
  const assignmentId = new URLSearchParams(location.search).get("assignment");
  const [assignment, setAssignment] = React.useState(null);
  const owner = JSON.stringify([member, spec.kind]);
  const [entries, setEntries] = React.useState(null), [issue, setIssue] = React.useState(""), [attempt, retry] = React.useReducer(n => n + 1, 0);
  const [opened, setOpened] = React.useState(null), [busy, setBusy] = React.useState(false);
  React.useEffect(() => {
    let active = true;
    setIssue(""); setEntries(null);
    (async () => {
      const local = await studioDB.list(owner).catch(() => []);
      if (assignmentId) {
        const r = await NGGApi.member.assignments(), a = r.assignments.find(a => a.assignmentId === assignmentId && a.studio && a.studio.kind === spec.kind);
        if (!a) throw Error("This assignment is not open to you in this studio.");
        if (active) setAssignment(a);
      }
      let remote;
      try { remote = (await NGGApi.member.studioFiles(spec.kind)).files; }
      catch (e) {
        if (e.code === "course_required") throw Error("This studio is for members on a design course. Ask your instructor if that should be you.");
        if (navigator.onLine || !local.length) throw Error("Your files could not be loaded. Check your connection and try again.");
        remote = [];
      }
      const files = new Map(remote.map(x => [x.id, x]));
      for (const record of local) files.set(record.id, { ...files.get(record.id), ...record, title: record.doc.title });
      if (active) setEntries([...files.values()].sort((a, b) => (b.changed || 0) - (a.changed || 0)));
    })().catch(e => { if (active) setIssue(e.message); });
    return () => { active = false; };
  }, [attempt, owner, spec.kind, assignmentId]);

  async function starter() {
    if (!assignment || !assignment.studio.hasStarter) return null;
    const r = await NGGApi.member.studioStarter(spec.kind, assignment.assignmentId);
    if (!r.starter || !spec.valid(r.starter.data)) throw Error("The starter file can't be opened. Ask your instructor to check it.");
    return r.starter;
  }
  async function newFile(doc) {
    setBusy(true); setIssue("");
    try {
      if (!doc) doc = await starter();
      const id = studioUuid();
      setOpened({ key: owner + id, owner, id, base: "", dirty: true, doc: doc || { kind: spec.kind, version: 1, title: spec.defaultTitle, data: spec.starter() } });
    } catch (e) { setIssue(e.message); } finally { setBusy(false); }
  }
  async function startExam() {
    setBusy(true); setIssue("");
    try {
      const exam = await NGGApi.member.studioAttempt({ action: "start", assignmentId });
      if (exam.submittedAt) { setIssue("This exam has already been handed in."); return; }
      const prior = entries.find(e => e.examId === assignmentId);
      const id = (prior && prior.id) || studioUuid();
      const doc = (prior && prior.doc) || exam.doc || (await starter()) || { kind: spec.kind, version: 1, title: assignment.title, data: spec.starter() };
      if (!spec.valid(doc.data)) throw Error("The exam starter file could not be opened.");
      setOpened({ key: owner + id, owner, id, base: "", dirty: true, doc, examId: assignmentId, exam: { ...exam, offset: exam.serverNow * 1000 - Date.now() } });
    } catch (e) { setIssue(e.message); } finally { setBusy(false); }
  }
  async function loadFile(entry) {
    setBusy(true); setIssue("");
    try {
      if (entry.dirty || (!navigator.onLine && entry.doc)) setOpened(entry);
      else {
        const r = await NGGApi.member.studioFiles(spec.kind, entry.id);
        if (!spec.valid(r.doc.data)) throw Error("This file has a format the studio can't open.");
        const record = { owner, key: owner + entry.id, id: entry.id, base: r.revision, remote: r.doc, dirty: false, doc: r.doc };
        await studioDB.put(record); setOpened(record);
      }
    } catch (e) { setIssue(e.message || "Could not open that file."); } finally { setBusy(false); }
  }
  async function importFile(file) {
    if (!file) return;
    try {
      if (file.size > 2 * 1024 * 1024) throw Error("Choose a studio file under 2 MB.");
      const doc = JSON.parse(await file.text());
      if (doc.kind !== spec.kind || doc.version !== 1 || typeof doc.title !== "string" || !doc.title.trim() || doc.title.length > 120 || !spec.valid(doc.data))
        throw Error("That isn't a " + spec.noun + " file from this studio.");
      newFile(doc);
    } catch (e) { setIssue(e.message); }
  }
  if (opened) return <StudioWork key={opened.id} initial={opened} spec={spec} assignment={assignment} onBack={() => { setOpened(null); retry(); }}/>;

  const st = assignment && assignment.studio, exam = st && st.minutes > 0;
  const mine = (entries || []).filter(e => !e.examId);
  return <main className="dsn-room std-room std-home">
    <header className="std-home-top">
      <a className="std-back" href="/dashboard/learning"><i className="ph ph-arrow-left" aria-hidden="true"/>My learning</a>
      <h1 className="std-h1">{spec.title}</h1>
      <p className="std-quiet">{spec.invitation}</p>
    </header>
    {issue ? <p className="std-alert" role="alert">{issue} <button type="button" className="std-btn" onClick={retry}>Try again</button></p> : null}
    {assignment ? <section className="std-task" aria-labelledby="std-task-h">
      <span className="std-tag">{exam ? "Timed assessment" : "Assignment"}</span>
      <h2 id="std-task-h" className="std-h2">{assignment.title}</h2>
      <p>{assignment.instructions}</p>
      {assignment.submission && assignment.submission.feedback ? <p className="std-feedback"><b>Your instructor says</b> {assignment.submission.feedback}</p> : null}
      {exam ? <>
        <p className="std-quiet">{st.minutes} minutes on the centre's clock. It starts when you press Start, and keeps running if you close the page. When time is up, the last version the centre received is handed in.</p>
        <button type="button" className="std-btn is-live dsn-live" disabled={busy || !entries} onClick={startExam}><i className="ph ph-timer" aria-hidden="true"/>Start or resume timed exam</button>
      </> : <button type="button" className="std-btn is-live dsn-live" disabled={busy || !entries} onClick={() => newFile()}>
        <i className="ph ph-play" aria-hidden="true"/>{st.hasStarter ? "Start from assignment file" : "Create " + spec.noun}</button>}
    </section> : null}
    {!exam ? <section className="std-files" aria-labelledby="std-files-h">
      <div className="std-files-head">
        <h2 id="std-files-h" className="std-h2">My files</h2>
        <div className="std-row">
          {!assignment ? <button type="button" className="std-btn is-live dsn-live" disabled={busy || !entries} onClick={() => newFile()}><i className="ph ph-plus" aria-hidden="true"/>Create {spec.noun}</button> : null}
          <label className="std-btn std-file"><i className="ph ph-upload-simple" aria-hidden="true"/>Import file<input type="file" accept=".json,application/json" onChange={e => { importFile(e.target.files[0]); e.target.value = ""; }}/></label>
        </div>
      </div>
      {entries === null ? (issue ? null : <p className="std-quiet" role="status">Loading your files…</p>)
        : !mine.length ? <p className="std-quiet">No files yet. Your {spec.noun}s are kept here and on this device.</p>
        : <ul className="std-cards">{mine.map(e => <li key={e.id}><button type="button" className="std-card" aria-label={e.title} disabled={busy} onClick={() => loadFile(e)}>
            <span className="std-card-art" aria-hidden="true"><i className={spec.icon || "ph ph-file"}/></span>
            <span className="std-card-t">{e.title}</span>
            <span className="std-card-s">{e.dirty ? "Waiting to sync" : e.changed ? "Edited " + studioWhen(e.changed) : "On this device"}</span>
          </button></li>)}</ul>}
    </section> : null}
  </main>;
}

function StudioWork({ initial, spec, onBack, assignment }) {
  const [handIn, setHandIn] = React.useState(false), [receipt, setReceipt] = React.useState("");
  /** The hand-in: the file and, once, its rendered picture. Checkpoints never carry the picture. */
  async function prepareStudio(doc = record.current.doc) {
    const previews = await spec.previews(doc.data);
    const out = {};
    for (const [ext, blob] of Object.entries(previews)) out[ext] = await studioBlobText(blob);
    return { doc, previews: out };
  }
  const exam = initial.exam, disabled = exam ? ((assignment.studio && assignment.studio.disabled) || []) : [];
  const [seconds, setSeconds] = React.useState(() => exam ? Math.max(0, Math.ceil((exam.deadline * 1000 - Date.now() - exam.offset) / 1000)) : 0);
  const [examMsg, setExamMsg] = React.useState("");
  const seq = React.useRef(exam ? exam.sequence || 0 : 0), lastCheck = React.useRef(exam ? exam.doc || null : null), examBusy = React.useRef(false);
  const [doc, setDoc] = React.useState(initial.doc), [status, setStatus] = React.useState(initial.dirty ? "Saving…" : "Saved");
  const [fault, setFault] = React.useState(""), [panel, setPanel] = React.useState(false);
  const record = React.useRef(initial), timer = React.useRef(), chain = React.useRef(Promise.resolve()), live = React.useRef(true);
  const panelButton = React.useRef(), panelClose = React.useRef(), drawer = React.useRef();
  function report(s) { if (live.current) setStatus(s); }
  function persist(r) {
    chain.current = chain.current.catch(() => {}).then(() => studioDB.put(r));
    return chain.current;
  }
  const syncing = React.useRef(null), flushing = React.useRef(null);
  async function sync() {
    if (syncing.current) return syncing.current;
    const task = (async () => {
      while (record.current.dirty) {
        const sent = record.current;
        try {
          await persist(sent);
          if (!navigator.onLine) { report("Offline · saved on this device"); break; }
          if (exam) { report("Saved on this device"); break; }
          /* The delta against what the server confirmed last; the whole file only the first time, or when a
             delta cannot say the change. */
          const delta = sent.base && sent.remote ? studioDelta(sent.remote, sent.doc) : { full: true };
          let r;
          if (delta === null) r = { revision: sent.base };
          else if (delta.full) r = await NGGApi.member.studioSave(spec.kind, sent.id, sent.base, sent.doc);
          else {
            try { r = await NGGApi.member.studioSave(spec.kind, sent.id, sent.base, null, delta); }
            catch (e) { if (e.code !== "invalid_file") throw e; r = await NGGApi.member.studioSave(spec.kind, sent.id, sent.base, sent.doc); }
          }
          const latest = record.current;
          record.current = { ...latest, base: r.revision, remote: sent.doc, dirty: latest.doc !== sent.doc };
          await persist(record.current);
          if (!record.current.dirty) { report("Saved"); if (live.current) setFault(""); }
        } catch (e) {
          if (e.code === "revision_conflict") {
            // Keep this tab's edit as its own copy. Never overwrite the other device's revision.
            const old = record.current, id = studioUuid(), copy = { ...old.doc, title: old.doc.title.slice(0, 104) + " (recovered)" };
            const fork = { ...old, id, key: old.owner + id, base: "", remote: null, dirty: true, doc: copy };
            await persist(fork); record.current = fork; if (live.current) setDoc(copy);
            try {
              const remote = await NGGApi.member.studioFiles(spec.kind, old.id);
              await persist({ ...old, dirty: false, doc: remote.doc, remote: remote.doc, base: remote.revision });
            } catch (_) {}
            if (live.current) setFault("Another device saved this file first. Your edits are safe in a recovered copy.");
            continue;
          }
          report("Save needs attention"); if (live.current) setFault((e && e.message) || "Could not save. Try again, or download a copy.");
          break;
        }
      }
    })().finally(() => { syncing.current = null; });
    syncing.current = task; return task;
  }
  function change(next) {
    record.current = { ...record.current, doc: next, dirty: true }; setDoc(next); report("Saving…");
    persist(record.current).then(() => { if (!navigator.onLine) report("Offline · saved on this device"); }, () => report("Device save failed. Download a copy."));
    clearTimeout(timer.current); timer.current = setTimeout(sync, 1400);
  }
  React.useEffect(() => {
    live.current = true;
    if (record.current.dirty) sync();
    /* The page is going away (a tab closed, the app switched): the last edit leaves now, as a keepalive request the
       browser finishes after the page is gone. A delta is a few hundred bytes, far inside keepalive's 64 KiB budget;
       a change too big for it stays on this device and syncs on the next visit. */
    const flush = () => {
      if (document.visibilityState !== "hidden") return;
      const r = record.current;
      if (exam || !r.dirty || !navigator.onLine || !r.base || !r.remote || syncing.current) { sync(); return; }
      const delta = studioDelta(r.remote, r.doc);
      if (!delta || delta.full || JSON.stringify(delta).length > 48000) { sync(); return; }
      if (flushing.current === r.doc) return;   // visibilitychange and pagehide both fire as a tab closes
      flushing.current = r.doc;
      NGGApi.member.studioSave(spec.kind, r.id, r.base, null, delta, true).then(res => {
        record.current = { ...record.current, base: res.revision, remote: r.doc, dirty: record.current.doc !== r.doc };
        persist(record.current); if (!record.current.dirty) report("Saved");
      }, () => {});
    };
    window.addEventListener("online", sync); document.addEventListener("visibilitychange", flush); window.addEventListener("pagehide", flush);
    return () => { live.current = false; clearTimeout(timer.current); window.removeEventListener("online", sync); document.removeEventListener("visibilitychange", flush); window.removeEventListener("pagehide", flush); sync(); };
  }, []);
  React.useEffect(() => {
    if (!exam || receipt) return;
    let mounted = true, stopping = false;
    const aid = assignment.assignmentId;
    const left = () => Math.max(0, Math.ceil((exam.deadline * 1000 - Date.now() - exam.offset) / 1000));
    async function check() {
      if (stopping || examBusy.current) return;
      examBusy.current = true;
      try {
        const copy = record.current.doc;
        if (left() === 0) {
          if (mounted) { setHandIn(false); setExamMsg("Time is up. Handing in the last version the centre received…"); }
          const r = await NGGApi.member.studioAttempt({ action: "finish", assignmentId: aid });
          stopping = true; if (mounted) { setReceipt(r.alreadySubmitted ? "Already handed in." : "Time is up. Your saved exam was handed in."); setExamMsg(""); }
        } else if (lastCheck.current !== copy) {
          /* A checkpoint is the change since the last one the centre accepted — bytes, not the poster. */
          const delta = lastCheck.current ? studioDelta(lastCheck.current, copy) : { full: true };
          if (delta !== null) {
            let r;
            try { r = await NGGApi.member.studioAttempt({ action: "checkpoint", assignmentId: aid, sequence: seq.current, studio: delta.full ? { doc: copy } : { delta } }); }
            catch (e) {
              if (!["checkpoint_full_required", "studio_file_required"].includes(e.code)) throw e;
              r = await NGGApi.member.studioAttempt({ action: "checkpoint", assignmentId: aid, sequence: seq.current, studio: { doc: copy } });
            }
            seq.current = r.sequence;
          }
          lastCheck.current = copy; if (mounted) setExamMsg("Saved at the centre.");
        }
      } catch (e) {
        if (e.code === "exam_late_no_checkpoint") stopping = true;
        if (mounted) setExamMsg(e.code === "exam_late_no_checkpoint" ? "Time is up. The centre received nothing before the deadline. Your work is still on this device."
          : e.code === "checkpoint_conflict" ? "This exam is open on another device. Keep working on one device only."
          : "Your latest edit is on this device. Reconnecting to the centre…");
      } finally { examBusy.current = false; }
    }
    check(); const save = setInterval(check, 10000);
    const tick = setInterval(() => { const s = left(); setSeconds(s); if (s === 0 && !stopping) check(); }, 1000);
    window.addEventListener("online", check);
    return () => { mounted = false; stopping = true; clearInterval(save); clearInterval(tick); window.removeEventListener("online", check); };
  }, [exam, receipt]);
  function closePanel() { setPanel(false); if (panelButton.current) panelButton.current.focus(); }
  React.useEffect(() => { if (panel && panelClose.current) panelClose.current.focus(); }, [panel]);
  const Editor = spec.editor;
  const locked = !!exam && (seconds === 0 || !!receipt);
  const tone = status === "Saved" ? "is-ok" : /attention|failed/.test(status) ? "is-bad" : "";
  return <main className="dsn-room std-room std-work">
    <header className="std-bar">
      <button type="button" className="std-btn is-quiet" onClick={async () => { try { await persist(record.current); onBack(); } catch (_) { setFault("Device save failed. Download a copy first."); } }}>
        <i className="ph ph-arrow-left" aria-hidden="true"/><span className="std-hide-s">My files</span><span className="std-sr std-show-s">My files</span></button>
      <h1 className="std-sr">{spec.title}</h1>
      <label className="std-name"><span className="std-sr">File name</span><input aria-label="File name" maxLength={120} value={doc.title} disabled={locked}
        onChange={e => change({ ...doc, title: e.target.value })} onBlur={() => { if (!record.current.doc.title.trim()) change({ ...record.current.doc, title: spec.defaultTitle }); }}/></label>
      <span className={"std-status " + tone} role="status">{status}</span>
      <span className="std-grow"/>
      {!disabled.includes("export") ? <button type="button" className="std-btn is-quiet" onClick={() => studioDownload(new Blob([JSON.stringify(doc)], { type: "application/json" }), doc.title + ".json")}>
        <i className="ph ph-download-simple" aria-hidden="true"/><span className="std-hide-s">Download file</span><span className="std-sr std-show-s">Download file</span></button> : null}
      {assignment && assignment.canSubmit && (!exam || seconds > 0) && !receipt ? <button type="button" className="std-btn is-live dsn-live" onClick={() => setHandIn(true)}>
        <i className="ph ph-paper-plane-tilt" aria-hidden="true"/>Review hand-in</button> : null}
      <button type="button" className="std-btn is-quiet dsn-props-toggle" ref={panelButton} aria-expanded={panel} onClick={() => setPanel(!panel)}><i className="ph ph-sliders-horizontal" aria-hidden="true"/>Properties</button>
    </header>
    {exam ? <div className={"std-exam" + (seconds <= 60 ? " is-low" : "")}><i className="ph ph-timer" aria-hidden="true"/><strong role="timer" aria-label="Time remaining">{nggClockMmss(seconds)}</strong><span role="status">{examMsg}</span></div> : null}
    {receipt ? <p className="std-done" role="status"><i className="ph ph-check-circle" aria-hidden="true"/>{receipt}</p> : null}
    {handIn ? <NggBundleGate need={["study"]} render={() => <AsdHandIn a={assignment} filesMax={5} prepareStudio={prepareStudio} onClose={() => setHandIn(false)} onDone={msg => { setHandIn(false); setReceipt(msg); }}/>}/> : null}
    {fault ? <p className="std-alert" role="alert">{fault} <button type="button" className="std-btn" onClick={sync}>Retry save</button></p> : null}
    <div className="dsn-workgrid std-grid" onPaste={e => { if (disabled.includes("paste")) e.preventDefault(); }} onKeyDown={e => { if (e.key === "Escape" && panel) closePanel(); }}>
      <aside className={"dsn-inspector std-panel" + (panel ? " is-open" : "")} aria-label="Properties" ref={drawer}>
        <button ref={panelClose} type="button" className="std-btn is-quiet dsn-props-toggle" onClick={closePanel}><i className="ph ph-x" aria-hidden="true"/>Close properties</button>
        <div ref={node => { if (node) node.dataset.studioInspector = ""; }}/>
      </aside>
      <Editor disabledTools={disabled} readOnly={locked} data={doc.data} title={doc.title} change={data => change({ ...record.current.doc, data })} inspector={drawer}/>
    </div>
  </main>;
}

function StudioProperties({ inspector, children }) {
  const [host, setHost] = React.useState(null);
  React.useLayoutEffect(() => { setHost(inspector && inspector.current ? inspector.current.querySelector("[data-studio-inspector]") : null); }, [inspector]);
  return host ? ReactDOM.createPortal(children, host) : null;
}

const studioSpecs = new Map();
async function studioBlobText(blob) {
  return new Promise((resolve, reject) => { const r = new FileReader(); r.onload = () => resolve(String(r.result).split(",")[1]); r.onerror = () => reject(r.error); r.readAsDataURL(blob); });
}

/** A handed-in file, drawn read-only by its own studio's renderer — what the marking desk shows. */
function StudioReadOnly({ kind, url, onChecks }) {
  const [doc, setDoc] = React.useState(null), [error, setError] = React.useState(""), [retry, again] = React.useReducer(n => n + 1, 0);
  const spec = studioSpecs.get(kind);
  React.useEffect(() => {
    let live = true; setError(""); setDoc(null);
    fetch(url, { credentials: "same-origin" }).then(r => { if (!r.ok) throw Error("This hand-in could not be opened."); return r.json(); }).then(d => {
      if (d.kind !== kind || d.version !== 1 || !spec.valid(d.data)) throw Error("This file's format can't be shown here.");
      if (live) { setDoc(d); if (onChecks && spec.check) onChecks(spec.check(d.data)); }
    }).catch(e => { if (live) setError(e.message); });
    return () => { live = false; };
  }, [kind, url, retry, spec]);
  if (error) return <p className="std-alert" role="alert">{error} <button type="button" className="std-btn" onClick={again}>Try again</button></p>;
  if (!doc) return <p className="std-quiet" role="status">Opening the handed-in work…</p>;
  const Editor = spec.editor;
  const Checks = spec.Checks;
  return <div className="dsn-room std-room std-readonly"><h3 className="std-h2">{doc.title}</h3>
    <div className="std-readonly-grid"><Editor readOnly data={doc.data} title={doc.title}/>
      {Checks ? <section className="std-sec" aria-label="Design check"><h4 className="std-sec-h"><i className="ph ph-seal-check" aria-hidden="true"/>Design check</h4><Checks data={doc.data}/></section> : null}</div></div>;
}
