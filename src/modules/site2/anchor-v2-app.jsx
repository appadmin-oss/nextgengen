/* ============================================================================
   Anchor 12 (/anchor) in the redesign. The view is compiled from
   docs/design/site/anchor-v2.dc.html (AnchorV2View, prefix san2); this file
   builds its values from real data. AnchorPage (page-anchor.jsx) renders it.

   What each of the design's samples became:
     · "Twelve weeks. Fifty missions." and the eyebrow → the number of weeks in
       the Anchor content and the missions in the twelve-week map (data.js
       WEEKS, the site's copy of the curriculum), written out in words;
     · Ages "12–17" → 10–17, the age rule the Club application enforces;
     · Next intake "January 2027" → the next session (public.session), its
       month and year; the running session when there is no next one;
     · Cost "[fee or free]" → the membership fee terms the application reads
       (public.programme("anchor").fees); with no fee set, what is true: nothing
       is paid to apply;
     · the three phase cards → unchanged programme copy, each now carrying its
       four weeks from the admin-managed Anchor content
       (public.anchorContent), opening to the week's home, school and peer
       missions and its journal prompt — the old page's twelve-week map and
       "a week inside"; a signed-in member sees their current week marked;
     · the quote "Week three was the one…" → the newest published testimonial
       (public.testimonials, consent checked by the server); with none, the
       section shows the field manual (how a week runs with the book) instead;
     · "The January 2027 intake is open." → the next session's name and start
       date, never a claim that applications are open;
     · the old page's numbers band → one line under the phases from
       public.stats, drawn only when missions have actually been verified;
     · the old member banner → a strip over the hero for a signed-in member:
       their week, missions verified this session and XP (member.dashboard),
       with a link to the dashboard; a failure says so.
   Apply buttons go to /join?program=anchor (the same URL goApply pushes); the
   shared chrome opens it inside the app.
   ========================================================================== */

