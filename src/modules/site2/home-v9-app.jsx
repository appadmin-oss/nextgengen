/* ============================================================================
   The public home page (redesign v2, docs/design/site/home-v9.dc.html):
   the controller that builds `v` for HomeV9View from real data.

   The design arrived as a demo: invented members ("Zara", "Kemi"), a stats
   strip of round numbers, a "Week 7 of 12" that never moved, three events in
   November, a centre finder over five states the programme is not in. Each of
   those is now either read from the record or not drawn:

   | Design demo                     | Now                                                  |
   |---------------------------------|------------------------------------------------------|
   | 1,284 members · 2,000 centres … | public.stats + the centres directory; a tile with no |
   |                                 | figure is dropped, the strip goes if none have one   |
   | "312 members now" per stage     | participants / Club / graduates counts, or no count  |
   | Finder over Lagos/Abuja/Kano    | the real centres; Summer dates from the live edition;|
   |                                 | the Club's meeting day and the next real date        |
   | Anchor "Week 7 of 12"           | the running intake's week and its anchor (Admin →   |
   |                                 | Anchor), or the next intake's start date             |
   | Genius of the week "Zara"       | the member mentors starred most this week, named     |
   |                                 | only where a guardian consented (public.leaderboard) |
   | Made at NGG (three invented)    | the community showcase, shared with consent; hidden  |
   |                                 | when there is nothing to show                        |
   | Testimonials (eight invented)   | published testimonials; hidden when there are none   |
   | Events in November              | published public events, with a real calendar file   |
   | Journal posts                   | published posts, opened at /blog?post=<slug>         |
   | Quote of the week               | the site's own QuoteOfWeek (recorded clips, share    |
   |                                 | card), dropped in through <dc-import name="Qow">     |
   | "Next session in N days"        | the running session's next Saturday, or the next     |
   |                                 | session's start                                      |
   | Newsletter "You're in!"         | public.newsletter, with its failures said            |
   ========================================================================== */

