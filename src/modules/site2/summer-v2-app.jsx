/* ============================================================================
   Summer School (/summer) — the redesign's promotion page.
   The view is compiled from docs/design/site/summer-v2.dc.html
   (SummerV2View, prefix ssu2); this file builds its values from real data.
   SummerPage (page-club.jsx) renders Ssu2SummerApp and nothing else.

   Two reads, both public and both PII-safe:
     · NGGApi.public.summer() — the live edition (name, dates, application
       window), the academies and their courses, and the published centres
       Summer School runs at, with what runs where and whether a centre is full;
     · NGGApi.public.status() — the consent-gated public board, for the class.

   What each of the design's samples became:
     · "Summer School · 6 weeks" (eyebrow) → the edition's name and whether
       applications are open, not yet open or closed (nothing when unset);
     · "Six weeks in July… one of eight tracks" → six weeks, the edition's real
       dates when it has them, and the real number of academies;
     · the five facts → Ages 10–17 (the programme's own range); When → the
       edition's dates (else "Six weeks"); "Days" → Applications (the window's
       state: meeting days are deliberately not published, see
       public_summer_page()); Where → how many centres it runs at; "Cost" →
       Courses (no fee is recorded anywhere, so none is quoted);
     · "Eight tracks" (Music, Tech…) → the academy catalogue the programme
       actually runs, each with its course count;
     · NEW "Where, and what." → the old page's one search, kept: centres
       (with "Running here", places left / full, See this centre, Apply here)
       and courses by academy (where each is taught, Apply for this), with a
       live count and loading / empty / failed-with-retry states;
     · "A mentor's written note…" → removed: nothing on the site backs it;
     · NEW "The summer class." → the old page's gallery, kept: participants
       from the public board, named and pictured only with consent, each a
       link to their own /s/<handle>, filterable by academy (aria-pressed);
     · "What does it cost?" → removed: the answer was a placeholder;
     · "Applications for Summer 2027 are open." → the edition's real state.
   Every Apply goes through goApply(setPage, "summer", { centre, track }).
   ========================================================================== */

/* Case- and accent-insensitive, word by word ("coding ijaiye" works; a
   trailing space from a phone keyboard does not empty the list). */
