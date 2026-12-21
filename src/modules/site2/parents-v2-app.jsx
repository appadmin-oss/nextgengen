/* ============================================================================
   For parents (/parents) — the redesign's page for families.
   The view is compiled from docs/design/site/parents-v2.dc.html
   (ParentsV2View, prefix spa2); this file builds its values from real data.

   What each of the design's samples became:
     · "Book an open morning" (hero and band) → "Apply for a place"
       (/join?program=anchor, the application flow) and "Find your centre":
       NGG has no open mornings, so the page does not offer to book one;
     · the facts strip's "Reports · After every Saturday" → "Saturdays", the
       day's real hours from the published Saturday schedule
       (NGGApi.public.formation, audience "parent"); "Text at check-in" →
       "Email at sign-in and out", which is what checkin_member_email sends;
     · "A text … and a report after each Saturday" → the emails the programme
       really sends a guardian (sign-in/out, the not-arrived notice 45 minutes
       in, the close of day: domain/checkin.php, domain/saturday-formation.php);
     · the cost section's bracketed placeholders → the server's own fee terms
       (NGGApi.public.programme → fees = membership_fee_terms(), online =
       online_offer()), said the way the join form says them; NGG Online's
       card shows only when the offer is available; "Support" → the payment
       plan in the family account and a private message through /contact;
     · the header's "A Saturday, hour by hour" (#saturday), which the design
       had no section for → a section listing the published day block by
       block, each with the line written for parents, for the next Saturday;
     · the family-account list → what the family account really does
       (gate check-ins, reports to read and sign, a day-off request, fees and
       statements);
     · the FAQ's sample answers ("Sign-in at 9:00 … sign-out at 2:30",
       "professionals, university students and alumni") → answers from the
       schedule, the volunteer safeguarding form and the attendance policy;
     · "Open mornings run once a month at every centre" → the next published
       event when there is one (NGGApi.public.events), otherwise what a
       centre's page tells a family.
   The old page's links stay reachable: the family account (/family) and the
   timetable maker (/timetable). Loading, a failed load (with a retry) and a
   Saturday that is off each say what is true.
   ========================================================================== */

const SPA2_MONEY = n => (typeof fmtMoney === "function" ? fmtMoney(n) : "₦" + Number(n || 0).toLocaleString("en-NG"));

/* "09:00" → "9:00am", as the server's own sf_clock says it. */
function spa2Clock(hhmm) {
  const m = /^(\d{1,2}):(\d{2})$/.exec(String(hhmm || ""));
  if (!m) return "";
  const h = +m[1];
  return ((h + 11) % 12 + 1) + ":" + m[2] + (h < 12 ? "am" : "pm");
}

