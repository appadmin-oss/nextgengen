/* ============================================================================
   About (/about) — the NGGC 2040 formation brief, in the redesign.
   The view is compiled from docs/design/site/about-v2.dc.html
   (AboutV2View, prefix sab2); this file builds its values. The route's page
   component is still AboutPage (page-about.jsx), which renders Sab2About.

   Nothing on this page is loaded from the API: the brief is the programme's
   constitution and lives in formation.jsx, which the mentor portal and the
   member dashboard read too. So every list below is bound to formation.jsx,
   never to the design's copy, and there is no loading or error state to
   draw — the data is in the bundle.

   What each of the design's samples became:
     · "Divisions 4", "Goals 6" → the lengths of NGGC_DIVISIONS / NGGC_GOALS;
       "1,000,000 leaders by 2040" → NGGC_VISION_2040 (targetLabel, horizon);
     · the four struck-through "NGGC is not" phrases → NGGC_IS_NOT;
     · the four "Talent without character becomes danger" pairs → NGGC_WITHOUT;
     · Discover / Form / Develop / Deploy / Multiply → NGGC_PHILOSOPHY; the
       four layers → NGGC_LAYERS;
     · the six goal cards → NGGC_GOALS (code, title; the line under each is the
       goal's own item list, or its item and note for goals 04 and 05);
     · the four division cards → NGGC_DIVISIONS (code, name, mandate and the
       full course list, Chess last); the accent and photograph per division
       are presentation, keyed by the division's id (SAB2_DIV_LOOK);
     · "The instructor develops the skill" / "The mentor …", the boundary line
       and the seven mentor questions → NGGC_MENTOR;
     · the courage heading → NGGC_COURAGE_IS_NOT; the five rungs →
       NGGC_COURAGE_LADDER;
     · the pathway → NGGC_PATHWAY;
     · the standard's heading and "Not the music, the coding …" →
       NGGC_REAL_PRODUCT; the fourteen lines → NGGC_STANDARD (the last four,
       "the harder half", in gold);
     · the closing band → NGGC_DECLARATION (refrain, assignment);
     · "Read the 2040 brief" (href="#") → /about#brief, a section added to the
       design: the rest of the brief the old page carried (Vision 2040, chess,
       the mentor's tools, the weekly review, the Anchor Journal, community and
       money, the courage observations, leadership and its test, the member
       record and progression, the declaration), each part a disclosure button
       with aria-expanded / aria-controls, all from formation.jsx. The old
       page's links (Anchor 12, the Anchor book, mentoring, parents, the Club)
       sit inside the parts they belong to.
   ========================================================================== */

/* Presentation only: the design's accent, its badge ink (4.5:1 on that accent) and photograph per division. */
const SAB2_DIV_LOOK = {
  arts:     { acc: "#f5b026", ink: "#0b0b0c", img: "/assets/photos-v2/art.jpg" },
  media:    { acc: "#ff5a3c", ink: "#0b0b0c", img: "/assets/photos-v2/studio.jpg" },
  tech:     { acc: "#17673d", ink: "#ffffff", img: "/assets/photos-v2/code.jpg" },
  business: { acc: "#7c5cd6", ink: "#ffffff", img: "/assets/photos-v2/class.jpg" },
};
const SAB2_WORDS = ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve"];

/* "a", "a, b", "a, b or c" — the brief's own lists read as sentences. */
function sab2Join(xs, last) {
  const a = xs.map(String);
  if (a.length < 2) return a.join("");
  return a.slice(0, -1).join(", ") + " " + (last || "and") + " " + a[a.length - 1];
}
function sab2Cap(t) { t = String(t || ""); return t.charAt(0).toUpperCase() + t.slice(1); }
function sab2Sentence(items) {
  const a = items.map((x, i) => (i ? String(x).toLowerCase() : String(x)));
  return sab2Join(a) + ".";
}
const sab2Items = (xs) => xs.map(t => ({ hasK: false, k: "", t }));
const sab2Group = (label, items, note) => ({ label, items, hasNote: !!note, note: note || "" });

/* The full brief: every part of formation.jsx the editorial sections above
   do not already show. Built once; the data is constant. */