const SAN2_WORDS = ["Zero", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine", "Ten", "Eleven", "Twelve", "Thirteen", "Fourteen", "Fifteen", "Sixteen", "Seventeen", "Eighteen", "Nineteen"];
const SAN2_TENS = ["", "", "Twenty", "Thirty", "Forty", "Fifty", "Sixty", "Seventy", "Eighty", "Ninety"];
function san2Word(n) {
  if (!(n >= 0) || n > 99) return String(n);
  if (n < 20) return SAN2_WORDS[n];
  const t = SAN2_TENS[Math.floor(n / 10)], u = n % 10;
  return u ? t + "-" + SAN2_WORDS[u].toLowerCase() : t;
}
function san2Date(iso, opts) {
  if (!iso) return "";
  const d = new Date(String(iso).slice(0, 10) + "T12:00:00");
  if (isNaN(d)) return "";
  try { return d.toLocaleDateString("en-GB", opts); } catch (_) { return d.toDateString(); }
}
function san2Money(n) { return typeof fmtMoney === "function" ? fmtMoney(n) : "₦" + Number(n).toLocaleString("en-NG"); }

/* The page's public reads, each free to fail on its own; `tries` re-runs them. */
function useSan2Data(tries) {
  const [d, setD] = React.useState({});
  React.useEffect(() => {
    let alive = true;
    const P = NGGApi.public;
    const put = (k, p) => p.then(r => { if (alive) setD(s => ({ ...s, [k]: r && r.ok !== false ? r : { failed: true } })); })
      .catch(() => { if (alive) setD(s => ({ ...s, [k]: { failed: true } })); });
    setD(s => { const n = { ...s }; Object.keys(n).forEach(k => { if (n[k] && n[k].failed) delete n[k]; }); return n; });
    put("session", P.session());
    put("offer", P.programme("anchor"));
    put("content", P.anchorContent());
    put("voices", P.testimonials());
    put("stats", P.stats());
    return () => { alive = false; };
  }, [tries]);
  return d;
}

/* A signed-in member's own progress, as the old page's banner showed it. */
function useSan2Live(auth) {
  const [live, setLive] = React.useState(null);
  const [err, setErr] = React.useState(false);
  React.useEffect(() => {
    if (!auth.isSignedIn) { setLive(null); setErr(false); return undefined; }
    let alive = true;
    setErr(false);
    NGGApi.member.dashboard()
      .then(d => {
        if (!alive) return;
        if (!d || d.ok === false || !d.member) { setErr(true); return; }
        setLive({ week: (d.session && d.session.weekOf) || 0, total: (d.session && d.session.totalWeeks) || 12, session: d.session || null,
          name: d.member.fullName || "", xp: (d.stats && d.stats.xp) || 0, done: (d.stats && d.stats.completedThisSession) || 0 });
      })
      .catch(() => { if (alive) setErr(true); });
    return () => { alive = false; };
  }, [auth.isSignedIn]);
  return { live, err };
}

function San2AnchorPage({ setPage }) {
  const rootRef = React.useRef(null);
  const auth = (typeof useAuth === "function") ? useAuth() : { isSignedIn: false };
  const [tries, setTries] = React.useState(0);
  const D = useSan2Data(tries);
  const { live, err: liveErr } = useSan2Live(auth);

  /* The twelve weeks: the server's content, or the site's own copy until it arrives. */
  const fallback = typeof WEEKS !== "undefined" ? WEEKS : [];
  const served = (D.content && D.content.content && Array.isArray(D.content.content.weeks)) ? D.content.content.weeks : null;
  const nWeeks = served && served.length ? served.length : (fallback.length || 12);
  const missions = fallback.reduce((a, w) => a + (+w.missions || 0), 0);
  const curWeek = live && live.week > 0 ? live.week : 0;
  const weeks = Array.from({ length: nWeeks }, (_, i) => {
    const s = served ? served[i] : null, f = fallback[i] || {};
    const rows = s ? [["Home", s.home], ["School", s.school], ["Peers", s.peer], ["Journal", s.journal]].filter(r => r[1]).map(r => ({ l: r[0], v: r[1] })) : [];
    return { n: String(i + 1).padStart(2, "0"), title: (s && s.title) || f.theme || "Week " + (i + 1), focus: (s && s.focus) || f.verb || "",
      rows, hasRows: rows.length > 0, now: curWeek === i + 1 };
  });

  useSite2Chrome(rootRef, [nWeeks, !!live, !!(D.voices && D.voices.testimonials && D.voices.testimonials.length)]);

  /* Sessions: the next intake, or the one that is running. */
  const sess = D.session && !D.session.failed ? D.session : null;
  const next = sess && sess.next, cur = sess && sess.current;
  let fNext = "Loading…";
  if (D.session && D.session.failed) fNext = "Not loaded";
  else if (sess) fNext = next && next.startDate ? san2Date(next.startDate, { month: "long", year: "numeric" }) : cur ? "Running now" : "To be announced";

  /* Cost: the fee terms the application itself reads. */
  const offer = D.offer && !D.offer.failed ? D.offer : null;
  let fCost = "Loading…";
  if (D.offer && D.offer.failed) fCost = "Not loaded";
  else if (offer) {
    const f = offer.fees;
    if (f && f.enabled && (f.membershipFee > 0 || f.monthlyCommitment > 0))
      fCost = f.monthlyCommitment > 0 ? san2Money(f.monthlyCommitment) + " a month" + (f.membershipFee > 0 ? " + membership" : "") : san2Money(f.membershipFee) + " membership";
    else fCost = "Free to apply";
  }

  /* The band: a real date, never "applications are open". */
  let bandH = "Apply for the next intake.";
  let bandP = nWeeks ? san2Word(nWeeks) + " weeks and " + san2Word(missions).toLowerCase() + " missions. Places are limited at each centre." : "";
  if (next && next.startDate) {
    bandH = "The next intake starts " + san2Date(next.startDate, { day: "numeric", month: "long", year: "numeric" }) + ".";
    if (next.totalWeeks) bandP = san2Word(next.totalWeeks) + " weeks and " + san2Word(missions).toLowerCase() + " missions. Places are limited at each centre.";
  } else if (cur) bandH = "An intake is running now. Apply for the next one.";

  /* A published testimonial, or the field manual. */
  const voice = D.voices && D.voices.testimonials && D.voices.testimonials[0];

  /* Missions verified so far, only when there are some. */
  const st = D.stats && D.stats.stats;
  const verified = st ? +st.missionsVerified || 0 : 0;
  const proof = verified > 0 ? verified.toLocaleString("en") + " Anchor " + (verified === 1 ? "mission" : "missions") + " verified by mentors so far"
    + (st.completionRate > 0 ? ", a completion rate of " + st.completionRate + "%." : ".") : "";

  /* The member strip: only for somebody signed in. */
  let me = { show: false, label: "", text: "", link: false };
  if (auth.isSignedIn && !auth.loading) {
    if (live) {
      const first = String(live.name || "").split(" ")[0] || "You";
      const label = live.session ? "Live · " + sessionLabel(live.session, "this session") : "Between sessions";
      me = { show: true, label, link: true,
        text: (curWeek ? first + ", you’re on week " + curWeek + " of " + live.total + ". " : first + ", no session is running for you right now. ")
          + live.done.toLocaleString("en") + (live.done === 1 ? " mission" : " missions") + " verified this session · " + live.xp.toLocaleString("en") + " XP." };
    } else if (liveErr) me = { show: true, label: "Signed in", text: "We couldn’t load your Anchor progress just now. Your dashboard has the latest.", link: true };
    else me = { show: true, label: "Signed in", text: "Loading your progress…", link: false };
  }

  const failed = ["session", "offer"].some(k => D[k] && D[k].failed);
  const v = {
    scRef: rootRef,
    meShow: me.show, meLabel: me.label, meText: me.text, meLink: me.link,
    eyebrow: "Anchor 12 · " + nWeeks + " weeks",
    h1: san2Word(nWeeks) + " weeks. " + san2Word(missions) + " missions. One identity, rebuilt in public.",
    fAges: "10–17", fLength: nWeeks + " weeks", fMissions: String(missions), fNext, fCost,
    factsErr: failed, retry: () => setTries(t => t + 1),
    proofShow: !!proof, proof,
    ph1: weeks.slice(0, 4), ph1L: "Weeks 1 to 4", ph2: weeks.slice(4, 8), ph2L: "Weeks 5 to 8", ph3: weeks.slice(8), ph3L: "Weeks 9 to " + nWeeks,
    quoteShow: !!voice, quote: voice ? String(voice.q || "").replace(/^[“"]+|[”"]+$/g, "") : "", quoteBy: voice ? [voice.from, voice.role].filter(Boolean).join(", ") : "",
    manualShow: !voice,
    bandH, bandP,
  };
  return AnchorV2View(v);
}