const HV9_TAG = { Discover: ["#f5b026", "#0c1432"], Belong: ["#d0ff3a", "#0c1432"], Lead: ["#ff5a3c", "#0c1432"], Steward: ["#0c1432", "#fff"] };
const HV9_PHOTO = {
  class: "/assets/photos-v2/class.jpg", studio: "/assets/photos-v2/studio.jpg", code: "/assets/photos-v2/code.jpg",
  group: "/assets/photos-v2/group.jpg", art: "/assets/photos-v2/art.jpg", film: "/assets/film/poster-v6.jpg",
};
/* The four stages of the pathway. Programme content, not data: the counts are. */
const HV9_STAGES = [
  { code: "01", title: "Summer School", age: "10–17", tag: "Discover", stat: "participants", noun: "in it now", desc: "Short discovery groups across music, tech, media, leadership, arts, public speaking and enterprise.", gets: ["A graduation showcase", "A profile badge", "A recommendation into the Club"], img: HV9_PHOTO.class, alt: "A Summer School class at work" },
  { code: "02", title: "The Club", age: "12–17", tag: "Belong", stat: "ngg", noun: "members now", desc: "The core teen society. A Genius ID, a profile page, weekly missions, skill badges and levels, every Saturday.", gets: ["Genius ID card", "Weekly missions", "Skill badges and levels"], img: HV9_PHOTO.studio, alt: "Club members in the studio on a Saturday" },
  { code: "03", title: "Next Generation Vanguard", age: "15–19", tag: "Lead", stat: "graduatedNgg", noun: "in the Vanguard", desc: "The acting leadership class. Mentor younger members, lead teams, run projects and represent Afrovanguard in public.", gets: ["A mentee group", "A project to own", "Public representation"], img: HV9_PHOTO.group, alt: "Vanguard members leading a team" },
  { code: "04", title: "Full Afrovanguard", age: "18+", tag: "Steward", stat: "graduatedVanguard", noun: "graduates", desc: "Advanced leadership and cultural responsibility. The graduating class of the movement.", gets: ["Cultural stewardship", "Movement strategy", "A lifetime class"], img: HV9_PHOTO.art, alt: "Afrovanguard graduates at work" },
];
const HV9_TRACKS = [
  ["ph-fill ph-music-notes", "Music", "Producers, vocalists, instrumentalists.", "#f5b026", "#0c1432", "A beat or an original song", HV9_PHOTO.studio],
  ["ph ph-code", "Tech", "Code, hardware, AI literacy, robotics.", "#d0ff3a", "#0c1432", "An app, a gadget or a robot", HV9_PHOTO.code],
  ["ph-fill ph-film-slate", "Media", "Film, podcasting, photography, editing.", "#ff5a3c", "#fff", "A short film or a podcast", HV9_PHOTO.film],
  ["ph-fill ph-flag-banner", "Leadership", "Decisions, ethics, team dynamics.", "#1d2a5c", "#fff", "A team project you led", HV9_PHOTO.group],
  ["ph-fill ph-palette", "Arts", "Visual art, design, fashion, craft.", "#b07cff", "#0c1432", "A collection or a design", HV9_PHOTO.art],
  ["ph-fill ph-microphone-stage", "Public Speaking", "Voice, rhetoric, storytelling on stage.", "#fbf7ed", "#0c1432", "A speech in front of the whole centre", HV9_PHOTO.class],
  ["ph-fill ph-globe-hemisphere-east", "Community Intelligence", "Civic literacy, fieldwork, social fluency.", "#5fd08a", "#0c1432", "A field report on your community", HV9_PHOTO.group],
  ["ph-fill ph-storefront", "Entrepreneurship", "From idea to revenue. Build, sell, learn.", "#ffd680", "#0c1432", "A product you price and sell", HV9_PHOTO.art],
];
const HV9_AGES = ["10–11", "12–14", "15–17", "18+"];
const HV9_INTERESTS = { Music: "Creative & Performing Arts", Tech: "Technology & Applied Engineering", Media: "Media & Content Strategy", Speaking: "Public Speaking", Art: "Creative Arts", Business: "Business Strategy & Operations" };
const HV9_GALLERY = [
  [HV9_PHOTO.group, "A Saturday, together"], [HV9_PHOTO.code, "Coding"], [HV9_PHOTO.art, "Art"],
  [HV9_PHOTO.studio, "In the studio"], [HV9_PHOTO.class, "In class"], [HV9_PHOTO.film, "On film"],
];
const HV9_GAL_TINT = [["#ff5a3c", "#fdeaea"], ["#d0ff3a", "#f1f5df"], ["#b07cff", "#f1ecff"], ["#f5b026", "#fdf2d8"], ["#5fd08a", "#e8f5ec"], ["#1d2a5c", "#eef0ff"]];
const HV9_EV_TINT = [["#fdeaea", "#a12a2a"], ["#fdf2d8", "#6b4b00"], ["#e8f5ec", "#17663a"]];
const HV9_POST_TINT = [["#fdf2d8", "#6b4b00"], ["#e8f5ec", "#17663a"], ["#f1ecff", "#5a3aa0"]];
const HV9_MANIFESTO = [["Build", "Talent."], ["Build", "Character."], ["Build", "Africa."], ["Not", "everybody", "is", "ready."], ["We", "are."]];
const HV9_NUM_WORD = ["No", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine", "Ten"];

function hv9Read(key, fallback) { try { const v = JSON.parse(localStorage.getItem(key) || "null"); return v && typeof v === "object" ? v : fallback; } catch (_) { return fallback; } }
function hv9Write(key, v) { try { localStorage.setItem(key, JSON.stringify(v)); } catch (_) {} }
function hv9Date(iso, opts) { if (!iso) return ""; const d = new Date(String(iso).length <= 10 ? iso + "T12:00:00" : iso); if (isNaN(d)) return ""; try { return d.toLocaleDateString("en-GB", opts || { day: "numeric", month: "long", year: "numeric" }); } catch (_) { return d.toDateString(); } }
function hv9Initials(name) { const w = String(name || "").replace(/^(Mrs?\.|Ms\.|Dr\.)\s+/i, "").trim().split(/\s+/).filter(Boolean); return w.length ? (w[0][0] + (w.length > 1 ? w[w.length - 1][0] : "")).toUpperCase() : "·"; }

/* The next day a centre meets, from its meeting days ("Saturdays", "Sat & Sun"). */
function hv9NextMeeting(meetDays) {
  const names = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"];
  const txt = String(meetDays || "").toLowerCase();
  const days = names.map((n, i) => txt.includes(n) ? i : -1).filter(i => i >= 0);
  const want = days.length ? days : [6];
  const lag = s2LagosNow();
  for (let k = 1; k <= 7; k++) { const d = new Date(lag); d.setDate(d.getDate() + k); if (want.includes(d.getDay())) return d; }
  return null;
}

/* A calendar file for one event: its real date and time, its real place. */
function hv9Ics(e) {
  const stamp = (iso) => { const d = new Date(iso); return isNaN(d) ? "" : d.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, ""); };
  const start = stamp(e.startAt), end = stamp(e.endAt || e.startAt);
  if (!start) return;
  const esc = (t) => String(t || "").replace(/[\\;,]/g, m => "\\" + m).replace(/\n/g, "\\n");
  const ics = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//NGG//Events//EN", "BEGIN:VEVENT", "UID:" + esc(e.eventId) + "@ngg", "DTSTAMP:" + stamp(new Date().toISOString()),
    "DTSTART:" + start, "DTEND:" + end, "SUMMARY:" + esc(e.title), "LOCATION:" + esc([e.location, e.centre].filter(Boolean).join(", ")), "END:VEVENT", "END:VCALENDAR"].join("\r\n");
  try {
    const u = URL.createObjectURL(new Blob([ics], { type: "text/calendar" }));
    const a = document.createElement("a"); a.href = u; a.download = String(e.title || "event").replace(/[^a-z0-9]+/gi, "-").toLowerCase() + ".ics";
    document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 4000);
  } catch (_) {}
}

