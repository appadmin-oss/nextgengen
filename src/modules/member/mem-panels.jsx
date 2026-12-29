/* ============================================================================================================
   Member portal — the panels that load their own data (docs/design/NGG-UI.md, 29 Dec 2026 rebuild).
   Live classes, the classes an instructor teaches online, the centre's Wi-Fi, volunteer pay and where it is paid,
   "Ask my parent", and the Saturday evaluations. They were drawn in the old portal's own markup (member9 m9x-*)
   inside kit screens; they are kit components now and nothing else, and the old ones are deleted.
   Each panel says when it does not apply by drawing nothing (not online, not a volunteer), so a screen never shows
   a heading over an empty box. Every one has the three states: loading, empty, and an error with a retry.
   `data-panel` names each for the tests; it carries no style.
   ============================================================================================================ */

function memNaira(n) { return "₦" + (+n || 0).toLocaleString("en-NG"); }
function memErrText(e, fallback) { return (e && e.data && (e.data.detail || e.data.message)) || (e && e.detail) || fallback; }

/* ── Live classes (online members) ───────────────────────────────────────────────────────────────────────────
   The Saturday session, the live classes they are placed in, the lesson each is on and recordings of the last six
   weeks. Join IS the attendance: it is recorded when pressed while the class is on, and only then is the link
   handed over. Times are in the member's own clock, with Lagos time beside it when abroad. When classes are paused
   the child reads a plain sentence asking them to talk to a grown-up, never an amount. Re-read every minute, so
   Join opens on time. The server answers not_online to anyone else, and then this draws only what they teach. */
function MemOnline({ toast }) {
  const [d, setD] = React.useState(null), [err, setErr] = React.useState(""), [busy, setBusy] = React.useState("");
  const [teach, setTeach] = React.useState(null);
  const load = React.useCallback(() => {
    NGGApi.member.onlineClasses().then(r => { setD(r); setErr(""); })
      .catch(e => setErr((e && e.code) === "not_online" ? "skip" : "error"));
    NGGApi.member.onlineTeaching().then(r => setTeach(r.classes || [])).catch(() => setTeach(null));
  }, []);
  React.useEffect(() => { load(); const t = setInterval(load, 60000); return () => clearInterval(t); }, [load]);
  const teaching = teach && teach.length ? <MemOnlineTeaching classes={teach} toast={toast} reload={load}/> : null;
  if (err === "skip") return teaching;
  const join = async (key, fn) => {
    if (busy) return;
    setBusy(key);
    try { const r = await fn(); window.open(r.url, "_blank", "noopener"); toast("You’re marked present. It opened in a new tab."); load(); }
    catch (e) { toast(memErrText(e, "You couldn’t join just now. Try again in a moment.")); load(); }
    finally { setBusy(""); }
  };
  const s = d && d.session, classes = (d && d.classes) || [], recs = (d && d.recordings) || [];
  /* A row joins when it can; otherwise it says, in its badge, why not. */
  const row = (key, title, when, lesson, st, canJoin, joined, fn) => ({
    id: key, icon: "ph ph-video-camera", tone: st.tone === "ok" ? "ok" : undefined, title,
    meta: [when, lesson].filter(Boolean).join(" · "),
    badge: { tone: st.tone, text: st.text },
    onClick: canJoin ? () => join(key, fn) : undefined,
    end: canJoin ? <b>{busy === key ? "Opening…" : joined ? "Open again" : "Join"}</b> : null });
  const rows = [];
  if (s && s.label) {
    const st = s.joined ? { tone: "ok", text: "You joined" } : s.open ? (s.hasLink ? { tone: "ok", text: "On now" } : { tone: "warn", text: "Link not set yet" }) : { tone: "info", text: "Opens a few minutes before" };
    rows.push(row("session", "The Saturday session", nggLocalTime(s.start, s.label) + " · " + s.minutes + " minutes", "", st,
      !busy && !d.paused && s.open && s.hasLink, s.joined, () => NGGApi.member.onlineJoin()));
  }
  classes.forEach(c => {
    const st = c.cancelled ? { tone: "due", text: "Cancelled" } : c.joined ? { tone: "ok", text: "You joined" } : c.live ? { tone: "ok", text: "On now" } : c.open ? { tone: "ok", text: "Join is open" } : { tone: "info", text: "Opens a few minutes before" };
    const lesson = c.lesson && c.lesson.title ? "This class: " + c.lesson.title + (c.lesson.unitId ? " (have a look in Learn first)" : "") : "";
    const r = row(c.classId + c.date, c.title, nggLocalTime(c.start, c.lagos) + " · " + c.minutes + " minutes" + (c.instructor ? " · with " + c.instructor : ""),
      [lesson, c.cancelled && c.note ? c.note : ""].filter(Boolean).join(" · "), st,
      !busy && !d.paused && !c.cancelled && c.open && c.hasLink, c.joined, () => NGGApi.member.onlineClassJoin(c.classId));
    rows.push(r);
  });
  const day = iso => new Intl.DateTimeFormat(NGG_LOCALE, { day: "numeric", month: "long" }).format(new Date(iso + "T12:00:00Z"));
  return <>
    <div className="ui-stack" data-panel="online">
      {err === "error" ? <UiCard><UiState kind="error" title="Your classes didn’t load." onRetry={load}/></UiCard>
        : !d ? <UiCard><UiState kind="loading" title="Loading your classes"/></UiCard>
        : <>
          {d.paused ? <UiNotice tone="warn" icon="ph ph-pause-circle" title="Live classes are paused">{d.pausedText}</UiNotice> : null}
          {rows.length ? <UiCard flush><div aria-live="polite"><UiList label="Live classes" rows={rows}/></div></UiCard>
            : <UiCard><UiState kind="empty" title="No live classes this week yet.">They appear here as soon as they are timetabled.</UiState></UiCard>}
          {recs.length ? <UiSection title="Recordings"><UiCard flush><UiList label="Recordings" rows={recs.map(r => ({
            id: r.classId + r.date, icon: "ph ph-play-circle", title: r.title, meta: day(r.date), href: r.url, external: true,
            badge: r.attended ? { tone: "ok", text: "You were there" } : { tone: "warn", text: "Missed: catch up" } }))}/></UiCard></UiSection> : null}
          <p className="ui-p">Joining here is how you’re marked present. Times are shown in your own time zone.</p>
        </>}
    </div>
    {teaching}
  </>;
}

