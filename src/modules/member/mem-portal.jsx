/* ============================================================================================================
   THE MEMBER PORTAL, on NGG UI (docs/design/NGG-UI.md; owner, 23 Dec 2026: "Go ahead, rebuild the member portal").

   What changed and what did not:
   - The DATA and the ACTIONS are Mp9Portal's (member9/mp9-app.jsx, mp9-more.jsx): what it loads, how it saves,
     what each button does. They were right; the drawing was the problem. MemPortal extends it and replaces only
     render(), so no fetch, save or permission moved.
   - The DRAWING is the kit (src/ui/ui-kit.jsx) and nothing else: one frame (UiApp: the five places as a sidebar
     on a wide screen and a bottom bar on a phone), one page (UiPage: a title, one line, the place's tabs), and
     the page's sections. No inline colour, no per-screen layout, no second menu.
   - Two levels of navigation, never three (NGG-UI §2.2): a place's tabs are the page's one row of tabs. A tab's
     own pages (Money under Genius ID, Ask NGG and My requests under Help) are reached from links on that tab's
     page, and the top bar's path names where you are.
   - A fact lives in one place (§2.6): attendance is the Club's (Saturday), achievements are Me →
     Achievements, certificates are My record, requests are My requests. Each was on two screens before.
   Research behind the layout: docs/design/research/PORTAL-PATTERNS.md.
   ============================================================================================================ */

/* What each screen loads, where a fact moved to the screen it belongs on (above). */
Object.assign(MP9_NEED, {
  passport: ["dash", "rec", "ach", "llog"], sat: ["form", "dash", "evals", "rec", "oc"], records: ["reqs", "comp9"],
  me: ["dash"], id: ["circle", "sec", "phc"], more: ["circle", "sec", "phc"], timetable: ["tt", "form"],
  record: ["dash", "rec", "ach", "llog"], work: ["dash", "ach", "llog"], achievements: [],
});

/* Today → League (domain/rewards.php): this week's league and the session's standings. */
Object.assign(MP9_PATHS, { league: "league" });
/* Me, structure C (owner, 28 Dec 2026): Achievements, My record and My work replace Badges; the old Me page is Genius ID.
   /dashboard/passport is kept (bookmarks, notifications) and opens Achievements. */
Object.assign(MP9_PATHS, { achievements: "achievements", record: "record", work: "work", id: "id" });

