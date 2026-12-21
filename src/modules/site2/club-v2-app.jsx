/* ============================================================================
   The Club (/club) in the redesign. The view is compiled from
   docs/design/site/club-v2.dc.html (ClubV2View, prefix scl2); this file builds
   its values from real data. ClubPage (page-club.jsx) renders it.

   What each of the design's samples became:
     · "Book a trial Saturday" / "Book a trial" → there is no trial booking; both
       are "Apply to the Club", the real application (goApply → /join?program=anchor),
       as are the header's Apply buttons;
     · the facts strip: "When · All year" → the running session's end date, or the
       next session's start (public.session), "All year" only when neither is known;
       "Saturdays [hours]" → the hours of the Saturday Formation Schedule
       (public.formation); "Your nearest centre" → the Club's own centres
       (public.programme("anchor")); "[fee or free]" → the fee terms the
       application itself states (public.programme fees);
     · "Hour by hour" (9:00 sign in … 2:30 sign out) → the real Saturday Formation
       Schedule for parents: each block's start time, title and what the child does;
     · "Eight tracks" (Music, Tech …) → the Club's divisions and their courses, as
       the application offers them (public.programme("anchor").faculties);
     · "What does it cost? [Fee or free …]" → apfFeesText, the application's own
       sentence about fees, plus NGG Online's price when it is offered;
     · "Can my child join mid-year? … trial Saturday" → applying at any time;
     · from the old Club page, kept: the leaderboard (public.leaderboard, with the
       A–Z / by-rank order as aria-pressed toggles), the Genius of the week (the
       member mentors starred most this week, named only with consent), and the
       badge catalogue (BADGES). The old page's "live cohort mission" was a
       hardcoded sentence and is not carried over.
   Every load has a loading line, an honest empty state and a retry on failure.
   ========================================================================== */