function ssu2Match(hay, needle) {
  const norm = (v) => String(v || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
  const words = norm(needle).trim().split(/\s+/).filter(Boolean);
  if (!words.length) return true;
  const h = norm(hay);
  return words.every(w => h.indexOf(w) !== -1);
}

/* "6 Jul – 14 Aug 2026", or as much of it as the edition has. */
function ssu2Dates(ed) {
  if (!ed) return "";
  const one = (iso) => { if (!iso) return ""; try { return fmtDayMonth(iso); } catch (_) { return String(iso).slice(0, 10); } };
  const a = one(ed.startDate), b = one(ed.endDate);
  if (a && b) return a + " – " + b + (ed.year ? " " + ed.year : "");
  if (a) return "From " + a + (ed.year ? " " + ed.year : "");
  return "";
}

const SSU2_NUM = ["No", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine", "Ten", "Eleven", "Twelve"];
function ssu2Word(n) { return SSU2_NUM[n] || String(n); }

/* One stroke icon per academy, chosen by what the name says; a palette by position. */
const SSU2_ICONS = [
  [/music|drum|piano|guitar/i, "M9 18V5l12-2v13M9 18a3 3 0 1 1-3-3 3 3 0 0 1 3 3zM21 16a3 3 0 1 1-3-3 3 3 0 0 1 3 3z"],
  [/tech|code|coding|ai\b|digital|computer/i, "M8 9l-4 3 4 3M16 9l4 3-4 3M13.5 6l-3 12"],
  [/media|film|video|photo/i, "M7 4l13 8-13 8z"],
  [/art|craft|design|dance|draw/i, "M12 3v4M12 17v4M3 12h4M17 12h4M6 6l2.5 2.5M15.5 15.5L18 18M6 18l2.5-2.5M15.5 8.5L18 6"],
  [/enterprise|entrepreneur|business|workspace/i, "M3 7h18v13H3zM9 7V5a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2v2M3 13h18"],
  [/lead/i, "M5 21V4h11l-1.5 4L16 12H5"],
  [/speak|voice|debate/i, "M9 3h6v11H9zM5 11a7 7 0 0 0 14 0M12 18v3"],
];
const SSU2_ICON_ELSE = "M12 21s-7-6.2-7-11a7 7 0 0 1 14 0c0 4.8-7 11-7 11z";
const SSU2_TONES = [["#fff3d6", "#6b4b00"], ["#eef0ff", "#1d2a5c"], ["#fdeaea", "#8f2d12"], ["#e8f5ec", "#14532d"], ["#f1ecff", "#4b2a8a"]];

function Ssu2SummerApp({ setPage }) {
  const rootRef = React.useRef(null);
  const [q, setQ] = React.useState("");
  const [track, setTrack] = React.useState("all");
  const [showAll, setShowAll] = React.useState(false);
  const [disc, setDisc] = React.useState(null);        // null = loading
  const [discErr, setDiscErr] = React.useState(false);
  const [cohort, setCohort] = React.useState(null);    // null = loading
  const [cohortErr, setCohortErr] = React.useState(false);

  const loadDisc = React.useCallback(() => {
    setDiscErr(false);
    NGGApi.public.summer()
      .then(r => { if (!r || r.ok === false) setDiscErr(true); else setDisc(r); })
      /* A failed read is a failure, never "no centres near you". */
      .catch(() => setDiscErr(true));
  }, []);
  const loadClass = React.useCallback(() => {
    setCohortErr(false);
    NGGApi.public.status()
      .then(r => { if (!r || r.ok === false) setCohortErr(true); else setCohort((r.status && r.status.members) || []); })
      .catch(() => setCohortErr(true));
  }, []);
  React.useEffect(() => { loadDisc(); loadClass(); }, [loadDisc, loadClass]);

  const apply = (opts) => goApply(setPage, "summer", opts);
  const ed = (disc && disc.edition) || null;
  const state = (ed && ed.applyState) || "unset";
  const dates = ssu2Dates(ed);
  const centresAll = (disc && disc.centres) || [];
  const academies = (disc && disc.academies) || [];
  const courseTotal = academies.reduce((n, a) => n + (a.courses || []).length, 0);
  const discLoading = !disc && !discErr;
  const discFailed = !disc && discErr;
  const qTrim = q.trim();
  const searching = qTrim !== "";

  // ── Discovery ────────────────────────────────────────────────────────
  const centreHits = centresAll.filter(c => ssu2Match([c.name, c.area, c.code, c.tagline].concat(c.courses || []).join(" "), q));
  const academyHits = academies
    .map(a => ({ name: a.name, courses: ssu2Match(a.name, q) ? (a.courses || []) : (a.courses || []).filter(c => ssu2Match(a.name + " " + c, q)) }))
    .filter(a => a.courses.length > 0);
  const teaching = (course) => centresAll.filter(c => (c.courses || []).some(x => ssu2Match(x, course) && ssu2Match(course, x)));

  // ── The class ────────────────────────────────────────────────────────
  const roster = cohort || [];
  const faculties = Array.from(new Set(roster.map(m => m.faculty).filter(Boolean)));
  const on = track === "all" || faculties.includes(track) ? track : "all";
  const pool = roster
    .filter(m => on === "all" || m.faculty === on)
    .filter(m => ssu2Match([m.name || m.handle, m.faculty, m.centre].join(" "), q));
  const shown = (on === "all" && !searching && !showAll) ? pool.slice(0, 8) : pool;
  const hidden = pool.length - shown.length;

  const hitCount = centreHits.length + academyHits.reduce((n, a) => n + a.courses.length, 0) + pool.length;
  let countText = "";
  if (!searching) countText = disc ? centresAll.length + " centre" + (centresAll.length === 1 ? "" : "s") + " · " + courseTotal + " course" + (courseTotal === 1 ? "" : "s") : discErr ? "" : "Loading…";
  else countText = hitCount === 0 ? "Nothing matches “" + qTrim + "”." : hitCount + " match" + (hitCount === 1 ? "" : "es") + " for “" + qTrim + "”";

  useSite2Chrome(rootRef, [!!disc, !!cohort, centreHits.length, shown.length, on]);

  // ── Copy that follows the edition's real state ───────────────────────
  const edName = (ed && ed.name) || "Summer School";
  const opens = ed && ed.applyOpensAt ? (ssu2Dates({ startDate: ed.applyOpensAt }).replace(/^From /, "") || ed.applyOpensAt) : "";
  const stateLabel = { open: "applications open", not_yet: "applications open soon", closed: "online applications closed" }[state] || "";
  const heroEy = ed ? edName + (stateLabel ? " · " + stateLabel : (dates ? "" : " · 6 weeks")) : "Summer School · 6 weeks";
  const acadN = academies.length;
  const heroLede = "Six weeks for ages 10–17" + (dates ? ", " + dates : "") + ". "
    + (acadN ? "Pick a course in one of " + ssu2Word(acadN).toLowerCase() + " academies" : "Pick a course")
    + ", work with a mentor, and finish with a graduation showcase in front of family.";
  let heroNote = "";
  if (state === "not_yet") heroNote = "Applications open " + (opens ? "on " + opens : "soon") + ". You can still register in person at your nearest centre.";
  else if (state === "closed") heroNote = "Online applications have closed for this edition, but every centre still registers children at the door. Find yours below.";
  const bandTitle = state === "open" ? "Applications for " + edName + " are open."
    : state === "not_yet" ? "Applications for " + edName + " open " + (opens ? "on " + opens : "soon") + "."
    : state === "closed" ? "Online applications for " + edName + " have closed."
    : "Apply for " + edName + ".";
  const bandText = state === "closed" ? "Every centre still registers children at the door. Find your nearest one above."
    : "Apply online, or register in person at your nearest centre.";

  const facs = faculties.length ? [["all", "All academies · " + roster.length]].concat(faculties.slice(0, 8).map(f => [f, f + " · " + roster.filter(m => m.faculty === f).length])) : [];
  let classNote = "", classReset = false;
  if (cohort && !roster.length) classNote = "The summer class has not been enrolled yet. Participants appear here as they register; we do not fill this space with examples.";
  else if (cohort && !shown.length) { classNote = searching ? "Nobody in the class matches “" + qTrim + "”." : "Nobody in this academy yet this edition."; classReset = true; }

  const v = {
    scRef: rootRef,
    applyHref: "/join?program=summer",
    onApply: e => { e.preventDefault(); apply(); },
    heroEy, heroLede, heroNoteShow: !!heroNote, heroNote,
    factWhen: dates || "Six weeks",
    factApply: { open: "Open now", not_yet: opens ? "Open " + opens : "Opening soon", closed: "At the centre door" }[state] || "Online or in person",
    factWhere: disc && centresAll.length ? centresAll.length + " centre" + (centresAll.length === 1 ? "" : "s") : "Your nearest centre",
    factCourses: disc ? (courseTotal ? courseTotal + " in " + acadN + " academ" + (acadN === 1 ? "y" : "ies") : "Being set up") : discErr ? "Listed below" : "Loading…",

    acadEy: acadN ? ssu2Word(acadN) + " academ" + (acadN === 1 ? "y" : "ies") : "The academies",
    acadShow: acadN > 0,
    acads: academies.map((a, i) => {
      const hit = SSU2_ICONS.find(x => x[0].test(a.name));
      const n = (a.courses || []).length;
      return { name: a.name, sub: n + " course" + (n === 1 ? "" : "s"), d: hit ? hit[1] : SSU2_ICON_ELSE, bg: SSU2_TONES[i % SSU2_TONES.length][0], fg: SSU2_TONES[i % SSU2_TONES.length][1] };
    }),
    acadNoteShow: !acadN,
    acadNote: discLoading ? "Loading the academies…" : discFailed ? "The academies are listed with the centres below once they load." : "The course list is being set up.",

    q, hasQ: q !== "", qTrim, onQ: e => setQ(e.target.value), clearQ: () => setQ(""),
    onSearchSubmit: e => e.preventDefault(),
    countText, discLoading, discFailed, discReady: !!disc, retryDisc: loadDisc,
    centresHead: searching ? "Centres" : "Every centre", centreN: centreHits.length, centreTotal: centresAll.length,
    centresNoneShow: !!disc && centresAll.length === 0,
    centresMissShow: centresAll.length > 0 && centreHits.length === 0,
    centresShow: centreHits.length > 0,
    centres: centreHits.map(c => {
      const note = c.full ? "This centre is full for this edition." : c.seatsLeft != null && c.seatsLeft <= 10 ? c.seatsLeft + " place" + (c.seatsLeft === 1 ? "" : "s") + " left" : "";
      return {
        name: c.name, code: c.code, area: c.area || "", tagline: c.tagline || "", color: c.color || "#0c1432",
        hasCourses: (c.courses || []).length > 0, courseText: (c.courses || []).join(" · "),
        note, noteC: c.full ? "#8f2d12" : "#6b4b00",
        href: "/centres/" + c.slug, canApply: !c.full, apply: () => apply({ centre: c.name }),
      };
    }),
    coursesHead: searching ? "Courses" : "What you can learn",
    courseN: academyHits.reduce((n, a) => n + a.courses.length, 0),
    coursesMissShow: !!disc && academyHits.length === 0,
    coursesMiss: searching ? "No course matches “" + qTrim + "”." : "The course list is being set up.",
    coursesShow: academyHits.length > 0,
    academyHits: academyHits.map(a => ({
      name: a.name,
      courses: a.courses.map(c => {
        const where = teaching(c);
        return {
          name: c,
          where: where.length ? "at " + where.slice(0, 3).map(x => x.name).join(", ") + (where.length > 3 ? " and " + (where.length - 3) + " more" : "") : "Centres to be confirmed",
          whereC: where.length ? "#3a3a40" : "#5d5d63",
          apply: () => apply({ track: c, centre: where[0] ? where[0].name : "" }),
        };
      }),
    })),

    facsShow: facs.length > 0,
    facs: facs.map(([id, l]) => {
      const p = id === on;
      return { l, pressed: p ? "true" : "false", bg: p ? "#0b0b0c" : "#fff", bd: p ? "#0b0b0c" : "#e2e2df", fg: p ? "#fff" : "#0b0b0c", onClick: () => setTrack(id) };
    }),
    classLoading: !cohort && !cohortErr,
    classFailed: !cohort && cohortErr, retryClass: loadClass,
    classNoteShow: !!classNote, classNote, classResetShow: classReset,
    resetClass: () => { setTrack("all"); setQ(""); },
    classShow: shown.length > 0,
    kids: shown.map(m => {
      const name = m.name || ("@" + (m.handle || "participant"));
      const photo = m.photo ? nggImg(m.photo, "avatar") : "";
      const stars = m.stars || 0;
      return {
        href: m.handle ? "/s/" + encodeURIComponent(m.handle) : "/s-status",
        shown: name, ini: (name.replace("@", "")[0] || "?").toUpperCase(),
        photo, noPhoto: !photo, fac: m.faculty || "Participant",
        foot: [m.centre, stars + " star" + (stars === 1 ? "" : "s")].filter(Boolean).join(" · "),
      };
    }),
    moreShow: hidden > 0 || (showAll && on === "all" && !searching && pool.length > 8),
    moreLabel: hidden > 0 ? "Show " + hidden + " more participant" + (hidden === 1 ? "" : "s") : "Show fewer",
    onMore: () => setShowAll(s => !s),

    bandTitle, bandText,
  };
  return SummerV2View(v);
}