/* Every read the page makes, in parallel, each one free to fail on its own:
   a section whose data did not arrive is not drawn, and nothing else waits. */
function useHv9Data() {
  const [d, setD] = React.useState({});
  React.useEffect(() => {
    let alive = true;
    const put = (k, p) => p.then(r => { if (alive) setD(s => ({ ...s, [k]: r })); }).catch(() => { if (alive) setD(s => ({ ...s, [k]: { ok: false, failed: true } })); });
    const P = NGGApi.public;
    put("stats", P.stats());
    put("session", P.session());
    put("centres", P.centres());
    put("summer", P.summer());
    put("anchor", P.anchorContent());
    put("board", P.leaderboard(50));
    put("events", P.events());
    put("posts", P.posts());
    put("voices", P.testimonials());
    put("made", P.communityShowcase());
    return () => { alive = false; };
  }, []);
  return d;
}

function HomeV9Page({ setPage }) {
  const rootRef = React.useRef(null);
  const ctaRef = React.useRef(null);
  const D = useHv9Data();
  const w = useS2Width(rootRef);
  const L = s2Layout(w);
  const reduce = s2Reduce();
  const news = useS2Newsletter("home");

  const saved = React.useMemo(() => hv9Read("ngg.start", {}), []);
  const [age, setAge] = React.useState(() => (saved.age >= 0 && saved.age <= 3 ? saved.age : 1));
  const [interest, setInterest] = React.useState(() => (HV9_INTERESTS[saved.interest] ? saved.interest : "Tech"));
  const [centreSlug, setCentreSlug] = React.useState(() => (typeof saved.centre === "string" ? saved.centre : ""));
  const [trk, setTrk] = React.useState(0);
  const [cur, setCur] = React.useState(0);
  const [frac, setFrac] = React.useState(0);
  const [fin, setFin] = React.useState(false);
  const [ctaIn, setCtaIn] = React.useState(false);
  const [qf, setQf] = React.useState("All");
  const [qStop, setQStop] = React.useState(false);
  const [qHover, setQHover] = React.useState(false);
  React.useEffect(() => { hv9Write("ngg.start", { age, interest, centre: centreSlug }); }, [age, interest, centreSlug]);

  const stats = (D.stats && D.stats.stats) || null;
  const session = D.session && D.session.ok !== false ? D.session : null;
  const curSession = session && session.current, nextSession = session && session.next;
  const centres = (D.centres && D.centres.centres) || [];
  const summer = D.summer && D.summer.edition ? D.summer : null;
  const weeksContent = (D.anchor && D.anchor.content && D.anchor.content.weeks) || [];
  const board = (D.board && D.board.leaderboard) || [];
  const events = (D.events && D.events.events) || [];
  const posts = ((D.posts && D.posts.posts) || []).filter(p => p.kind !== "promo");
  const voices = (D.voices && D.voices.testimonials) || [];
  const made = ((D.made && D.made.showcase) || []).filter(m => (m.mediaType === "image" && m.mediaUrl) || m.mediaPoster);

  useSite2Chrome(rootRef, [!!stats, events.length, posts.length, voices.length, made.length, board.length]);

  /* The "Somebody is." line writes itself once it is on screen. */
  React.useEffect(() => {
    const el = ctaRef.current;
    if (!el || reduce || !("IntersectionObserver" in window)) { setCtaIn(true); return undefined; }
    const io = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { setCtaIn(true); io.disconnect(); } }), { threshold: 0.6 });
    io.observe(el);
    return () => io.disconnect();
  }, []);

  /* The pathway's stacked cards and the manifesto, both measured from the
     window's scroll; one listener, one frame at a time. */
  React.useEffect(() => {
    const root = rootRef.current;
    if (!root) return undefined;
    let q = 0;
    const pinTop = (i) => (root.clientWidth < 1000 ? 124 : 104) + i * 14;
    const tick = () => {
      q = 0;
      const vh = window.innerHeight;
      const cards = [...root.querySelectorAll("[data-card]")], inners = [...root.querySelectorAll("[data-inner]")];
      if (cards.length) {
        let c = 0, f = 0;
        cards.forEach((el, i) => { if (el.getBoundingClientRect().top <= pinTop(i) + 2) c = i; });
        const nxt = cards[c + 1];
        if (nxt) { const top = nxt.getBoundingClientRect().top, p0 = pinTop(c + 1); f = Math.max(0, Math.min(1, (vh - top) / (vh - p0))); }
        const last = inners[inners.length - 1];
        const done = c === cards.length - 1 && !!last && last.getBoundingClientRect().bottom < vh * 0.8;
        if (!reduce) inners.forEach((el, i) => { let s = 1; if (i < c) s = 1 - 0.04 * (c - i); if (i === c && nxt) s = 1 - 0.04 * f; el.style.transform = "scale(" + s.toFixed(4) + ")"; });
        setCur(c); setFrac(Math.round(f * 20) / 20); setFin(done);
      }
      const mn = root.querySelector("[data-mani]");
      if (mn) {
        const r = mn.getBoundingClientRect();
        const p = reduce ? 1 : Math.max(0, Math.min(1, (-r.top + vh * 0.15) / Math.max(1, r.height - vh * 0.85)));
        const ws = mn.querySelectorAll("[data-w]"), N = ws.length;
        ws.forEach((x, i) => {
          const k = Math.max(0, Math.min(1, p * (N + 1) - i));
          x.style.color = k >= 1 ? "#0b0b0c" : "rgba(11,11,12," + (0.14 + k * 0.86).toFixed(3) + ")";
          x.style.transform = k < 1 ? "translateY(" + ((1 - k) * 0.12).toFixed(3) + "em)" : "none";
          const bar = x.querySelector("[data-bar]"); if (bar) bar.style.transform = "scaleX(" + (k >= 1 ? 1 : 0) + ")";
        });
      }
    };
    const onScroll = () => { if (!q) { q = 1; requestAnimationFrame(tick); } };
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    tick();
    return () => { window.removeEventListener("scroll", onScroll); window.removeEventListener("resize", onScroll); };
  }, []);

  const mobile = L.mobile, narrow = L.narrow;
  const scrollToId = (id) => { const el = document.getElementById(id); if (el) window.scrollTo({ top: el.getBoundingClientRect().top + window.scrollY - 72, behavior: reduce ? "auto" : "smooth" }); };
  const scrollToCard = (i) => {
    const root = rootRef.current; const c = root && root.querySelectorAll("[data-card]")[i]; if (!c) return;
    const ol = c.parentElement; const kids = [...ol.children]; let off = 0;
    for (let k = 0; k < i; k++) off += kids[k].offsetHeight + parseFloat(getComputedStyle(ol).rowGap || 0);
    const y = ol.getBoundingClientRect().top + window.scrollY + off - ((root.clientWidth < 1000 ? 124 : 104) + i * 14) + (i ? 4 : 0);
    window.scrollTo({ top: y, behavior: reduce ? "auto" : "smooth" });
  };

  /* ── Hero ─────────────────────────────────────────────────────────────── */
  const up = (txt, d0, step) => [...txt].map((ch, i) => React.createElement("span", { key: i, style: { display: "inline-block", whiteSpace: "pre", animation: reduce ? "none" : "ngUp .8s cubic-bezier(.2,.8,.2,1) both", animationDelay: (d0 + i * step) + "s" } }, ch));
  const line = (txt, d0, k) => { let off = 0; const ws = txt.split(" "); return React.createElement("span", { key: k, "aria-hidden": true, style: { display: "block", overflow: "hidden", paddingBottom: ".08em" } }, ws.map((wd, wi) => { const d = d0 + off * 0.022; off += wd.length + 1; return React.createElement(React.Fragment, { key: wi }, React.createElement("span", { style: { display: "inline-block", whiteSpace: "nowrap" } }, up(wd, d, 0.022)), wi < ws.length - 1 ? " " : null); })); };
  const headline = React.createElement(React.Fragment, null, line("Africa’s next geniuses", 0, "a"),
    React.createElement("span", { key: "b", "aria-hidden": true, style: { display: "block", paddingBottom: ".08em" } },
      React.createElement("span", { style: { position: "relative", display: "inline-block" } },
        React.createElement("span", { style: { display: "inline-block", animation: reduce ? "none" : "ngWord .6s cubic-bezier(.2,.8,.2,1) .55s both" } }, "lead"),
        React.createElement("span", { "aria-hidden": true, style: { position: "absolute", left: ".02em", right: ".02em", bottom: ".02em", height: ".09em", borderRadius: "999px", background: "#f5b026", transformOrigin: "0 50%", animation: reduce ? "none" : "ngBar .7s cubic-bezier(.2,.8,.2,1) .75s both" } })),
      React.createElement("span", { style: { display: "inline-block", animation: reduce ? "none" : "ngUp .8s cubic-bezier(.2,.8,.2,1) .5s both" } }, " here.")));
  const ctaWord = React.createElement("span", { "aria-hidden": true, style: { display: "block", overflow: "hidden", paddingBottom: ".06em" } }, ctaIn || reduce ? up("Somebody is.", 0, 0.035) : React.createElement("span", { style: { opacity: 0 } }, "Somebody is."));

  /* The badge says what is true right now: a session running, one tomorrow,
     applications open, or simply where to start. */
  const lag = s2LagosNow(); const dow = lag.getDay(), hr = lag.getHours() + lag.getMinutes() / 60;
  const running = !!(curSession && curSession.isActive);
  const live = running && dow === 6 && hr >= 10 && hr < 14, eve = running && (dow === 5 || (dow === 6 && hr < 10));
  const nCentres = centres.length;
  const summerOpen = summer && summer.edition.applyState === "open";
  let heroBadge = "Find a centre near you", badgeGo = () => s2Navigate("/centres");
  if (live) heroBadge = "Live now · sessions running" + (nCentres ? " at " + nCentres.toLocaleString("en") + (nCentres === 1 ? " centre" : " centres") : "");
  else if (eve) heroBadge = (dow === 5 ? "Tomorrow" : "Today") + ", 10:00 · find a centre near you";
  else if (summerOpen) { heroBadge = "Summer School " + (summer.edition.year || "") + " applications are open"; badgeGo = () => goApply(setPage, "summer"); }
  else if (nextSession && sessionDaysToStart(nextSession) > 0) { const n = sessionDaysToStart(nextSession); heroBadge = sessionLabel(nextSession, "The next session") + " starts in " + n + (n === 1 ? " day" : " days"); badgeGo = () => goApply(setPage, "anchor"); }

  const statRows = [
    [stats && (stats.communityMembers || stats.activeMembers), "members"],
    [nCentres, nCentres === 1 ? "centre" : "centres"],
    [stats && stats.missionsVerified, "missions verified"],
    [stats && stats.mentors, "volunteer mentors"],
  ].filter(s => s[0] > 0).map(s => ({ n: s[0], suf: "", v: (reduce ? s[0].toLocaleString("en") : "0"), l: s[1] }));

  /* ── Pathway ──────────────────────────────────────────────────────────── */
  const stages = HV9_STAGES.map((s, i) => {
    const n = stats ? +stats[s.stat] || 0 : 0;
    return { code: s.code, title: s.title, tag: s.tag, desc: s.desc, gets: s.gets, img: s.img, alt: s.alt,
      meta: "Ages " + s.age + (n > 0 ? " · " + n.toLocaleString("en") + " " + s.noun : ""),
      top: ((w < 1000 ? 124 : 104) + i * 14) + "px", chipBg: HV9_TAG[s.tag][0], chipFg: HV9_TAG[s.tag][1] };
  });
  const rail = HV9_STAGES.map((s, i) => { const done = i < cur || (fin && i === HV9_STAGES.length - 1), on = i === cur && !done; return { code: s.code, tag: s.tag, bg: done ? "#0b0b0c" : "#fff", ring: done || on ? "#0b0b0c" : "#d6d6d3", fg: done ? "#fff" : "#0b0b0c", icon: done ? "ph ph-check" : on ? "ph ph-circle-fill" : "ph ph-circle", fw: on ? 600 : 500, lc: on || done ? "#0b0b0c" : "#6b6b72", seg: done || on ? "#0b0b0c" : "#e2e2df", onClick: () => scrollToCard(i) }; });
  const railFill = (fin ? 100 : (cur + frac) / (HV9_STAGES.length - 1) * 100) + "%";

  /* ── Tracks ───────────────────────────────────────────────────────────── */
  const tracks = HV9_TRACKS.map((t, k) => { const on = k === trk; return { icon: t[0], l: t[1], on, rowBg: on ? "#f4f4f3" : "transparent", fw: on ? 600 : 500, fg: on ? "#0b0b0c" : "#5d5d63", chip: on ? t[3] : "#f1f1ef", chipFg: on ? t[4] : "#5d5d63", showArrow: on && !mobile, onClick: () => setTrk(k) }; });
  const tt = HV9_TRACKS[trk];
  const trkV = { l: tt[1], s: tt[2], n: String(trk + 1).padStart(2, "0"), bg: tt[3], fgc: tt[4], img: tt[6], alt: tt[1] + " at NGG", rows: [{ l: "You make", v: tt[5] }, { l: "Showcase", v: "End of term, in public" }] };

  /* ── Where would you begin? Over the real centres. ────────────────────── */
  const pill = on => ({ on, bg: on ? "#fff" : "transparent", sh: on ? "0 1px 2px rgba(11,11,12,.12)" : "none", fg: on ? "#0b0b0c" : "#5d5d63" });
  const centre = centres.find(c => c.slug === centreSlug) || centres[0] || null;
  const qs = [
    { l: "Age", opts: HV9_AGES.map((l, i) => Object.assign({ l, onClick: () => setAge(i) }, pill(age === i))) },
    { l: "Lights up about", opts: Object.keys(HV9_INTERESTS).map(l => Object.assign({ l, onClick: () => setInterest(l) }, pill(interest === l))) },
  ];
  if (centres.length) qs.push({ l: "Nearest centre", opts: centres.map(c => Object.assign({ l: c.name, onClick: () => setCentreSlug(c.slug) }, pill(centre && centre.slug === c.slug))) });
  const track = HV9_INTERESTS[interest];
  const summerHere = summer && centre ? summer.centres.find(c => c.slug === centre.slug || c.name === centre.name) : null;
  const meets = centre ? [centre.meetDays, centre.meetTime].filter(Boolean).join(", ") : "";
  const nextVisit = centre ? hv9NextMeeting(centre.meetDays) : null;
  let res;
  if (age === 0) {
    const ed = summer && summer.edition;
    const when = !ed || !ed.startDate ? "Dates to be announced"
      : hv9Date(ed.startDate, { day: "numeric", month: "long", year: "numeric" }) + (ed.applyState === "open" ? ", applications open now" : ed.applyState === "not_yet" && ed.applyOpensAt ? ", applications open " + hv9Date(ed.applyOpensAt, { day: "numeric", month: "long" }) : ed.applyState === "closed" ? ", applications closed" : "");
    const where = summerHere ? summerHere.name + (summerHere.area ? " · " + summerHere.area : "") + (summerHere.full ? " · full this edition" : summerHere.seatsLeft != null ? " · " + summerHere.seatsLeft + " places left" : "")
      : summer && summer.centres.length ? "Runs at " + summer.centres.slice(0, 3).map(c => c.name).join(", ") + (summer.centres.length > 3 ? " and more" : "") : (centre ? centre.name : "A centre near you");
    res = { code: "Stage 01", tag: "Discover", title: "Summer School", rows: [["Track", track], ["Where", where], ["Starts", when]], cta: "Apply for Summer School", go: () => goApply(setPage, "summer", { centre: summerHere ? summerHere.name : "", track }) };
  } else if (age === 3) {
    res = { code: "Stage 04", tag: "Steward", title: "Mentor with us", rows: [["Track", track], ["Where", centre ? centre.name + (meets ? ", " + meets : "") : "A centre near you"], ["Next", "A safeguarding check, then a first shift"]], cta: "Volunteer as a mentor", go: () => s2Navigate("/ngg-volunteer") };
  } else {
    res = { code: "Stage 02", tag: "Belong", title: "The Club", rows: [["Track", track], ["Where", centre ? centre.name + (meets ? ", " + meets : "") : "A centre near you"],
      age === 2 ? ["Then", "The Vanguard, once ready to lead"] : ["Next session", nextVisit ? s2DayLabel(nextVisit) : "Every Saturday"]], cta: "Apply to the Club", go: () => goApply(setPage, "anchor", { centre: centre ? centre.name : "", track }) };
  }
  const resV = { go: res.go, code: res.code, tag: res.tag, title: res.title, rows: res.rows.map(r => ({ l: r[0], v: r[1] })), cta: res.cta, chipBg: HV9_TAG[res.tag][0], chipFg: HV9_TAG[res.tag][1],
    centresHref: centre ? "/centres/" + encodeURIComponent(centre.slug) : "/centres",
    centresL: centre ? "See " + centre.name + "’s page" : "See every centre" };

  /* ── Anchor: the intake that is running, or the next. ────────────────── */
  const wk = (n) => weeksContent[Math.max(0, Math.min(weeksContent.length - 1, n))] || null;
  let anc;
  if (curSession) {
    const total = curSession.totalWeeks || 12, W = Math.max(1, Math.min(total, curSession.weekOf || 1)), c = wk(W - 1);
    anc = { label: "Current intake · " + sessionLabel(curSession, "this session"), weekL: "Week " + W + " of " + total, n: String(W).padStart(2, "0"), title: c ? c.title : "This week’s anchor", focus: c ? c.focus + " This week’s anchor mission." : "This week’s anchor mission.", live: true, aria: total + " weeks, week " + W + " in progress", cta: nextSession ? "Join the " + sessionLabel(nextSession, "next") + " intake" : "Apply for the next intake", total, W };
  } else if (nextSession) {
    const c = wk(0);
    anc = { label: "Next intake · " + sessionLabel(nextSession, "next session"), weekL: nextSession.startDate ? "Starts " + hv9Date(nextSession.startDate, { day: "numeric", month: "long" }) : "Twelve weeks", n: "01", title: c ? c.title : "Week one", focus: c ? "Week one’s anchor: " + c.focus : "", live: false, aria: (nextSession.totalWeeks || 12) + " weeks, not started yet", cta: "Join the " + sessionLabel(nextSession, "next") + " intake", total: nextSession.totalWeeks || 12, W: 0 };
  } else {
    const c = wk(0);
    anc = { label: "Anchor Twelve", weekL: "Twelve weeks", n: "01", title: c ? c.title : "Week one", focus: c ? "Week one’s anchor: " + c.focus : "", live: false, aria: "Twelve weeks", cta: "Apply to join", total: 12, W: 0 };
  }
  const weeks = Array.from({ length: anc.total }, (_, i) => { const n = i + 1, done = n < anc.W, now = n === anc.W; return { t: "Week " + n + (done ? " · done" : now ? " · this week" : ""), bg: done ? "#0b0b0c" : now ? "#f5b026" : "#ececea", anim: now && !reduce ? "ngPulse 2s ease-in-out infinite" : "none" }; });

  /* ── Genius of the week: starred most by mentors this week, named with consent. ── */
  const named = board.filter(m => m.named);
  const starred = named.filter(m => m.starsThisWeek > 0).sort((a, b) => b.starsThisWeek - a.starsThisWeek || b.xp - a.xp)[0];
  const gowM = starred || named.find(m => m.xp > 0) || null;
  const gow = gowM ? {
    ini: (gowM.first || "?").slice(0, 1).toUpperCase(),
    name: gowM.first + (gowM.initial ? " " + gowM.initial : "") + ".",
    meta: (starred ? "This week" : "Top of the board") + (gowM.centre ? " · " + gowM.centre + " centre" : ""),
    line: starred ? gowM.starsThisWeek + (gowM.starsThisWeek === 1 ? " star" : " stars") + " from mentors this week" + (gowM.streak > 1 ? ", on a " + gowM.streak + "-week streak" : "") + "." : "Level " + gowM.level + " and " + gowM.xp.toLocaleString("en") + " XP, earned one Saturday at a time.",
  } : null;
  const gowStats = gowM ? [[gowM.starsThisWeek, "stars this week"], [gowM.streak, "week streak"], [gowM.level, "level"]].filter(s => s[1] === "level" || s[0] > 0).map(s => ({ v: String(s[0]), l: s[1] })) : [];

  /* ── Made at NGG: the showcase. ─────────────────────────────────────── */
  const works = made.slice(0, 3).map(m => {
    const title = String(m.body || "").replace(/\s+/g, " ").trim();
    const short = title.length > 70 ? title.slice(0, 68).replace(/\s+\S*$/, "") + "…" : title;
    return { type: (m.channel && m.channel.name) || (m.mediaType === "video" ? "Video" : "Picture"), title: short || "Shared at NGG", by: [m.author, m.channel && m.channel.name].filter(Boolean).join(" · "),
      img: m.mediaType === "image" ? m.mediaUrl : m.mediaPoster, alt: m.altText || short || "Work shared at NGG" };
  });

  /* ── Gallery ──────────────────────────────────────────────────────────── */
  const gallery = HV9_GALLERY.map((g, i) => ({ img: g[0], cap: g[1], dot: HV9_GAL_TINT[i][0], bg: HV9_GAL_TINT[i][1], col: mobile ? "auto" : (i === 0 ? "span 2" : "auto"), row: mobile ? "auto" : (i === 0 ? "span 2" : "auto") }));
  const galTitle = nCentres ? (nCentres <= 10 ? HV9_NUM_WORD[nCentres] : nCentres.toLocaleString("en")) + (nCentres === 1 ? " centre" : " centres") + ". One generation showing up." : "One generation showing up.";
  const galSub = nCentres > 1 ? "Every centre runs the same Saturday. This is what the room looks like." : "This is what the room looks like on a Saturday.";

  /* ── Voices ───────────────────────────────────────────────────────────── */
  const kindOf = t => /parent|guardian/i.test(t.role || "") ? "Parents" : /mentor|instructor/i.test(t.role || "") ? "Mentors" : "Members";
  const kinds = ["Members", "Parents", "Mentors"].filter(k => voices.some(t => kindOf(t) === k));
  const qfOn = qf === "All" || kinds.includes(qf) ? qf : "All";
  const QF = voices.filter(t => qfOn === "All" || kindOf(t) === qfOn);
  const QL = QF.length && QF.length < 4 ? QF.concat(QF, QF).slice(0, Math.max(4, QF.length)) : QF;
  const accents = ["#d0ff3a", "#ff5a3c", "#f5b026", "#b07cff", "#5fd08a"];
  const quotes = QL.concat(QL).map((t, i) => ({ n: t.from, r: t.role, t: "“" + t.q + "”", c: accents[i % accents.length], bg: "#f1f1ef", ini: hv9Initials(t.from) }));
  const qTabs = ["All"].concat(kinds.length > 1 ? kinds : []).map(l => { const on = l === qfOn; return { l, n: String(l === "All" ? voices.length : voices.filter(t => kindOf(t) === l).length), on, bg: on ? "#0c1432" : "transparent", fg: on ? "#fff" : "#3a3a40", onClick: () => setQf(l) }; });
  const qStopped = qStop || reduce;

  /* ── Events and the journal ──────────────────────────────────────────── */
  const evs = events.slice(0, 3).map((e, i) => {
    const d = new Date(e.startAt); const ok = !isNaN(d);
    const time = ok ? d.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", timeZone: "Africa/Lagos" }) : "";
    return { m: ok ? d.toLocaleDateString("en-GB", { month: "short", timeZone: "Africa/Lagos" }) : "", d: ok ? d.toLocaleDateString("en-GB", { day: "2-digit", timeZone: "Africa/Lagos" }) : "", t: e.title,
      s: [e.location || e.centre, time].filter(Boolean).join(" · "), bg: HV9_EV_TINT[i % 3][0], fg: HV9_EV_TINT[i % 3][1], onClick: () => hv9Ics(e) };
  });
  const evFailed = !!(D.events && D.events.failed);
  const postsV = posts.slice(0, 3).map((p, i) => ({ tag: p.category || (p.kind === "news" ? "News" : "Journal"), t: p.title, m: hv9Date(p.publishAt, { day: "numeric", month: "short", year: "numeric" }),
    img: p.coverUrl || (typeof blogCover === "function" ? blogCover(i, 360, 270) : HV9_PHOTO.class), href: "/blog?post=" + encodeURIComponent(p.slug || p.postId), bg: HV9_POST_TINT[i % 3][0], fg: HV9_POST_TINT[i % 3][1] }));

  /* ── Footer: the next Saturday, or the next session's first day ───────── */
  let nextL1 = "Next session in ", nextN = "", nextL2 = " days";
  if (!curSession && nextSession && sessionDaysToStart(nextSession) > 7) { const n = sessionDaysToStart(nextSession); nextN = String(n); nextL1 = sessionLabel(nextSession, "The next session") + " starts in "; nextL2 = n === 1 ? " day" : " days"; }
  else { const ns = s2NextSaturday(); if (ns.today) { nextL1 = "Next session "; nextN = "today"; nextL2 = ""; } else { nextN = String(ns.days); nextL2 = ns.days === 1 ? " day" : " days"; } }

  let wi = 0; const mani = [];
  HV9_MANIFESTO.forEach((ln, li) => ln.forEach((t, k) => { const last = li === HV9_MANIFESTO.length - 1 && k === ln.length - 1; mani.push({ t, i: String(wi++), last: last ? "1" : "0", isLast: last, br: k === ln.length - 1 && (li === 2 || li === 3), c0: reduce ? "#0b0b0c" : "rgba(11,11,12,.14)", bar0: reduce ? "1" : "0" }); }));

  const socials = s2Socials();
  const v = Object.assign({}, L, news, s2CentresLine(centres), {
    scRef: rootRef, ctaRef, headline, ctaWord,
    heroBadge, heroDot: live ? "#5fd08a" : "#f5b026", heroBadgeH: mobile ? "40px" : "32px", heroBadgeGo: badgeGo, heroMinH: mobile ? "auto" : "calc(100vh - 64px)",
    persona: { sub: "Every Saturday at an NGG centre near you, find your craft, make real work and say it out loud, with mentors who don’t let you hide.", cta1: "Join the programme", cta2: "Find where to start", go2: () => scrollToId("start") },
    goApply: () => goApply(setPage, "anchor"), goStart: () => scrollToId("start"), goAnchor: () => goApply(setPage, "anchor"),
    hasStats: statRows.length > 0, stats: statRows,
    stages, rail, railFill, liveStage: "Stage " + HV9_STAGES[cur].code + ", " + HV9_STAGES[cur].title,
    showRail: !narrow, showPill: narrow, pillTop: (mobile ? 72 : 76) + "px", pillL: "Stage " + HV9_STAGES[cur].code + " of 04 · " + HV9_STAGES[cur].tag,
    deckCols: narrow ? "minmax(0, 1fr)" : "180px minmax(0, 1fr)", cardCols: mobile ? "minmax(0, 1fr)" : "minmax(0, 1fr) minmax(0, 1fr)", cardMinH: mobile ? "0" : "min(520px, calc(100vh - 200px))", imgMinH: mobile ? "200px" : "280px",
    tracks, trk: trkV, trkCols: narrow ? "minmax(0, 1fr)" : "280px minmax(0, 1fr)", trkDir: narrow ? "row" : "column", trkOrient: narrow ? "horizontal" : "vertical", trkPanelCols: mobile ? "minmax(0, 1fr)" : "minmax(0, 1fr) minmax(0, 1fr)",
    qs, res: resV, mani, maniH: reduce ? "auto" : "240vh",
    dcImports: { Qow: () => (typeof QuoteOfWeek === "function" ? React.createElement(QuoteOfWeek, { variant: "page" }) : null) },
    anc, weeks,
    gowShow: !!gow, gow: gow || {}, gowStats,
    worksShow: works.length > 0, works,
    gallery, galTitle, galSub, galCols: mobile ? "repeat(2, minmax(0, 1fr))" : "repeat(3, minmax(0, 1fr))", galRow: mobile ? "160px" : "220px",
    voicesShow: quotes.length > 0, quotes, qTabs, qTabPad: mobile ? "11px" : "14px", qDur: (Math.max(QL.length, 1) * 9) + "s", qPlay: qStopped || qHover ? "paused" : "running",
    qPause: () => setQHover(true), qResume: () => setQHover(false), qToggle: () => setQStop(s => !s), qToggleL: qStopped ? "Play testimonials" : "Pause testimonials", qToggleI: qStopped ? "ph ph-play" : "ph ph-pause",
    hasEvents: evs.length > 0, noEvents: evs.length === 0, events: evs,
    eventsNote: evFailed ? "We couldn’t load the calendar just now. Refresh the page to try again." : D.events ? "Nothing on the calendar yet. Open days and showcases are announced here first." : "Loading the calendar…",
    postsShow: postsV.length > 0, posts: postsV,
    nextL1, nextN, nextL2, fcols: s2FootCols(), socials, hasSocials: socials.length > 0,
  });
  return HomeV9View(v);
}
