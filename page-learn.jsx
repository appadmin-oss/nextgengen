/* ============================================================================
   THE NGG LEARN APP — /learn
   ===========================================================================

   The curriculum used to be a SHEET. A lesson opened in the same overlay the
   member portal uses for "Edit profile" and "Gate pass": no address, nothing
   to bookmark or send, the browser's Back closing it instead of going back,
   and the whole of a Saturday's teaching paginated inside a panel on top of a
   dashboard. The thing the programme exists to do was a modal.

   This is a place instead. It has its own address, its own shell and its own
   navigation — the same way the Anchor Journal and the Study tools are their
   own apps — and it is built for the one thing a member does here: work
   through a lesson and be asked about it.

   ── THE ADDRESSES ──────────────────────────────────────────────────────────

     /learn                      This week — what to do now
     /learn/courses              My courses — the shelf
     /learn/course/<slug>        One course, week by week
     /learn/lesson/<unitId>      A lesson, full screen
     /learn/review               The review — last session's questions
     /learn/notes                My notes, and the lessons I saved for later
     /learn/helper               The study helper
     /learn/lesson/<unitId>/build/<n>  The lesson's "Build it": step or mission n of its NGG project or workshop
                                 (src/modules/learn/lrn-build.jsx; no <n>: where the learner left off)
     /learn/workshops, /learn/workshop/<slug>/<n>, /learn/project/<slug>/<n>
                                 Old addresses: they move to My courses, or to the lesson holding that build

   Every one of them is real: refresh it, bookmark it, send it to a mentor.
   `app.jsx` leaves the /learn subtree alone (inLearnSubtree) so a deep path
   is not rewritten back to /learn on mount.

   ── WHAT IT DOES NOT DO ────────────────────────────────────────────────────

   It does not draw a second lesson. `LearnLesson` is the only renderer for a
   lesson in this app, and it reuses the pieces that already exist and are
   already tested — CurriculumText, CurriculumMaterials, CurCheckField,
   DashLessonFeedback, and the exam player LrnExam — rather than forking them
   (CLAUDE.md §11). What is new here is the PLACE, not the parts.

   Mobile first, not scaled down: one column, 44px targets, a bottom bar on a
   phone and a rail on a wide screen. Every width decision is a container
   query on the app's own root, never the window's.
   ========================================================================== */

/** A course name → the slug its address uses, and back. */
function lrnSlug(course) {
  return String(course || "club").toLowerCase().replace(/&/g, "and").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "") || "club";
}

/** Where we are, from the address. One reader, so nothing can disagree. */
function lrnRoute() {
  const seg = (window.location.pathname || "").replace(/^\/+|\/+$/g, "").split("/");
  if (seg[0] !== "learn") return { view: "week" };
  const a = seg[1] || "", b = seg.slice(2).join("/");
  if (a === "courses") return { view: "courses" };
  if (a === "timetable") return { view: "timetable" };
  /* School: one home with four tabs (docs/curriculum/SCHOOL-STRUCTURE.md). The older addresses are aliases —
     reminders, WhatsApp links and bookmarks point at them — never dead routes. */
  if (a === "school") {
    const [t, ...rest] = b.split("/");
    if (t === "curriculum") return { view: "syllabus", subject: decodeURIComponent(rest.join("/") || "") };
    if (t === "my-school") return { view: "myschool" };
    if (t === "plan") return { view: "plan" };
    return { view: "hour" };
  }
  if (a === "plan") return b ? { view: "drill", itemId: decodeURIComponent(b) } : { view: "plan" };
  if (a === "hour") return { view: "hour" };
  if (a === "curriculum") return { view: "syllabus", subject: decodeURIComponent(b || "") };
  if (a === "review") return { view: "review" };
  if (a === "notes") return { view: "notes" };
  if (a === "portfolio") return { view: "portfolio" };
  if (a === "more") return { view: "more" };
  if (a === "pet") return { view: "pet" };
  if (a === "helper") return { view: "helper" };
  if (a === "workshops") return { view: "workshops" };
  if (a === "workshop") { const [s, k] = b.split("/"); return { view: "workshop", slug: decodeURIComponent(s || ""), n: parseInt(k, 10) || 0 }; }
  if (a === "project") { const [s, k] = b.split("/"); return { view: "project", slug: decodeURIComponent(s || ""), n: parseInt(k, 10) || 0 }; }
  if (a === "course") return { view: "course", slug: decodeURIComponent(b || "") };
  if (a === "lesson") {
    const [u, part, k] = b.split("/");
    return { view: "lesson", unitId: decodeURIComponent(u || ""), build: part === "build", n: part === "build" ? parseInt(k, 10) || 0 : 0 };
  }
  return { view: "week" };
}

function lrnGo(path, replace) {
  try {
    if (replace) history.replaceState({ page: "learn" }, "", path);
    else history.pushState({ page: "learn" }, "", path);
  } catch (_) {}
  window.dispatchEvent(new Event("ngg:learnroute"));
}

/* ── Read aloud ──────────────────────────────────────────────────────────────
 * Shares mp9Speakable() with the member portal, so there is ONE idea of what
 * a lesson sounds like: headings become sentences, links read as their words,
 * code is announced rather than recited, and the text is queued in chunks so
 * Chrome does not stop after fifteen seconds. Voices load asynchronously —
 * reading getVoices() synchronously is why the first press used to be silent
 * or American. */
function LearnReadAloud({ text, label }) {
  const [on, setOn] = React.useState(false);
  const [rate, setRate] = React.useState(() => { try { return parseFloat(localStorage.getItem("ngg.learn.rate")) || 0.95; } catch (_) { return 0.95; } });
  const live = React.useRef(false);
  const stop = React.useCallback(() => {
    live.current = false;
    try { window.speechSynthesis && window.speechSynthesis.cancel(); } catch (_) {}
    setOn(false);
  }, []);
  React.useEffect(() => stop, [stop, text]);
  const can = typeof window !== "undefined" && !!window.speechSynthesis;
  if (!can) return null;
  const pickVoice = () => {
    const vs = (window.speechSynthesis.getVoices && window.speechSynthesis.getVoices()) || [];
    return vs.find(v => /en[-_]NG/i.test(v.lang)) || vs.find(v => /en[-_](GH|KE|ZA)/i.test(v.lang))
        || vs.find(v => /en[-_]GB/i.test(v.lang)) || vs.find(v => /^en/i.test(v.lang)) || null;
  };
  const start = () => {
    const ss = window.speechSynthesis;
    const chunks = typeof mp9Speakable === "function" ? mp9Speakable(text) : [String(text || "")];
    if (!chunks.length) return;
    const run = () => {
      const v = pickVoice();
      let i = 0;
      live.current = true;
      setOn(true);
      const say = () => {
        if (!live.current) return;
        if (i >= chunks.length) return stop();
        const u = new SpeechSynthesisUtterance(chunks[i++]);
        if (v) { u.voice = v; u.lang = v.lang; }
        u.rate = rate;
        u.onend = say;
        u.onerror = stop;
        ss.speak(u);
      };
      say();
    };
    ss.cancel();
    if ((ss.getVoices && ss.getVoices().length) || !("onvoiceschanged" in ss)) return run();
    const once = () => { ss.removeEventListener("voiceschanged", once); run(); };
    ss.addEventListener("voiceschanged", once);
    setTimeout(() => { if (!live.current) { ss.removeEventListener("voiceschanged", once); run(); } }, 1200);
  };
  const setSpeed = (r) => { setRate(r); try { localStorage.setItem("ngg.learn.rate", String(r)); } catch (_) {} if (live.current) { stop(); setTimeout(start, 60); } };
  return (
    <div className="lrn-aloud">
      <button type="button" className={"lrn-aloud-btn" + (on ? " is-on" : "")} onClick={() => (on ? stop() : start())}
              aria-pressed={on} aria-label={on ? "Stop reading aloud" : "Read " + (label || "this") + " aloud"}>
        <i className={on ? "ph-fill ph-stop-circle" : "ph ph-speaker-high"} aria-hidden="true"/>
        <span>{on ? "Stop" : "Read it to me"}</span>
      </button>
      {/* Speed matters more to a child reading along than to an adult. */}
      <div className="lrn-aloud-rate" role="group" aria-label="Reading speed">
        {[["Slower", 0.75], ["Normal", 0.95], ["Faster", 1.2]].map(([l, r]) => (
          <button key={l} type="button" className={"lrn-chip" + (Math.abs(rate - r) < 0.01 ? " is-on" : "")}
                  aria-pressed={Math.abs(rate - r) < 0.01} onClick={() => setSpeed(r)}>{l}</button>
        ))}
      </div>
    </div>
  );
}

/* ── One lesson card, used by This week and by a course ─────────────────── */
function LearnLessonCard({ u, showCourse }) {
  const st = curriculumStatusLabel(u.progress);
  const late = u.overdueDays > 0 && !(u.progress && (u.progress.status === "completed" || u.progress.pending));
  return (
    <li>
      <a className={"lrn-card" + (late ? " is-late" : "")} href={"/learn/lesson/" + encodeURIComponent(u.unitId)}
         onClick={e => { if (e.metaKey || e.ctrlKey || e.shiftKey) return; e.preventDefault(); lrnGo("/learn/lesson/" + encodeURIComponent(u.unitId)); }}>
        <span className="lrn-card-top">
          {showCourse && <span className="lrn-card-course">{u.course || "Whole Club"}</span>}
          <span className={"lrn-card-chip " + st.tone}>{st.label}{u.progress && u.progress.attempts > 0 && !u.progress.pending ? " · " + u.progress.bestPct + "%" : ""}</span>
        </span>
        <span className="lrn-card-title">{u.title}</span>
        {u.summary && <span className="lrn-card-sum">{u.summary}</span>}
        <span className="lrn-card-meta">
          {(u.path ? u.path.code : "Week " + u.week)}
          {u.durationMins ? " · about " + u.durationMins + " minutes" : ""}
          {u.checks ? " · " + u.checks + (u.checks === 1 ? " question" : " questions") : ""}
          {u.build ? " · with a build" : ""}
          {!late && lrnDue(u) ? " · " + lrnDue(u) : ""}
        </span>
        {late && <span className="lrn-card-late">{u.overdueDays} day{u.overdueDays === 1 ? "" : "s"} late</span>}
      </a>
    </li>
  );
}

/* ── Time and the timetable ──────────────────────────────────────────────────
   The member's own classes come with the boot (member.timetable): each slot
   carries `mine` when it is one of their courses. Days are 0 (Sunday) to 6. */
const LRN_DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
function lrnMins(t) { const m = /^(\d{1,2}):(\d{2})/.exec(String(t || "")); return m ? (+m[1]) * 60 + (+m[2]) : null; }
function lrnClock(t) { const n = lrnMins(t); if (n === null) return t || ""; const h = Math.floor(n / 60), mi = n % 60; return (h % 12 || 12) + (mi ? ":" + String(mi).padStart(2, "0") : "") + (h < 12 ? "am" : "pm"); }
/* The next time one of these slots meets, from now: the slot and its date. */
function lrnNextClass(slots, now) {
  const t = now || new Date(); let best = null;
  (slots || []).forEach(s => {
    const start = lrnMins(s.startTime), end = lrnMins(s.endTime) || start;
    if (start === null || s.weekday == null) return;
    let add = (Number(s.weekday) - t.getDay() + 7) % 7;
    const nowM = t.getHours() * 60 + t.getMinutes();
    if (add === 0 && nowM >= end) add = 7;                    // today's has finished: next week's
    const when = new Date(t.getFullYear(), t.getMonth(), t.getDate() + add, Math.floor(start / 60), start % 60);
    const live = add === 0 && nowM >= start && nowM < end;
    if (!best || when < best.when) best = { slot: s, when, live, inDays: add };
  });
  return best;
}
function lrnWhenSay(n) {
  if (!n) return "";
  if (n.live) return "On now, until " + lrnClock(n.slot.endTime);
  if (n.inDays === 0) return "Today, " + lrnClock(n.slot.startTime);
  if (n.inDays === 1) return "Tomorrow, " + lrnClock(n.slot.startTime);
  return LRN_DAYS[n.when.getDay()] + " " + n.when.getDate() + " " + n.when.toLocaleDateString("en-GB", { month: "short" }) + ", " + lrnClock(n.slot.startTime);
}

/* The next class, on its own card. Their courses first; when none of their
   courses is on the timetable it says so rather than offering somebody else's. */
function LearnNextClass({ tt, compact }) {
  if (!tt) return null;
  const mine = (tt.slots || []).filter(s => s.mine);
  const n = lrnNextClass(mine);
  const go = e => { if (e.metaKey || e.ctrlKey) return; e.preventDefault(); lrnGo("/learn/timetable"); };
  if (!n) return (
    <section className={"lrn-next is-none" + (compact ? " is-compact" : "")} aria-label="Your next class">
      <p className="lrn-next-k">Your next class</p>
      <p className="lrn-next-t">Not on the timetable yet</p>
      <p className="lrn-next-s">{(tt.courses || []).length ? "Your centre has not given " + tt.courses.slice(0, 2).join(" or ") + " a time yet." : "You are not on a course yet: ask your centre."}</p>
      <a className="lrn-next-link" href="/learn/timetable" onClick={go}>See the centre's week <i className="ph ph-arrow-right" aria-hidden="true"/></a>
    </section>
  );
  const s = n.slot;
  return (
    <section className={"lrn-next" + (n.live ? " is-live" : "") + (compact ? " is-compact" : "")} aria-label="Your next class">
      <p className="lrn-next-k">{n.live ? "Your class is on now" : "Your next class"}</p>
      <p className="lrn-next-t">{s.course}{s.level ? " · " + s.level : ""}</p>
      <p className="lrn-next-w"><i className="ph ph-calendar-blank" aria-hidden="true"/>{lrnWhenSay(n)}{!n.live && s.endTime ? " – " + lrnClock(s.endTime) : ""}</p>
      <ul className="lrn-next-meta">
        {(s.room || tt.centre) && <li><i className="ph ph-map-pin" aria-hidden="true"/>{[s.room, tt.centre].filter(Boolean).join(", ")}</li>}
        {s.instructor && <li><i className="ph ph-chalkboard-teacher" aria-hidden="true"/>{s.instructor}</li>}
      </ul>
      {!compact && <a className="lrn-next-link" href="/learn/timetable" onClick={go}>My whole week <i className="ph ph-arrow-right" aria-hidden="true"/></a>}
    </section>
  );
}


/* ── The richer pieces: a ring, a due date, the next lesson, the term ────── */

/** An in-app link: a real href, and a client-side move on a plain click. */
function lrnLink(path) {
  return { href: path, onClick: e => { if (e.metaKey || e.ctrlKey || e.shiftKey) return; e.preventDefault(); lrnGo(path); } };
}
const lrnDone = u => !!(u.progress && u.progress.status === "completed");
/** "Due Sat 31 Oct" from a YYYY-MM-DD, or "". */
function lrnDue(u) {
  if (!u.dueDate || lrnDone(u)) return "";
  const t = new Date(u.dueDate + "T12:00:00");
  if (isNaN(t)) return "";
  return "Due " + t.toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" });
}
/** Minutes as words: "45 min", "2 h 30 min". */
function lrnDur(m) { m = Math.round(m || 0); return m < 60 ? m + " min" : Math.floor(m / 60) + " h" + (m % 60 ? " " + (m % 60) + " min" : ""); }

/** A progress ring. The number inside is the figure; the ring only draws it. */
function LearnRing({ pct, size, label, sub }) {
  const r = 42, c = 2 * Math.PI * r, p = Math.max(0, Math.min(100, pct || 0));
  return (
    <span className={"lrn-ring" + (size === "sm" ? " is-sm" : size === "lg" ? " is-lg" : "")} role="img" aria-label={label || p + "% done"}>
      <svg viewBox="0 0 100 100" aria-hidden="true">
        <circle className="lrn-ring-bg" cx="50" cy="50" r={r}/>
        <circle className="lrn-ring-fg" cx="50" cy="50" r={r} strokeDasharray={c} strokeDashoffset={c * (1 - p / 100)}/>
      </svg>
      <span className="lrn-ring-n" aria-hidden="true"><b>{p}%</b>{sub && <small>{sub}</small>}</span>
    </span>
  );
}