function sab2Chapters() {
  const V = NGGC_VISION_2040, C = NGGC_CHESS, M = NGGC_MENTOR, L = NGGC_LEADERSHIP;
  return [
    { id: "about-vision", title: "Vision " + V.horizon, lead: V.statement,
      groups: [sab2Group("Capable of becoming", sab2Items(V.becoming), V.requirement)] },
    { id: "about-chess", title: "Chess is not just a class", lead: C.framing + " The question after a game is never only “" + C.insufficientQuestion + "”",
      groups: [
        sab2Group("After every game", sab2Items(C.debrief)),
        sab2Group("On the board, in the person", C.mirrors.map(m => ({ hasK: true, k: m.onBoard + " →", t: m.inLife }))),
        sab2Group("What it teaches", sab2Items(C.teaches)),
        sab2Group("The chess dashboard", sab2Items(C.dashboardFields), "A mentor reads it as leadership behaviour, not as a win rate."),
      ] },
    { id: "about-mentor", title: "The mentor’s tools",
      lead: M.distinction.instructor + " " + M.distinction.mentor + " " + M.distinction.example,
      groups: [
        sab2Group("Musing time", sab2Items(NGGC_MUSING.prompts), NGGC_MUSING.rules.join(" · ") + ". " + NGGC_MUSING.purpose),
        sab2Group("Personal timetable", sab2Items(NGGC_TIMETABLE.items), NGGC_TIMETABLE.caution),
        sab2Group("The handover", sab2Items(NGGC_TIMETABLE.progression), "This is leadership formation."),
        sab2Group("Mentoring is not policing", M.says.map(t => ({ hasK: false, k: "", t: "“" + t + "”" })),
          "The mentor is not " + sab2Join(M.isNot, "or") + ". The mentor combines " + sab2Join(M.is.map(x => x.toLowerCase())) + "."),
      ],
      links: [{ href: "/volunteers", label: "Mentor a member" }] },
    { id: "about-weekly-review", title: "The mentor’s weekly review",
      lead: "The questions a mentor should be able to answer for every assigned member, every week.",
      groups: [sab2Group("Every week", NGGC_WEEKLY_REVIEW.map((t, i) => ({ hasK: true, k: (i + 1) + ".", t })))] },
    { id: "about-journal", title: "The Anchor Journal",
      lead: "Weekly, in the member’s own hand. The objective is not to grade writing; it is self-awareness and accountability.",
      groups: [sab2Group("Nine blocks, one question each", NGGC_ANCHOR_JOURNAL.map(b => ({ hasK: true, k: b.label, t: b.q })))],
      links: [{ href: "/anchor", label: "Anchor 12, the flagship" }, { href: "/book", label: "The Anchor book" }] },
    { id: "about-community", title: "Community, dues and fines", lead: NGGC_COMMUNITY.premise + " " + NGGC_COMMUNITY.question,
      groups: [
        sab2Group("Community participation", sab2Items(NGGC_COMMUNITY.marks)),
        sab2Group("Financial responsibility", sab2Items(NGGC_FINANCIAL.obligations), NGGC_FINANCIAL.purpose),
        sab2Group("Where fines apply, so does all of this", sab2Items(NGGC_FINANCIAL.safeguards)),
      ] },
    { id: "about-courage", title: "What the Courage Index scores",
      lead: "Courage is the willingness to do what is right or necessary despite fear, discomfort or pressure. A mark is only ever recorded against something observed.",
      groups: [sab2Group("What a mentor scores against", sab2Items(NGGC_COURAGE_PROMPTS))] },
    { id: "about-leadership", title: "The rational of leadership", lead: L.question + " " + L.philosophy,
      groups: [
        sab2Group("Answers the programme does not accept", sab2Items(L.insufficient.map(a => "“" + a + "”"))),
        sab2Group("What leadership is measured on", L.measures.map(m => ({ hasK: true, k: m.name, t: m.test }))),
      ] },
    { id: "about-leadership-test", title: "The Rational Leadership Test",
      lead: "The questions a mentor returns to until the member can answer them without rehearsing.",
      groups: [sab2Group("Nine questions", NGGC_LEADERSHIP_TEST.map((t, i) => ({ hasK: true, k: (i + 1) + ".", t })))] },
    { id: "about-record", title: "How formation is tracked",
      lead: "Every member has a record, and progression is evidence of formation, never time served.",
      groups: NGGC_MEMBER_DASHBOARD.map(g => sab2Group(g.group, sab2Items(g.fields)))
        .concat(NGGC_PROGRESSION.map(p => sab2Group(p.stage + ": " + p.headline.replace(/\.$/, ""), sab2Items(p.learning)))) },
    { id: "about-declaration", title: "The " + NGGC_VISION_2040.horizon + " declaration", lead: NGGC_DECLARATION.premise,
      groups: [sab2Group("People who", sab2Items(NGGC_DECLARATION.people),
        NGGC_DECLARATION.seed.a + " " + NGGC_DECLARATION.seed.b + " " + NGGC_DECLARATION.assignment)],
      links: [{ href: "/parents", label: "For parents" }, { href: "/club", label: "Inside the Club" }] },
  ];
}

