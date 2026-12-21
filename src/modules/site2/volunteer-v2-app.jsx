/* ============================================================================
   Volunteer (/volunteers) — the redesign's volunteer landing.
   The view is compiled from docs/design/site/volunteer-v2.dc.html
   (VolunteerV2View, prefix svo2); this file builds its values from real data.

   The design is a landing page with a short "Apply" form on it. The real
   registration is the five-step form at /ngg-volunteer (NggVolunteerPage):
   date of birth, sex, a headshot, area and activities, two referees, the
   safeguarding declaration and a guardian under 18, all of which the server
   requires (public.apply, kind "volunteer"). The design's short form cannot
   file a registration without losing those, so it STARTS one: what it takes
   is written into the full form's own saved draft (NGG_VOL_DRAFT_KEY) and the
   visitor is taken to /ngg-volunteer, which says "We saved your progress" and
   asks for the rest. Nothing is sent from this page; one op, one validation.

   What each of the design's samples became:
     · the three "ways to help" cards → the full form's own lanes
       (NGG_VOL_LANES: Mentor, Facilitator, Operations) with their lines; each
       name links to /ngg-volunteer?role=<key>, which preselects the lane;
       the chips say only what is true (the Club runs all year, every week;
       operations is flexible), not "One term · 10 Saturdays";
     · the facts row → what the form enforces: 16 and over (not 18+), ID and
       references, a reply within a week; the time options are the form's
       availability choices. "One Saturday" of training and "about three
       weeks" were not facts anywhere in the product and are gone;
     · "How it works" → the form's real path: apply, a coordinator replies
       within a week, referees and ID, cleared, start;
     · "Nearest centre: Egbeda / Ayobo / Somewhere else" → the centres that
       run the Club (NGGApi.public.volunteer.context: centres ∩ nggCentres),
       with loading, a failure and a retry said in words;
     · "How you'd like to help" → the lanes above;
     · "Send application" → "Continue to the full form" (it does not send);
     · registration paused (nggOpen false) → the form is replaced by the same
       "Registration is paused" the full form shows;
     · "Meet the mentors" → /mentors; "Volunteer sign in" → /mentor.
   Kept from the old landing: the Summer School (seasonal) door to /volunteer,
   and the Afrovanguard Street-To-Stardom note from NGGApi.config().
   ========================================================================== */

const SVO2_BLANK = { firstName: "", lastName: "", email: "", phone: "", centre: "", role: "", why: "" };

/* The short form's check: the same rules and words as the full form's first two steps, for the fields asked here. */
function svo2Problem(f) {
  if (!f.firstName.trim()) return "Enter your first name.";
  if (!f.lastName.trim()) return "Enter your last name.";
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(f.email.trim())) return "Enter a valid email address.";
  if (f.phone.trim().length < 7) return "Add a phone number we can reach you on.";
  if (!f.role) return "Pick how you’d like to serve.";
  return "";
}

/* Hand the basics to the full form through its own saved draft, keeping anything already in it. */
function svo2Handoff(f) {
  let saved = {};
  try { saved = JSON.parse(localStorage.getItem(NGG_VOL_DRAFT_KEY) || "null") || {}; } catch (_) { saved = {}; }
  const pick = { firstName: f.firstName.trim(), lastName: f.lastName.trim(), email: f.email.trim(), phone: f.phone.trim(), role: f.role };
  if (f.centre) pick.centre = f.centre;
  if (f.why.trim()) pick.why = f.why.trim();
  const draft = Object.assign({}, NGG_VOL_BLANK, saved, pick);
  try { localStorage.setItem(NGG_VOL_DRAFT_KEY, JSON.stringify(draft)); } catch (_) { return false; }
  return true;
}

function VolunteerV2Page() {
  const rootRef = React.useRef(null);
  const [ctx, setCtx] = React.useState(null);        // null while loading; { failed } on error
  const [tries, setTries] = React.useState(0);
  const [av, setAv] = React.useState(null);
  const [f, setF] = React.useState(SVO2_BLANK);
  const [err, setErr] = React.useState("");

  React.useEffect(() => {
    let live = true;
    setCtx(null);
    NGGApi.public.volunteer.context()
      .then(r => { if (live) setCtx(r && r.ok !== false ? r : { failed: true }); })
      .catch(() => { if (live) setCtx({ failed: true }); });
    return () => { live = false; };
  }, [tries]);
  React.useEffect(() => {
    let live = true;
    NGGApi.config().then(c => { if (live) setAv((c && c.afrovanguard) || null); }).catch(() => {});
    return () => { live = false; };
  }, []);

  useSite2Chrome(rootRef, [ctx ? 1 : 0, av ? 1 : 0]);

  const failed = !!(ctx && ctx.failed);
  const centres = ctx && !failed ? (ctx.centres || []).filter(c => !ctx.nggCentres || ctx.nggCentres.includes(c.name)) : [];
  const closed = !!(ctx && !failed && ctx.nggOpen === false);
  const lane = k => { const l = NGG_VOL_LANES.find(x => x.key === k) || { key: k, name: k, line: "" }; return { name: l.name, line: l.line, href: "/ngg-volunteer?role=" + l.key }; };
  const setter = k => e => { const val = e.target.value; setF(o => Object.assign({}, o, { [k]: val })); if (err) setErr(""); };

  const onSubmit = (e) => {
    e.preventDefault();
    const p = svo2Problem(f);
    if (p) { setErr(p); return; }
    if (!svo2Handoff(f)) { setErr("This browser won’t keep your answers. Continue to the full form and enter them there."); return; }
    s2Navigate("/ngg-volunteer" + (f.role ? "?role=" + encodeURIComponent(f.role) : ""));
  };

  const v = {
    scRef: rootRef,
    l1: lane("mentor"), l2: lane("instructor"), l3: lane("admin"),
    lanes: NGG_VOL_LANES.map(l => ({ key: l.key, name: l.name })),
    f, err,
    on: { firstName: setter("firstName"), lastName: setter("lastName"), email: setter("email"), phone: setter("phone"), centre: setter("centre"), role: setter("role"), why: setter("why") },
    centres: centres.map(c => ({ name: c.name })),
    centrePrompt: !ctx ? "Loading centres…" : failed ? "Not sure yet" : centres.length ? "Not sure yet" : "No centre listed yet",
    centreErrShow: failed, retry: () => setTries(t => t + 1),
    closedShow: closed, formShow: !closed,
    onSubmit,
    avShow: !!(av && av.mentorProgram), avProgram: (av && av.mentorProgram) || "", avUrlShow: !!(av && av.orgUrl), avUrl: (av && av.orgUrl) || "",
  };
  return VolunteerV2View(v);
}
