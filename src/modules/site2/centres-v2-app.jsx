/* ============================================================================
   Find your centre (/centres) — the redesign's directory of centres.
   The view is compiled from docs/design/site/centres-v2.dc.html
   (CentresV2View, prefix sce2); this file builds its values from real data.
   /centres/<slug> is not in the design: CentresPage (page-centres.jsx) keeps
   drawing the centre's own page, CentreDetail, for it.

   What each of the design's samples became:
     · the search box → a real search form (role="search") over the published
       centres' name, area, code and tagline, filtering as you type; Search
       moves to the list. The result count is a role="status" line;
     · "e.g. Egbeda" in the placeholder → the first real centre's name;
     · the state chips (Lagos, Abuja, Ibadan, Port Harcourt, Kano) → the
       places the centres actually list (the last part of each centre's
       `area`), with "All" first, aria-pressed, shown only when there are two
       or more to choose between;
     · the three cards (Egbeda, Ayobo, [Centre name]) → NGGApi.public.centres(),
       one card per published centre: its name, its area, its tagline;
     · "The Club · Summer School" → "Summer School" (this directory is Summer
       School's centre pages: the op leaves Club-only centres out), plus the
       enrolment the old card showed when there is one;
     · "Saturdays 9:00–2:30" → removed. Meeting days and times are never shown
       on the public centre pages (a safeguarding choice, page-centres.jsx);
     · "Book a visit" → "Apply here", /join?program=summer&centre=<name> —
       the same URL goApply pushes; no visit-booking exists;
     · "Directions" → "See the centre", /centres/<slug>, whose "Find us" block
       carries the address (the directory op has no address to route to);
     · the "Map of centres" slot → there is no map; a centre's own hero photo
       (the first that has one), else one of the programme's photographs;
     · "© 2026" → this year.
   Kept from the old directory: the timetable link, "Apply once, we'll place
   you" (now in the band beside "Ask for a centre"), and honest loading,
   empty and failed states, the last with a retry.
   ========================================================================== */

const SCE2_TINTS = [["#e8f5ec", "#14532d"], ["#eef0ff", "#1d2a5c"], ["#fff3d6", "#6b4b00"]];

/* "Alimosho, Lagos" → "Lagos": the broadest place a centre names. */
function sce2Region(area) {
  const parts = String(area || "").split(",").map(s => s.trim()).filter(Boolean);
  return parts.length ? parts[parts.length - 1] : "";
}

function sce2Matches(c, q) {
  if (!q) return true;
  const hay = [c.name, c.area, c.code, c.tagline].map(x => String(x || "").toLowerCase()).join(" ");
  return q.toLowerCase().split(/\s+/).filter(Boolean).every(t => hay.includes(t));
}

function Sce2Directory() {
  const rootRef = React.useRef(null);
  const [state, setState] = React.useState({ centres: null, failed: false });
  const [tries, setTries] = React.useState(0);
  const [q, setQ] = React.useState("");
  const [region, setRegion] = React.useState("All");

  React.useEffect(() => {
    let live = true;
    setState(s => ({ ...s, failed: false }));
    NGGApi.public.centres()
      .then(r => { if (live) setState({ centres: (r && r.centres) || [], failed: false }); })
      .catch(() => { if (live) setState({ centres: null, failed: true }); });
    return () => { live = false; };
  }, [tries]);

  const all = state.centres || [];
  const regions = [...new Set(all.map(c => sce2Region(c.area)).filter(Boolean))].sort((a, b) => a.localeCompare(b));
  const on = region !== "All" && regions.includes(region) ? region : "All";
  const query = q.trim();
  const shown = all.filter(c => (on === "All" || sce2Region(c.area) === on) && sce2Matches(c, query));

  useSite2Chrome(rootRef, [shown.length, state.failed, state.centres === null]);

  const loading = state.centres === null && !state.failed;
  const filtered = !!query || on !== "All";
  let note = "";
  if (state.failed) note = "We couldn’t load the centres just now. Check your connection and try again.";
  else if (loading) note = "Loading the centres…";
  else if (!all.length) note = "No centre pages are live yet. Apply once, and we’ll place you at the nearest centre with a space.";
  else if (!shown.length) note = "No centre matches " + (query ? "“" + query + "”" : "that") + (on !== "All" ? " in " + on : "") + ". Try another name or area.";

  let countLine = "";
  if (!loading && !state.failed && all.length) {
    const n = shown.length;
    countLine = filtered
      ? n + " of " + all.length + " centres" + (on !== "All" ? " in " + on : "") + (query ? " match “" + query + "”" : "")
      : n + (n === 1 ? " centre" : " centres");
  }

  const pic = all.find(c => c.heroImageUrl);
  const v = {
    scRef: rootRef,
    year: String(new Date().getFullYear()),
    q, onQ: e => setQ(e.target.value),
    searchHint: all.length ? "Search by name or area, e.g. " + all[0].name : "Search by name or area",
    onSearch: e => {
      e.preventDefault();
      const el = rootRef.current && rootRef.current.querySelector("#centres-list");
      if (el) el.scrollIntoView({ behavior: s2Reduce() ? "auto" : "smooth", block: "start" });
    },
    showRegions: regions.length > 1,
    regions: ["All"].concat(regions).map(l => {
      const pressed = l === on;
      return {
        l, pressed: pressed ? "true" : "false",
        bg: pressed ? "#0b0b0c" : "#fff", bd: pressed ? "#0b0b0c" : "#e2e2df", fg: pressed ? "#fff" : "#0b0b0c",
        onClick: () => setRegion(pressed && l !== "All" ? "All" : l),
      };
    }),
    countLine,
    centres: shown.map((c, i) => {
      const t = SCE2_TINTS[i % SCE2_TINTS.length];
      const line1 = String(c.area || "").trim(), line2 = String(c.tagline || "").trim();
      const first = line1 || line2;
      return {
        name: c.name, tint: t[0], ink: t[1],
        chip: "Summer School" + ((c.enrolled || 0) > 0 ? " · " + c.enrolled + " enrolled" : ""),
        hasLines: !!first, line1: first, hasLine2: !!(line1 && line2), line2,
        applyHref: "/join?" + new URLSearchParams({ program: "summer", centre: c.name }).toString(),
        href: CENTRES_BASE + "/" + encodeURIComponent(c.slug),
      };
    }),
    showNote: !!note, note,
    showRetry: state.failed, retry: () => setTries(t => t + 1),
    showClear: !state.failed && all.length > 0 && !shown.length, clearSearch: () => { setQ(""); setRegion("All"); },
    showApply: !loading && !state.failed && !all.length,
    sideImg: pic ? pic.heroImageUrl : "/assets/photos-v2/group.jpg",
    sideAlt: pic ? "At the " + pic.name + " centre" : "",
    sidePos: pic ? (pic.heroPosition || "center") : "center",
  };
  return CentresV2View(v);
}