const SCL2_TINT = [["#fff3d6", "#6b4b00"], ["#eef0ff", "#1d2a5c"], ["#fdeaea", "#8f2d12"], ["#e8f5ec", "#14532d"], ["#f1ecff", "#4b2a8a"]];
/* One icon per division, chosen by what the division is about; a flag otherwise. */
const SCL2_ICONS = [
  [/art|music|perform|creat/i, "M12 3v4M12 17v4M3 12h4M17 12h4M6 6l2.5 2.5M15.5 15.5L18 18M6 18l2.5-2.5M15.5 8.5L18 6"],
  [/media|content|film|video/i, "M7 4l13 8-13 8z"],
  [/tech|engineer|cod/i, "M8 8l-4 4 4 4M16 8l4 4-4 4M13.5 5l-3 14"],
  [/business|enterprise|operat|admin/i, "M3 7h18v13H3zM9 7V5a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2v2M3 13h18"],
];
const SCL2_FLAG = "M5 21V4h11l-1.5 4L16 12H5";
const SCL2_NUM_WORD = ["No", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine", "Ten"];

function scl2Date(iso) {
  if (!iso) return "";
  const d = new Date(String(iso).length <= 10 ? iso + "T12:00:00" : iso);
  if (isNaN(d)) return "";
  try { return d.toLocaleDateString("en-GB", { day: "numeric", month: "long" }); } catch (_) { return d.toDateString(); }
}
/* "13:30" → "1:30", as the design writes the day (the hours line carries am/pm). */
function scl2Clock(hhmm) {
  const m = /^(\d{1,2}):(\d{2})/.exec(String(hhmm || ""));
  if (!m) return "";
  const h = Number(m[1]) % 12 || 12;
  return h + ":" + m[2];
}
/* "09:00", "15:00" → "9am–3pm": the facts strip's short form of the day's hours. */
function scl2Hours(a, b) {
  const one = t => { const m = /^(\d{1,2}):(\d{2})/.exec(String(t || "")); if (!m) return ""; const h = Number(m[1]); return (h % 12 || 12) + (m[2] !== "00" ? ":" + m[2] : "") + (h < 12 ? "am" : "pm"); };
  const x = one(a), y = one(b);
  return x && y ? x + "–" + y : "";
}
function scl2Load(fn, set) {
  let alive = true;
  set(s => ({ ...s, failed: false, loading: true }));
  Promise.resolve().then(fn)
    .then(r => { if (!alive) return; if (!r || r.ok === false) set({ data: null, failed: true, loading: false }); else set({ data: r, failed: false, loading: false }); })
    .catch(() => { if (alive) set({ data: null, failed: true, loading: false }); });
  return () => { alive = false; };
}
function useScl2(fn, tries) {
  const [st, setSt] = React.useState({ data: null, failed: false, loading: true });
  React.useEffect(() => scl2Load(fn, setSt), [tries]);
  return st;
}

function ClubPage({ setPage }) {
  const rootRef = React.useRef(null);
  const [tries, setTries] = React.useState({ offer: 0, day: 0, board: 0, session: 0 });
  const again = k => () => setTries(t => ({ ...t, [k]: t[k] + 1 }));
  const offer = useScl2(() => NGGApi.public.programme("anchor"), tries.offer);
  const day = useScl2(() => NGGApi.public.formation("parent"), tries.day);
  const board = useScl2(() => NGGApi.public.leaderboard(24), tries.board);
  const session = useScl2(() => NGGApi.public.session(), tries.session);
  const [sortBy, setSortBy] = React.useState("rank");

  /* ── Facts ─────────────────────────────────────────────────────────── */
  const ses = session.data || {};
  let whenL = "When", when = "All year";
  const today = s2LagosNow().toISOString().slice(0, 10);
  if (ses.current && ses.current.isActive && ses.current.endDate && String(ses.current.endDate) >= today) { whenL = "This session"; when = "Until " + scl2Date(ses.current.endDate); }
  else if (ses.next && ses.next.startDate) { whenL = "Next session"; when = "From " + scl2Date(ses.next.startDate); }

  const F = day.data || {};
  const short = scl2Hours(F.start, F.end);
  const days = short ? "Saturdays, " + short : "Saturdays";

  const O = offer.data || {};
  const centres = Array.isArray(O.centres) ? O.centres.filter(c => c && c.name) : [];
  const where = centres.length === 1 ? centres[0].name : centres.length > 1 ? centres.length + " centres" : "A centre near you";
  const fees = O.fees || null;
  const feeOn = !!(fees && fees.enabled && (fees.membershipFee > 0 || fees.monthlyCommitment > 0));
  const money = n => (typeof fmtMoney === "function" ? fmtMoney(n) : "₦" + Number(n).toLocaleString("en-NG"));
  const cost = feeOn ? (fees.monthlyCommitment > 0 ? money(fees.monthlyCommitment) + " a month" : money(fees.membershipFee) + " a year") : "Free to apply";
  const online = O.online && O.online.available ? O.online : null;
  let costAnswer = offer.loading && !offer.data ? "Loading the fee terms…"
    : offer.failed ? "We couldn’t load the fee terms just now. Nothing is paid when you apply; the application shows the terms before you send it."
    : (typeof apfFeesText === "function" ? apfFeesText(fees, false, null) : "Nothing to pay today. After acceptance we send a private invoice link.");
  if (online && !offer.failed) costAnswer += " For those who take part online instead of at a centre, NGG Online is "
    + (typeof apfOnlinePrice === "function" ? apfOnlinePrice(online.monthly) : money(online.monthly))
    + (online.monthlyBasis === "once" ? " once" : " a month") + ", with a mentor included.";

  /* ── The Saturday, hour by hour ────────────────────────────────────── */
  const blocks = Array.isArray(F.blocks) ? F.blocks : [];
  const dayRows = F.off ? [] : blocks.map((b, i) => ({
    t: scl2Clock(b.start), title: b.title || "",
    part: Array.isArray(b.part) ? b.part.join(" ") : String(b.part || b.purpose || ""),
    bt: i === 0 ? "0" : "1px solid #ececea",
  }));
  let dayNote = "";
  if (day.failed) dayNote = "We couldn’t load the Saturday schedule just now. Check your connection and try again.";
  else if (day.loading && !day.data) dayNote = "Loading the Saturday schedule…";
  else if (F.off) dayNote = "There is no Club session on Saturday " + scl2Date(F.date) + (F.note ? ": " + F.note : ".");
  else if (!dayRows.length) dayNote = "The Saturday schedule hasn’t been published yet.";
  const dayLine = F.date && !F.off && dayRows.length ? "Saturday " + scl2Date(F.date) + (F.hours ? ", " + F.hours : "") + (F.changed ? ". This Saturday’s plan differs from the usual one." : ".") : "";

  /* ── Divisions ─────────────────────────────────────────────────────── */
  const facs = Array.isArray(O.faculties) ? O.faculties : [];
  const tracks = facs.map((f, i) => {
    const name = f.faculty || f.short || "";
    const hit = SCL2_ICONS.find(([re]) => re.test(name));
    const list = Array.isArray(f.courses) ? f.courses : [];
    const shown = list.slice(0, 6);
    const tint = SCL2_TINT[i % SCL2_TINT.length];
    return { name, bg: tint[0], fg: tint[1], d: hit ? hit[1] : SCL2_FLAG,
      courses: shown.join(", ") + (list.length > shown.length ? " and " + (list.length - shown.length) + " more" : "") + (list.length ? "." : f.blurb || "") };
  });
  const nWord = SCL2_NUM_WORD[tracks.length] || String(tracks.length);
  const tracksEy = tracks.length ? nWord + (tracks.length === 1 ? " division" : " divisions") : "Divisions";
  const tracksH = "Members choose a division, then a course in it.";
  let tracksNote = "";
  if (offer.failed) tracksNote = "We couldn’t load the divisions just now. Check your connection and try again.";
  else if (offer.loading && !offer.data) tracksNote = "Loading the divisions…";
  else if (!tracks.length) tracksNote = "The divisions for the next session haven’t been published yet.";

  /* ── The leaderboard (kept from the old Club page) ─────────────────── */
  const roster = ((board.data && board.data.leaderboard) || []).map(m => ({
    id: m.memberId, name: (m.first || "Member") + (m.initial ? " " + m.initial : ""), named: !!m.named,
    centre: m.centre || "", xp: Number(m.xp) || 0, level: Number(m.level) || 1, stars: Number(m.stars) || 0,
    starsThisWeek: Number(m.starsThisWeek) || 0, streak: Number(m.streak) || 0,
  }));
  const top = [...roster].sort((a, b) => b.xp - a.xp);
  const rankOf = new Map(top.map((m, i) => [m.id, i + 1]));
  const ordered = sortBy === "rank" ? top : [...roster].sort((a, b) => a.name.localeCompare(b.name));
  const boardRows = ordered.slice(0, 9).map(m => {
    const r = rankOf.get(m.id);
    const tint = r === 1 ? ["#f5b026", "#0c1432"] : ["#f1f1ef", "#0b0b0c"];
    return { rank: String(r), rankSr: "Rank " + r + ":", name: m.name, bg: tint[0], fg: tint[1],
      meta: [m.centre, "Level " + m.level].filter(Boolean).join(" · "),
      score: m.xp.toLocaleString("en") + " XP" + (m.stars ? " · " + m.stars + (m.stars === 1 ? " star" : " stars") : "") };
  });
  const named = roster.filter(m => m.named);
  const gow = named.filter(m => m.starsThisWeek > 0).sort((a, b) => b.starsThisWeek - a.starsThisWeek || b.xp - a.xp)[0] || null;
  let boardNote = "";
  if (board.failed) boardNote = "We couldn’t load the leaderboard just now. Check your connection and try again.";
  else if (board.loading && !board.data) boardNote = "Loading the leaderboard…";
  else if (!roster.length) boardNote = "No Club members yet. The board fills in as the first members are enrolled.";
  const total = board.data && board.data.total ? Number(board.data.total) : roster.length;
  const boardSub = roster.length
    ? "XP comes from journal activity; stars are what a mentor recorded in the room. Members are named only where a parent agreed."
      + (total > boardRows.length ? " Showing " + boardRows.length + " of " + total.toLocaleString("en") + "." : "")
    : "XP comes from journal activity; stars are what a mentor recorded in the room.";

  useSite2Chrome(rootRef, [boardRows.length, dayRows.length, tracks.length, sortBy]);

  const apply = e => {
    if (e && e.defaultPrevented) return;   // the site chrome already opened /join?program=anchor
    if (e) e.preventDefault();
    goApply(setPage, "anchor");
  };
  const badges = typeof BADGES !== "undefined" && Array.isArray(BADGES) ? BADGES.map(b => ({ name: b.name })) : [];

  const v = {
    scRef: rootRef, apply,
    whenL, when, days, where, cost, costAnswer,
    badgesShow: badges.length > 0, badges,
    dayShow: dayRows.length > 0, day: dayRows, dayLineShow: !!dayLine, dayLine,
    dayNoteShow: !!dayNote, dayNote, dayRetry: day.failed, dayReload: again("day"),
    tracksEy, tracksH, tracksShow: tracks.length > 0, tracks,
    tracksNoteShow: !!tracksNote, tracksNote, tracksRetry: offer.failed, offerReload: again("offer"),
    boardHas: boardRows.length > 0, board: boardRows, boardSub,
    sorts: [["rank", "By rank"], ["name", "A–Z"]].map(([k, l]) => {
      const on = sortBy === k;
      return { l, pressed: on ? "true" : "false", bg: on ? "#0b0b0c" : "#fff", bd: on ? "#0b0b0c" : "#e2e2df", fg: on ? "#fff" : "#0b0b0c", onClick: () => setSortBy(k) };
    }),
    gowShow: !!gow, gowName: gow ? gow.name + (gow.centre ? ", " + gow.centre : "") : "",
    gowIni: gow ? (gow.name[0] || "·").toUpperCase() : "",
    gowLine: gow ? gow.starsThisWeek + (gow.starsThisWeek === 1 ? " star" : " stars") + " from mentors this week" + (gow.streak > 1 ? ", on a " + gow.streak + "-week streak" : "") + "." : "",
    boardNoteShow: !!boardNote, boardNote, boardRetry: board.failed, boardReload: again("board"),
  };
  return ClubV2View(v);
}
