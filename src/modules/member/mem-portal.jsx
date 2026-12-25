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
   - A fact lives in one place (§2.6): attendance is the Club's (Saturday), achievements and certificates are
     Badges, requests are My requests. Each was on two screens before.
   Research behind the layout: docs/design/research/PORTAL-PATTERNS.md.
   ============================================================================================================ */

/* What each screen loads, where a fact moved to the screen it belongs on (above). */
Object.assign(MP9_NEED, {
  passport: ["dash", "rec", "ach", "llog"], sat: ["form", "dash", "evals", "rec", "oc"], records: ["reqs", "comp9"],
  me: ["circle", "sec", "phc"], more: ["circle", "sec", "phc"], timetable: ["tt", "form"],
});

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
    const scr = s.scr === "more" ? "me" : s.scr;
    const { place, tab } = nggMemberPlace(memPathOf(scr));
    const me = this.me(), bdg = this.memBadges();
    const places = NGG_MEMBER_PLACES.map(pl => ({ id: pl.id, label: pl.label, icon: pl.icon, href: pl.tabs[0][1], badge: bdg[pl.id] || "" }));
    const tabs = nggPlaceTabs(place, who).map(t => ({ id: t[1], label: nggTabLabel(t, who), href: t[1], badge: bdg.tabs[t[1]] || "" }));
    const curTab = place.tabs.find(t => t[1] === tab);
    const P = this.memScreen(scr, who);
    const crumbs = [place.label].concat(curTab && nggTabLabel(curTab, who) !== place.label ? [nggTabLabel(curTab, who)] : []).concat(P.crumb ? [P.crumb] : []);
    const unread = ((this.dd("notifs") || {}).notifications || []).filter(x => !mp9NotifRead(x, s)).length;
    const dutyGo = d => { const to = MP9_ROUTE[d.route] || (/results/.test(d.route) ? "results" : /money|account/.test(d.route) ? "money" : /learn/.test(d.route) ? "learn" : /mentor/.test(d.route) ? "mentor" : "today"); this.go(to); return true; };
    const pv = s.pdfView;
    return <div ref={this.rootRef} className="mem-root">
      <UiApp brand={{ name: "My NGG", line: me.centre ? me.centre + " centre" : "Next Generation Genius", logo: "/assets/logo.png", href: "/dashboard" }}
        places={places} current={place.id} onGo={p => this.memGo(p)} crumbs={crumbs}
        account={{ name: me.name || "…", line: me.id || me.stage, photo: me.photo ? nggPhotoSrc(me.photo) : "", onSignOut: () => nggPortalSignOut(this.props.onSignOut) }}
        topEnd={<>
          <UiButton kind="ghost" icon="ph ph-magnifying-glass" label="Go to a page (/ or Ctrl K)" onClick={() => this.setState({ pal: true, palQ: "", palI: 0 })}/>
          <UiButton kind="ghost" icon="ph ph-bell" label={"Notifications" + (unread ? ", " + unread + " unread" : "")}
            onClick={e => { this._notifFrom = e.currentTarget; this.setState({ notif: true }); this.load("notifs"); }}>{unread ? <UiBadge tone="due">{unread > 99 ? "99+" : unread}</UiBadge> : null}</UiButton>
        </>}>
        <UiPage title={P.title} lead={P.lead} actions={P.actions} tabs={tabs.length > 1 ? { items: tabs, current: tab, onGo: p => this.memGo(p), label: place.label } : null}>
          {this.memNotices(scr)}
          {P.body}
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
      companion: this.memReflect, community: this.memProjects, opps: this.memOpps, growth: this.memProgress, passport: this.memBadgesPage, journal: this.memJournal,
      me: this.memMe, money: this.memMoney, help: this.memHelp, support: this.memSupport, records: this.memRecords }[scr] || this.memToday;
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

  /* ── Today ─────────────────────────────────────────────────────────────────────────────────────────────── */
  memToday(who) {
    const go = (scr, extra) => () => this.go(scr, extra);
    const tv = this.todayVals(go), me = this.me(), t = this.dd("today") || {}, w = t.welcome, rec = this.props.rec;
    const cel = w && w.celebrate && !this.st("mp9.celebrated." + w.celebrate.key, false) ? w.celebrate : null;
    const todo = tv.todo.map((x, i) => ({ id: "t" + i, icon: x.icon, tone: MEM_TONE[Object.keys(MP9_TONE).find(k => MP9_TONE[k] === x.fg)] || "", title: x.t, meta: x.s, end: x.cta, onClick: x.go }));
    const acc = this.accVals();
    return {
      title: "Good " + mp9Greeting() + ", " + (me.first || "there"),
      lead: w ? w.line + (w.tenure ? " · " + w.tenure : "") : me.week ? "Week " + me.week + " of " + me.weeks + " · " + me.stage : me.stage,
      body: <>
        {cel ? <UiNotice tone="ok" icon={"ph ph-" + (cel.icon || "confetti")} title={cel.title} action={{ text: "Put it away", kind: "ghost", onClick: () => this.saveSt("mp9.celebrated." + cel.key, true) }}>{cel.text}</UiNotice> : null}
        {rec && rec.asked && typeof RecordDrive === "function" ? <UiCard><RecordDrive status={rec} onSaved={this.props.onRecSaved}/></UiCard> : null}
        <MemStudyHour go={p => this.memGo(p)}/>
        <UiCols>
          <div className="ui-stack">
            {this.memStart()}
            <UiSection title="To do">
              {todo.length ? <UiCard flush><UiList rows={todo} label="To do"/></UiCard> : <UiCard><UiState kind="empty" title={tv.noTodoT}/></UiCard>}
            </UiSection>
            {this.memMission()}
            {this.memCheckin(tv)}
            {tv.ac.items.length ? <UiSection title="My study promises">
              <UiCard><div className="ui-stack">{tv.ac.items.map(it => <div key={it.t}>
                <p className="ui-p"><b>{it.t}</b> · {it.prog}</p>
                <UiChoice label={"Days I did " + it.t} options={it.days.map((d, k) => ({ id: String(k), label: d.full.split(",")[0].slice(0, 3), on: d.on === "true", onClick: d.go }))}/>
              </div>)}</div></UiCard></UiSection> : null}
          </div>
          <div className="ui-stack">
            {acc.todayAcc ? <UiNotice tone={acc.owes ? "due" : "warn"} icon="ph ph-wallet" title={acc.owes ? acc.balance + " to pay" : "Your account"} action={{ text: "See it", onClick: go("money") }}>{acc.acc.pill}</UiNotice> : null}
            {this.memMentorCard()}
            {this.memSatCard()}
            <UiStats stats={this.memMomentum()}/>
          </div>
        </UiCols>
      </>,
    };
  }
  memMomentum() {
    const m = (this.dd("mom") || {}).momentum || {}, stats = (this.dd("dash") || {}).stats || {};
    return [{ label: "Streak", value: (m.streak || 0) + (m.streak === 1 ? " day" : " days"), note: m.longestStreak ? "Best: " + m.longestStreak : "" },
      { label: "Level", value: String(m.level || stats.level || 1), note: m.levelName || "" }];
  }
  memMentorCard() {
    const M = this.mentorInfo(), c = this.dd("chat") || {}, last = (c.messages || []).filter(m => !m.mine).slice(-1)[0];
    return <UiSection title="My mentor" link={{ label: M.has ? "Message " + M.first : "About mentors", onClick: () => this.go("mentor") }}>
      <UiCard flush><UiList rows={[{ id: "m", icon: "ph ph-chat-circle-text", title: M.name, meta: last ? "“" + String(last.body || "Voice note").slice(0, 120) + "”" : M.has ? "No message yet. Say hello." : M.role }]}/></UiCard>
    </UiSection>;
  }
  memSatCard() {
    const f = this.dd("form") || {}, sat = this.satDate();
    return <UiSection title="This Saturday" link={{ label: "The plan", onClick: () => this.go("sat") }}>
      <UiCard flush><UiList rows={[{ id: "s", icon: "ph ph-calendar-star", title: sat ? mp9Date(sat, { weekday: "long", day: "numeric", month: "long" }) : "Saturday",
        meta: f.off ? "No NGG this Saturday" : (f.hours || "9:00am – 3:00pm") + (f.theme ? " · " + f.theme : "") }]}/></UiCard>
    </UiSection>;
  }
  memStart() {
    if (this.st("mp9.startHidden", false)) return null;
    /* Each step is read from the record, so the list waits until the records it reads have answered: drawn
       earlier, a child with a mentor was told "Your centre matches you with a mentor" while the chat loaded. */
    const s = this.state;
    if (!["chat", "mine", "circle", "jm"].every(k => s.d[k] || s.er[k])) return null;
    const steps = this.startSteps(), done = steps.filter(x => x.done).length;
    if (!steps.length || done === steps.length) return null;
    return <UiSection title="Getting started" link={{ label: "Hide this list", onClick: () => this.saveSt("mp9.startHidden", true) }}>
      <UiCard flush>
        <div className="ui-card-pad"><UiProgress value={done} max={steps.length} text={done + " of " + steps.length + " done"}/></div>
        <UiList label="Getting started" rows={steps.map(x => ({ id: x.k, icon: x.done ? "ph ph-check-circle" : x.wait ? "ph ph-hourglass-medium" : "ph ph-circle", tone: x.done ? "ok" : "",
          title: x.t, meta: x.done ? "Done" : x.s, end: x.done || x.wait ? null : x.cta,
          onClick: x.done || x.wait ? undefined : x.href ? () => nggGo(x.href) : x.go }))}/>
      </UiCard>
    </UiSection>;
  }
  memMission() {
    const ms = (this.dd("dash") || {}).today || [];
    if (!ms.length) return null;
    const st = m => (this.state.mState || {})[m.missionId] || m.status || "todo";
    const done = ms.filter(m => ["verified", "approved"].includes(st(m))).length;
    const M = ms.find(m => ["todo", "rejected"].includes(st(m))) || ms.find(m => ["submitted", "pending"].includes(st(m))) || ms[0];
    const s0 = st(M), mf = this.mentorInfo().first;
    const badge = s0 === "verified" || s0 === "approved" ? { tone: "ok", text: "Done" } : s0 === "submitted" || s0 === "pending" ? { tone: "info", text: "Waiting on " + mf }
      : s0 === "rejected" ? { tone: "due", text: "Try again" } : { tone: "warn", text: "Before Saturday" };
    return <UiSection title="This week’s mission" link={{ label: ms.length > 1 ? done + " of " + ms.length + " done" : "All missions", onClick: () => this.go("sat") }}>
      <UiCard flush><UiList rows={[{ id: M.missionId, icon: "ph ph-flag-banner", title: M.title, meta: (M.prompt || "") + (M.estimatedMin ? " About " + M.estimatedMin + " minutes." : ""), badge,
        end: s0 === "todo" ? "Start mission" : s0 === "rejected" ? "Try it again" : null,
        onClick: ["todo", "rejected"].includes(s0) ? () => this.openSheet({ k: "proof", id: M.missionId, t: M.title }) : () => this.go("sat") }]}/></UiCard>
    </UiSection>;
  }
  memCheckin(tv) {
    /* The day's reflection is one tap from Today, into the Journal app in the same tab (it stays its own app). */
    return <UiSection title="How are you doing this week?" link={{ label: "Write today’s reflection", href: MP9_JOURNAL_URL + "?write=1" }}>
      <UiCard>{tv.wbAsk ? <UiChoice one label="How are you doing" options={tv.moods.map(m => ({ id: m.label, label: m.label, icon: m.icon, on: m.on === "true", onClick: m.pick }))}/>
        : tv.wbFollow ? <div className="ui-stack"><p className="ui-p">Thanks for telling us. Would you like someone at your centre to check in with you?</p>
            <div className="ui-head-act"><UiButton onClick={tv.wbYes}>Yes, please</UiButton><UiButton kind="ghost" onClick={tv.wbNo}>Not now</UiButton></div></div>
        : <div className="ui-row-group"><p className="ui-p">{tv.wbDoneText}</p><UiButton kind="ghost" onClick={tv.wbReset}>Change my answer</UiButton></div>}</UiCard>
    </UiSection>;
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
    const PAGE = { mentor: "mentor", journal: "journal", community: "community", results: "results", dashboard: "today", learn: "learn", curriculum: "learn", money: "money", account: "money",
      records: "records", saturday: "sat", growth: "growth", opportunities: "opps", support: "support", help: "help", passport: "passport", timetable: "timetable" };
    const mark = (x, read) => {
      this.setState(st => ({ readIds: { ...(st.readIds || {}), [x.notifId]: read ? 1 : -1 } }));
      return NGGApi.member.markRead(x.notifId, !read).catch(() => this.setState(st => ({ readIds: { ...(st.readIds || {}), [x.notifId]: read ? -1 : 1 } })));
    };
    const open = x => { if (!mp9NotifRead(x, s)) mark(x, true); close(); const a = x.action || {}, to = PAGE[a.page];
      if (a.page === "learn" && a.ref === "hour") return nggGo("/learn/school");
      if (a.page === "notice" && a.ref) return location.assign("/notice/" + encodeURIComponent(a.ref));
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
const MEM_SH_SAY = { done: ["Done today", "ok"], excused: ["Excused today", "ok"], started: ["Started · keep going", "warn"], partial: ["Started, not finished", "warn"],
  due: ["Due today", "warn"], missed: ["Missed today", "due"] };
function MemStudyHour({ go }) {
  const [d, setD] = React.useState(null), [err, setErr] = React.useState("");
  const load = React.useCallback(() => {
    setErr(""); NGGApi.member.studyHours.today().then(r => { if (r && r.ok) setD(r); else setErr((r && r.error) || "load_failed"); }).catch(e => setErr((e && (e.code || e.message)) || "network"));
  }, []);
  React.useEffect(() => { load(); }, [load]);
  if (err === "not_ngg_member") return null;
  if (err) return <UiCard><UiState kind="error" title="Your study hour didn’t load." onRetry={load}>{err === "network" ? "You’re offline." : ""}</UiState></UiCard>;
  if (!d) return <UiCard><UiState kind="loading" title="Loading your study hour"/></UiCard>;
  if (!d.on) return null;
  const s = d.session, wk = d.week || {}, c = wk.counts || {};
  const week = <UiProgress value={c.done || 0} max={wk.owed || 1} text={(c.done || 0) + " of " + (wk.owed || 0) + " hours done this week"}/>;
  if (!s) return <UiSection title="Study hour" link={{ label: "See my week", href: "/learn/school", go }}><UiCard><div className="ui-stack"><p className="ui-p">No study hour today.</p>{week}</div></UiCard></UiSection>;
  const [say, tone] = MEM_SH_SAY[s.status] || MEM_SH_SAY.due;
  const open = !["done", "excused", "missed"].includes(s.status);
  const topics = ((d.topics && d.topics.topics) || []).slice(0, 3);
  return <UiSection title="Study hour">
    <UiCard accent={open}><div className="ui-stack">
      <div className="ui-row-group"><UiBadge tone={tone}>{say}</UiBadge><span className="ui-p">{[s.start, s.minutes + " minutes"].filter(Boolean).join(" · ")}</span></div>
      {topics.length ? <UiList label="This hour’s topics" rows={topics.map((t, i) => ({ id: "tp" + i, icon: "ph ph-book-open", title: t.topic, meta: t.subject }))}/> : null}
      {week}
      <div className="ui-head-act"><UiButton kind={open ? "primary" : undefined} href="/learn/school" go={go}>{open ? (s.status === "due" ? "Start my study hour" : "Carry on") : "See my week"}</UiButton></div>
    </div></UiCard>
  </UiSection>;
}