function spa2Day(iso) {
  const d = new Date(String(iso || "") + "T12:00:00");
  if (isNaN(d)) return "";
  try { return d.toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long" }); } catch (_) { return d.toDateString(); }
}

/* What a place at a centre costs, from membership_fee_terms(). */
function spa2CentreCost(fees) {
  if (!fees) return "";
  const on = fees.enabled && (fees.membershipFee > 0 || fees.monthlyCommitment > 0);
  if (!on) return "A place at a centre is a scholarship from NGG, and no Club dues are being charged at the moment.";
  const parts = [];
  if (fees.membershipFee > 0) parts.push(SPA2_MONEY(fees.membershipFee) + " membership fee" + (fees.membershipEveryMonths === 12 ? " once a year" : ""));
  if (fees.monthlyCommitment > 0) parts.push(SPA2_MONEY(fees.monthlyCommitment) + " a month");
  return "A place at a centre is a scholarship from NGG. Families pay a " + parts.join(" and ")
    + ". The first month is charged only for the meetings left from the start date" + (fees.bank ? ", online or by bank transfer." : ".");
}

/* NGG Online, from online_offer(): its own price, a mentor included. */
function spa2OnlineCost(on) {
  if (!on || !on.available) return "";
  const once = on.monthlyBasis === "once";
  return SPA2_MONEY(on.monthly) + (once ? " once, when your child joins" : " a month, paid before each month") + ", with a mentor included"
    + (on.course > 0 ? ", plus " + SPA2_MONEY(on.course) + (on.courseBasis === "once" ? " once" : " a month") + " for each course, with an instructor" : "")
    + ". Live sessions every " + ((on.session && on.session.day) || "Saturday") + ". No yearly membership fee.";
}

function useSpa2Load(fn, tries) {
  const [st, setSt] = React.useState({ data: null, failed: false });
  React.useEffect(() => {
    let live = true;
    setSt(s => ({ data: s.data, failed: false }));
    fn().then(r => { if (live) setSt(r && r.ok !== false ? { data: r, failed: false } : { data: null, failed: true }); })
      .catch(() => { if (live) setSt({ data: null, failed: true }); });
    return () => { live = false; };
  }, [tries]);
  return st;
}

function ParentsV2Page() {
  const rootRef = React.useRef(null);
  const w = useS2Width(rootRef);
  const [satTries, setSatTries] = React.useState(0);
  const [costTries, setCostTries] = React.useState(0);
  const day = useSpa2Load(() => NGGApi.public.formation("parent"), satTries);
  const offer = useSpa2Load(() => NGGApi.public.programme("anchor"), costTries);
  const events = useSpa2Load(() => NGGApi.public.events(), 0);

  const F = day.data;
  const blocks = F && !F.off ? (F.blocks || []) : [];
  const satReady = !!F || day.failed;
  useSite2Chrome(rootRef, [blocks.length, !!offer.data, !!events.data]);

  /* A deep link (/parents#cost, from the header's menu) lands on its section once
     the page has drawn; the schedule above #faq is the last thing to change height. */
  const jumped = React.useRef(false);
  React.useEffect(() => {
    if (jumped.current || !satReady) return;
    jumped.current = true;
    const id = (window.location.hash || "").slice(1);
    const el = id && document.getElementById(id);
    if (el) requestAnimationFrame(() => el.scrollIntoView({ block: "start" }));
  }, [satReady]);

  const narrow = w < 760;

  /* ── The Saturday ─────────────────────────────────────────────────────── */
  const dayLabel = F ? spa2Day(F.date) : "";
  let satLead = "The day as it is published for every centre: what happens in each block, and what your child is doing.";
  if (F && !F.off && blocks.length) {
    satLead = (F.centre ? "At " + F.centre + ", " : "") + "Saturday runs " + F.hours + ". This is the plan for " + dayLabel + (F.changed ? ", which differs from a usual Saturday" : "") + ". On the day you get it by email, block by block." + (F.note ? " " + F.note : "");
  }
  let satNote = "";
  if (day.failed) satNote = "We couldn’t load the Saturday schedule just now. Check your connection and try again.";
  else if (!F) satNote = "Loading the Saturday schedule…";
  else if (F.off) satNote = "There is no NGG day on " + dayLabel + "." + (F.note ? " " + F.note : "") + " Your centre will say when the next one is.";
  else if (!blocks.length) satNote = "The Saturday schedule hasn’t been published yet. Your centre can tell you the day’s hours.";
  const vBlocks = blocks.map((b, i) => ({
    time: [spa2Clock(b.start), spa2Clock(b.end)].filter(Boolean).join(" – "),
    title: b.title || "", part: typeof b.part === "string" ? b.part : "", hasPart: typeof b.part === "string" && !!b.part,
    bt: i === 0 ? "0" : "1px solid #ececea",
  }));

  /* ── What it costs ────────────────────────────────────────────────────── */
  const O = offer.data;
  const online = O && O.online && O.online.available ? O.online : null;
  const centreCost = O ? spa2CentreCost(O.fees) : offer.failed ? "We couldn’t load the fees just now. Try again below; they are also shown on the application form before anything is sent." : "Loading the fees…";
  const nCost = online ? 3 : 2;

  /* ── The band: the next public event, when there is one ──────────────── */
  const now = Date.now();
  const next = ((events.data && events.data.events) || []).filter(e => { const t = Date.parse(e.startAt); return !isNaN(t) && t >= now; })
    .sort((a, b) => Date.parse(a.startAt) - Date.parse(b.startAt))[0];
  let bandText = "Every centre’s page has its meeting days, its address and who to contact.";
  if (next) {
    const d = new Date(next.startAt);
    let when = "";
    try { when = d.toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long", timeZone: "Africa/Lagos" }); } catch (_) { when = d.toDateString(); }
    bandText = "Next on the calendar: " + next.title + ", " + when + ([next.location, next.centre].filter(Boolean).length ? " at " + [next.location, next.centre].filter(Boolean).join(", ") : "") + ".";
  }

  /* ── Questions ────────────────────────────────────────────────────────── */
  const first = blocks[0], last = blocks[blocks.length - 1];
  const satAnswer = first && last
    ? "It starts at " + spa2Clock(first.start) + " with " + String(first.title).toLowerCase() + " and ends at " + spa2Clock(last.end) + ". In between: " + blocks.slice(1, -1).map(b => b.title).join(", ") + ". The whole day is set out above."
    : "Check-in, time with their mentor group, classes in their division, a break, and a close with check-out. The hour-by-hour plan is above when it is published.";
  const religious = (typeof FAQ !== "undefined" ? FAQ : []).find(f => /religious/i.test(f.q));
  const faqs = [
    { q: "What happens on a Saturday?", a: satAnswer },
    { q: "Who are the mentors?", a: "Volunteers and staff who have applied, named two referees and signed the safeguarding declaration, and who are checked before they work with members." },
    { q: "What if my child misses a Saturday?", a: "Ask for the day off in your family account before the day, or call the centre. An absence nobody asked for counts against attendance." },
    { q: "How do I apply?", a: "Apply online from the Apply button. Nothing is paid to apply; if your child is offered a place, any fee comes on a private invoice link." },
  ].concat(religious ? [{ q: religious.q, a: religious.a }] : []);

  const v = {
    scRef: rootRef,
    hoursFact: F && !F.off && F.hours ? F.hours : "Every week",
    costLead: "Applying costs nothing. Summer School is free for accepted participants. For the Club, anything owed comes after a place is offered, on a private invoice link.",
    centreCost, onlineShow: !!online, onlineCost: spa2OnlineCost(online),
    supportText: "No child offered a place is turned away for money. What a family owes can be spread with a payment plan in the family account, or talk to us in confidence.",
    costCols: narrow ? "minmax(0, 1fr)" : "repeat(" + nCost + ", minmax(0, 1fr))",
    satLead, satShow: vBlocks.length > 0, blocks: vBlocks, satCols: narrow ? "minmax(0, 1fr)" : "150px minmax(0, 1fr)",
    satNoteShow: !!satNote, satNote, satRetryShow: day.failed, satRetry: () => setSatTries(t => t + 1),
    costRetryShow: offer.failed, costRetry: () => setCostTries(t => t + 1),
    faqs, bandText,
  };
  return ParentsV2View(v);
}