/** One week's state: done, late, started, open, or nothing to do. */
function lrnWeekState(us) {
  if (!us || !us.length) return "none";
  if (us.every(lrnDone)) return "done";
  if (us.some(u => u.overdueDays > 0 && !lrnDone(u) && !(u.progress && u.progress.pending))) return "late";
  if (us.some(u => u.progress && !lrnDone(u)) || us.some(lrnDone)) return "going";
  return "open";
}
const LRN_WEEK_SAY = { done: "done", late: "late", going: "started", open: "to do", none: "no lessons" };



/* ── Timetable: their week ───────────────────────────────────────────────── */
function LearnTimetable({ tt, failed, onRetry }) {
  const [all, setAll] = React.useState(false);
  if (failed && !tt) return <ErrorState title="Couldn't load your timetable" code="load_failed" onRetry={onRetry}/>;
  if (!tt) return <div className="lrn-wait" role="status" aria-label="Loading your timetable"/>;
  const slots = tt.slots || [];
  const mine = slots.filter(s => s.mine);
  const shown = all ? slots : mine;
  const byDay = {};
  shown.forEach(s => { (byDay[s.weekday] = byDay[s.weekday] || []).push(s); });
  const order = [6, 0, 1, 2, 3, 4, 5].filter(d => byDay[d]);   // Saturday first: the Club's day
  const today = new Date().getDay();
  return (
    <div className="lrn-stack">
      <header className="lrn-head">
        <h1 className="lrn-h1">My timetable</h1>
        <p className="lrn-head-s">{tt.centre ? tt.centre + " centre" : "Your centre"}{(tt.courses || []).length ? " · " + tt.courses.join(", ") : ""}</p>
      </header>
      <LearnNextClass tt={tt} compact/>
      <div className="lrn-seg" role="group" aria-label="Show">
        <button type="button" aria-pressed={!all} className={!all ? "is-on" : ""} onClick={() => setAll(false)}>My classes · {mine.length}</button>
        <button type="button" aria-pressed={all} className={all ? "is-on" : ""} onClick={() => setAll(true)}>The whole centre · {slots.length}</button>
      </div>
      {!shown.length ? (
        <div className="lrn-empty">
          <i className="ph ph-clock" aria-hidden="true"/>
          <h2>{all ? "Nothing is on this centre's timetable yet." : "None of your courses has a time yet."}</h2>
          <p>{all ? "Your centre adds its classes as the term is planned." : "Your centre gives each course a day, a time and a room. Until then, check the whole centre's week or ask your instructor."}</p>
          {!all && slots.length > 0 && <button type="button" className="lrn-btn is-ghost" onClick={() => setAll(true)}>See the whole centre</button>}
        </div>
      ) : (
        <ol className="lrn-days">
          {order.map(d => (
            <li key={d} className={"lrn-day" + (d === today ? " is-today" : "")}>
              <h2 className="lrn-day-h">{LRN_DAYS[d]}{d === today ? <span className="lrn-day-tag">Today</span> : null}</h2>
              <ul className="lrn-slots">
                {byDay[d].map(s => (
                  <li key={s.slotId || s.course + s.startTime} className={"lrn-slot" + (s.mine ? " is-mine" : "")}>
                    <span className="lrn-slot-t">{lrnClock(s.startTime)}<small>{s.endTime ? lrnClock(s.endTime) : ""}</small></span>
                    <span className="lrn-slot-c"><b>{s.course}{s.level ? " · " + s.level : ""}</b>
                      <span>{[s.room, s.instructor].filter(Boolean).join(" · ") || "Room to be confirmed"}</span></span>
                    {s.mine && all && <span className="lrn-slot-mine">Yours</span>}
                  </li>
                ))}
              </ul>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}



function LearnGroup({ title, units, tone }) {
  return (
    <section className="lrn-group" aria-label={title}>
      <h2 className={"lrn-group-h" + (tone === "late" ? " is-late" : "")}>{title}</h2>
      <ul className="lrn-list">{units.map(u => <LearnLessonCard key={u.unitId} u={u} showCourse/>)}</ul>
    </section>
  );
}

/* Find a lesson across every course: its title, its summary, its course. The
   lessons are already here, so the search is instant and works offline. */
function LearnSearch({ units }) {
  const [q, setQ] = React.useState("");
  const words = q.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const hits = words.length ? units.filter(u => { const hay = (u.title + " " + (u.summary || "") + " " + (u.course || "")).toLowerCase(); return words.every(w => hay.includes(w)); }) : [];
  return (
    <section className="lrn-search" role="search" aria-label="Find a lesson">
      <label className="lrn-search-box">
        <i className="ph ph-magnifying-glass" aria-hidden="true"/>
        <span className="lrn-sr">Find a lesson</span>
        <input type="search" value={q} onChange={e => setQ(e.target.value)} placeholder="Find a lesson in any course"/>
      </label>
      <p className="lrn-note" role="status" aria-live="polite">{words.length ? (hits.length ? hits.length + (hits.length === 1 ? " lesson matches." : " lessons match.") : "No lesson matches “" + q.trim() + "”.") : ""}</p>
      {hits.length > 0 && <ul className="lrn-list">{hits.slice(0, 30).map(u => <LearnLessonCard key={u.unitId} u={u} showCourse/>)}</ul>}
    </section>
  );
}

/* ── My courses ──────────────────────────────────────────────────────────── */

/** One course's figures, shared by the shelf and the course's own page. */
function lrnCourseFacts(us, tt) {
  const sorted = us.slice().sort((a, b) => (a.year || 0) - (b.year || 0) || a.week - b.week || a.position - b.position);
  const done = sorted.filter(lrnDone).length;
  const late = sorted.filter(u => u.overdueDays > 0 && !lrnDone(u) && !(u.progress && u.progress.pending)).length;
  const next = sorted.find(u => u.progress && !lrnDone(u)) || sorted.find(u => !lrnDone(u)) || null;
  const mins = sorted.reduce((t, u) => t + (u.durationMins || 0), 0);
  const left = sorted.filter(u => !lrnDone(u)).reduce((t, u) => t + (u.durationMins || 0), 0);
  const name = (sorted[0] && sorted[0].course) || "Whole Club";
  const slot = tt ? lrnNextClass((tt.slots || []).filter(x => x.mine && String(x.course).toLowerCase() === name.toLowerCase())) : null;
  const scores = sorted.filter(u => u.progress && u.progress.attempts > 0 && !u.progress.pending).map(u => u.progress.bestPct);
  return { sorted, done, late, next, mins, left, slot, pct: sorted.length ? Math.round(done / sorted.length * 100) : 0,
           avg: scores.length ? Math.round(scores.reduce((a, b) => a + b, 0) / scores.length) : null };
}

function LearnCourses({ d, tt }) {
  if (!d) return <div className="lrn-wait" role="status" aria-label="Loading your courses"/>;
  const units = d.units || [];
  const by = {};
  units.forEach(u => { const c = u.course || "Whole Club"; (by[c] = by[c] || []).push(u); });
  const names = Object.keys(by).sort();
  if (!names.length) return (
    <div className="lrn-empty"><i className="ph ph-books" aria-hidden="true"/><h2>No courses yet.</h2>
      <p>When your centre puts you on a course, its lessons appear here.</p></div>
  );
  const all = units.filter(lrnDone).length;
  return (
    <div className="lrn-stack">
      <header className="lrn-head">
        <h1 className="lrn-h1">My courses</h1>
        <p className="lrn-head-s">{names.length} {names.length === 1 ? "course" : "courses"} · {all} of {units.length} lessons done</p>
      </header>
      <LearnSearch units={units}/>
      <ul className="lrn-shelf">
        {names.map(c => {
          const f = lrnCourseFacts(by[c], tt);
          return (
            <li key={c}>
              <a className="lrn-course" {...lrnLink("/learn/course/" + lrnSlug(c))}>
                <LearnRing pct={f.pct} size="sm" label={f.done + " of " + f.sorted.length + " lessons done"}/>
                <span className="lrn-course-body">
                  <span className="lrn-course-n">{c}</span>
                  <span className="lrn-course-m">{f.done} of {f.sorted.length} done · about {lrnDur(f.mins)} in all{f.avg !== null ? " · average " + f.avg + "%" : ""}</span>
                  {f.next && <span className="lrn-course-next"><i className="ph ph-arrow-circle-right" aria-hidden="true"/>Next: {f.next.title}</span>}
                  {f.slot && <span className="lrn-course-when"><i className="ph ph-clock" aria-hidden="true"/>{lrnWhenSay(f.slot)}{f.slot.slot.room ? " · " + f.slot.slot.room : ""}</span>}
                </span>
                {f.late > 0 && <span className="lrn-course-late">{f.late} late</span>}
                {!f.next && <span className="lrn-course-done"><i className="ph-fill ph-check-circle" aria-hidden="true"/>Done</span>}
              </a>
            </li>
          );
        })}
      </ul>
      <div className="lrn-aside">
        <h2 className="lrn-aside-h">Take it with you</h2>
        <p>Your whole curriculum, as one document, to read when you are offline.</p>
        <div className="lrn-aside-acts">
          <a className="lrn-btn is-ghost" href="/api/member/curriculum-doc.php" target="_blank" rel="noopener">Open as a PDF</a>
          <a className="lrn-btn is-ghost" href="/api/member/curriculum-doc.php?format=doc">Download for Word</a>
        </div>
      </div>
    </div>
  );
}

/* ── One course: where it stands, then its weeks as a path ───────────────── */
function LearnCourse({ d, slug, aw, onAim, tt }) {
  if (!d) return <div className="lrn-wait" role="status" aria-label="Loading the course"/>;
  const units = (d.units || []).filter(u => lrnSlug(u.course || "Whole Club") === slug);
  const name = units.length ? (units[0].course || "Whole Club") : "";
  if (!units.length) return (
    <div className="lrn-empty"><i className="ph ph-book-open-text" aria-hidden="true"/><h2>That course is not one of yours.</h2>
      <p>It may have been renamed, or you may have been moved.</p>
      <a className="lrn-btn" href="/learn/courses" onClick={e => { e.preventDefault(); lrnGo("/learn/courses"); }}>My courses</a></div>
  );
  const f = lrnCourseFacts(units, tt);
  const weeks = [];
  f.sorted.forEach(u => {
    const label = u.path ? u.path.label.replace(/ · Week \d+$/, "") : "";
    const k = (u.year || 0) + "|" + (u.path ? u.path.term : 0) + "|" + u.week;
    const w = weeks.find(x => x.k === k);
    w ? w.units.push(u) : weeks.push({ k, week: u.path ? u.path.week : u.week, term: label, units: [u] });
  });
  return (
    <div className="lrn-stack">
      <a className="lrn-back" {...lrnLink("/learn/courses")}><i className="ph ph-arrow-left" aria-hidden="true"/>My courses</a>
      <section className="lrn-chero" aria-label={name + " at a glance"}>
        <LearnRing pct={f.pct} size="lg" label={f.pct + "% of " + name + " done"}/>
        <div className="lrn-chero-body">
          <h2 className="lrn-course-title">{name}</h2>
          <ul className="lrn-chero-figs">
            <li><b>{f.done}/{f.sorted.length}</b><span>lessons done</span></li>
            <li><b>{lrnDur(f.left)}</b><span>left to do</span></li>
            <li><b>{f.avg !== null ? f.avg + "%" : "—"}</b><span>average score</span></li>
            {f.late > 0 && <li className="is-late"><b>{f.late}</b><span>late</span></li>}
          </ul>
          {f.slot && <p className="lrn-chero-when"><i className="ph ph-clock" aria-hidden="true"/>Class: {lrnWhenSay(f.slot)}{f.slot.slot.room ? " · " + f.slot.slot.room : ""}{f.slot.slot.instructor ? " · " + f.slot.slot.instructor : ""}</p>}
          {f.next && <a className="lrn-btn" {...lrnLink("/learn/lesson/" + encodeURIComponent(f.next.unitId))}>{f.next.progress ? "Carry on" : f.done ? "Next lesson" : "Start the course"}: {f.next.title}</a>}
        </div>
      </section>
      <ol className="lrn-path" aria-label={name + ", week by week"}>
        {weeks.map((w, i) => {
          const st = lrnWeekState(w.units), showTerm = w.term && (i === 0 || weeks[i - 1].term !== w.term);
          return (
            <li key={w.k} className={"lrn-path-w is-" + st}>
              {showTerm && <p className="lrn-path-term">{w.term}</p>}
              <h3 className="lrn-group-h"><span className="lrn-path-dot" aria-hidden="true">{st === "done" ? <i className="ph-bold ph-check"/> : w.week}</span>Week {w.week}<span className="lrn-path-st"> · {LRN_WEEK_SAY[st]}</span></h3>
              <ul className="lrn-list">{w.units.map(u => <LearnLessonCard key={u.unitId} u={u}/>)}</ul>
            </li>
          );
        })}
      </ol>
      {/* Mastery, Starter to God, the Trial and the course's certificates (lrn-exam.jsx). */}
      {name !== "Whole Club" && <LrnMastery course={name}/>}
      <LearnAwards aw={aw} course={name} onAim={onAim} onRetry={onAim}/>
    </div>
  );
}

/* ── Where the work leads: credentials from outside NGG ──────────────────── */

/**
 * One award. A child who has done twenty-four weeks of a course should be
 * able to see that there is a recognised certificate at the end of it, and
 * say they are going for it — which is all they may do here. A RESULT is
 * recorded by their centre (domain/providers.php), never asserted on this
 * screen, so there is no control here that claims one.
 */
function LearnAward({ a, onAim, busy }) {
  const held = a.state === "earned" || a.state === "lapsed";
  return (
    <li>
      <div className={"lrn-award" + (held ? " is-held" : "")}>
        <div className="lrn-award-top">
          <span className="lrn-award-by">{a.provider}</span>
          {a.free && !held && <span className="lrn-card-chip">Free</span>}
          {a.state && <span className={"lrn-card-chip" + (a.state === "earned" ? " ok" : a.state === "lapsed" ? " warn" : "")}>{a.stateLabel}</span>}
        </div>
        <span className="lrn-award-title">{a.title}{a.level ? " · " + a.level : ""}</span>
        <span className="lrn-award-meta">
          {a.kindLabel}
          {a.grade ? " · " + a.grade : ""}
          {a.awardedOn ? " · " + a.awardedOn : ""}
          {!held && a.costNote ? " · " + a.costNote : ""}
        </span>
        {a.examNote && !held && <span className="lrn-award-meta">{a.examNote}</span>}
        <div className="lrn-award-acts">
          {a.url && <a className="lrn-award-link" href={a.url} target="_blank" rel="noopener noreferrer">About it ↗</a>}
          {a.evidenceUrl && <a className="lrn-award-link" href={a.evidenceUrl} target="_blank" rel="noopener noreferrer">Your certificate ↗</a>}
          {!held && onAim && (
            <button type="button" className={"lrn-award-aim" + (a.state === "aiming" ? " is-on" : "")}
                    aria-pressed={a.state === "aiming"} disabled={busy}
                    onClick={() => onAim(a)}>
              {a.state === "aiming" ? "You're going for this" : "I'm going for this"}
            </button>
          )}
        </div>
      </div>
    </li>
  );
}

/** The routes out of ONE course, plus anything they already hold from it. */
function LearnAwards({ aw, course, onAim, onRetry }) {
  const [busy, setBusy] = React.useState("");
  /* `aw` is null only when the load FAILED — an empty registry still comes
     back as a real answer with empty lists. Saying nothing in both cases is
     the silent empty that hides an outage (CLAUDE.md §9), so a failure says
     so and offers the retry. It stays quiet and small: this is the bottom of
     a course page, not the lesson, and nothing here blocks the work. */
  if (!aw) return onRetry ? (
    <section className="lrn-group" aria-label="Where this leads">
      <h3 className="lrn-group-h">Where this leads</h3>
      <p className="lrn-note" role="status">
        Couldn't load where this course leads.{" "}
        <button type="button" className="lrn-note-retry" onClick={onRetry}>Try again</button>
      </p>
    </section>
  ) : null;
  const mine = (aw.held || []).filter(a => !course || (a.fromCourses || []).indexOf(course) >= 0);
  const open = (aw.routes || []).filter(a => !course || (a.fromCourses || []).indexOf(course) >= 0);
  if (!mine.length && !open.length) return null;
  const aim = async (a) => {
    setBusy(a.awardId);
    try { await NGGApi.member.providerAim(a.awardId, a.state === "aiming"); if (onAim) await onAim(); }
    catch (e) { toast.error(humanizeError(e.code, e.code)); }
    finally { setBusy(""); }
  };
  return (
    <section className="lrn-group" aria-label="Where this leads">
      <h3 className="lrn-group-h">Where this leads</h3>
      <p className="lrn-note">
        These are awarded by bodies outside NGG. Your centre records a result — here you can say what you are working towards.
      </p>
      <ul className="lrn-list">
        {mine.map(a => <LearnAward key={a.awardId} a={a} busy={busy === a.awardId}/>)}
        {open.map(a => <LearnAward key={a.awardId} a={a} onAim={aim} busy={busy === a.awardId}/>)}
      </ul>
    </section>
  );
}

/* ── A lesson, full screen ───────────────────────────────────────────────── */
/* Go deeper: a short read fetched from Wikipedia on the lesson's topic, and
   vetted free sources for the course (domain/learn.php). Its own request, its
   own silence: a source that does not answer never costs anybody the lesson. */
function LearnDeeper({ unitId }) {
  const [d, setD] = React.useState(null);
  const [failed, setFailed] = React.useState(false);
  React.useEffect(() => {
    let live = true; setD(null); setFailed(false);
    NGGApi.member.learnSources(unitId).then(r => { if (live) setD(r); }).catch(() => { if (live) setFailed(true); });
    return () => { live = false; };
  }, [unitId]);
  if (failed || (d && !d.read && !(d.sources || []).length)) return null;
  return (
    <section className="lrn-sec lrn-deeper" aria-labelledby="lrn-deeper-h">
      <h2 className="lrn-sec-h" id="lrn-deeper-h">Go deeper</h2>
      {!d ? <div className="lrn-wait is-sm" role="status" aria-label="Finding good sources"/> : (
        <>
          {d.read && (
            <figure className="lrn-read">
              <figcaption><b>{d.read.title}</b></figcaption>
              <blockquote cite={d.read.url}><p>{d.read.extract}</p></blockquote>
              <p className="lrn-read-src">
                From <a href={d.read.url} target="_blank" rel="noopener">{d.read.source}</a>, shared under{" "}
                <a href={d.read.licenceUrl} target="_blank" rel="noopener license">{d.read.licence}</a>. Anybody can edit it, so check what matters.
              </p>
            </figure>
          )}
          {(d.sources || []).length > 0 && (
            <>
              <p className="lrn-note">Free places to learn more, chosen for this course. They open in a new tab.</p>
              <ul className="lrn-sources">
                {d.sources.map(x => (
                  <li key={x.url}>
                    <a href={x.url} target="_blank" rel="noopener">
                      <span className="lrn-src-t">{x.title}</span>
                      <span className="lrn-src-by">{x.by}</span>
                      <span className="lrn-src-why">{x.why}</span>
                    </a>
                  </li>
                ))}
              </ul>
            </>
          )}
        </>
      )}
    </section>
  );
}

/* Their own note on the lesson, saved to their account — on any device, and
   never shown to staff. Saved when they leave the box and with the button. */
function LearnNote({ unitId, mine, onSaved }) {
  const [v, setV] = React.useState((mine && mine.note) || "");
  const [saved, setSaved] = React.useState((mine && mine.note) || "");
  const [busy, setBusy] = React.useState(false);
  const [msg, setMsg] = React.useState("");
  React.useEffect(() => { const n = (mine && mine.note) || ""; setV(n); setSaved(n); setMsg(""); }, [unitId]);
  const dirty = v.trim() !== saved.trim();
  const save = async () => {
    if (!dirty || busy) return;
    setBusy(true); setMsg("");
    try { const r = await NGGApi.member.learnNote(unitId, v); setSaved(r.note); setMsg(r.note ? "Saved." : "Note cleared."); onSaved && onSaved(); }
    catch (e) { setMsg(humanizeError(e.code, "Couldn’t save your note. It is still here — try again.")); }
    finally { setBusy(false); }
  };
  return (
    <section className="lrn-sec lrn-mynote" aria-labelledby="lrn-note-h">
      <h2 className="lrn-sec-h" id="lrn-note-h">My notes</h2>
      <p className="lrn-note">Only you can see these. They are kept with your account, on every device.</p>
      <label className="lrn-sr" htmlFor={"lrn-note-" + unitId}>My notes on this lesson</label>
      <textarea id={"lrn-note-" + unitId} className="lrn-textarea" rows={5} maxLength={4000} value={v}
                placeholder="What clicked, what to ask about, what to try at home…" onChange={e => setV(e.target.value)} onBlur={save}/>
      <div className="lrn-row">
        <button type="button" className="lrn-btn is-ghost" disabled={!dirty || busy} onClick={save}>{busy ? "Saving…" : "Save note"}</button>
        <span className="lrn-note" role="status" aria-live="polite">{msg}</span>
      </div>
    </section>
  );
}

/* ── The lesson in steps (owner, 14 Nov 2026: "the learn lessons for the younger is kinda not easy for
   them to comprehend") ─────────────────────────────────────────────────────────────────────────────────
   Measured: the Foundation lessons read at about grade 5 by formula, with ten-word sentences, so the words
   were never the problem. A lesson was about 450 words in ONE scroll, with its key words AFTER the
   explanation that uses them and research papers beside the teaching. Two of the best-replicated findings
   in multimedia learning answer exactly that: SEGMENTING (learner-paced chunks beat one continuous text,
   most for novices) and PRE-TRAINING (meeting the names of the key ideas before the explanation that uses
   them) (Mayer & Pilegard; Mayer 2009). Children's UX says the same: chunk content, short steps, progress
   you can see (UXmatters, "UX design for kids", 2020).
   So the lesson is shown one step at a time, the key words first, a long explanation cut into pieces of
   about LRN_STEP_WORDS words (a picture stays with the text it shows), the further reading last and marked
   optional. Every other section keeps the author's order. A lesson with no sections, or a short one, is
   shown whole, as before; and anybody may switch to the whole lesson on one page (remembered), because the
   same scaffolding that helps a beginner gets in an experienced reader's way (expertise reversal). */
const LRN_STEP_WORDS = 110;
function lrnLessonSteps(body) {
  const src = String(body || "").replace(/\r\n?/g, "\n").trim();
  const words = t => (String(t).replace(/```[\s\S]*?```/g, " ").match(/[A-Za-z0-9’']+/g) || []).length;
  if (!src || words(src) < 160) return null;
  const parts = src.split(/^##[ \t]+(.+)$/m);   // [intro, h1, body1, h2, body2, …]
  if (parts.length < 5) return null;           // fewer than two sections: not a lesson in parts
  const secs = [];
  if (parts[0].trim()) secs.push({ h: "Before we start", md: parts[0].trim() });
  for (let i = 1; i < parts.length; i += 2) secs.push({ h: parts[i].trim(), md: (parts[i + 1] || "").trim() });
  const isKey = x => /^key (words|terms)|^words you/i.test(x.h), isMore = x => /^(read and watch|going further|further reading)/i.test(x.h);
  /* (owner, 28 Nov 2026: "Kids cannot take the lessons on the learn. It seems tough for them to understand.")
     Seen on a phone: 474 of the 690 lessons OPEN with "What to do" — the tasks, before a word of the teaching —
     so step 1 asked a child to "name the input, process, output and storage" of something nobody had told them
     about yet. The tasks now come after the explanation, as "Now you try". "Assessed this week" (276 lessons)
     lists the very questions shown after the lesson, so it is not a step of the teaching. */
  const isDo = x => /^what to do$/i.test(x.h), isAssessed = x => /^assessed this week/i.test(x.h);
  const isExplain = x => /^understand|^how it works|^the idea/i.test(x.h);
  // Key words before the first explanation; the explanation before the tasks; further reading last.
  const keys = secs.filter(isKey), more = secs.filter(isMore), dos = secs.filter(isDo);
  const rest = secs.filter(x => !isKey(x) && !isMore(x) && !isDo(x) && !isAssessed(x));
  const firstExplain = rest.findIndex(isExplain);
  let ordered;
  if (firstExplain >= 0) {
    let lastExplain = firstExplain; while (lastExplain + 1 < rest.length && isExplain(rest[lastExplain + 1])) lastExplain++;
    ordered = rest.slice(0, firstExplain).concat(keys, rest.slice(firstExplain, lastExplain + 1), dos, rest.slice(lastExplain + 1));
  } else ordered = keys.concat(rest, dos);
  const out = [];
  ordered.concat(more).forEach(x => {
    if (!x.md) return;
    const h = isKey(x) ? "Words you’ll meet" : isMore(x) ? "Going further (optional)" : isDo(x) ? "Now you try" : x.h;
    // Cut a long section at paragraph breaks, never inside a code block; a picture or list joins the text before it.
    const blocks = /```/.test(x.md) ? [x.md] : x.md.split(/\n{2,}/);
    const chunks = []; let cur = [], n = 0;
    blocks.forEach(b => {
      const lead = /^!\[|^\s*[-*]\s|^\s*\d+[.)]\s/.test(b);
      // A picture or a list stays with a SHORT lead-in ("Bias gets in several ways:"), never with a full step.
      if (cur.length && n + words(b) > LRN_STEP_WORDS && !(lead && n < LRN_STEP_WORDS * 0.5)) { chunks.push(cur.join("\n\n")); cur = []; n = 0; }
      cur.push(b); n += words(b);
    });
    if (cur.length) chunks.push(cur.join("\n\n"));
    chunks.forEach((md, k) => out.push({ h: chunks.length > 1 ? h + " (" + (k + 1) + " of " + chunks.length + ")" : h, md, optional: isMore(x) }));
  });
  return out.length >= 2 ? out : null;
}
function lrnWholePref() { try { return localStorage.getItem("lrn.wholeLesson") === "1"; } catch (_) { return false; } }
/* "I don't get this part": the step, explained again in simpler words by Guide (curriculum.ask), which already
   has the whole lesson in front of it, here on the step — a child stuck on step 3 should not have to find
   another screen, pick the lesson from a list and work out what to type. */
function lrnSimplerAsk(h) {
  return "I don’t understand the part of this lesson called “" + String(h).replace(/\s*\(\d+ of \d+\)$/, "") + "”. Explain it again in very simple words, the way you would to a 10-year-old, with one everyday example from home or school in Nigeria. Keep it short.";
}
function LearnSimpler({ unitId, h }) {
  const [st, setSt] = React.useState({ busy: false, text: "", err: "" });
  React.useEffect(() => { setSt({ busy: false, text: "", err: "" }); }, [unitId, h]);
  const ask = async () => {
    setSt({ busy: true, text: "", err: "" });
    try { const r = await NGGApi.member.curriculumAsk(unitId, lrnSimplerAsk(h), []); setSt({ busy: false, text: r.answer || "", err: "" }); }
    catch (e) {
      const c = e && e.code;
      setSt({ busy: false, text: "", err: c === "daily_limit" ? "You’ve used today’s questions to Guide. Ask your instructor, or try again tomorrow."
        : c === "ai_disabled" ? "Guide isn’t switched on yet. Ask your instructor or mentor to explain this part."
        : c === "exam_in_progress" ? "Guide is closed while your exam is running."
        : "Guide couldn’t answer just now. Try again in a minute." });
    }
  };
  return (
    <div className="lrn-simpler">
      {!st.text && <button type="button" className="lrn-btn is-ghost lrn-simpler-btn" onClick={ask} disabled={st.busy}>
        <i className="ph ph-lifebuoy" aria-hidden="true"/>{st.busy ? "Making it simpler…" : "I don’t get this part"}</button>}
      <div aria-live="polite">
        {st.text && <div className="lrn-simpler-box"><p className="lrn-simpler-h"><i className="ph ph-sparkle" aria-hidden="true"/> In simpler words</p>
          {st.text.split(/\n{2,}/).map((t, k) => <p key={k}>{t}</p>)}
          <p className="lrn-note">Still stuck? Ask your instructor — that’s what they’re there for.</p></div>}
        {st.err && <p className="lrn-note" role="alert">{st.err} <button type="button" className="lrn-link" onClick={ask}>Try again</button></p>}
      </div>
    </div>);
}

function LearnSteps({ steps, body, unitId, onReady }) {
  const [i, setI] = React.useState(0);
  const [whole, setWhole] = React.useState(lrnWholePref);
  const hRef = React.useRef(null), moved = React.useRef(false);
  React.useEffect(() => { setI(0); moved.current = false; }, [unitId]);
  // The questions, materials and notes wait until the lesson has been read: tell the page when it has.
  React.useEffect(() => { if (onReady && (whole || i === steps.length - 1)) onReady(); }, [whole, i, steps.length]);
  React.useEffect(() => { if (moved.current && hRef.current) { hRef.current.focus({ preventScroll: true }); hRef.current.scrollIntoView({ block: "start", behavior: "smooth" }); } }, [i]);
  const setWholePref = on => { setWhole(on); try { localStorage.setItem("lrn.wholeLesson", on ? "1" : "0"); } catch (_) {} };
  const go = k => { moved.current = true; setI(Math.max(0, Math.min(steps.length - 1, k))); };
  const toggle = <button type="button" className="lrn-step-whole" aria-pressed={whole} onClick={() => setWholePref(!whole)}>
    <i className={whole ? "ph ph-list-numbers" : "ph ph-article"} aria-hidden="true"/>{whole ? "Show it step by step" : "Whole lesson on one page"}</button>;
  if (whole) return <>
    <div className="lrn-sec-bar"><h2 className="lrn-sec-h">The lesson</h2><span className="lrn-step-tools"><LearnReadAloud text={body} label="the lesson"/>{toggle}</span></div>
    <CurriculumText text={body}/>
  </>;
  const st = steps[i], last = i === steps.length - 1;
  return <>
    <div className="lrn-sec-bar"><h2 className="lrn-sec-h">The lesson</h2><span className="lrn-step-tools"><LearnReadAloud text={st.md} label="this step"/>{toggle}</span></div>
    <div className="lrn-step-progress" role="progressbar" aria-label="How far through the lesson" aria-valuemin="1" aria-valuemax={steps.length} aria-valuenow={i + 1} aria-valuetext={"Step " + (i + 1) + " of " + steps.length}>
      <span style={{ width: Math.round((i + 1) / steps.length * 100) + "%" }}/></div>
    <p className="lrn-note lrn-step-count" aria-hidden="true">Step {i + 1} of {steps.length}</p>
    <h3 className="lrn-step-h" ref={hRef} tabIndex={-1}>{st.h}</h3>
    <CurriculumText text={st.md}/>
    {!st.optional && <LearnSimpler unitId={unitId} h={st.h}/>}
    <div className="lrn-step-nav">
      <button type="button" className="lrn-btn is-ghost" onClick={() => go(i - 1)} disabled={i === 0}><i className="ph ph-arrow-left" aria-hidden="true"/> Back</button>
      {last ? <p className="lrn-step-done" role="status"><i className="ph-fill ph-check-circle" aria-hidden="true"/> Well done — you’ve read the whole lesson. The slides and questions are below.</p>
        : <button type="button" className="lrn-btn" onClick={() => go(i + 1)}>{steps[i + 1].optional ? "Going further (optional)" : "Next"} <i className="ph ph-arrow-right" aria-hidden="true"/></button>}
    </div>
  </>;
}

function LearnLesson({ unitId, onDone, units }) {
  const [saved, setSaved] = React.useState(false);
  const [marking, setMarking] = React.useState(false);
  const [d, setD] = React.useState(null);
  const [err, setErr] = React.useState("");
  const [answers, setAnswers] = React.useState({});
  const [busy, setBusy] = React.useState(false);
  const [result, setResult] = React.useState(null);
  const [started, setStarted] = React.useState(false);
  const [readIt, setReadIt] = React.useState(false);
  React.useEffect(() => { setReadIt(false); }, [unitId]);
  const load = React.useCallback(() => {
    setErr(""); setD(null);
    return NGGApi.member.curriculumUnit(unitId).then(r => { setD(r); setAnswers({}); setResult(null); setStarted(false); setSaved(!!(r.mine && r.mine.saved)); })
      .catch(e => setErr(e.code || e.message || "failed"));
  }, [unitId]);
  React.useEffect(() => { load(); window.scrollTo(0, 0); }, [load]);

  if (err) return <ErrorState title="Couldn't open this lesson" code={err} onRetry={load}/>;
  if (!d) return <div className="lrn-wait" role="status" aria-label="Loading the lesson"/>;
  // A v2 lesson is played step by step by the Learn engine (src/modules/learn/lrn-player.jsx).
  if (d.engine) return <LearnPlayer unitId={unitId} units={units} onDone={onDone}/>;
  const u = d.unit;
  const p = (result && result.progress) || d.progress;
  const review = result && result.review;
  const reviewById = {}; (review || []).forEach(c => { reviewById[c.checkId] = c; });
  const marks = (p && p.marks) || {};
  const answered = u.checks.every(c => answers[c.checkId] !== undefined && answers[c.checkId] !== "");
  const st = curriculumStatusLabel(p);
  /* The opening review comes FIRST and today's teaching waits behind it — a
     review sat after the lesson it is meant to precede is just a quiz. The
     skip is always there: being away last week is not a reason to be shut out
     of this week. */
  const opened = started || !d.review;
  /* One thing at a time. In steps, the materials, the questions, notes, "go deeper" and feedback used to sit
     under step 1 — a page six screens long with the test's rules in it before a child had read a line. They
     wait now until the last step (or the whole-lesson view), and are there at once for a lesson already sat. */
  const steps = lrnLessonSteps(u.body);
  const after = !steps || readIt || !!(p && (p.status === "completed" || p.attempts > 0));
  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      const r = await NGGApi.member.curriculumSubmit(unitId, answers);
      setResult(r);
      if (r.progress.status === "completed") toast.success("Lesson complete — " + r.progress.bestPct + "%.", u.title);
      else if (r.progress.pending) {
        /* The questions that mark themselves are marked NOW: say how they went, so practice comes with feedback. */
        const auto = (r.review || []).filter(c => !c.pending);
        const right = auto.filter(c => c.right).length;
        toast.info((auto.length ? right + " of " + auto.length + " right so far. " : "") + "Your instructor will mark the written answers.", u.title);
      }
      else toast.info("Not yet — " + Math.round(r.progress.score) + " of " + r.progress.maxScore + ". Have another go.", u.title);
      if (onDone) onDone();
    } catch (e2) { toast.error(humanizeError(e2.code, e2.code)); }
    finally { setBusy(false); }
  };
  const back = u.course ? "/learn/course/" + lrnSlug(u.course) : "/learn";
  /* Where this lesson sits in its course, and the ones either side — so
     finishing one leads to the next instead of back to a list. */
  const course = (units || []).filter(x => (x.course || "") === (u.course || "")).sort((a, b) => a.week - b.week || a.position - b.position);
  const at = course.findIndex(x => x.unitId === unitId);
  const prev = at > 0 ? course[at - 1] : null, next = at >= 0 && at < course.length - 1 ? course[at + 1] : null;
  const toggleSave = async () => {
    const on = !saved; setSaved(on);
    try { await NGGApi.member.learnSave(unitId, on); toast.info(on ? "Saved for later. It is in Notes." : "Taken off your saved lessons.", u.title); if (onDone) onDone(); }
    catch (e) { setSaved(!on); toast.error(humanizeError(e.code, "Couldn’t save it.")); }
  };
  /* A lesson with no questions has nothing to submit, so it could never be
     finished from here. Submitting no answers completes it (the server's
     own rule: nothing to mark is full marks). */
  const markRead = async () => {
    setMarking(true);
    try { const r = await NGGApi.member.curriculumSubmit(unitId, {}); setResult(r); toast.success("Done. On to the next one.", u.title); if (onDone) onDone(); }
    catch (e) { toast.error(humanizeError(e.code, e.code)); }
    finally { setMarking(false); }
  };
  const go = x => e => { if (e.metaKey || e.ctrlKey) return; e.preventDefault(); lrnGo("/learn/lesson/" + encodeURIComponent(x.unitId)); };
  return (
    <article className="lrn-lesson">
      <a className="lrn-back" href={back} onClick={e => { e.preventDefault(); lrnGo(back); }}>
        <i className="ph ph-arrow-left" aria-hidden="true"/> {u.course || "All lessons"}
      </a>
      <header className="lrn-lesson-head">
        <p className="lrn-lesson-eyebrow">{(u.path ? u.path.label : "Week " + u.week)} · {(u.course || "Whole Club")}</p>
        <h1 className="lrn-lesson-title">{u.title}</h1>
        {u.summary && <p className="lrn-lesson-sum">{u.summary}</p>}
        <div className="lrn-row">
          <span className={"lrn-card-chip " + st.tone}>{st.label}</span>
          {at >= 0 && <span className="lrn-note">Lesson {at + 1} of {course.length}{u.durationMins ? " · about " + u.durationMins + " minutes" : ""}</span>}
          <button type="button" className={"lrn-save" + (saved ? " is-on" : "")} aria-pressed={saved} onClick={toggleSave}>
            <i className={saved ? "ph-fill ph-bookmark-simple" : "ph ph-bookmark-simple"} aria-hidden="true"/>{saved ? "Saved" : "Save for later"}
          </button>
        </div>
        {p && p.stale && <p className="lrn-note">This lesson's questions have changed since you sat them — your earlier score was on the older ones.</p>}
      </header>

      {/* The session exam (lrn-exam.jsx) — standard, timed, on by default. It comes FIRST and today's
          teaching waits behind it; a learner who was away may skip, and it stays due. */}
      {!opened && <LrnExam start={{ unitId }} onDone={() => setStarted(true)} onSkip={() => setStarted(true)}/>}

      {opened && u.objectives.length > 0 && (
        <section className="lrn-sec">
          <h2 className="lrn-sec-h">What you'll learn</h2>
          <ul className="lrn-objectives">{u.objectives.map((o, i) => <li key={i}>{o}</li>)}</ul>
        </section>
      )}

      {opened && (u.body || u.materials.length > 0) && (
        <section className="lrn-sec">
          {steps ? <LearnSteps steps={steps} body={u.body} unitId={unitId} onReady={() => setReadIt(true)}/> : <>
            <div className="lrn-sec-bar">
              <h2 className="lrn-sec-h">The lesson</h2>
              <LearnReadAloud text={u.body} label="the lesson"/>
            </div>
            <CurriculumText text={u.body}/>
          </>}
          {after ? <CurriculumMaterials materials={u.materials} fileUrl={curMemberFile}/>
            : <p className="lrn-note lrn-after-note"><i className="ph ph-info" aria-hidden="true"/> The slides, pictures and questions come after the last step.</p>}
        </section>
      )}

      {opened && after && u.checks.length > 0 && (
        /* These are the questions asked at the START of the next session, a
           week from now. They stay reachable here on purpose: a member who
           wants to try them now should be able to, and the last lesson of a
           course has no next session to be asked in. */
        <form className="lrn-sec lrn-checks" onSubmit={submit} aria-label="Check what you learned">
          <h2 className="lrn-sec-h">Check what you learned</h2>
          <ul className="lrn-note lrn-check-rules">
            <li>Answer {u.checks.length === 1 ? "this question" : "these " + u.checks.length + " questions"} to finish the lesson. You pass with {u.passMark}%.</li>
            <li>Got one wrong? You can try again. The answers show after you pass, or after {(p && p.revealAfter) || 3} tries.</li>
            <li>You’ll see {u.checks.length === 1 ? "it" : "them"} again at your next session, to help you remember.</li>
            {p && p.attempts > 0 && <li>Tries so far: {p.attempts}.</li>}
          </ul>
          {u.checks.map((c, i) => (
            <CurCheckField key={c.checkId} c={c} n={i + 1} value={answers[c.checkId]}
                           onChange={v => setAnswers(a => ({ ...a, [c.checkId]: v }))}
                           verdict={reviewById[c.checkId]} mark={marks[c.checkId]}/>
          ))}
          {p && p.attempts > 0 && (
            <p className="lrn-result" aria-live="polite">
              {p.pending ? (() => {
                  const auto = (review || []).filter(c => !c.pending), right = auto.filter(c => c.right).length;
                  return (auto.length ? "Marked now: " + right + " of " + auto.length + " right. " : "")
                    + "Your written answers are with your instructor; the lesson is finished once they have marked them.";
                })()
                : "Score: " + Math.round(p.score) + " of " + p.maxScore + " (" + Math.round(p.maxScore ? p.score / p.maxScore * 100 : 0) + "%) · best " + p.bestPct + "%."}
            </p>
          )}
          <button type="submit" className="lrn-btn" disabled={busy || !answered}>{busy ? "Marking…" : p && p.attempts > 0 ? "Submit again" : "Submit answers"}</button>
          {!answered && <p className="lrn-note">Answer every question to submit.</p>}
        </form>
      )}

      {opened && after && u.checks.length === 0 && (
        <section className="lrn-sec lrn-markread">
          {p && p.status === "completed"
            ? <p className="lrn-result"><i className="ph-fill ph-check-circle" aria-hidden="true"/> You have finished this lesson.</p>
            : <><p className="lrn-note">This lesson has no questions. When you have worked through it, mark it done.</p>
                <button type="button" className="lrn-btn" disabled={marking} onClick={markRead}>{marking ? "Saving…" : "Mark as done"}</button></>}
        </section>
      )}

      {opened && after && <LearnNote unitId={unitId} mine={d.mine} onSaved={onDone}/>}
      {opened && after && <LearnDeeper unitId={unitId}/>}

      {/* Last, after the work, because that is when somebody knows how it
          went. Never a gate on any of it. */}
      {opened && after && <DashLessonFeedback unitId={unitId} mine={d.feedback} onSaved={() => {}}/>}

      {(prev || next) && (
        <nav className="lrn-pager" aria-label="Lessons in this course">
          {prev ? <a href={"/learn/lesson/" + encodeURIComponent(prev.unitId)} onClick={go(prev)} className="lrn-pager-a">
            <i className="ph ph-arrow-left" aria-hidden="true"/><span><small>Previous</small>{prev.title}</span></a> : <span/>}
          {next ? <a href={"/learn/lesson/" + encodeURIComponent(next.unitId)} onClick={go(next)} className="lrn-pager-a is-next">
            <span><small>Next</small>{next.title}</span><i className="ph ph-arrow-right" aria-hidden="true"/></a> : <span/>}
        </nav>
      )}
    </article>
  );
}

/* ── Studying for school ─────────────────────────────────────────────────────
 *
 * The growth plan built from a member's school results already said what to
 * work on — "Mathematics, 62 → 70, retrieval practice, three sessions a week"
 * — and there was nowhere to do one of those sessions. This is that place.
 *
 * A drill is one session: five questions on that subject, at the level they
 * are working at, marked with the REASON. Then the week's check-in goes up by
 * one and everything they got wrong becomes a flashcard — the plan's own
 * counter and the spaced repetition they already have, not a second of either.
 *
 * The screen takes ONE call (`member.study.plan`), already shaped for it, and
 * a drill has a real address like everything else here: /learn/plan/<itemId>.
 * Holding a drill in component state would have made it the very thing this
 * app was built to stop being — a modal with no way back to it.
 */
function LearnPlan({ d, onRetry }) {
  const [err, setErr] = React.useState("");
  const retry = React.useCallback(() => { setErr(""); return onRetry().catch(e => setErr(e.code || e.message || "failed")); }, [onRetry]);
  if (err) return <ErrorState title="Couldn't load your school plan" code={err} onRetry={retry}/>;
  if (!d) return <div className="lrn-wait" role="status" aria-label="Loading your plan"/>;
  if (d.state !== "ready") return (
    <div className="lrn-empty">
      <i className="ph ph-exam" aria-hidden="true"/>
      <h2>{d.state === "plan_empty" ? "Your plan has no subjects yet." : "No school plan yet."}</h2>
      <p>
        This is where you practise the subjects your own results say to work on. Upload a term's
        result in your portal and agree the plan with your mentor — the subjects appear here, with
        somewhere to actually do the work.
      </p>
      <a className="lrn-btn" href="/dashboard/results">Open School results</a>
    </div>
  );
  return (
    <div className="lrn-stack">
      <section className="lrn-aside">
        <h2 className="lrn-aside-h">From your own results</h2>
        <p>{d.summary || "The subjects you agreed to work on this term."} Each go is {d.questions} questions,
          marked straight away, and it counts towards your week.</p>
        <p className="lrn-note">
          {d.todayLeft > 0
            ? d.todayLeft + " more " + (d.todayLeft === 1 ? "go" : "goes") + " today"
            : "That is enough for today — come back tomorrow."}
        </p>
      </section>
      <ul className="lrn-list">
        {d.items.map(it => (
          <li key={it.itemId}>
            <a className="lrn-plan" href={"/learn/plan/" + encodeURIComponent(it.itemId)}
               onClick={e => { if (e.metaKey || e.ctrlKey) return; e.preventDefault(); lrnGo("/learn/plan/" + encodeURIComponent(it.itemId)); }}>
              <span className="lrn-plan-top">
                <span className="lrn-plan-sub">{it.subject}</span>
                <span className="lrn-card-chip">Level {it.level} of {d.levels}</span>
              </span>
              <span className="lrn-plan-aim">
                {it.current != null ? it.current + "% now" : "No score yet"}
                {it.target != null ? <> → <b>{it.target}%</b></> : null}
                {it.what ? " · " + it.what : ""}
              </span>
              <span className="lrn-plan-week">
                {Array.from({ length: it.planned }).map((_, i) => (
                  <span key={i} className={"lrn-pip" + (i < it.doneThisWeek ? " is-on" : "")} aria-hidden="true"/>
                ))}
                <span className="lrn-plan-wk">{it.doneThisWeek} of {it.planned} this week</span>
              </span>
            </a>
          </li>
        ))}
      </ul>
      <div className="lrn-aside">
        <h2 className="lrn-aside-h">What happens to what you get wrong</h2>
        <p>It becomes a flashcard, in a deck for that subject, and comes back on the day you are most
          likely to have forgotten it — in <a href="/study">Study tools</a>.</p>
      </div>
    </div>
  );
}

/* Which exam the questions are written for. "Just school" is first because
   it is most members: a JAMB paper is not what a JSS2 child needs. */
const LRN_EXAMS = [["", "Just school"], ["waec", "WAEC"], ["neco", "NECO"], ["utme", "JAMB / UTME"]];

/* One subject: set it up, sit it, see how it went — all at its own address,
   one screen, no overlay. */
/* ═══ Study hour (/learn/hour · domain/study-hours.php) ════════════════════════════════════════════════════════
   The compulsory hour on Saturday and Sunday and the weekday blocks. The family picks WHEN and enters what
   school is teaching; the hour itself is typed recall, one item at a time, marked and timed on the server.
   Nothing here decides whether the hour counts — the page shows the server's verdict and what is still missing.
   Pasting is blocked AND reported (the server refuses a pasted answer), so a child who pastes learns why it
   did not count instead of being silently stopped. */
const LH_DAYS = ["", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
const LH_STATUS = { due: "Not started", started: "In progress", done: "Done", partial: "Started, not finished", missed: "Missed", excused: "Excused by a parent" };
const LH_ERR = {
  topics_needed: "First, tell it what school is teaching this week.",
  no_study_today: "Today is not a study-hour day. Your Labs and flashcards are always open.",
  quiet_hours: "Study hours run in the day. Rest now and come back tomorrow.",
  moved_once: "Today's study hour has already been moved once.",
  outside_hours: "That time runs too late or too early. Pick a time in the day.",
  too_late: "An hour later would run into the night. Start now instead.",
  already_started: "It has already started.",
  stale_item: "That question was already answered. Here is the next one.",
  day_over: "That study hour's day is over.",
  not_ngg_member: "Study hours are for NGG members.",
  class_known: "Your class is already on your record. It moves on when you send your school report.",
  bad_class: "Choose your class from the list.",
  bad_topic_ref: "That topic is not in your class's list. Pick it again.",
  school_known: "Your school is already on your record. Change it in your profile if you have moved.",
  bad_school: "Write your school's full name.",
  bad_date: "Use real dates.",
  term_length: "A term is between 5 and 17 weeks. Check the dates.",
  wrong_year: "Those dates are not in that school year.",
  terms_overlap: "Those dates overlap another term.",
  terms_order: "Terms run in order: first, second, third.",
  scheme_empty: "Paste your scheme of work, one week on each line.",
  bad_week: "Weeks run from 1 to 16.",
  bad_subject: "Pick a subject from your class's list.",
};
/* A Lab question carries maths ($…$): the Lab's own typesetter draws it, in the same bundle. */
function LhText({ text, math, as, className }) {
  if (math && typeof MlbMath === "function") return <MlbMath text={text} as={as} className={className}/>;
  return React.createElement(as || "span", { className }, text);
}
const LH_FROM = { lab: "Lab question", curriculum: "From the national curriculum", ai: "" };
function lhErr(e) { return (e && e.data && e.data.detail) || LH_ERR[e && e.code] || humanizeError(e && e.code, e && e.code); }

function LearnHour() {
  const [d, setD] = React.useState(null);
  const [err, setErr] = React.useState("");
  const [run, setRun] = React.useState(null);           // { session, item } while studying
  const [setup, setSetup] = React.useState(false);
  const load = React.useCallback(() => {
    setErr("");
    return NGGApi.member.studyHours.get().then(r => { setD(r); return r; }).catch(e => setErr(e.code || "failed"));
  }, []);
  React.useEffect(() => { load(); window.scrollTo(0, 0); }, [load]);

  if (err === "not_ngg_member") return <div className="lrn-empty"><i className="ph ph-info" aria-hidden="true"/><h2>Study hours are for NGG members.</h2></div>;
  if (err) return <ErrorState title="Couldn't load your study hours" code={err} onRetry={load}/>;
  if (!d) return <div className="lrn-wait" role="status" aria-label="Loading your study hours"/>;
  /* After the hour, the old copy is dropped before the reload: for a moment it would say "Not started". */
  if (run) return <LearnHourRun start={run} onDone={() => { setD(null); setRun(null); load(); }}/>;
  if (setup || !d.topics.topics.length || !d.class.class) return <LearnHourSetup d={d} first={!d.topics.topics.length} onSaved={() => { setSetup(false); load(); }} onCancel={d.topics.topics.length ? () => setSetup(false) : null}/>;
  return <LearnHourHome d={d} onStart={setRun} onSetup={() => setSetup(true)} onReload={load}/>;
}

function LearnHourHome({ d, onStart, onSetup, onReload }) {
  const s = d.session;
  const [busy, setBusy] = React.useState(false);
  const go = async () => {
    setBusy(true);
    try { const r = await NGGApi.member.studyHours.start(); if (r.item) onStart(r); else onReload(); }
    catch (e) { if (e.code === "topics_needed") onSetup(); else toast.error(lhErr(e)); }
    finally { setBusy(false); }
  };
  const later = async () => {
    setBusy(true);
    try { const r = await NGGApi.member.studyHours.later(); toast.success("Moved to " + r.start + ". That is the only move today."); onReload(); }
    catch (e) { toast.error(lhErr(e)); } finally { setBusy(false); }
  };
  const w = d.week || {}, c = w.counts || {};
  return (
    <div className="lrn-stack">
      <header className="lrn-lesson-head">
        <p className="lrn-lesson-eyebrow">Study hours · {d.policy.weekendMinutes} min Saturday and Sunday{d.policy.weekdayMinutes ? " · " + d.policy.weekdayMinutes + " min " + d.policy.weekdays.map(x => LH_DAYS[x].slice(0, 3)).join(", ") : ""}</p>
        <h1 className="lrn-lesson-title">{s ? (s.status === "done" ? "Today's hour is done" : "Today, " + s.start) : "No study hour today"}</h1>
        <p className="lrn-lesson-sum">It counts when you answer in your own words — about {s ? s.target.minutes : d.policy.weekendMinutes} minutes of answering{s && s.target.explain ? " and one explanation" : ""}. Questions follow your class's national curriculum.</p>
        <LearnHourClass c={d.class}/>
        {!d.ai && <p className="lrn-note">Marking runs without AI right now: Lab questions are marked exactly, and written answers against the curriculum's key ideas.</p>}
      </header>

      {s && (
        <section className="lrn-sec lrn-hour-today" aria-labelledby="lh-today">
          <h2 className="lrn-sec-h" id="lh-today">{LH_STATUS[s.status] || s.status}{s.moved ? " · moved to " + s.start : ""}</h2>
          <LearnHourMeters s={s}/>
          {s.missing.length > 0 && s.status !== "due" && (
            <ul className="lrn-hour-missing" aria-label="Still needed before it counts">{s.missing.map(m => <li key={m.key}>{m.text}</li>)}</ul>
          )}
          {s.excuse && <p className="lrn-note">Excused: {s.excuse}</p>}
          {!["done", "excused", "missed"].includes(s.status) && (
            <div className="lrn-hour-acts">
              <button type="button" className="lrn-btn" onClick={go} disabled={busy}>{s.status === "due" ? "Start my study hour" : "Carry on"}</button>
              {s.status === "due" && !s.moved && <button type="button" className="lrn-btn is-ghost" onClick={later} disabled={busy}>An hour later</button>}
            </div>
          )}
        </section>
      )}

      <section className="lrn-sec" aria-labelledby="lh-topics">
        <h2 className="lrn-sec-h" id="lh-topics">What school is teaching{d.topics.carried ? " (from last week — update it)" : " this week"}</h2>
        <ul className="lrn-hour-topics">{d.topics.topics.map(t => <li key={t.subject}><b>{t.subject}</b> {t.topic}</li>)}</ul>
        <button type="button" className="lrn-btn is-ghost" onClick={onSetup}>Change topics or times</button>
      </section>

      <section className="lrn-sec" aria-labelledby="lh-week">
        <h2 className="lrn-sec-h" id="lh-week">This week</h2>
        <p className="lrn-prog-n" role="status">{(c.done || 0) + (c.excused || 0)} of {w.owed} study hours</p>
        <p className="lrn-note">{w.minutes} minutes answering · {w.attempts} answers{w.accuracy != null ? " · " + w.accuracy + "% right" : ""}{w.recall != null ? " · remembered " + w.recall + "% cold" : ""}</p>
        {d.history.length > 0 && (
          <ul className="lrn-hour-hist">{d.history.map(h => (
            <li key={h.sessionId} className={"is-" + h.status}><span>{LH_DAYS[h.dow].slice(0, 3)} {h.date.slice(5)}</span><span>{LH_STATUS[h.status]}</span><span>{h.activeMinutes} min · {h.attempts} answers</span></li>
          ))}</ul>
        )}
      </section>
    </div>
  );
}

function LearnHourMeters({ s }) {
  const pct = (a, b) => Math.max(0, Math.min(100, b ? Math.round(a * 100 / b) : 0));
  return (
    <div className="lrn-hour-meters">
      <div><p className="lrn-prog-s">{s.activeMinutes} of {s.target.minutes} minutes answering</p>
        <div className="lrn-meter" role="progressbar" aria-label="Minutes answering" aria-valuemin={0} aria-valuemax={s.target.minutes} aria-valuenow={s.activeMinutes}><span style={{ width: pct(s.activeMinutes, s.target.minutes) + "%" }}/></div></div>
      <div><p className="lrn-prog-s">{s.attempts} of {s.target.attempts} answers{s.attempts ? " · " + s.correct + " right" : ""}</p>
        <div className="lrn-meter" role="progressbar" aria-label="Answers" aria-valuemin={0} aria-valuemax={s.target.attempts} aria-valuenow={s.attempts}><span style={{ width: pct(s.attempts, s.target.attempts) + "%" }}/></div></div>
      <p className="lrn-prog-s">Recall {s.recallScore >= 0 ? s.recallScore + "%" : "not yet"}{s.target.explain ? " · explanation " + (s.explained ? "accepted" : "not yet") : ""}</p>
    </div>
  );
}

/* Where the class came from, said plainly; and what to do when the school year has turned over. */
function LearnHourClass({ c }) {
  if (!c || !c.class) return null;
  return (
    <p className="lrn-note lrn-hour-class">
      Class: <b>{c.class}</b>{c.source === "report" ? " · from your " + c.term + " report" : " · from your profile"}
      {c.stale && c.study ? " · the school year is over: send your third-term report so your new class is on record. Until then you read ahead in " + c.study + "." : ""}
    </p>
  );
}

function LearnHourSetup({ d, first, onSaved, onCancel }) {
  const cur = d.curriculum || { subjects: [] };
  const subs = cur.subjects || [];
  const bySub = React.useMemo(() => { const o = {}; subs.forEach(s => { o[s.subject] = s; }); return o; }, [subs]);
  const [times, setTimes] = React.useState(() => { const o = {}; d.slots.forEach(s => { o[s.dow] = s.start; }); return o; });
  /* A row is a subject and either a place in its curriculum list (ref) or a typed topic (ref -1). */
  const [rows, setRows] = React.useState(() => {
    if (d.topics.topics.length) return d.topics.topics.map(t => ({ subject: t.subject, ref: bySub[t.subject] && t.ref >= 0 && t.cls === cur.class ? t.ref : -1, topic: t.ref >= 0 ? "" : t.topic }));
    if (subs.length) return subs.slice(0, 2).map(s => ({ subject: s.subject, ref: s.suggest, topic: "" }));
    return [{ subject: "Mathematics", ref: -1, topic: "" }, { subject: "English", ref: -1, topic: "" }];
  });
  const [cls, setCls] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  const set = (i, patch) => setRows(rs => rs.map((r, j) => j === i ? { ...r, ...patch } : r));
  const pickSubject = (i, name) => { const s = bySub[name]; set(i, { subject: name, ref: s ? s.suggest : -1, topic: "" }); };
  const saveClass = async (e) => {
    e.preventDefault();
    if (!cls) { toast.error("Choose your class."); return; }
    setBusy(true);
    try { await NGGApi.member.studyHours.setClass(cls); toast.success("Saved. Your report keeps it up to date from now on."); onSaved(); }
    catch (e2) { toast.error(lhErr(e2)); } finally { setBusy(false); }
  };
  const save = async (e) => {
    e.preventDefault();
    const topics = rows.filter(r => r.subject && (r.ref >= 0 || r.topic.trim())).map(r => r.ref >= 0 ? { subject: r.subject, ref: r.ref } : { subject: r.subject, topic: r.topic.trim() });
    if (!topics.length) { toast.error("Pick at least one topic school is teaching this week."); return; }
    setBusy(true);
    try {
      const tr = await NGGApi.member.studyHours.topics(topics);
      if (tr.safeguarding) { toast.show({ title: "Thank you for telling us", body: tr.message, kind: "info", ttl: 20000 }); setBusy(false); return; }
      await NGGApi.member.studyHours.slots(d.slots.map(s => ({ dow: s.dow, start: times[s.dow] })));
      toast.success("Saved. Reminders come ten minutes before.");
      onSaved();
    } catch (e2) { toast.error(lhErr(e2)); } finally { setBusy(false); }
  };

  /* Step one, only when the record has no class: the child says it once; the termly report keeps it after that. */
  if (!d.class.class) return (
    <form className="lrn-stack" onSubmit={saveClass}>
      <header className="lrn-lesson-head">
        <p className="lrn-lesson-eyebrow">Study hours</p>
        <h1 className="lrn-lesson-title">Which class are you in?</h1>
        <p className="lrn-lesson-sum">Your record does not say yet. Your questions come from your class's national curriculum, and your school report keeps it up to date after this.</p>
      </header>
      <label className="lrn-field lrn-hour-time"><span>My class at school</span>
        <select className="lrn-input is-sel" value={cls} onChange={e => setCls(e.target.value)} required>
          <option value="">Choose…</option>
          {d.class.options.map(x => <option key={x} value={x}>{x}</option>)}
        </select></label>
      <div className="lrn-hour-acts"><button type="submit" className="lrn-btn" disabled={busy}>{busy ? "Saving…" : "Save my class"}</button></div>
    </form>
  );

  const subjectNames = subs.length ? subs.map(s => s.subject) : d.subjects;
  return (
    <form className="lrn-stack" onSubmit={save}>
      <header className="lrn-lesson-head">
        <p className="lrn-lesson-eyebrow">Study hours</p>
        <h1 className="lrn-lesson-title">{first ? "Set up your study hours" : "Topics and times"}</h1>
        <LearnHourClass c={d.class}/>
        <p className="lrn-lesson-sum">{subs.length ? "Pick what your teacher is on this week. The list is your class's national curriculum, in order; the one picked for you comes from your school's scheme of work, your classmates or the time of term (it says which) — change it to what your teacher is actually on, or the next one to get ahead."
          : "Your class's curriculum is not loaded yet. Ask your teacher or check your notebook, then write the topic for each subject."}</p>
      </header>
      <fieldset className="lrn-sec lrn-hour-set">
        <legend className="lrn-sec-h">This week at school</legend>
        {rows.map((r, i) => {
          const s = bySub[r.subject];
          return (
            <div key={i} className="lrn-hour-row">
              <label className="lrn-field"><span>Subject</span>
                <select className="lrn-input is-sel" value={r.subject} onChange={e => pickSubject(i, e.target.value)}>
                  {subjectNames.concat(subjectNames.includes(r.subject) ? [] : [r.subject]).map(x => <option key={x} value={x}>{x}{bySub[x] && bySub[x].report != null ? " · report " + bySub[x].report + "%" : ""}</option>)}
                </select></label>
              {s ? (
                <label className="lrn-field"><span>Topic</span>
                  <select className="lrn-input is-sel" value={String(r.ref)} onChange={e => set(i, { ref: Number(e.target.value) })}>
                    {s.topics.map((x, k) => <option key={k} value={String(k)}>{(k + 1) + ". " + x}{k === s.estimate ? " · school is here" : k === s.last ? " · last week" : ""}</option>)}
                    <option value="-1">Something else — I'll type it</option>
                  </select></label>
              ) : null}
              {(!s || r.ref < 0) && (
                <label className="lrn-field"><span>{s ? "What is it?" : "Topic"}</span>
                  <input className="lrn-input" value={r.topic} maxLength={120} placeholder="e.g. Fractions and decimals" onChange={e => set(i, { topic: e.target.value })}/></label>
              )}
              {rows.length > 1 && <button type="button" className="lrn-btn is-ghost" aria-label={"Remove " + r.subject} onClick={() => setRows(rs => rs.filter((_, j) => j !== i))}><i className="ph ph-x" aria-hidden="true"/></button>}
              {s && s.where && s.where.label && <p className="lrn-note lrn-hour-src">School is here: {s.where.label}. <a {...lrnLink("/learn/school/my-school")}>Your school's dates and scheme</a></p>}
            </div>
          );
        })}
        {rows.length < 6 && <button type="button" className="lrn-btn is-ghost" onClick={() => setRows(rs => { const n = subjectNames.find(x => !rs.some(r => r.subject === x)) || subjectNames[0]; const s = bySub[n]; return rs.concat([{ subject: n, ref: s ? s.suggest : -1, topic: "" }]); })}>Add a subject</button>}
        {cur.note && subs.length > 0 && <p className="lrn-note">{cur.note}</p>}
      </fieldset>
      <fieldset className="lrn-sec lrn-hour-set">
        <legend className="lrn-sec-h">When</legend>
        <p className="lrn-note">Between {d.policy.earliest} and {d.policy.latest}. The weekend hour is compulsory; pick the time that suits your home.</p>
        {d.slots.map(s => (
          <label key={s.dow} className="lrn-field lrn-hour-time"><span>{LH_DAYS[s.dow]} · {s.minutes} min</span>
            <input className="lrn-input" type="time" value={times[s.dow] || s.start} min={d.policy.earliest} max={d.policy.latest} step={900} required
                   onChange={e => setTimes(t => ({ ...t, [s.dow]: e.target.value }))}/></label>
        ))}
      </fieldset>
      <div className="lrn-hour-acts">
        <button type="submit" className="lrn-btn" disabled={busy}>{busy ? "Saving…" : "Save"}</button>
        {onCancel && <button type="button" className="lrn-btn is-ghost" onClick={onCancel} disabled={busy}>Cancel</button>}
      </div>
    </form>
  );
}

function LearnHourRun({ start, onDone }) {
  const [s, setS] = React.useState(start.session);
  const [item, setItem] = React.useState(start.item);
  const [next, setNext] = React.useState(null);         // the item waiting behind a shown result
  const [res, setRes] = React.useState(null);
  const [text, setText] = React.useState("");
  const [pasted, setPasted] = React.useState(0);
  const [busy, setBusy] = React.useState(false);
  const [msg, setMsg] = React.useState("");
  const box = React.useRef(null);
  React.useEffect(() => { if (box.current && !res) box.current.focus(); }, [item, res]);

  /* A blocked paste never reaches the box. What gets past it — a phone keyboard's clipboard chip, autofill — arrives
     as one big jump in a single change, and is reported so the server can refuse that answer and say why. */
  const type = e => { const v = e.target.value; if (v.length - text.length > 25) setPasted(p => p + 1); setText(v); };
  const words = (text.match(/[\p{L}\p{N}][\p{L}\p{N}'.-]*/gu) || []).length;
  const send = async (e, choice) => {
    if (e) e.preventDefault();
    const answer = choice != null ? String(choice) : text;
    if (!answer.trim() || busy) return;
    setBusy(true); setMsg("");
    try {
      const r = await NGGApi.member.studyHours.answer(s.sessionId, item.idx, answer, choice != null ? 0 : pasted);
      if (r.safeguarding) { setMsg(r.message); setText(""); return; }
      setS(r.session); setRes(r.result); setNext(r.item); setText(""); setPasted(0);
    } catch (e2) {
      if (e2.code === "too_short" || e2.code === "not_yet") setMsg(lhErr(e2));   // keep what they wrote: add to it
      else if (e2.code === "stale_item") { const r = await NGGApi.member.studyHours.start().catch(() => null); if (r && r.item) { setItem(r.item); setS(r.session); setText(""); } }
      else toast.error(lhErr(e2));
    } finally { setBusy(false); }
  };
  const go = () => { setRes(null); setMsg(""); if (next) setItem(next); else finish(); };
  const finish = async () => {
    setBusy(true);
    try { const r = await NGGApi.member.studyHours.finish(s.sessionId); toast[r.session.status === "done" ? "success" : "info"](r.session.status === "done" ? "Study hour done. Your family has been told." : "Saved. It has not counted yet — come back and finish it today."); onDone(); }
    catch (e) { toast.error(lhErr(e)); } finally { setBusy(false); }
  };
  const done = s.status === "done";
  const long = item && ["recall", "explain", "makeq", "guide"].includes(item.kind);
  const choices = item && item.options && item.options.length ? item.options : null;
  return (
    <div className="lrn-stack">
      <button type="button" className="lrn-back" onClick={finish} disabled={busy}><i className="ph ph-arrow-left" aria-hidden="true"/> {done ? "Finish" : "Stop for now"}</button>
      <LearnHourMeters s={s}/>
      {done && !res && <p className="lrn-note" role="status">This hour counts now. Keep going if you like — every answer is practice.</p>}
      {res ? (
        <section className={"lrn-sec lrn-hour-res" + (res.right === true ? " is-right" : res.right === false ? " is-wrong" : "")} aria-live="polite">
          <h2 className="lrn-sec-h">{res.flag ? "Not counted" : res.right === true ? "Right" : res.right === false ? "Not quite" : "Saved"}{typeof res.score === "number" ? " · recall " + res.score + "%" : ""}</h2>
          {res.note && <p className="lrn-hour-flag">{res.note}</p>}
          {res.feedback && <p>{res.feedback}</p>}
          {res.expected && <p className="lrn-hour-exp"><b>{item.kind === "recall" ? "" : "Answer: "}</b><LhText text={res.expected} math={res.math}/></p>}
          {res.why && <p className="lrn-note">{res.why}</p>}
          <div className="lrn-hour-acts">
            <button type="button" className="lrn-btn" onClick={go} autoFocus>{next ? "Next" : "Finish"}</button>
          </div>
        </section>
      ) : item ? (
        <form className="lrn-sec lrn-hour-q" onSubmit={send}>
          <p className="lrn-lesson-eyebrow">{item.ahead ? "Read ahead · next at school · " : ""}{item.subject}{item.topic ? " · " + item.topic : ""}{item.kind === "recall" ? " · from memory" : item.kind === "explain" ? " · explain it" : LH_FROM[item.from] ? " · " + LH_FROM[item.from] : ""}</p>
          {choices ? <LhText as="p" className="lrn-q-t" text={item.prompt} math={item.math}/> : <label htmlFor="lh-ans" className="lrn-q-t"><LhText text={item.prompt} math={item.math}/></label>}
          {item.hint && <p className="lrn-note">{item.hint}</p>}
          {choices ? (
            <div className="lrn-hour-choices" role="group" aria-label="Choose an answer">
              {choices.map((o, k) => <button key={k} type="button" className="lrn-btn is-ghost lrn-hour-choice" disabled={busy} onClick={() => send(null, k)}><LhText text={o} math={item.math}/></button>)}
            </div>
          ) : long ? (
            <textarea id="lh-ans" ref={box} className="lrn-textarea" value={text} rows={7} maxLength={2000} autoComplete="off" spellCheck={true}
                      onChange={type} onPaste={e => { e.preventDefault(); setMsg("Pasting is off here. Type it — that is how it sticks."); }}
                      onDrop={e => e.preventDefault()}/>
          ) : (
            <input id="lh-ans" ref={box} className="lrn-input" value={text} maxLength={300} autoComplete="off" inputMode={item.numeric ? "decimal" : "text"}
                   onChange={type} onPaste={e => { e.preventDefault(); setMsg("Pasting is off here. Type it."); }}/>
          )}
          {long && <p className="lrn-note" aria-live="polite">{words} words{item.min ? " · at least " + item.min : ""}</p>}
          {msg && <p className="lrn-hour-flag" role="alert">{msg}</p>}
          <div className="lrn-hour-acts">
            {!choices && <button type="submit" className="lrn-btn" disabled={busy || !text.trim()}>{busy ? "Marking…" : "Check"}</button>}
            <button type="button" className="lrn-btn is-ghost" disabled={busy} onClick={() => { if (choices) send(null, "I don't know"); else setText("I don't know"); }}>I don't know</button>
          </div>
        </form>
      ) : (
        <div className="lrn-hour-acts"><button type="button" className="lrn-btn" onClick={finish} disabled={busy}>Finish</button></div>
      )}
    </div>
  );
}

/* ═══ School (/learn/school · docs/curriculum/SCHOOL-STRUCTURE.md) ══════════════════════════════════════════════
 * One home for the member's school, four tabs at real addresses: This week (the study hour), Curriculum (their
 * class's national curriculum to read), My school (their school, term dates and scheme of work), My plan (the
 * growth plan from their report). The tabs share one source for each fact — the class, the term, where school
 * is — so nothing here keeps a copy of its own.
 */
const SCHOOL_TABS = [
  ["week", "/learn/school", "This week", "ph-hourglass-medium"],
  ["curriculum", "/learn/school/curriculum", "Curriculum", "ph-books"],
  ["my-school", "/learn/school/my-school", "My school", "ph-buildings"],
  ["plan", "/learn/school/plan", "My plan", "ph-exam"],
];
function LearnSchool({ tab, children }) {
  return (
    <div className="lrn-stack">
      <nav className="lrn-school-tabs" aria-label="School">
        {SCHOOL_TABS.map(([k, href, label, icon]) => (
          <a key={k} {...lrnLink(href)} className={"lrn-school-tab" + (k === tab ? " is-on" : "")} aria-current={k === tab ? "page" : undefined}>
            <i className={"ph " + icon} aria-hidden="true"/><span>{label}</span>
          </a>
        ))}
      </nav>
      {children}
    </div>
  );
}

/* The Lab states that count as "you can do this" (the Lab's own scale; mathslab.php MLB_STATE_ORDER). */
const SYL_LAB_GOOD = ["known", "mastered", "secure", "longterm"];
const SYL_LAB_LABEL = { none: "Not started", seen: "Started", learning: "Learning", known: "Known", mastered: "Mastered", secure: "Secure", longterm: "Long-term" };
const sylHref = (subject, cls, mine) => "/learn/school/curriculum/" + encodeURIComponent(subject) + (cls && !mine ? "?class=" + encodeURIComponent(cls) : "");

/**
 * The national curriculum for the child to read. Without a subject: every subject of the class, how much of it
 * they have studied and where school is. With one: the topics in order — what each teaches, covers and checks,
 * the weeks they studied it, the Lab topics that practise it — and "study this in my next hour".
 * Any published class can be opened, to read ahead into next year or back over last year.
 */
function LearnSyllabus({ subject }) {
  const pickCls = () => { try { return new URLSearchParams(location.search).get("class") || ""; } catch (e) { return ""; } };
  const [cls, setCls] = React.useState(pickCls);
  const [d, setD] = React.useState(null);
  const [err, setErr] = React.useState("");
  const [busy, setBusy] = React.useState(-1);
  const load = React.useCallback(() => {
    setErr(""); setD(null);
    return NGGApi.member.studyHours.syllabus(cls, subject).then(setD).catch(e => setErr(e.code || "failed"));
  }, [cls, subject]);
  React.useEffect(() => { load(); window.scrollTo(0, 0); }, [load]);
  const openRef = React.useRef(false);
  /* Arriving at a subject, the topic school is on is opened and brought into view. */
  React.useEffect(() => {
    if (!d || !d.topics || !d.where || openRef.current) return;
    openRef.current = true;
    const el = document.getElementById("syl-t-" + d.where.ref);
    if (el) { el.open = true; el.scrollIntoView({ block: "center" }); }
  }, [d]);

  if (err === "not_ngg_member") return <div className="lrn-empty"><i className="ph ph-info" aria-hidden="true"/><h2>The school curriculum is for NGG members.</h2></div>;
  if (err) return <ErrorState title="Couldn't load the curriculum" code={err} onRetry={load}/>;
  if (!d) return <div className="lrn-wait" role="status" aria-label="Loading the curriculum"/>;

  const mine = d.myClass && d.class === d.myClass.study;
  const classPick = (
    <label className="lrn-field lrn-syl-class"><span>Class</span>
      <select className="lrn-input is-sel" value={d.class} onChange={e => { const v = e.target.value; setCls(v === (d.myClass && d.myClass.study) ? "" : v);
        history.replaceState(history.state, "", (subject ? sylHref(subject, v, v === (d.myClass && d.myClass.study)) : "/learn/school/curriculum" + (v === (d.myClass && d.myClass.study) ? "" : "?class=" + encodeURIComponent(v)))); }}>
        {d.classes.concat(d.classes.includes(d.class) || !d.class ? [] : [d.class]).map(c => <option key={c} value={c}>{c}{d.myClass && c === d.myClass.study ? " (my class)" : ""}</option>)}
      </select></label>
  );

  if (d.missing === "class") return (
    <div className="lrn-empty">
      <i className="ph ph-books" aria-hidden="true"/>
      <h2>Which class are you in?</h2>
      <p>Your record does not say yet. Tell it once in This week, and your school report keeps it up to date after that.</p>
      <a className="lrn-btn" {...lrnLink("/learn/school")}>Set my class</a>
    </div>
  );
  if (d.missing === "not_published") return (
    <div className="lrn-stack">
      {classPick}
      <div className="lrn-empty"><i className="ph ph-hourglass" aria-hidden="true"/><h2>{d.class}'s new curriculum is not out yet.</h2>
        <p>The national curriculum is reaching one class a year. Until {d.class}'s arrives, your study hours use what your teacher is teaching.</p></div>
    </div>
  );

  if (!subject) return (
    <div className="lrn-stack">
      <header className="lrn-lesson-head">
        <p className="lrn-lesson-eyebrow">School curriculum · {d.class}</p>
        <h1 className="lrn-lesson-title">{mine ? "What school teaches this year" : "What " + d.class + " learns"}</h1>
        <p className="lrn-lesson-sum">{mine ? "Every subject of your class, from the national curriculum (NERDC). Open one to see every topic in order, what you will be able to do, and how your teacher will check it — and to get ahead of it."
          : "Read ahead, or look back. Your study hours stay on your own class."}</p>
        {d.myClass && d.myClass.class && <LearnHourClass c={d.myClass}/>}
      </header>
      {classPick}
      <ul className="lrn-syl-subjects">
        {d.subjects.map(s => (
          <li key={s.subject}>
            <a className="lrn-syl-subject" {...lrnLink(sylHref(s.subject, d.class, mine))}>
              <b>{s.subject}</b>
              <span className="lrn-note">{s.topics} topics{s.studied ? " · you have studied " + s.studied : ""}{s.lab ? " · has a Lab" : ""}</span>
              {s.where && <span className="lrn-syl-where">School is on topic {s.where.ref + 1}<small>{s.where.label}</small></span>}
            </a>
          </li>
        ))}
      </ul>
      <p className="lrn-note">From the Nigerian Educational Research and Development Council's 2025 curriculum{d.edition ? " (" + d.edition + ")" : ""}. Each subject links to the official document.</p>
    </div>
  );

  const studyNext = async (t) => {
    setBusy(t.n);
    try {
      const r = await NGGApi.member.studyHours.study(d.subject, t.n);
      if (r.safeguarding) { toast.show({ title: "Thank you for telling us", body: r.message, kind: "info", ttl: 20000 }); return; }
      toast.success(t.topic + " is in this week's " + d.subject + ". Your next study hour starts there.");
    } catch (e) { toast.error(lhErr(e)); } finally { setBusy(-1); }
  };
  const where = d.where ? d.where.ref : -1;
  return (
    <div className="lrn-stack">
      <header className="lrn-lesson-head">
        <p className="lrn-lesson-eyebrow"><a {...lrnLink(mine ? "/learn/school/curriculum" : "/learn/school/curriculum?class=" + encodeURIComponent(d.class))}>School curriculum · {d.class}</a></p>
        <h1 className="lrn-lesson-title">{d.subject}</h1>
        <p className="lrn-lesson-sum">{d.topics.length} topics, in the order the curriculum sets them.
          {d.where ? " School is on topic " + (where + 1) + " — " + d.where.label + "." : ""}</p>
        <div className="lrn-hour-acts">
          {d.source && <a className="lrn-btn is-ghost" href={d.source} target="_blank" rel="noopener"><i className="ph ph-file-pdf" aria-hidden="true"/> The official curriculum (PDF)</a>}
          {mine && <a className="lrn-btn is-ghost" {...lrnLink("/learn/school/my-school#scheme")}>My school's scheme of work</a>}
        </div>
      </header>
      <ol className="lrn-syl-topics">
        {d.topics.map(t => {
          const good = t.labs.filter(l => SYL_LAB_GOOD.includes(l.state)).length;
          return (
            <li key={t.n}>
              <details id={"syl-t-" + t.n} className={"lrn-syl-topic" + (t.n === where ? " is-now" : t.n < where ? " is-past" : "")}>
                <summary>
                  <span className="lrn-syl-n">{t.n + 1}</span>
                  <span className="lrn-syl-title">{t.topic}{t.theme ? <small>{t.theme}</small> : null}</span>
                  <span className="lrn-syl-marks">
                    {t.n === where && <span className="lrn-chip is-on">School is here</span>}
                    {t.n === where + 1 && where >= 0 && <span className="lrn-chip">Next</span>}
                    {t.studied && <span className="lrn-chip">Studied{t.studied.weeks > 1 ? " ×" + t.studied.weeks : ""}</span>}
                    {t.labs.length > 0 && <span className="lrn-chip">Lab {good}/{t.labs.length}</span>}
                  </span>
                </summary>
                <div className="lrn-syl-body">
                  {t.objectives.length > 0 && <section><h3>By the end you can</h3><ul>{t.objectives.map((x, i) => <li key={i}>{x}</li>)}</ul></section>}
                  {t.content.length > 0 && <section><h3>What it covers</h3><ul>{t.content.map((x, i) => <li key={i}>{x}</li>)}</ul></section>}
                  {t.evaluate.length > 0 && <section><h3>How your teacher checks it</h3><ul>{t.evaluate.map((x, i) => <li key={i}>{x}</li>)}</ul></section>}
                  {t.labs.length > 0 && (
                    <section><h3>Practise it in the Lab</h3>
                      <ul className="lrn-syl-labs">{t.labs.map(l => <li key={l.id}><a href={l.href}>{l.title}</a> <span className="lrn-note">{SYL_LAB_LABEL[l.state] || l.state}</span></li>)}</ul>
                    </section>
                  )}
                  {mine ? (
                    <div className="lrn-hour-acts">
                      <button type="button" className="lrn-btn" disabled={busy >= 0} onClick={() => studyNext(t)}>{busy === t.n ? "Adding…" : "Study this in my next hour"}</button>
                      {t.studied && <span className="lrn-note">Last studied the week of {t.studied.last}</span>}
                    </div>
                  ) : <p className="lrn-note">This is {d.class}'s. Reading ahead counts; your study hours follow your own class.</p>}
                </div>
              </details>
            </li>
          );
        })}
      </ol>
    </div>
  );
}

/**
 * My school: the child's school (added here only when the record has none), this school year's term dates (their
 * own, else the ones their school's other children entered, else typical Lagos dates — each labelled), and a
 * scheme of work per subject: pasted, matched to the curriculum (AI, or key words), checked, saved.
 */
const MYS_SRC = { mine: "your dates", school: "from your school's NGG members", typical: "typical Lagos dates — put in your school's" };
function LearnMySchool() {
  const [d, setD] = React.useState(null);
  const [cur, setCur] = React.useState(null);
  const [err, setErr] = React.useState("");
  const load = React.useCallback(() => {
    setErr("");
    return Promise.all([NGGApi.member.studyHours.school(), NGGApi.member.studyHours.syllabus("", "")])
      .then(([s, c]) => { setD(s); setCur(c); }).catch(e => setErr(e.code || "failed"));
  }, []);
  React.useEffect(() => { load(); window.scrollTo(0, 0); }, [load]);
  if (err === "not_ngg_member") return <div className="lrn-empty"><i className="ph ph-info" aria-hidden="true"/><h2>This is for NGG members.</h2></div>;
  if (err) return <ErrorState title="Couldn't load your school" code={err} onRetry={load}/>;
  if (!d || !cur) return <div className="lrn-wait" role="status" aria-label="Loading your school"/>;
  return (
    <div className="lrn-stack">
      <header className="lrn-lesson-head">
        <p className="lrn-lesson-eyebrow">My school</p>
        <h1 className="lrn-lesson-title">{d.school || "Your school"}</h1>
        <p className="lrn-lesson-sum">Your term dates and your school's scheme of work tell your study hours which topic school is on, so you can be a step ahead of it. What you put here helps the other NGG members at your school too; your own always counts first for you.</p>
        {d.now && <p className="lrn-note lrn-hour-class">{d.now.holiday ? "Holiday — " + d.labels[d.now.term] + " starts " + d.now.startsOn : d.labels[d.now.term] + ", week " + d.now.week + " of " + d.now.weeks} · {MYS_SRC[d.now.source]}</p>}
      </header>
      {!d.hasSchool && <MySchoolName onSaved={load}/>}
      <MySchoolTerms d={d} onSaved={setD}/>
      {cur.subjects && cur.subjects.length > 0 && <MySchoolScheme d={d} cur={cur}/>}
    </div>
  );
}

function MySchoolName({ onSaved }) {
  const [q, setQ] = React.useState("");
  const [hits, setHits] = React.useState([]);
  const [busy, setBusy] = React.useState(false);
  React.useEffect(() => {
    if (q.trim().length < 3) { setHits([]); return; }
    const id = setTimeout(() => { NGGApi.public.schools(q.trim()).then(r => setHits((r.schools || r.items || []).slice(0, 8))).catch(() => setHits([])); }, 300);
    return () => clearTimeout(id);
  }, [q]);
  const save = async (e) => {
    e.preventDefault();
    setBusy(true);
    try { await NGGApi.member.studyHours.setSchool(q.trim()); toast.success("Saved. Your profile has it now."); onSaved(); }
    catch (e2) { toast.error(lhErr(e2)); } finally { setBusy(false); }
  };
  return (
    <form className="lrn-sec" onSubmit={save}>
      <h2 className="lrn-sec-h">Which school do you go to?</h2>
      <p className="lrn-note">Your record does not say. Start typing and pick it from the list, or write it in full.</p>
      <label className="lrn-field"><span>School</span>
        <input className="lrn-input" value={q} onChange={e => setQ(e.target.value)} maxLength={120} list="mys-schools" required autoComplete="off"/></label>
      <datalist id="mys-schools">{hits.map((s, i) => <option key={i} value={s.name}>{[s.lga, s.state].filter(Boolean).join(", ")}</option>)}</datalist>
      <div className="lrn-hour-acts"><button className="lrn-btn" disabled={busy || q.trim().length < 3}>{busy ? "Saving…" : "Save my school"}</button></div>
    </form>
  );
}

function MySchoolTerms({ d, onSaved }) {
  const [edit, setEdit] = React.useState(null);          // yearTerm being edited
  const [a, setA] = React.useState(""); const [b, setB] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  const open = (t) => { setEdit(t.yearTerm); setA(t.startsOn); setB(t.endsOn); };
  const save = async (e, clear) => {
    if (e) e.preventDefault();
    setBusy(true);
    try { const r = await NGGApi.member.studyHours.terms(edit, a, b, clear); onSaved(r); setEdit(null); toast.success(clear ? "Back to your school's dates." : "Saved."); }
    catch (e2) { toast.error(lhErr(e2)); } finally { setBusy(false); }
  };
  return (
    <section className="lrn-sec">
      <h2 className="lrn-sec-h">Term dates · {d.year}</h2>
      <ul className="lrn-mys-terms">
        {d.terms.map(t => (
          <li key={t.yearTerm} className={d.now && d.now.yearTerm === t.yearTerm ? "is-now" : ""}>
            {edit === t.yearTerm ? (
              <form className="lrn-mys-term-form" onSubmit={save}>
                <b>{d.labels[t.term]}</b>
                <label className="lrn-field"><span>Resumes</span><input className="lrn-input" type="date" value={a} onChange={e => setA(e.target.value)} required/></label>
                <label className="lrn-field"><span>Vacates</span><input className="lrn-input" type="date" value={b} onChange={e => setB(e.target.value)} required/></label>
                <div className="lrn-hour-acts">
                  <button className="lrn-btn" disabled={busy}>Save</button>
                  {t.source === "mine" && <button type="button" className="lrn-btn is-ghost" disabled={busy} onClick={() => save(null, true)}>Use my school's</button>}
                  <button type="button" className="lrn-btn is-ghost" disabled={busy} onClick={() => setEdit(null)}>Cancel</button>
                </div>
              </form>
            ) : (
              <>
                <b>{d.labels[t.term]}</b>
                <span>{t.startsOn} → {t.endsOn}</span>
                <span className="lrn-note">{MYS_SRC[t.source]}{t.source === "school" && t.agree > 1 ? " (" + t.agree + " agree)" : ""}</span>
                <button type="button" className="lrn-btn is-ghost" onClick={() => open(t)}>{t.source === "mine" ? "Change" : "These are wrong"}</button>
              </>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}

function MySchoolScheme({ d, cur }) {
  const subs = cur.subjects.map(s => s.subject);
  const [subject, setSubject] = React.useState(subs.includes("Mathematics") ? "Mathematics" : subs[0]);
  const [text, setText] = React.useState("");
  const [prop, setProp] = React.useState(null);          // {lines, by} — the match, for the child to check
  const [topics, setTopics] = React.useState(null);      // the subject's topics, for the per-week picker
  const [busy, setBusy] = React.useState(false);
  const yearTerm = d.now ? d.now.yearTerm : "";
  const [have, setHave] = React.useState(null);
  React.useEffect(() => {
    setProp(null); setTopics(null); setHave(null);
    NGGApi.member.studyHours.syllabus("", subject).then(r => { setTopics(r.topics || []); setHave(r.scheme || null); }).catch(() => setTopics([]));
  }, [subject]);
  const read = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      const r = await NGGApi.member.studyHours.schemeRead(subject, text);
      if (r.safeguarding) { toast.show({ title: "Thank you for telling us", body: r.message, kind: "info", ttl: 20000 }); return; }
      setProp(r);
    } catch (e2) { toast.error(lhErr(e2)); } finally { setBusy(false); }
  };
  const setRef = (i, ref) => setProp(p => ({ ...p, lines: p.lines.map((l, j) => j === i ? { ...l, ref } : l) }));
  const save = async () => {
    setBusy(true);
    try {
      const r = await NGGApi.member.studyHours.schemeSave(subject, yearTerm, prop.lines.map(l => ({ week: l.week, ref: l.ref, line: l.line })));
      toast.success(r.saved + " weeks saved. Your study hours follow your school's scheme now.");
      setHave(r.scheme); setProp(null); setText("");
    } catch (e2) { toast.error(lhErr(e2)); } finally { setBusy(false); }
  };
  const haveWeeks = have && have.weeks ? Object.entries(have.weeks) : [];
  return (
    <section className="lrn-sec" id="scheme">
      <h2 className="lrn-sec-h">Scheme of work · {d.now ? d.labels[d.now.term] : ""}</h2>
      <p className="lrn-note">Your teacher's list of what is taught each week. Copy it from your notebook or the school's handout, one week on each line ("Week 3: Fractions"). It is matched to your class's curriculum; you check every week before it is saved.</p>
      <label className="lrn-field lrn-hour-time"><span>Subject</span>
        <select className="lrn-input is-sel" value={subject} onChange={e => setSubject(e.target.value)}>{subs.map(s => <option key={s}>{s}</option>)}</select></label>
      {haveWeeks.length > 0 && !prop && topics && (
        <div>
          <p className="lrn-note">{have.source === "mine" ? "Your scheme" : "Your school's scheme, from its NGG members"}:</p>
          <ul className="lrn-hour-topics">{haveWeeks.map(([w, e]) => <li key={w}><b>Week {w}</b> {topics[e.ref] ? topics[e.ref].topic : e.line}</li>)}</ul>
        </div>
      )}
      {!prop ? (
        <form onSubmit={read} className="lrn-stack">
          <label className="lrn-field"><span>{haveWeeks.length ? "Paste yours to replace it" : "Paste it here"}</span>
            <textarea className="lrn-input lrn-mys-paste" rows={8} value={text} onChange={e => setText(e.target.value)} maxLength={6000}
                      placeholder={"Week 1: Revision\nWeek 2: Whole numbers\nWeek 3: Fractions"}/></label>
          <div className="lrn-hour-acts"><button className="lrn-btn" disabled={busy || text.trim().length < 3}>{busy ? "Matching…" : "Match it to the curriculum"}</button></div>
        </form>
      ) : (
        <div className="lrn-stack">
          <p className="lrn-note" role="status">{prop.by === "ai" ? "Matched by meaning. Check each week." : "Matched by key words (the AI is not available). Check each week — and fix any that are wrong."}</p>
          <ol className="lrn-mys-weeks">
            {prop.lines.map((l, i) => (
              <li key={i}>
                <span><b>Week {l.week}</b> {l.line}</span>
                <select className="lrn-input is-sel" aria-label={"Curriculum topic for week " + l.week} value={String(l.ref)} onChange={e => setRef(i, Number(e.target.value))}>
                  <option value="-1">Not in the curriculum list (skip)</option>
                  {(topics || []).map(tp => <option key={tp.n} value={String(tp.n)}>{(tp.n + 1) + ". " + tp.topic}</option>)}
                </select>
              </li>
            ))}
          </ol>
          <div className="lrn-hour-acts">
            <button type="button" className="lrn-btn" disabled={busy} onClick={save}>{busy ? "Saving…" : "Save the scheme"}</button>
            <button type="button" className="lrn-btn is-ghost" disabled={busy} onClick={() => setProp(null)}>Back</button>
          </div>
        </div>
      )}
    </section>
  );
}

function LearnDrill({ itemId, onChanged }) {
  const [plan, setPlan] = React.useState(null);
  const [drill, setDrill] = React.useState(null);
  const [picked, setPicked] = React.useState({});
  const [res, setRes] = React.useState(null);
  const [topic, setTopic] = React.useState("");
  const [exam, setExam] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  const [err, setErr] = React.useState("");
  const load = React.useCallback(() => {
    setErr("");
    return NGGApi.member.studyPlan().then(setPlan).catch(e => setErr(e.code || e.message || "failed"));
  }, []);
  React.useEffect(() => { load(); window.scrollTo(0, 0); }, [load]);

  const item = plan && (plan.items || []).find(x => x.itemId === itemId);
  const back = () => lrnGo("/learn/school/plan");
  /* This week's school topic for the subject (chosen once, in the study hour) starts the drill; the child can
     still change it. Set once, so clearing the box is not undone. */
  const prefilled = React.useRef(false);
  React.useEffect(() => { if (item && !prefilled.current) { prefilled.current = true; if (item.schoolTopic) setTopic(item.schoolTopic); } }, [item]);

  const start = async () => {
    setBusy(true); setErr("");
    try { setDrill(await NGGApi.member.studyStart(itemId, topic.trim(), exam)); setPicked({}); setRes(null); window.scrollTo(0, 0); }
    catch (e) {
      setErr(e.code === "enough_today" ? "That is enough for today. Come back tomorrow."
        /* The server's refusal carries the sentence a child should read, and
           api-client puts it on `e.data.message` — `e.message` is the raw
           code, which is what a member was being shown. */
        : e.code === "no_questions" ? ((e.data && e.data.message) || "Nobody can write you questions right now.")
        : e.code === "plan_not_live" ? "This plan is not live yet."
        : humanizeError(e.code, e.code));
    } finally { setBusy(false); }
  };
  const mark = async () => {
    setBusy(true);
    try {
      const qs = drill.questions || [];
      setRes(await NGGApi.member.studyMark(drill.drillId, qs.map((_, i) => (picked[i] === undefined ? -1 : picked[i]))));
      window.scrollTo(0, 0);
      /* The week just moved, so the screens that show it are told — rather
         than being left to go stale until somebody reloads. */
      if (onChanged) onChanged();
    } catch (e) { toast.error(humanizeError(e.code, e.code)); }
    finally { setBusy(false); }
  };

  if (err && !plan) return <ErrorState title="Couldn't open this subject" code={err} onRetry={load}/>;
  if (!plan) return <div className="lrn-wait" role="status" aria-label="Loading"/>;
  if (!item) return (
    <div className="lrn-empty"><i className="ph ph-exam" aria-hidden="true"/>
      <h2>That subject is not on your plan.</h2>
      <p>It may have changed when your plan was last agreed.</p>
      <button type="button" className="lrn-btn" onClick={back}>My school plan</button></div>
  );

  const qs = (drill && drill.questions) || [];
  const all = qs.length > 0 && qs.every((_, i) => picked[i] !== undefined);
  return (
    <div className="lrn-stack">
      <button type="button" className="lrn-back" onClick={back}><i className="ph ph-arrow-left" aria-hidden="true"/> My school plan</button>
      <header className="lrn-lesson-head">
        <p className="lrn-lesson-eyebrow">
          {item.subject} · level {drill ? drill.level : item.level} of {plan.levels}
          {drill && drill.topic ? " · " + drill.topic : ""}
        </p>
        <h1 className="lrn-lesson-title">{res ? "How you did" : drill ? plan.questions + " questions" : item.subject}</h1>
        {!drill && (
          <p className="lrn-lesson-sum">
            {item.current != null ? item.current + "% now" : "No score yet"}
            {item.target != null ? " → " + item.target + "%" : ""}
            {item.what ? " · " + item.what : ""}
            {item.whenWhere ? " · " + item.whenWhere : ""}
          </p>
        )}
      </header>

      {/* 1 · Set it up. Both fields are optional: pressing the button is a
            complete answer, because a blank field must never be a blocker. */}
      {!drill && (
        <section className="lrn-sec">
          <h2 className="lrn-sec-h">This go</h2>
          <div className="lrn-plan-go">
            <label className="lrn-field">
              <span>{item && item.schoolTopic && topic === item.schoolTopic ? "This week at school (change it if you like)" : "Anything in particular? (you can leave this)"}</span>
              <input className="lrn-input" value={topic} maxLength={120} disabled={busy}
                     placeholder="e.g. quadratic equations" onChange={e => setTopic(e.target.value)}/>
            </label>
            <label className="lrn-field">
              <span>Written for</span>
              <select className="lrn-input is-sel" value={exam} disabled={busy} onChange={e => setExam(e.target.value)}>
                {LRN_EXAMS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
              </select>
            </label>
          </div>
          <button type="button" className="lrn-btn" onClick={start} disabled={busy || plan.todayLeft <= 0}>
            {busy ? "Writing your questions…" : "Start"}
          </button>
          {plan.todayLeft <= 0 && <p className="lrn-note">That is enough for today. Come back tomorrow.</p>}
          {err && <p className="lrn-plan-err" role="alert">{err}</p>}
          <p className="lrn-note">
            {item.doneThisWeek} of {item.planned} done this week. What you get wrong becomes a flashcard.
          </p>
        </section>
      )}

      {/* 3 · How it went, above the paper, because it is what they came back for. */}
      {res && (
        <section className="lrn-sec" aria-live="polite">
          <p className="lrn-score">{res.correct} of {res.asked} right · {res.pct}%</p>
          <p className="lrn-note">
            {res.nextLevel > res.level ? "That moves you up to level " + res.nextLevel + "."
              : res.nextLevel < res.level ? "The next go steps back to level " + res.nextLevel + " to fill the gaps."
              : "The next go stays at level " + res.level + "."}
            {res.cardsMade > 0 ? " " + res.cardsMade + " flashcard" + (res.cardsMade === 1 ? "" : "s") + " made from what you missed." : ""}
            {res.tick ? " This counts: " + res.tick.done + " of " + res.tick.planned + " for the week." : ""}
          </p>
          <div className="lrn-plan-go">
            <button type="button" className="lrn-btn" onClick={back}>Back to my plan</button>
            <button type="button" className="lrn-btn is-ghost" onClick={() => { setDrill(null); setRes(null); setPicked({}); load(); }}>Another go</button>
          </div>
        </section>
      )}

      {/* 2 · The paper. */}
      {drill && (
        <ol className="lrn-qs">
          {qs.map((q, i) => {
            const m = res && res.marks[i];
            return (
              <li key={i} className={"lrn-q" + (m ? (m.right ? " is-right" : " is-wrong") : "")}>
                <p className="lrn-q-t"><span className="lrn-q-n">{i + 1}.</span> {q.q}</p>
                <div className="lrn-q-opts" role="group" aria-label={"Question " + (i + 1)}>
                  {q.options.map((o, k) => (
                    <label key={k} className={"lrn-opt"
                      + (m && k === m.answer ? " is-right" : "")
                      + (m && k === m.picked && k !== m.answer ? " is-wrong" : "")}>
                      <input type="radio" name={"q" + i} checked={picked[i] === k} disabled={!!res}
                             onChange={() => setPicked(st => ({ ...st, [i]: k }))}/>
                      <span>{o}</span>
                    </label>
                  ))}
                </div>
                {/* The reason, not just a verdict: this is the part that teaches. */}
                {m && m.why && <p className="lrn-why"><b>{m.right ? "Why" : "How to get it"}:</b> {m.why}</p>}
              </li>
            );
          })}
        </ol>
      )}

      {drill && !res && (
        <div className="lrn-sec">
          <button type="button" className="lrn-btn" onClick={mark} disabled={busy || !all}>{busy ? "Marking…" : "Mark my answers"}</button>
          {!all && <p className="lrn-note">Answer all {qs.length} to mark them.</p>}
        </div>
      )}
    </div>
  );
}

/* ── Notes: what they wrote, and what they saved for later ───────────────── */
function LearnNotes({ d }) {
  if (!d) return <div className="lrn-wait" role="status" aria-label="Loading your notes"/>;
  const L = d.learn || {}, byId = {};
  (d.units || []).forEach(u => { byId[u.unitId] = u; });
  const saved = (L.saved || []).map(x => byId[x.unitId]).filter(Boolean);
  const notes = (L.notes || []).filter(x => byId[x.unitId]);
  if (!saved.length && !notes.length) return (
    <div className="lrn-empty">
      <i className="ph ph-note-pencil" aria-hidden="true"/>
      <h2>No notes or saved lessons yet.</h2>
      <p>In any lesson, write in <b>My notes</b> or press <b>Save for later</b>. They collect here, on every device you sign in on. Only you can see them.</p>
    </div>
  );
  const open = id => e => { if (e.metaKey || e.ctrlKey) return; e.preventDefault(); lrnGo("/learn/lesson/" + encodeURIComponent(id)); };
  return (
    <div className="lrn-stack">
      {saved.length > 0 && <LearnGroup title={"Saved for later · " + saved.length} units={saved}/>}
      {notes.length > 0 && (
        <section className="lrn-group" aria-label="My notes">
          <h2 className="lrn-group-h">My notes · {notes.length}</h2>
          <ul className="lrn-list">
            {notes.map(n => { const u = byId[n.unitId]; return (
              <li key={n.unitId}>
                <a className="lrn-card lrn-notecard" href={"/learn/lesson/" + encodeURIComponent(n.unitId)} onClick={open(n.unitId)}>
                  <span className="lrn-card-top"><span className="lrn-card-course">{u.course || "Whole Club"}</span>
                    {n.at && <span className="lrn-note">{fmtDayMonth(n.at)}</span>}</span>
                  <span className="lrn-card-title">{u.title}</span>
                  <span className="lrn-notecard-body">{n.note}</span>
                </a>
              </li>); })}
          </ul>
        </section>
      )}
    </div>
  );
}

/* ── The review: last session's questions, on their own ──────────────────── */
function LearnReview({ d }) {
  if (!d) return <div className="lrn-wait" role="status" aria-label="Loading"/>;
  const units = (d.units || []);
  /* A lesson carries the questions you are asked about it a week later, from
     memory. Two different things wait: lessons not finished at all, and
     lessons passed on the day — with the lesson still above the questions —
     that have not yet been answered from memory. The second used to be
     counted as done, which is how the week-later review stopped happening. */
  const asked = units.filter(u => u.checks > 0 && !(u.progress && u.progress.recalled));
  const waiting = asked.filter(u => !u.progress || u.progress.status !== "completed");
  const recall = asked.filter(u => u.progress && u.progress.status === "completed");
  const marked = units.filter(u => u.progress && u.progress.pending);
  return (
    <div className="lrn-stack">
      <section className="lrn-aside">
        <h2 className="lrn-aside-h">How the review works</h2>
        <p>Every lesson's questions are asked at the <b>start of the next session</b>, a week later, from memory.
          That gap is the point: remembering a week later is what makes it stick.</p>
      </section>
      {marked.length > 0 && (
        <section className="lrn-group" aria-label="With your instructor">
          <h2 className="lrn-group-h">With your instructor</h2>
          <p className="lrn-note">You have answered these. Your score appears when they are marked.</p>
          <ul className="lrn-list">{marked.map(u => <LearnLessonCard key={u.unitId} u={u} showCourse/>)}</ul>
        </section>
      )}
      {recall.length > 0 && (
        <section className="lrn-group" aria-label="Passed on the day">
          <h2 className="lrn-group-h">Passed on the day — still to remember</h2>
          <p className="lrn-note">You got these right with the lesson in front of you. You will be asked them again from memory at your next session in that course.</p>
          <ul className="lrn-list">{recall.map(u => <LearnLessonCard key={u.unitId} u={u} showCourse/>)}</ul>
        </section>
      )}
      {waiting.length > 0 ? (
        <section className="lrn-group" aria-label="To be asked">
          <h2 className="lrn-group-h">You will be asked about these</h2>
          <ul className="lrn-list">{waiting.map(u => <LearnLessonCard key={u.unitId} u={u} showCourse/>)}</ul>
        </section>
      ) : recall.length > 0 ? null : (
        <div className="lrn-empty"><i className="ph-fill ph-check-circle" aria-hidden="true"/>
          <h2>Nothing waiting.</h2><p>You have answered every lesson's questions from memory.</p></div>
      )}
    </div>
  );
}

/* ── The page ────────────────────────────────────────────────────────────────
 * Signed out, /learn is still a real address: it says what it is and offers
 * the way in, rather than a blank screen or a bounce to the home page. A
 * member following a lesson link from a mentor lands here, signs in, and is
 * on the lesson. */
function LearnPage({ setPage }) {
  const { isSignedIn, loading, openSignIn } = useAuth();
  if (loading) return <div className="lrn-app"><div className="lrn-shell is-bare"><div className="lrn-main"><div className="lrn-wait" role="status" aria-label="Loading"/></div></div></div>;
  if (!isSignedIn) return (
    <div className="lrn-app">
      <div className="lrn-shell is-bare"><div className="lrn-main">
        <div className="lrn-empty">
          <i className="ph ph-book-open-text" aria-hidden="true"/>
          <h2>Sign in to open your lessons.</h2>
          <p>This is the NGG Club curriculum — your lessons, your review and the study helper. You need your member account.</p>
          <button type="button" className="lrn-btn" onClick={openSignIn}>Sign in</button>
          <a className="lrn-btn is-ghost" href="/" onClick={e => { e.preventDefault(); setPage && setPage("home"); }}>Back to the website</a>
        </div>
      </div></div>
    </div>
  );
  return <LearnApp/>;
}

/* ── The shell ───────────────────────────────────────────────────────────── */
function LearnApp() {
  const [route, setRoute] = React.useState(lrnRoute);
  const [d, setD] = React.useState(null);
  const [plan, setPlan] = React.useState(null);
  const [aw, setAw] = React.useState(null);
  const [me, setMe] = React.useState(null);
  const [tt, setTt] = React.useState(null);
  const [eng, setEng] = React.useState(null);
  const [exams, setExams] = React.useState(null);
  const [err, setErr] = React.useState("");
  /* ONE request for the first screen. "This week" means lessons, school and
     where the work leads, so asking for them separately was three HTTP round
     trips and three PHP bootstraps before a child on a phone saw anything.
     The server still keeps their failures apart: school and awards come back
     null rather than taking the lessons down with them. */
  const load = React.useCallback(() => {
    setErr("");
    return NGGApi.member.learnBoot()
      .then(b => { setD(b.curriculum || null); setPlan(b.plan || null); setAw(b.awards || null); setMe(b.me || null); setTt(b.timetable || null); setEng(b.engine || null); setExams(b.exams || null);
        (b.announced || []).slice(0, 3).forEach(a => toast.success(a.title, "New achievement")); })
      .catch(e => setErr(e.code || e.message || "failed"));
  }, []);
  /* After an action, only the part that moved is refetched — marking a drill
     does not need the lessons again. */
  const loadPlan = React.useCallback(() => NGGApi.member.studyPlan().then(setPlan).catch(() => setPlan(null)), []);
  const loadAwards = React.useCallback(() => NGGApi.member.providersMine().then(setAw).catch(() => setAw(null)), []);
  React.useEffect(() => { load(); }, [load]);
  React.useEffect(() => {
    const sync = () => { setRoute(lrnRoute()); window.scrollTo(0, 0); };
    window.addEventListener("popstate", sync);
    window.addEventListener("ngg:learnroute", sync);
    return () => { window.removeEventListener("popstate", sync); window.removeEventListener("ngg:learnroute", sync); };
  }, []);
  React.useEffect(() => { document.title = "Learn · NGG"; }, []);

  const host = React.useRef(null);
  const phone = useLn2Phone(host);
  const view = route.view;
  const here = view === "course" || view === "lesson" || view === "workshops" || view === "workshop" || view === "project" ? "courses" : view === "drill" || view === "hour" || view === "syllabus" || view === "myschool" ? "plan" : view;

  if (err === "not_ngg_member") return (
    <div className="lrn-app"><div className="lrn-shell"><div className="lrn-main"><div className="lrn-empty">
      <i className="ph ph-info" aria-hidden="true"/><h2>The Club curriculum is for NGG members.</h2>
      <p>Summer School has its own course log, kept with your instructor.</p>
      <a className="lrn-btn" href="/dashboard">Back to my portal</a></div></div></div></div>
  );

  /* The frame is the redesign's Learn board (lrn-player.jsx · Ln2View / Ln2pView): its sidebar, header and phone
     tab bar around every screen, "This week" as its own content, every other screen in its Main slot. */
  const main = err && err !== "not_ngg_member" && view !== "lesson"
    ? <ErrorState title="Couldn't load your lessons" code={err} onRetry={load}/>
    : view === "lesson" && route.build ? <LearnLessonBuild key={route.unitId} unitId={route.unitId} n={route.n}/>
    : view === "lesson" ? <LearnLesson unitId={route.unitId} onDone={load} units={(d && d.units) || []}/>
    : view === "notes" ? <LearnNotes d={d}/>
    : view === "courses" ? <LearnCourses d={d} tt={tt}/>
    : view === "timetable" ? <LearnTimetable tt={tt} failed={!!d && !tt} onRetry={load}/>
    : view === "course" ? <LearnCourse d={d} slug={route.slug} aw={aw} onAim={loadAwards} tt={tt}/>
    : view === "plan" ? <LearnSchool tab="plan"><LearnPlan d={plan} onRetry={loadPlan}/></LearnSchool>
    : view === "drill" ? <LearnDrill itemId={route.itemId} onChanged={loadPlan}/>
    : view === "hour" ? <LearnSchool tab="week"><LearnHour/></LearnSchool>
    : view === "syllabus" ? <LearnSchool tab="curriculum"><LearnSyllabus key={route.subject} subject={route.subject}/></LearnSchool>
    : view === "myschool" ? <LearnSchool tab="my-school"><LearnMySchool/></LearnSchool>
    : view === "review" ? <><LpReview/><LearnReview d={d}/></>
    : view === "portfolio" ? <LpPortfolio/>
    : view === "helper" ? <CurStudyHelper units={(d && d.units) || []}/>
    : view === "more" ? <LearnMore/>
    : view === "workshops" ? <LearnBuildMoved/>
    : view === "workshop" || view === "project" ? <LearnBuildMoved kind={view} slug={route.slug} n={route.n} units={(d && d.units) || []} ready={!!d || !!err}/>
    : view === "pet" ? <NggBundleGate need={["people"]} render={() => <LearnPet/>}/>
    : null;
  if (view === "week" && err && err !== "not_ngg_member") return <div className="lrn-app ln2-host" ref={host}><ErrorState title="Couldn't load your lessons" code={err} onRetry={load}/></div>;
  if (view === "week" && !d) return <div className="lrn-app ln2-host" ref={host}><div className="lrn-wait" role="status" aria-label="Loading your lessons"/></div>;
  const v = ln2Vals({ view, here, route, d, plan, me, tt, eng, exams });
  const dcImports = { Main: () => <div className="ln2-main">{main}</div>, Search: () => <Ln2Search units={(d && d.units) || []}/>, Extra: () => <Ln2Extra units={(d && d.units) || []} aw={aw}/> };
  return (
    <div className={"lrn-app ln2-host" + (phone ? " is-phone" : "")} ref={host}>
      {phone ? Ln2pView({ v, dcImports }) : Ln2View({ v, dcImports })}
    </div>
  );
}