function Sab2About() {
  const rootRef = React.useRef(null);
  const [open, setOpen] = React.useState({});
  useSite2Chrome(rootRef, [open]);

  const chapters = React.useMemo(sab2Chapters, []);
  const V = NGGC_VISION_2040, R = NGGC_REAL_PRODUCT, D = NGGC_DECLARATION, M = NGGC_MENTOR;
  const nNot = NGGC_IS_NOT.length;
  const ladder = NGGC_COURAGE_LADDER;
  const nStd = NGGC_STANDARD.length;

  const v = {
    scRef: rootRef,
    divCount: String(NGGC_DIVISIONS.length),
    goalCount: String(NGGC_GOALS.length),
    visionLabel: V.targetLabel + " leaders by " + V.horizon,
    isNot: NGGC_IS_NOT.map((t, i) => ({ t, sep: i < nNot - 2 ? ", " : i === nNot - 2 ? " or " : "" })),
    pairs: NGGC_WITHOUT,
    steps: NGGC_PHILOSOPHY,
    layersLead: sab2Cap(SAB2_WORDS[NGGC_LAYERS.length] || String(NGGC_LAYERS.length)) + " layers, in order:",
    layers: NGGC_LAYERS,
    goals: NGGC_GOALS.map(g => ({
      code: g.code, title: g.title,
      desc: g.note ? g.items.join(" ") + " " + g.note : sab2Sentence(g.items),
    })),
    divisions: NGGC_DIVISIONS.map(d => {
      const look = SAB2_DIV_LOOK[d.id] || { acc: "#f5b026", ink: "#0b0b0c", img: "/assets/photos-v2/group.jpg" };
      return { acc: look.acc, ink: look.ink, img: look.img, code: d.code, name: d.name, mandate: d.mandate,
        courses: d.courses.filter(c => c !== "Chess").join(", ") };
    }),
    instructorDoes: M.distinction.instructor.replace(/^The instructor\s*/, ""),
    mentorDoes: M.distinction.mentor.replace(/^The mentor\s*/, ""),
    mentorIsNot: "Not " + sab2Join(M.isNot, "or") + ".",
    mentorIs: sab2Cap(sab2Join(M.is.map(x => x.toLowerCase()))) + ".",
    asks: M.asks,
    courageNot: "Courage is not " + sab2Join(NGGC_COURAGE_IS_NOT.map(x => x.toLowerCase()), "or") + ".",
    ladderWord: SAB2_WORDS[ladder.length] || String(ladder.length),
    ladder: ladder.map(r => ({ score: r.score, label: r.label,
      cls: r.score === ladder.length ? "top" : r.score >= 3 ? "on" : "" })),
    pathway: NGGC_PATHWAY,
    productIs: R.is.replace(/ who can be trusted with/, ", trusted with"),
    productNot: "Not the " + sab2Join(R.notThe, "or the").replace(/, /g, ", the ") + ".",
    standard: NGGC_STANDARD.map((t, i) => ({ t, cls: i >= nStd - 4 ? "h" : "" })),
    chapters: chapters.map((c, i) => {
      const on = !!open[c.id];
      return {
        id: c.id, btnId: c.id + "-btn", n: String(i + 1).padStart(2, "0"), title: c.title,
        expanded: on ? "true" : "false", hidden: !on, state: on ? "Hide" : "Read",
        toggle: () => setOpen(o => Object.assign({}, o, { [c.id]: !o[c.id] })),
        hasLead: !!c.lead, lead: c.lead || "", groups: c.groups,
        hasLinks: !!(c.links && c.links.length), links: c.links || [],
      };
    }),
    refrain: D.refrain.join(" "),
    assignment: D.assignment,
  };
  return AboutV2View(v);
}