/* The address of a portal screen, and the screen of an address ("" when it is not the portal's). */
function memScrOf(path) {
  const m = /^\/dashboard(?:\/([^/?#]+))?\/?$/.exec(String(path || "").split("?")[0]);
  if (!m) return "";
  if (!m[1]) return "today";
  return Object.keys(MP9_PATHS).find(k => MP9_PATHS[k] === m[1]) || ({ learning: "learn", requests: "records" })[m[1]] || "";
}
function memPathOf(scr) { return "/dashboard" + (scr === "today" ? "" : "/" + (MP9_PATHS[scr] || scr)); }
/* A tone from the record's words for it (todo items, notices). */
const MEM_TONE = { danger: "due", warning: "warn", info: "info", success: "ok", neutral: "" };

class MemPortal extends Mp9Portal {
  /* Who the member is, for the tabs: age, the simple view, money, a design course. Learn and the study tools read it. */
  memWho() {
    const t = this.dd("today") || {}, older = this.older(), simple = this.simple();
    return { older, simple, money: older || !simple, studio: (t.studios || []).includes("design") };
  }
  /* Moving: an address of this portal changes the screen; anything else is another member app (nggGo). */
  memGo(path) { const scr = memScrOf(path); if (scr) { this.go(scr); const q = String(path).split("?")[1]; if (q) try { history.replaceState(history.state, "", memPathOf(scr) + "?" + q); } catch (_) {} } else nggGo(path); }
  memBadges() {
    const t = this.dd("today") || {}, b = t.badges || {}, c = this.dd("chat") || {};
    const chat = (c.messages || []).filter(m => !m.mine && !m.read).length || b["mentor/chat"] || 0;
    return { learn: b["learn/lessons"] ? String(b["learn/lessons"]) : "", club: chat ? String(chat) : "", school: b["grow/results"] ? "1" : "",
      me: b["account/money"] ? "1" : "", tabs: { "/dashboard/learn": b["learn/lessons"] ? String(b["learn/lessons"]) : "", "/dashboard/mentor": chat ? String(chat) : "", "/dashboard/results": b["grow/results"] ? "1" : "" } };
  }
  /* A screen's data: the body once it is here, the loading state while it comes, an honest error with a retry. */
  memNeed(keys, body, what) {
    const s = this.state, miss = keys.filter(k => !s.d[k]);
    if (!miss.length) return body();
    if (miss.some(k => s.er[k])) return <UiCard><UiState kind="error" title={(what || "This") + " didn’t load."} onRetry={() => miss.forEach(k => this.load(k))}>
      {mp9Err(miss.map(k => s.er[k]).find(Boolean))}</UiState></UiCard>;
    return <UiCard><UiState kind="loading" title={"Loading " + (what || "this page").toLowerCase()}/></UiCard>;
  }

  render() {
    const s = this.state, who = this.memWho();
    const wj = JSON.stringify(who); if (wj !== this._whoJ) { this._whoJ = wj; nggSetMemberWho(who); }
    const scr = s.scr === "more" ? "me" : s.scr === "passport" ? "achievements" : s.scr;
    const { place, tab, sub, deep } = nggMemberPlace(memPathOf(scr));
    const me = this.me(), bdg = this.memBadges();
    /* NAVIGATION-STACKS.md: the places (the open one with its pages), "‹ Place" on a page, segments only where a page
       has views of the same thing, and the home's list of pages. All of it from the one registry, as Learn has it. */
    const nav = nggPlaceNav(place, tab, who, false, bdg, deep);
    const segs = nggTabSubs(place, tab, who).map(x => ({ id: x[1], label: nggTabLabel(x, who), href: x[1], badge: bdg.tabs[x[1]] || "" }));
    const P = this.memScreen(scr, who);
    const crumbs = [nav.title].concat(P.crumb ? [P.crumb] : []);
    const unread = ((this.dd("notifs") || {}).notifications || []).filter(x => !mp9NotifRead(x, s)).length;
    const dutyGo = d => { const to = MP9_ROUTE[d.route] || (/results/.test(d.route) ? "results" : /money|account/.test(d.route) ? "money" : /learn/.test(d.route) ? "learn" : /mentor/.test(d.route) ? "mentor" : "today"); this.go(to); return true; };
    const pv = s.pdfView;
    return <div ref={this.rootRef} className="mem-root">
      <UiApp brand={{ name: "My NGG", line: me.centre ? me.centre + " centre" : "Next Generation Genius", logo: "/assets/logo.png", href: "/dashboard" }}
        places={nav.places} current={place.id} onGo={p => this.memGo(p)} crumbs={crumbs} back={nav.back}
        account={{ name: me.name || "…", line: me.id || me.stage, photo: me.photo ? nggPhotoSrc(me.photo) : "", onSignOut: () => nggPortalSignOut(this.props.onSignOut) }}
        topEnd={<>
          <UiButton kind="ghost" icon="ph ph-magnifying-glass" label="Go to a page (/ or Ctrl K)" onClick={() => this.setState({ pal: true, palQ: "", palI: 0 })}/>
          <UiButton kind="ghost" icon="ph ph-bell" label={"Notifications" + (unread ? ", " + unread + " unread" : "")}
            onClick={e => { this._notifFrom = e.currentTarget; this.setState({ notif: true }); this.load("notifs"); }}>{unread ? <UiBadge tone="due">{unread > 99 ? "99+" : unread}</UiBadge> : null}</UiButton>
        </>}>
        <UiPage title={P.title} lead={P.lead} actions={P.actions} tabs={segs.length > 1 ? { items: segs, current: sub || tab, onGo: p => this.memGo(p), label: nav.title } : null}>
          {nav.home && place.index !== "after" ? <NggPlaceIndex place={place} who={who} badges={bdg} go={p => this.memGo(p)}/> : null}
          {this.memNotices(scr)}
          {P.body}
          {nav.home && place.index === "after" ? <NggPlaceIndex place={place} who={who} badges={bdg} go={p => this.memGo(p)}/> : null}
        </UiPage>
      </UiApp>
      {this.memSheet()}{this.memNotifs()}{this.memPalette(who)}
      <GuideTour portal="member" name={me.first}/><DutyPopup role="member" onGo={dutyGo}/>
      {pv ? <NggPdf open src={pv.src} name={pv.name} onClose={() => this.setState({ pdfView: null })}/> : null}
    </div>;
  }

  /* The page a screen draws: { title, lead, actions, body, crumb }. Before the core record is here, a loading page;
     if it could not load, an error with a retry — never a blank screen that hides an outage. */
  memScreen(scr, who) {
    const s = this.state, core = MP9_CORE.filter(k => k !== "state" && k !== "notifs");
    const coreErr = core.every(k => s.er[k]) && !core.some(k => s.d[k]);
    if (coreErr) return { title: "My NGG", body: <UiCard><UiState kind="error" title="Your portal didn’t load." onRetry={() => MP9_CORE.forEach(k => this.load(k))}>
      Check your connection. Nothing you saved is lost.</UiState></UiCard> };
    if (!s.d.today && !s.d.dash) return { title: "My NGG", body: <UiCard><UiState kind="loading" title="Loading your portal"/></UiCard> };
    const fn = { today: this.memToday, timetable: this.memWeek, learn: this.memHomework, results: this.memReport, sat: this.memSaturday, mentor: this.memMentor,
      companion: this.memReflect, community: this.memProjects, opps: this.memOpps, growth: this.memProgress, passport: this.memAchievements, journal: this.memJournal,
      achievements: this.memAchievements, record: this.memRecord, work: this.memWork, id: this.memId, me: this.memMe, league: this.memLeague, money: this.memMoney, help: this.memHelp, support: this.memSupport, records: this.memRecords }[scr] || this.memToday;
    return fn.call(this, who);
  }

  /* What the page is in, before what it holds: offline, a standing that changes what the member may do. */
  memNotices(scr) {
    const sy = this.sysVals(), st = this.standingVals(() => () => {});
    return <>
      {sy.netBar ? <UiNotice tone="warn" icon={sy.icon} title={sy.t} action={{ text: "Try again", onClick: sy.retry }}/> : null}
      {st.on ? <UiNotice tone={["SUSPENDED", "PLACE WITHDRAWN"].includes(st.tag) ? "due" : "warn"} icon={st.icon} title={st.title} action={{ text: "My requests", onClick: () => this.go("records") }}>
        {st.body}</UiNotice> : null}
    </>;
  }

  /* ── Today: one next step, then at most three quiet rows ─────────────────────────────────────────────────
     Chosen in an arena (docs/design/TODAY-ARENA.md): three designs built apart and scored against
     PORTAL-RESEARCH-2; the coach-first one is the base, with grafts from the other two. Everything that could need
     the member today is a CANDIDATE with a score read against the clock: before 2pm the plan, from 2pm the study
     hour, Thursday and Friday the mission, Saturday morning the club, after 9pm nothing but a reply, a record due or
     a safety answer outranks rest. The best is the Now card (the screen's one filled button); the next three are
     rows. Everything else lives in its own tab. Data: only what the portal already loads, plus the study hour
     (NGGApi.member.studyHours.today), re-read after a minute so an hour just finished shows as done. */
  memToday(who) {
    const go = (scr, extra) => () => this.go(scr, extra);
    const me = this.me(), t = this.dd("today") || {}, w = t.welcome;
    const all = this.memTdCandidates(go, who);
    const cel = w && w.celebrate && !this.st("mp9.celebrated." + w.celebrate.key, false) ? w.celebrate : null;
    const sh = this.memTdHour();
    const picked = all.find(c => c.k === this.state.tdPick);
    const ranked = all.filter(c => c !== picked).sort((a, b) => b.score - a.score);
    const best = (picked && picked.now ? picked : null) || ranked.find(c => c.now);
    /* Until the study hour answers, the card waits only if the hour could still outrank what is ready (it scores
       up to 95): a safety answer, a record due or Saturday morning never waits on an unrelated request. */
    const wait = sh.wait && best && best.score < 90 && !picked;
    /* The day's reflection is always one tap from Today (owner, 1 Dec 2026): the card's button when nothing else is
       waiting, otherwise the link on "Also today" (or its only row). */
    const resting = !best || best.k === "rest";
    /* Never ranked off the screen: what has no tab of its own (the weekly check-in) and the habit the programme asks
       for every day (the study hour, owner 2 Dec 2026). Each takes the last ranked row if it is not already shown. */
    let rows = ranked.filter(c => c !== best && c.row).slice(0, 3);
    const kept = ranked.filter(c => c.keep && c.row && c !== best && !rows.includes(c));
    if (kept.length) rows = rows.slice(0, Math.max(0, rows.length - kept.length)).concat(kept).slice(0, 3);
    if (!rows.length && !resting) rows = [{ k: "reflect", row: { icon: "ph ph-notebook", title: "Write today’s reflection", meta: "One line is enough.", href: MP9_JOURNAL_URL + "?write=1" } }];
    const wk = this.memTdWeek();
    const lead = w && w.line ? w.line + (w.tenure ? " · " + w.tenure : "") : me.week ? "Week " + me.week + " of " + me.weeks : me.centre ? me.centre + " centre" : "";
    return {
      title: "Good " + mp9Greeting() + ", " + (me.first || "there"),
      lead: [lead, wk].filter(Boolean).join(" · "),
      body: <>
        {/* A celebration (a birthday, a year with NGG) is a moment, not a task: a notice above the card, once, that the
            member puts away. It has no filled button, so the card keeps the screen's one. */}
        {cel ? <UiNotice tone="ok" icon={"ph ph-" + (cel.icon || "confetti")} title={cel.title}
          action={{ text: "Put it away", kind: "ghost", onClick: () => this.saveSt("mp9.celebrated." + cel.key, true) }}>{cel.text}</UiNotice> : null}
        {/* The rewards (docs/design/REWARDS.md): the pet, the streak, today's XP, the rank. Quiet: the next step keeps the one filled button. */}
        {typeof RwTodayStrip === "function" ? <RwTodayStrip/> : null}
        {wait ? <UiCard label="Your next step"><UiState kind="loading" title="Working out your next step"/></UiCard> : this.memTdNow(best)}
        {rows.length ? <UiSection title="Also today" link={rows[0].k === "reflect" ? null : { label: "Write today’s reflection", href: MP9_JOURNAL_URL + "?write=1" }}>
          <UiCard flush><UiList label="Also today" rows={rows.map(c => Object.assign({ id: c.k }, c.row,
            c.pick ? { onClick: () => this.memTdPick(c.k) } : null))}/></UiCard>
        </UiSection> : null}
        {typeof RwQuests === "function" ? <RwQuests/> : null}
        {typeof RwLeagueRow === "function" ? <RwLeagueRow/> : null}
        {this.state.tdRec && this.props.rec && typeof RecordDrive === "function" ? <UiSheet title="Your record" onClose={() => this.setState({ tdRec: false })}>
          <RecordDrive status={this.props.rec} onSaved={(...a) => { this.setState({ tdRec: false }); if (this.props.onRecSaved) this.props.onRecSaved(...a); }}/>
        </UiSheet> : null}
      </>,
    };
  }

  /* The week's near goal, as things DONE (goal-gradient, never a countdown): study hours done or excused of those
     owed, and the mission once it is sent. Left out until there is something owed. */
  memTdWeek() {
    const sd = (this.state.tdsh || {}).d, wk = sd && sd.on && sd.week, c = (wk && wk.counts) || {};
    const ms = (this.dd("dash") || {}).today || [], st = m => (this.state.mState || {})[m.missionId] || m.status || "todo";
    const owed = (wk ? wk.owed || 0 : 0) + (ms.length ? 1 : 0);
    if (!owed) return "";
    const done = (wk ? Math.min(wk.owed || 0, (c.done || 0) + (c.excused || 0)) : 0) + (ms.some(m => !["todo", "rejected"].includes(st(m))) ? 1 : 0);
    return done ? done + " of " + owed + " done this week" : "";   // a count that is only zero is not shown
  }

  /* The study hour: { wait } until it answers, then { d } or { err } or { off }. Re-read after a minute, keeping
     the last answer on screen while it does. A failure is a row with a retry, never the end of Today. */
  memTdHour() {
    const s = this.state.tdsh;
    if (!this._tdshAsked || (s && s.at && Date.now() - s.at > 60e3 && !this._tdshBusy)) this.memTdLoadHour();
    return s || { wait: true };
  }
  memTdLoadHour() {
    this._tdshAsked = true; this._tdshBusy = true;
    const api = typeof NGGApi !== "undefined" && NGGApi.member && NGGApi.member.studyHours;
    const put = v => { this._tdshBusy = false; this.setState({ tdsh: Object.assign({ at: Date.now() }, v) }); };
    /* Never a setState inside render: the first call comes from memToday, so the answer always waits a tick. */
    if (!api || typeof api.today !== "function") { Promise.resolve().then(() => put({ off: true })); return; }
    Promise.resolve().then(() => api.today()).then(r => put(r && r.ok ? { d: r } : { err: (r && r.error) || "load_failed" }))
      .catch(e => put({ err: (e && (e.code || e.message)) || "network" }));
  }

  /* Bring a row up into the Now card (the check-in has no tab of its own), then move focus to the card's heading
     so a screen reader hears what changed. */
  memTdPick(k) {
    this.setState({ tdPick: k, tdMood: null }, () => { const h = document.getElementById("td-now-h"); if (h) h.focus(); });
  }

  /* Days this week with a journal entry. Shown only when above zero, and only as days DONE. Monday in local time. */
  memTdDaysWritten() {
    const jm = this.dd("jm") || {}, days = {}, d = new Date();
    d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
    const mon = d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
    (jm.timeline || jm.entries || []).forEach(e => { if (e && e.occurredOn && e.occurredOn >= mon) days[e.occurredOn] = 1; });
    return Object.keys(days).length;
  }

  /* Every candidate: { k, score, now: { icon, kick, title, body, extra, primary, secondary }, row, pick, anyHour }. */
  memTdCandidates(go, who) {
    const d = new Date(), h = d.getHours(), dow = d.getDay(), night = h >= 21 || h < 5;
    const s = this.state, t = this.dd("today") || {}, me = this.me(), M = this.mentorInfo(), tv = this.todayVals(go);
    const hourGo = p => this.memGo(p);
    const out = [];
    const add = c => out.push(Object.assign({}, c, { score: night && !c.anyHour ? Math.min(c.score, 9) : c.score }));

    /* The weekly check-in. "Struggling" asks one follow-up; that answer is a safety signal and goes first. Once
       answered from the card, the card stays to say thank you (tdPick), whichever way it got there. */
    if (tv.wbAsk || tv.wbFollow || (s.tdPick === "checkin" && tv.wbDone)) {
      const mood = tv.moods.find(m => m.label === s.tdMood);
      add({ k: "checkin", keep: true, anyHour: tv.wbFollow, score: tv.wbFollow ? 96 : tv.wbDone ? 0 : dow >= 1 && dow <= 3 ? 74 : 52, pick: true,
        row: tv.wbAsk ? { icon: "ph ph-smiley", title: "How is your week going?", meta: "One tap. Only your centre sees it." } : null,
        now: tv.wbFollow ? { icon: "ph ph-hand-heart", kick: "This week’s check-in", title: "Would you like someone at your centre to check in with you?",
            body: "Thanks for telling us. Saying yes is private: only your centre’s safeguarding lead and " + M.first + " are told.",
            primary: { text: "Yes, please", onClick: () => { this.setState({ tdPick: "checkin" }); tv.wbYes(); } },
            secondary: { text: "Not now", onClick: () => { this.setState({ tdPick: "checkin" }); tv.wbNo(); } } }
          : tv.wbDone ? { icon: "ph ph-check-circle", kick: "This week’s check-in", title: "Thanks for telling us.", body: tv.wbDoneText,
            primary: { text: "Back to today", onClick: () => this.memTdPick(null) }, secondary: { text: "Change my answer", onClick: tv.wbReset } }
          : { icon: "ph ph-smiley", kick: "This week’s check-in", title: "How is your week going?", body: "Pick one. Only your centre sees it.",
            extra: <UiChoice one label="How is your week going" options={tv.moods.map(m => ({ id: m.label, label: m.label, icon: m.icon, on: s.tdMood === m.label, onClick: () => this.setState({ tdMood: m.label }) }))}/>,
            primary: { text: "Send my answer", disabled: !mood, onClick: () => { if (mood) { this.setState({ tdPick: "checkin" }); mood.pick(); } } } } });
    }

    /* The record NGG has asked for, with a deadline. Its form opens in a sheet, so the card keeps one kit button. */
    const rec = this.props.rec;
    if (rec && rec.asked && typeof RecordDrive === "function") {
      const left = rec.daysLeft, soon = left !== null && left !== undefined && left <= 3;
      const when = left === 0 ? "Due today" : left > 0 ? left + (left === 1 ? " day left" : " days left") : "NGG needs a few details";
      const open = () => this.setState({ tdRec: true });
      add({ k: "record", anyHour: soon, score: soon ? 93 : 62,
        row: { icon: "ph ph-clipboard-text", tone: soon ? "warn" : "", title: "Complete your record", meta: when, onClick: open },
        now: { icon: "ph ph-clipboard-text", kick: "Your record · " + when, title: "Complete your record",
          body: "NGG needs a few details about you. It takes about five minutes.", primary: { text: "Finish my record", onClick: open } } });
    }

    /* Today's study hour. Before 2pm it is the plan for later; from 2pm it is the thing to do now. */
    const sh = this.state.tdsh || {};
    if (sh.err && sh.err !== "not_ngg_member") add({ k: "hour-err", score: 40, row: { icon: "ph ph-warning", tone: "warn", title: "Your study hour didn’t load",
      meta: sh.err === "network" ? "You’re offline. Tap to try again." : "Tap to try again.", onClick: () => this.memTdLoadHour() } });
    const sd = sh.d, ss = sd && sd.on && sd.session;
    if (ss && !["done", "excused", "missed"].includes(ss.status)) {
      const wk = sd.week || {}, c = wk.counts || {}, topic = ((sd.topics && sd.topics.topics) || [])[0];
      const again = (sd.again && sd.again.due) || 0;   // last time's misses, first in the hour (study-again.php)
      const going = ss.status === "started" || ss.status === "partial", got = Math.min(wk.owed || 0, (c.done || 0) + (c.excused || 0));
      add({ k: "hour", keep: true, score: going ? 95 : h >= 14 ? 90 : 50,
        row: { icon: "ph ph-timer", title: going ? "Finish your study hour" : "Study hour" + (ss.start ? " at " + ss.start : " today"),
          meta: [again ? "Try again: " + again : "", topic ? topic.topic : "", ss.minutes ? ss.minutes + " minutes" : ""].filter(Boolean).join(" · "), onClick: () => hourGo("/learn/school") },
        now: { icon: "ph ph-timer", kick: "Study hour" + (ss.minutes ? " · " + ss.minutes + " minutes" : ""),
          title: going ? "Pick up where you stopped" : h >= 14 ? "Time for your study hour" : "Your study hour is " + (ss.start ? "at " + ss.start : "later today"),
          body: (topic ? "Today: " + topic.topic + (topic.subject ? " (" + topic.subject + ")" : "") + "." : "")
            + (again ? " First, " + (again === 1 ? "one question" : again + " questions") + " from last time, asked a new way." : ""),
          extra: wk.owed ? <UiProgress value={got} max={wk.owed} text={got + " of " + wk.owed + " hours done this week"}/> : null,
          primary: { text: going ? "Carry on" : "Start my study hour", href: "/learn/school", go: hourGo } } });
    }

    /* This week's mission: the main thing on Thursday and Friday, a quiet row the rest of the week. */
    const ms = (this.dd("dash") || {}).today || [];
    if (ms.length) {
      const st = m => (s.mState || {})[m.missionId] || m.status || "todo";
      const M0 = ms.find(m => ["todo", "rejected"].includes(st(m)));
      if (M0) {
        const again = st(M0) === "rejected", open = () => this.openSheet({ k: "proof", id: M0.missionId, t: M0.title });
        add({ k: "mission", score: again ? 80 : dow === 4 || dow === 5 ? 85 : dow === 6 && h < 9 ? 84 : 40,
          row: { icon: "ph ph-flag-banner", title: "This week’s mission: " + M0.title, meta: again ? M.first + " asked you to try again" : "Before Saturday", onClick: open },
          now: { icon: "ph ph-flag-banner", kick: again ? "This week’s mission · try again" : "This week’s mission · before Saturday", title: M0.title,
            body: (M0.prompt || "") + (M0.estimatedMin ? " About " + M0.estimatedMin + " minutes." : ""),
            primary: { text: again ? "Try it again" : "Start mission", onClick: open },
            secondary: ms.length > 1 ? { text: "All missions", onClick: go("sat") } : null } });
      }
    }

    /* A mentor's message the member has not answered (the last message in the chat is theirs). Older than three
       days, it stops pushing. */
    const msgs = (this.dd("chat") || {}).messages || [], last = msgs[msgs.length - 1];
    if (M.has && last && !last.mine) {
      const fresh = !last.at || Date.now() - new Date(last.at).getTime() < 3 * 864e5;
      const said = String(last.body || "Voice note");
      add({ k: "mentor", anyHour: fresh, score: fresh ? 88 : 50,
        row: { icon: "ph ph-chat-circle-text", tone: "info", title: M.first + " sent you a message", meta: "“" + said.slice(0, 80) + (said.length > 80 ? "…" : "") + "”", onClick: go("mentor") },
        now: { icon: "ph ph-chat-circle-text", kick: "From " + M.first + ", your mentor", title: "“" + said.slice(0, 140) + (said.length > 140 ? "…" : "") + "”",
          primary: { text: "Reply to " + M.first, onClick: go("mentor") } } });
    }

    /* Saturday at the centre. The main thing on Saturday morning; the evening before, a reminder; otherwise a row. */
    const f = this.dd("form") || {}, sat = this.satDate();
    if (!f.off) {
      const hours = f.hours || "9:00am – 3:00pm", satDay = dow === 6 && h < 15, eve = dow === 5 && h >= 15;
      add({ k: "sat", anyHour: eve, score: satDay ? 92 : eve ? 60 : 30,
        row: { icon: "ph ph-calendar-star", title: satDay ? "NGG today" : eve ? "NGG tomorrow" : "This Saturday" + (sat ? ", " + mp9Date(sat, { day: "numeric", month: "long" }) : ""),
          meta: hours + (f.theme ? " · " + f.theme : ""), onClick: go("sat") },
        now: { icon: "ph ph-calendar-star", kick: satDay ? "Today" : "Tomorrow", title: (satDay ? "NGG today" : "NGG tomorrow") + (me.centre ? " at " + me.centre : ""),
          body: hours + (f.theme ? ". Theme: " + f.theme + "." : "."), primary: { text: satDay ? "See today’s plan" : "See the plan", onClick: go("sat") } } });
    }

    /* Getting started, one step at a time: the next step is the card, the count is the progress. Read from the
       record, so it waits until the records it reads have answered. */
    if (!this.st("mp9.startHidden", false) && ["chat", "mine", "circle", "jm"].every(k => s.d[k] || s.er[k])) {
      const steps = this.startSteps(), done = steps.filter(x => x.done).length, nx = steps.find(x => !x.done && !x.wait);
      if (nx) {
        const act = nx.k === "checkin" ? () => this.memTdPick("checkin") : nx.href ? () => nggGo(nx.href) : nx.go;
        add({ k: "start", score: 65,
          row: { icon: "ph ph-flag", title: "Getting started", meta: done + " of " + steps.length + " done · next: " + nx.t, onClick: act },
          now: { icon: "ph ph-flag", kick: "Getting started · " + done + " of " + steps.length + " done", title: nx.t, body: nx.s,
            extra: <UiProgress value={done} max={steps.length} text={done + " of " + steps.length + " done"}/>,
            primary: { text: nx.cta, onClick: act }, secondary: { text: "Hide getting started", onClick: () => this.saveSt("mp9.startHidden", true) } } });
      }
    }

    /* What the centre or a teacher has put on the member's list (homework, a notice, a report to upload). */
    const TONE = Object.keys(MP9_TONE);
    tv.todo.forEach((x, i) => {
      const tone = MEM_TONE[TONE.find(k => MP9_TONE[k] === x.fg)] || "";
      add({ k: "todo" + i, score: (tone === "due" ? 87 : tone === "warn" ? 70 : tone === "info" ? 55 : 45) - i,
        row: { icon: x.icon, tone, title: x.t, meta: x.s, onClick: x.go },
        now: { icon: x.icon, kick: "To do", title: x.t, body: x.s, primary: { text: x.cta || "Open it", onClick: x.go } } });
    });

    /* Money is the family's job, so it is never loud: a row, and the card only when nothing else is waiting. */
    const acc = this.accVals();
    if (acc.todayAcc) add({ k: "money", score: 25,
      row: { icon: "ph ph-wallet", tone: acc.owes ? "warn" : "", title: acc.owes ? acc.balance + " to pay" : "Your account", meta: acc.acc.pill + " · for your parent or guardian", onClick: go("money") },
      now: { icon: "ph ph-wallet", kick: "Your account", title: acc.owes ? acc.balance + " to pay" : "Something on your account", body: acc.acc.pill + ". Show this to your parent or guardian.",
        primary: { text: "See my account", onClick: go("money") } } });

    /* The study promises the member made: ticked in School → Report, a row only while some are open. */
    const pr = tv.ac.items.filter(it => !/^(\d+) of \1 /.test(it.prog));
    if (pr.length) add({ k: "promises", score: 20, row: { icon: "ph ph-handshake", title: "My study promises", meta: pr.map(it => it.prog).slice(0, 2).join(" · "), onClick: go("results") } });

    /* Nothing waiting: a calm card with one gentle next step, and what is already done, in days done. A missed hour
       is said once, kindly: the next one still counts. */
    const n = this.memTdDaysWritten();
    const done = [ss && ss.status === "done" ? "Study hour done today." : ss && ss.status === "missed" ? "Today’s hour has closed. The next one still counts." : "",
      n ? "You’ve written on " + n + (n === 1 ? " day" : " days") + " this week." : ""].filter(Boolean).join(" ");
    out.push({ k: "rest", score: 10, now: night
      ? { icon: "ph ph-moon", kick: "Tonight", title: "Rest well, " + (me.first || "friend") + ".", body: done || "Tomorrow starts fresh.",
          primary: { text: "Write tonight’s reflection", href: MP9_JOURNAL_URL + "?write=1" } }
      : { icon: "ph ph-check-circle", kick: "All set", title: "You’re all caught up.", body: done || "Nothing is waiting for you right now.",
          primary: { text: "Write today’s reflection", href: MP9_JOURNAL_URL + "?write=1" } } });
    return out;
  }

  /* The Now card: what, why, and one filled button. A second action, if any, is a ghost. */
  memTdNow(c) {
    const n = (c && c.now) || {}, P = n.primary, S = n.secondary;
    return <section aria-labelledby="td-now-h" className="td-now-sec">
      <UiCard accent><div className="td-now">
        <p className="td-kick">{n.icon ? <i className={n.icon} aria-hidden="true"/> : null}{n.kick}</p>
        <h2 className="ui-h2 td-title" id="td-now-h" tabIndex={-1}>{n.title}</h2>
        {n.body ? <p className="ui-p">{n.body}</p> : null}
        {n.extra || null}
        {P || S ? <div className="ui-head-act td-act">
          {P ? <UiButton kind="primary" href={P.href} go={P.go} onClick={P.onClick} disabled={P.disabled}>{P.text}</UiButton> : null}
          {S ? <UiButton kind="ghost" onClick={S.onClick}>{S.text}</UiButton> : null}
        </div> : null}
      </div></UiCard>
    </section>;
  }

  memMomentum() {
    const m = (this.dd("mom") || {}).momentum || {}, stats = (this.dd("dash") || {}).stats || {};
    return [{ label: "Streak", value: (m.streak || 0) + (m.streak === 1 ? " day" : " days"), note: m.longestStreak ? "Best: " + m.longestStreak : "" },
      { label: "Level", value: String(m.level || stats.level || 1), note: m.levelName || "" }];
  }
  /* ── Week: when to come ────────────────────────────────────────────────────────────────────────────────── */
  memWeek() {
    const L = () => this.learnVals(scr => () => this.go(scr)), me = this.me();
    const tt = this.dd("tt") || {};
    return {
      title: "Week", lead: "When to come to " + (me.centre ? me.centre + " centre" : "the centre") + ", and what happens there.",
      actions: <UiButton icon="ph ph-pencil-simple" onClick={() => L().openTimetableMaker()}>Make my own timetable</UiButton>,
      body: this.memNeed(["tt"], () => { const v = L(); return <>
        <UiSection title="My classes">
          {v.hasMine ? <UiCard flush><UiList rows={v.ttMine.map((x, i) => ({ id: "m" + i, icon: v.division.icon, title: x.course, meta: x.day + " · " + x.time, end: x.where }))}/></UiCard>
            : <UiCard><UiState kind="empty" title={tt.coursesConfirmed === false ? "Your centre hasn’t confirmed your course yet." : "None of your classes is on the timetable yet."}>
                {v.division.name} · {v.division.course}</UiState></UiCard>}
        </UiSection>
        {v.hasSat ? <UiSection title="Saturday at the centre"><UiCard flush><UiList rows={v.ttSat.map((x, i) => ({ id: "s" + i, icon: "ph ph-clock", title: x.a, meta: x.t, end: x.w }))}/></UiCard></UiSection> : null}
        <UiSection title={"Every class at " + (me.centre || "your centre")}>
          {v.noSlots ? <UiCard><UiState kind="empty" title="Your centre hasn’t published its timetable yet."/></UiCard>
            : <UiCard flush><UiTable caption="Every class" cols={[{ key: "day", label: "Day" }, { key: "time", label: "Time" }, { key: "cls", label: "Class" }, { key: "room", label: "Room" }]}
                rows={[].concat(...v.ttDays.map(d => d.rows.map((r, i) => ({ id: d.d + i, day: d.d, time: r.t, room: r.w, cls: <>{r.a}{r.mine ? <> <UiBadge tone="info">Yours</UiBadge></> : null}</> }))))}/></UiCard>}
        </UiSection>
      </>; }, "Your timetable"),
    };
  }

  /* ── The dialogs (openSheet): one sheet, its fields from sheetVals ────────────────────────────────────── */
  memSheet() {
    if (!this.state.sheet) return null;
    const v = this.sheetVals(scr => () => this.go(scr)), s = this.state;
    const text = (label, ph, rows) => <UiField as={rows ? "textarea" : "input"} label={label} placeholder={ph} value={v.sText} onChange={v.onSText}/>;
    const chips = (list, label) => <UiChoice one label={label} options={list.map(c => ({ id: c.t, label: c.t, on: c.on === "true", onClick: c.pick }))}/>;
    const file = <UiFile label={v.sFileL} busy={s.sBusy} onChange={v.onSFile} accept={v.shProof ? v.proofAccept : undefined}/>;
    const sendL = { assign: "Hand it in", proof: "Send to " + this.mentorInfo().first, idea: "Send", request: "Send to the desk", change: "Send", portfolio: "Add it" }[(s.sheet || {}).k] || "Send";
    const send = v.shForm ? <UiButton kind="primary" onClick={v.sendSheet} disabled={v.cantSend}>{s.sBusy ? "Sending…" : sendL}</UiButton> : null;
    let body = null;
    if (v.shAssign) { const a = v.sAssign; body = <>
      <UiDetails rows={[["Course", a.div], ["Due", a.due], ["Where it is", a.s]]}/>
      {a.brief ? <p className="ui-p">{a.brief}</p> : null}
      {a.hasTips ? <UiList rows={a.tips.map((t, i) => ({ id: "tip" + i, icon: "ph ph-lightbulb", title: typeof t === "string" ? t : t.t || "" }))}/> : null}
      {a.open ? <>{text("Your work", "Write it here, or attach a file", true)}{file}</> : <UiNotice tone="ok" icon="ph ph-check-circle" title="This one is done."/>}
    </>; }
    if (v.shProof) body = <>
      <p className="ui-p">{v.proofMission}</p>
      <UiChoice one label="How you’ll show it" options={v.proofTypes.map(p => ({ id: p.t, label: p.t, icon: p.icon, on: p.on === "true", onClick: p.pick }))}/>
      {v.proofIsText ? text("What you did", "A few lines about it", true) : v.proofIsLink ? text("The link", "https://…") : v.proofIsFile ? file : null}
      <UiChoice label="What it was" options={v.proofTags.map(p => ({ id: p.t, label: p.t, on: p.on === "true", onClick: p.pick }))}/>
    </>;
    if (v.shIdea) body = <>
      {chips(v.ideaChips, "What it’s about")}
      {v.ideaRate ? <UiChoice one ask label="How is NGG going for you" options={v.rates.map(r => ({ id: r.l, label: r.l, icon: r.icon, on: r.on === "true", onClick: r.pick }))}/> : null}
      {text("Your idea", v.ideaPh, true)}
      <UiSwitch on={v.sAnon === "true"} onClick={v.toggleAnon} label="Send without my name" hint="Then nobody can reply to you."/>
      <UiNotice tone="info" icon="ph ph-lifebuoy" title="Something feels wrong? Tell us privately." action={{ text: "Get help", kind: "ghost", onClick: v.ideaToHelp }}>That is not an idea: Help reaches the people who keep you safe.</UiNotice>
    </>;
    if (v.shRequest) body = <>{chips(v.reqChips, "What you need")}{text("Anything the desk should know", "", true)}</>;
    if (v.shChange) body = <>
      {chips(v.changeChips, "Why")}
      {v.changeSafe ? <UiNotice tone="due" icon="ph ph-shield-check" title={"This goes privately to " + this.sgInfo().name + ", not to your mentor."}/> : <UiNotice tone="info" icon="ph ph-eye-slash" title={"Your mentor won’t see this."}/>}
      {text("Say more (you can leave this empty)", "", true)}
    </>;
    if (v.shPortfolio) body = <>{chips(v.pfChips, "What it is")}{text("Its title", "e.g. My first website")}{file}</>;
    if (v.shGate) body = <div className="ui-stack">{v.gateQr ? <img className="ui-qr" src={v.gateQr} alt="My gate pass code"/> : <UiState kind="loading" title={v.gateQrL}/>}
      <p className="ui-p">Show this at the centre’s gate. It is your NGG card’s code.</p></div>;
    if (v.shProfile) { const ph = v.ph; body = <>
      <div className="ui-row-group">{ph.hasCur ? <img className="ui-photo" src={ph.cur} alt="Your photo now"/> : null}{ph.hasDraft ? <img className="ui-photo" src={ph.draft} alt="The photo you chose"/> : null}</div>
      <p className="ui-p">{ph.line}</p>
      {ph.canPick ? <UiFile label={ph.pickL} accept="image/*" onChange={ph.onPick}/> : null}
      {ph.hasDraft ? <><UiField label="Why the new photo (optional)" value={ph.reason} onChange={ph.onReason}/>
        <div className="ui-head-act"><UiButton onClick={ph.send} disabled={ph.busy}>{ph.sendL}</UiButton><UiButton kind="ghost" onClick={ph.cancel}>Cancel</UiButton></div></> : null}
      {ph.isPending ? <UiButton kind="ghost" onClick={ph.withdraw}>Withdraw my photo request</UiButton> : null}
      <UiField as="textarea" label="About me" hint="A line or two your mentor and club see." value={v.bioV} onChange={v.onBio}/>
    </>; }
    if (v.shPassword) body = <>
      <UiDetails rows={[["Signs in with", v.signin.email], ["Password", v.signin.pwState]]}/>
      <p className="ui-p">{v.pwIntro}</p>
      {s.pwCode ? <UiField label="Code from the email" hint="The 6-digit code we emailed you." inputMode="numeric" autoComplete="one-time-code" value={v.pf.code || ""} onChange={v.pfCode}/> : null}
      {v.askCur ? <UiField type="password" label="Current password" autoComplete="current-password" value={v.pf.cur || ""} onChange={v.pfCur}/> : null}
      <UiField type="password" label="New password" hint="8 or more characters." autoComplete="new-password" value={v.pf.pw1 || ""} onChange={v.pfPw1}/>
      <UiField type="password" label="Confirm password" autoComplete="new-password" value={v.pf.pw2 || ""} onChange={v.pfPw2} error={v.pfErr || undefined}/>
      {!s.pwCode ? <UiButton kind="ghost" onClick={v.sendPwCode}>Forgot it? Email me a code</UiButton> : null}
    </>;
    const actions = v.shProfile ? <><UiButton kind="primary" onClick={v.saveProfile}>Save profile</UiButton><UiButton kind="ghost" onClick={v.closeSheet}>Cancel</UiButton></>
      : v.shPassword ? <><UiButton kind="primary" onClick={v.savePw}>{v.pwBtnL}</UiButton><UiButton kind="ghost" onClick={v.closeSheet}>Cancel</UiButton></>
      : send ? <>{send}<UiButton kind="ghost" onClick={v.closeSheet}>Cancel</UiButton></> : null;
    return <UiSheet title={v.sheetTitle} onClose={v.closeSheet} actions={actions}>{body}</UiSheet>;
  }

  /* ── Notifications: read, unread and dismissed are the member's marks, saved behind and put back on failure ── */
  memNotifs() {
    const s = this.state;
    if (!s.notif) return null;
    const close = () => { this.setState({ notif: false }); const t = this._notifFrom; if (t && t.focus) setTimeout(() => t.focus(), 0); };
    /* Where each page a notification names opens (the server's linkPage, api/_lib/domain/*.php). Every page the server
       sends has an entry: a notification that opens nothing, or the wrong screen, is the defect this map once had. */
    const PAGE = { mentor: "mentor", journal: "journal", results: "results", dashboard: "today", learn: "learn", money: "money", account: "money",
      records: "records", saturday: "sat", growth: "growth", opportunities: "opps", support: "support", help: "help", passport: "achievements", achievements: "achievements", record: "record", timetable: "timetable",
      me: "me", profile: "id", id: "id", events: "sat", club: "sat", online: "sat", anchor: "today", work: "work", league: "league", projects: "community" };
    const mark = (x, read) => {
      this.setState(st => ({ readIds: { ...(st.readIds || {}), [x.notifId]: read ? 1 : -1 } }));
      return NGGApi.member.markRead(x.notifId, !read).catch(() => this.setState(st => ({ readIds: { ...(st.readIds || {}), [x.notifId]: read ? -1 : 1 } })));
    };
    const open = x => { if (!mp9NotifRead(x, s)) mark(x, true); close(); const a = x.action || {}, to = PAGE[a.page];
      if (a.page === "learn" && a.ref === "hour") return nggGo("/learn/school");
      if (a.page === "curriculum") return nggGo("/learn/school/curriculum");
      /* "community" means two things on the server: a reply or mention names a Community post (CP-…, community.php),
         which NGG Community opens with ?post=; a pod project (projects.php) is Club → Projects & ideas. */
      if (a.page === "community" && /^CP-/i.test(String(a.ref || ""))) return nggGo("/community?post=" + encodeURIComponent(a.ref));
      if (a.page === "community") return this.go("community");
      if (a.page === "notice" && a.ref) return nggGo("/notice/" + encodeURIComponent(a.ref));
      if (to === "support" && a.ref) return this.memGo("/dashboard/support?case=" + encodeURIComponent(a.ref));
      if (to) this.go(to); };
    const dismiss = x => { this.setState(st => ({ goneIds: { ...(st.goneIds || {}), [x.notifId]: 1 } }));
      NGGApi.member.dismissNotif(x.notifId).catch(() => this.setState(st => ({ goneIds: { ...(st.goneIds || {}), [x.notifId]: 0 } })));
      this.toast("Notification removed", () => { this.setState(st => ({ goneIds: { ...(st.goneIds || {}), [x.notifId]: 0 } })); NGGApi.member.dismissNotif(x.notifId, true).catch(() => {}); }); };
    const all = ((this.dd("notifs") || {}).notifications || []).filter(x => !(s.goneIds || {})[x.notifId]);
    const items = s.nUnread ? all.filter(x => !mp9NotifRead(x, s)) : all;
    const groups = []; items.forEach(x => { const g = mp9NotifGroup(x.createdAt); let G = groups.find(y => y.g === g); if (!G) groups.push(G = { g, rows: [] }); G.rows.push(x); });
    const allRead = () => { const ids = {}; all.filter(x => !mp9NotifRead(x, s)).forEach(x => { ids[x.notifId] = 1; });
      this.setState(st => ({ readIds: { ...(st.readIds || {}), ...ids } })); NGGApi.member.markAllRead().catch(() => this.load("notifs")); };
    const loading = !!(s.ld || {}).notifs && !this.dd("notifs"), err = (s.er || {}).notifs && !this.dd("notifs");
    return <UiSheet title="Notifications" onClose={close}>
      <div className="ui-row-group">
        <UiChoice one label="Show" options={[{ id: "all", label: "All", on: !s.nUnread, onClick: () => this.setState({ nUnread: false }) }, { id: "un", label: "Unread", on: !!s.nUnread, onClick: () => this.setState({ nUnread: true }) }]}/>
        {all.some(x => !mp9NotifRead(x, s)) ? <UiButton kind="ghost" onClick={allRead}>Mark all as read</UiButton> : null}
      </div>
      {loading ? <UiState kind="loading" title="Loading notifications"/> : err ? <UiState kind="error" title="Notifications didn’t load." onRetry={() => this.load("notifs")}/>
        : !items.length ? <UiState kind="empty" title={s.nUnread ? "Nothing unread." : "No notifications yet."}/>
        : groups.map(G => <UiSection key={G.g} title={G.g}><UiCard flush><UiList label={G.g} rows={G.rows.map(x => { const read = mp9NotifRead(x, s); return {
            id: x.notifId, icon: "ph ph-" + mp9NotifIcon(x.kind), tone: read ? "" : "info", title: (read ? "" : "New: ") + (x.title || "From NGG"),
            meta: [String(x.body || "").slice(0, 160), mp9When(x.createdAt)].filter(Boolean).join(" · "), onClick: () => open(x),
            actions: [{ icon: read ? "ph ph-envelope-simple" : "ph ph-envelope-simple-open", label: read ? "Mark as unread" : "Mark as read", onClick: () => mark(x, !read) },
              { icon: "ph ph-x", label: "Remove", onClick: () => dismiss(x) }] }; })}/></UiCard></UiSection>)}
      {/* The same messages on their phone (components.jsx NggPushCard): its own box, its own three states. */}
      {typeof NggPushCard === "function" ? <NggPushCard surface="member" compact title="Get these on your phone"/> : null}
    </UiSheet>;
  }

  /* ── Go to: every page and the common acts, one search (/ or Ctrl K) ───────────────────────────────────── */
  memPalette(who) {
    const s = this.state;
    if (!s.pal) return null;
    const close = () => this.setState({ pal: false, palQ: "" });
    const pages = [].concat(...NGG_MEMBER_PLACES.map(pl => [].concat(...nggPlaceTabs(pl, who).map(t => {
      const subs = nggTabSubs(pl, t[1], who); return (subs.length ? subs : [t]).map(x => ({ t: nggTabLabel(x, who), k: pl.label, icon: pl.icon, run: () => this.memGo(x[1]) })); }))));
    const acts = [["Write in my journal", "ph ph-pencil-simple-line", () => nggGo("/journal/?write=1")], ["Upload my school report", "ph ph-exam", () => this.go("results")],
      ["Message my mentor", "ph ph-chat-circle-text", () => this.go("mentor")], ["Show my gate pass", "ph ph-qr-code", () => this.openSheet({ k: "gate" })],
      ["Ask for a change of mentor", "ph ph-arrows-left-right", () => this.openSheet({ k: "change" })], ["Share an idea", "ph ph-lightbulb", () => this.openSheet({ k: "idea" })],
      ["Change my password", "ph ph-key", () => this.openSheet({ k: "password" })]].map(([t, icon, run]) => ({ t, k: "Do", icon, run }));
    const q = (s.palQ || "").trim().toLowerCase();
    const list = pages.concat(acts).filter(x => !q || x.t.toLowerCase().includes(q) || x.k.toLowerCase().includes(q)).slice(0, 12);
    const run = x => { close(); x.run(); };
    return <UiSheet title="Go to" onClose={close}>
      <div role="search"><UiField label="Search the portal" value={s.palQ || ""} onChange={e => this.setState({ palQ: e.target.value })}
        onKeyDown={e => { if (e.key === "Enter" && list[0]) { e.preventDefault(); run(list[0]); } }} autoComplete="off"/></div>
      <p className="ui-sr" role="status">{list.length} {list.length === 1 ? "result" : "results"}</p>
      {list.length ? <UiCard flush><UiList label="Results" rows={list.map((x, i) => ({ id: x.k + x.t + i, icon: x.icon, title: x.t, meta: x.k, onClick: () => run(x) }))}/></UiCard>
        : <UiState kind="empty" title="Nothing matches that."/>}
    </UiSheet>;
  }
}

/* Today's study hour (docs/curriculum/STUDY-HOURS.md): the one thing a member does every day, first on Today. Its own
   data and its own three states, so a failure here says so here and never takes Today down. Its button is the page's
   one primary action while the hour is open. */