/* An instructor's own live classes: when, how many, where the group is, and the recording to add for each past
   class. Saving a recording tells the members who missed it. */
function MemOnlineTeaching({ classes, toast, reload }) {
  const [rec, setRec] = React.useState({}), [busy, setBusy] = React.useState(""), [bad, setBad] = React.useState({});
  const save = async (c, date) => {
    const k = c.classId + date, url = String(rec[k] || "").trim();
    if (!/^https:\/\//i.test(url)) { setBad(x => Object.assign({}, x, { [k]: "Paste the recording link. It starts with https://" })); return; }
    setBad(x => Object.assign({}, x, { [k]: "" })); setBusy(k);
    try { await NGGApi.member.onlineRecording({ classId: c.classId, date, recordingUrl: url }); toast("Saved. The members who missed it have been told."); reload(); }
    catch (e) { setBad(x => Object.assign({}, x, { [k]: memErrText(e, "The recording wasn’t saved. Try again.") })); }
    finally { setBusy(""); }
  };
  return <UiSection title="Classes you teach online"><div className="ui-stack" data-panel="online-teaching">
    {classes.map(c => <UiCard key={c.classId} label={c.title}><div className="ui-stack">
      <UiList label={c.title} rows={[{ id: "c", icon: "ph ph-chalkboard-teacher", title: c.title,
        meta: [(c.next ? nggLocalTime(c.next.start, c.next.lagos) : "No coming date"), c.members + " member" + (c.members === 1 ? "" : "s"),
          c.lesson && c.lesson.title ? "Where the group is: " + c.lesson.title + (c.lesson.of ? " (" + c.lesson.done + " of " + c.lesson.of + " have finished it)" : "") : ""].filter(Boolean).join(" · "),
        href: c.url || undefined, external: true, end: c.url ? <b>Open the class room</b> : null }]}/>
      {(c.past || []).map(o => { const k = c.classId + o.date;
        return o.recording
          ? <UiList key={o.date} label={"Recording for " + o.date} rows={[{ id: o.date, icon: "ph ph-check-circle", tone: "ok", title: o.date + " · " + o.came + " joined", href: o.recording, external: true, end: <b>Recording added</b> }]}/>
          : <form key={o.date} className="ui-stack" onSubmit={e => { e.preventDefault(); save(c, o.date); }} noValidate>
            <UiField label={"Recording link for " + o.date + " (" + o.came + " joined)"} type="url" inputMode="url" placeholder="https://…"
              value={rec[k] || ""} error={bad[k] || ""} onChange={e => setRec(x => Object.assign({}, x, { [k]: e.target.value }))}/>
            <div className="ui-head-act"><UiButton onClick={() => save(c, o.date)} disabled={!!busy}>{busy === k ? "Saving…" : "Add the recording"}</UiButton></div>
          </form>; })}
    </div></UiCard>)}
  </div></UiSection>;
}

/* ── Wi-Fi at the centre ─────────────────────────────────────────────────────────────────────────────────────
   CACENTRE runs the Wi-Fi; NGG shows the member their username, their starting password until they choose their
   own, their speed, the data they have used against their allowance (only they and the staff see it), and lets them
   set a password (three changes a day, checked here first by mp9WifiProblem and again on the server). */
function MemWifi({ toast }) {
  const [d, setD] = React.useState(null), [err, setErr] = React.useState(""), [busy, setBusy] = React.useState(false);
  const [pw, setPw] = React.useState(""), [pw2, setPw2] = React.useState(""), [show, setShow] = React.useState(false), [bad, setBad] = React.useState("");
  const load = () => { setErr(""); NGGApi.member.wifi().then(r => setD(r.wifi || null)).catch(e => setErr((e && (e.code || e.message)) || "error")); };
  React.useEffect(load, []);
  const save = async e => {
    e.preventDefault();
    if (busy) return;
    const why = mp9WifiProblem(pw, pw2, d && d.username);
    if (why) { setBad(why); return; }
    setBad(""); setBusy(true);
    try { const r = await NGGApi.member.wifiPassword(pw); setD(r.wifi); setPw(""); setPw2(""); setShow(false); toast("Saved. Your password works on the centre’s Wi-Fi within a few minutes."); }
    catch (e2) { setBad(memErrText(e2, "Your password wasn’t saved. Try again.")); }
    finally { setBusy(false); }
  };
  const copy = (t, what) => { try { navigator.clipboard.writeText(t); toast(what + " copied"); } catch (_) { toast("Couldn’t copy. Write it down instead."); } };
  const on = d && d.access !== "off", lim = d && d.limits, u = d && d.usage, set = d && d.hasPassword, start = d && d.startCode;
  const gb = b => { b = +b || 0; return b >= 1073741824 ? (Math.round(b / 107374182.4) / 10) + " GB" : b >= 1048576 ? Math.round(b / 1048576) + " MB" : b > 0 ? Math.max(1, Math.round(b / 1024)) + " KB" : "nothing yet"; };
  const overWhen = u && u.over === "day" ? "until tomorrow" : "until the 1st of next month";
  const meter = (used, mb, label) => mb
    ? <UiProgress value={Math.min(used, mb * 1048576)} max={mb * 1048576} label={label + " used"} text={label + ": " + gb(used) + " of " + gb(mb * 1048576)}/>
    : <p className="ui-p"><b>{label}:</b> {gb(used)}</p>;
  const usage = u ? <UiSection title="Data you’ve used"><UiCard><div className="ui-stack">
    {meter(u.today, u.dayMb, "Today")}
    {meter(u.month, u.monthMb, "This month")}
    <p className="ui-p">{u.over ? "You’ve used " + (u.over === "day" ? "today’s" : "this month’s") + " allowance" + (d.case !== "overLimit" ? "." : ", so " + (d.access === "off" ? "the Wi-Fi is off for you " : "your Wi-Fi is slower ") + overWhen + ".")
      : u.dayMb || u.monthMb ? "When you reach an allowance your Wi-Fi slows down until it resets. Only you and the NGG team see these figures."
      : "Only you and the NGG team see these figures. They count what you download and upload, never which sites."}</p>
  </div></UiCard></UiSection> : null;
  const lead = !d ? "" : start ? "Join the centre’s Wi-Fi and, when the sign-in page opens, use your username and the starting password below. You can keep it, or choose your own."
    : !set ? "Choose a Wi-Fi password below. Then join the centre’s Wi-Fi and, when the sign-in page opens, use your username and this password."
    : !d.centreHasWifi ? "Wi-Fi isn’t set up at your centre yet. Your details will work as soon as it is."
    : "Join the centre’s Wi-Fi, and when the sign-in page opens, use your username and the password you set." + (d.access === "limited" ? " Your access is limited for now" + (d.why ? " (" + d.why.toLowerCase() + ")" : "") + "." : "");
  const offText = !d ? "" : d.case === "overLimit" ? "You’ve used your Wi-Fi data allowance, so the Wi-Fi is off for you " + overWhen + "."
    : (d.case === "no_id" ? "You get Wi-Fi once your NGG ID number is printed." : d.case === "not_listed" ? "You aren’t on the Wi-Fi list yet." : "You don’t have Wi-Fi access right now" + (d.why ? ": " + d.why.toLowerCase() + "." : "."))
      + " Ask the team at your centre if you think this is wrong.";
  const left = d ? (d.resetsLeft < 1 ? "You’ve changed it three times today. Try again tomorrow." : d.resetsLeft + (d.resetsLeft === 1 ? " change" : " changes") + " left today.") : "";
  return <UiSection title="Wi-Fi at the centre"><div className="ui-stack" data-panel="wifi">
    {err ? <UiCard><UiState kind="error" title={err === "cacentre_unreachable" ? "CACENTRE, which runs the Wi-Fi, couldn’t be reached just now." : "Your Wi-Fi details didn’t load."} onRetry={load}/></UiCard>
      : !d ? <UiCard><UiState kind="loading" title="Loading your Wi-Fi details"/></UiCard>
      : !on ? <><UiNotice tone="info" icon="ph ph-wifi-slash" title="No Wi-Fi for you right now">{offText}</UiNotice>{usage}</>
      : <>
        <UiCard><div className="ui-stack">
          <p className="ui-lead">{lead}</p>
          <UiList label="Your Wi-Fi details" rows={[
            { id: "u", icon: "ph ph-user", title: d.username, meta: "Username", actions: [{ icon: "ph ph-copy", label: "Copy your Wi-Fi username", onClick: () => copy(d.username, "Username") }] },
            start ? { id: "p", icon: "ph ph-key", title: d.startCode, meta: "Starting password", actions: [{ icon: "ph ph-copy", label: "Copy your starting password", onClick: () => copy(d.startCode, "Password") }] }
              : { id: "p", icon: "ph ph-key", title: set ? "Your own, set" + (d.pinSetAt ? " on " + mp9Date(d.pinSetAt) : "") : "Not set yet", meta: "Password" },
            lim ? { id: "s", icon: "ph ph-gauge", title: "Up to " + lim.down + " Mbit/s", meta: (lim.devices === 1 ? "One device" : lim.devices + " devices") + " at a time" + (lim.hours ? " · " + lim.hours.replace("-", "–") : "") } : null,
          ].filter(Boolean)}/>
        </div></UiCard>
        {usage}
        <UiSection title={start ? "Choose your own password" : set ? "Change your Wi-Fi password" : "Set your Wi-Fi password"}><UiCard>
          <form className="ui-stack" onSubmit={save} noValidate>
            <UiField id="mem-wifi-pw" label="Password" type={show ? "text" : "password"} value={pw} onChange={e => setPw(e.target.value)} minLength={8} maxLength={64}
              autoComplete="new-password" required error={bad} hint="At least 8 characters, no spaces or semicolons, and not your username. Use it only for the Wi-Fi and never tell anyone: anything done on the Wi-Fi with it counts as you."/>
            <UiField id="mem-wifi-pw2" label="Type it again" type={show ? "text" : "password"} value={pw2} onChange={e => setPw2(e.target.value)} minLength={8} maxLength={64} autoComplete="new-password" required/>
            <UiChoice label="Show what I typed" options={[{ id: "show", icon: show ? "ph ph-eye-slash" : "ph ph-eye", label: "Show what I typed", on: show, onClick: () => setShow(x => !x) }]}/>
            <div className="ui-head-act">
              <button type="submit" className="ui-btn" disabled={busy || d.resetsLeft < 1}>{busy ? "Saving…" : set && !start ? "Change password" : "Set password"}</button>
            </div>
            <p className="ui-p" role="status">{left}</p>
          </form>
        </UiCard></UiSection>
      </>}
  </div></UiSection>;
}

/* ── Volunteer pay ───────────────────────────────────────────────────────────────────────────────────────────
   A member who volunteers sees what they earned for each day they were present and active, each day they were not
   paid and why, what has been paid and what fines each payment took off, and where they are paid
   (domain/volunteer-pay.php). Nothing is drawn for anybody who does not volunteer. */
function MemVolPay() {
  const [w, setW] = React.useState(undefined), [err, setErr] = React.useState(false);
  const load = () => { setErr(false); NGGApi.member.volunteerPay().then(r => setW(r.wallet || null)).catch(() => setErr(true)); };
  React.useEffect(load, []);
  if (w === null) return null;
  const live = ((w && w.payouts) || []).filter(p => !p.void);
  return <div data-panel="volunteer-pay"><UiSection title="Volunteer pay"><div className="ui-stack">
    {err ? <UiCard><UiState kind="error" title="Your volunteer pay didn’t load." onRetry={load}/></UiCard>
      : w === undefined ? <UiCard><UiState kind="loading" title="Loading your volunteer pay"/></UiCard>
      : <>
        <p className="ui-lead">{w.on ? "You earn " + memNaira(w.rate) + " for each programme day you are present and active. It is paid " + w.frequencyText.toLowerCase() + ", after each period ends." : "Volunteer pay is paused. What you have already earned is kept."}
          {w.finesDeducted ? " Any fines you owe, NGG’s or Afrovanguard’s, come off a payment first." : ""}</p>
        <UiStats stats={[
          { label: "Owed to you", value: memNaira(w.owed) },
          { label: "Earned in all", value: memNaira(w.earned), note: w.daysEarned === 1 ? "1 day" : w.daysEarned + " days" },
          { label: "Paid to you", value: memNaira(w.paid) },
          w.finesTaken > 0 ? { label: "Fines taken off", value: memNaira(w.finesTaken) } : null,
        ]}/>
        {w.finesDeducted && w.finesOwedNgg > 0 ? <UiNotice tone="warn" icon="ph ph-receipt" title={"NGG fines owed: " + memNaira(w.finesOwedNgg)}>They come off your next payment.</UiNotice> : null}
        <MemVolBank bank={w.bank} onSaved={load}/>
        {live.length ? <UiSection title="Payments"><UiCard flush><UiList label="Your payments" rows={live.slice(0, 12).map(p => ({
          id: p.payoutId, icon: "ph ph-check-circle", tone: "ok", title: memNaira(p.amount) + " paid", meta: [p.period,
            p.fineNgg + p.fineAv > 0 ? memNaira(p.gross) + " earned, " + memNaira(p.fineNgg + p.fineAv) + " for fines" : "",
            p.bankLine ? "to " + p.bankLine : p.methodText ? p.methodText.toLowerCase() : ""].filter(Boolean).join(" · ") }))}/></UiCard></UiSection> : null}
        <UiSection title="Days">{w.days.length ? <UiCard flush><UiList label="Your days" rows={w.days.slice(0, 30).map(x => ({
          id: x.day, icon: x.status === "earned" ? "ph ph-calendar-check" : "ph ph-calendar-x", tone: x.status === "earned" ? "ok" : undefined, title: mp9Date(x.day),
          meta: x.status === "earned" ? memNaira(x.amount) + (x.paid ? " · paid" : "") : "Not paid: " + (x.override ? x.override.reason : x.reasonText.toLowerCase()) }))}/></UiCard>
          : <UiCard><UiState kind="empty" title="No days yet.">A day is counted once it is over.</UiState></UiCard>}</UiSection>
      </>}
  </div></UiSection></div>;
}

/* Where NGG pays them. Shown as the bank and the last four digits; the full number is typed, never shown back.
   Every change is told to them by email. */
function MemVolBank({ bank, onSaved }) {
  const b = bank || {};
  const [open, setOpen] = React.useState(false), [busy, setBusy] = React.useState(false), [bad, setBad] = React.useState(""), [done, setDone] = React.useState("");
  const [f, setF] = React.useState({ bankName: "", accountNumber: "", accountName: "" });
  const set = k => e => setF(x => Object.assign({}, x, { [k]: e.target.value }));
  const save = e => {
    e.preventDefault(); setBad(""); setDone("");
    if (!/^\d{10}$/.test(f.accountNumber.replace(/[\s-]/g, ""))) { setBad("An account number is 10 digits."); return; }
    setBusy(true);
    NGGApi.member.volunteerBank(f)
      .then(() => { setDone("Saved. We’ve emailed you to confirm the change."); setOpen(false); setF({ bankName: "", accountNumber: "", accountName: "" }); onSaved(); })
      .catch(er => setBad(memErrText(er, "That couldn’t be saved. Try again.")))
      .finally(() => setBusy(false));
  };
  return <UiSection title="Where we pay you"><UiCard><div className="ui-stack" data-panel="volunteer-bank">
    <p className="ui-lead">{b.set ? b.bankName + " ••••" + b.last4 + " · " + b.accountName : "No bank details yet. Add them so NGG can pay you by transfer."}</p>
    {done ? <p className="ui-p" role="status">{done}</p> : null}
    {!open ? <div className="ui-head-act"><UiButton onClick={() => setOpen(true)}>{b.set ? "Change bank details" : "Add bank details"}</UiButton></div>
      : <form className="ui-stack" onSubmit={save} noValidate>
        <UiField id="mem-vp-bank" label="Bank" value={f.bankName} onChange={set("bankName")} maxLength={80} autoComplete="off" required/>
        <UiField id="mem-vp-acct" label="Account number" value={f.accountNumber} onChange={set("accountNumber")} inputMode="numeric" maxLength={13} autoComplete="off" required error={bad}/>
        <UiField id="mem-vp-name" label="Name on the account" value={f.accountName} onChange={set("accountName")} maxLength={120} autoComplete="name" required/>
        <div className="ui-head-act">
          <button type="submit" className="ui-btn" disabled={busy}>{busy ? "Saving…" : "Save"}</button>
          <UiButton kind="ghost" onClick={() => { setOpen(false); setBad(""); }}>Cancel</UiButton>
        </div>
      </form>}
  </div></UiCard></UiSection>;
}

/* ── Ask my parent ───────────────────────────────────────────────────────────────────────────────────────────
   A member asks; the parent acts in the family account (member_family_nudge). Once a kind a day, to every connected
   parent. A child with no connected parent is told how to connect them, not shown a button that cannot act.
   `focus` comes from a "Ask my parent" link elsewhere on Money: the panel takes focus once it has loaded. */
function MemAskParent({ toast, focus, onFocused }) {
  const [d, setD] = React.useState(null), [err, setErr] = React.useState(""), [busy, setBusy] = React.useState(false);
  const box = React.useRef(null);
  const load = () => { setErr(""); NGGApi.member.familyAsks().then(setD).catch(e => setErr(mp9Err(e))); };
  React.useEffect(load, []);
  React.useEffect(() => { if (focus && d && box.current) { box.current.scrollIntoView({ block: "center" }); box.current.focus(); onFocused(); } }, [focus, d]);
  const ask = () => {
    if (busy) return;
    setBusy(true);
    NGGApi.member.askParent()
      .then(r => { toast(r.parents === 1 ? "Sent to your parent." : "Sent to your " + r.parents + " parents."); load(); })
      .catch(e => toast(memErrText(e, mp9Err(e))))
      .finally(() => setBusy(false));
  };
  const a = d && d.asked;
  return <div className="ui-stack" data-panel="ask-parent" ref={box} tabIndex={-1} aria-label="Ask my parent">
    {err ? <UiState kind="error" title={err} onRetry={load}/>
      : !d ? <UiState kind="loading" title="Loading"/>
      : !d.parents ? <UiState kind="empty" title="No parent is connected yet.">Give them the family code on your Me page, so they can connect at /family and pay from there.</UiState>
      : <>
        <p className="ui-lead">Your parent pays from their family account, or confirms a payment they already made. Ask them here, and they get a message and an email.</p>
        <div className="ui-head-act"><UiButton icon="ph ph-hand-waving" onClick={ask} disabled={busy}>{busy ? "Sending…" : "Ask my parent"}</UiButton></div>
        {a ? <p className="ui-p" role="status">{a.seen ? "They’ve seen it." : "Asked " + mp9Date(a.at, { day: "numeric", month: "short" }) + "."}</p> : null}
      </>}
  </div>;
}

/* ── Saturday evaluations ────────────────────────────────────────────────────────────────────────────────────
   What the mentor saw after each Saturday: each criterion's level, the strength they saw and one next step. The
   latest is open; on Progress the earlier ones are rows that open in its place (one open at a time). */
const MEM_EVAL_TONE = { "Not yet": "info", "Emerging": "warn", "Demonstrated": "ok", "Strong": "ok" };
function MemEvals({ data, err, busy, retry, latestOnly, mentor }) {
  const list = (data && data.evals) || [];
  const [open, setOpen] = React.useState(0);
  const day = e => mp9Date(e.date, { weekday: "short", day: "numeric", month: "short" });
  if (err && !data) return <UiState kind="error" title="Your evaluations didn’t load." onRetry={retry}/>;
  if (!data) return <UiState kind="loading" title={busy ? "Loading your evaluations" : "Waiting for your evaluations"}/>;
  if (!list.length) return <UiState kind="empty" title="No evaluations yet.">{(mentor || "Your mentor") + " evaluates you after each Saturday. Your first one will show here."}</UiState>;
  const shown = latestOnly ? list.slice(0, 1) : list, cur = shown[Math.min(open, shown.length - 1)] || shown[0];
  return <div className="ui-stack" data-panel="evals">
    <p className="ui-lead"><b>{day(cur)}</b>{cur.mentor ? " · by " + cur.mentor : ""}</p>
    <UiList label={"Evaluation, " + day(cur)} rows={(cur.criteria || []).map(c => ({ id: c.key, title: c.label, badge: { tone: MEM_EVAL_TONE[c.level] || "info", text: c.level } }))}/>
    {cur.strength ? <UiNotice tone="ok" icon="ph ph-star" title={"The strength " + (cur.mentor || "your mentor") + " saw"}>{cur.strength}</UiNotice> : null}
    {cur.next ? <UiNotice tone="info" icon="ph ph-arrow-right" title="One next step">{cur.next}</UiNotice> : null}
    {!latestOnly && shown.length > 1 ? <UiSection title="Earlier Saturdays"><UiList label="Earlier Saturdays" rows={shown.map((e, i) => i === Math.min(open, shown.length - 1) ? null : ({
      id: e.date + i, icon: "ph ph-calendar-blank", title: day(e), meta: e.mentor ? "by " + e.mentor : "", onClick: () => setOpen(i) })).filter(Boolean)}/></UiSection> : null}
  </div>;
}
