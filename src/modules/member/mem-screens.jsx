/* ============================================================================================================
   THE MEMBER PORTAL'S SCREENS, on NGG UI (mem-portal.jsx has the frame, Today, Week and the dialogs).
   Each screen is { title, lead, actions, body }; its data and acts are Mp9Portal's value builders (learnVals,
   rsVals, mentorVals …), read for their words and handlers only — the colours they still carry for the old view
   are ignored. A screen that needs data says so while it loads and when it fails (memNeed).
   ============================================================================================================ */

/* A label from the record that may start with a lower-case phrase ("your mentor’s view"). */
function memCap(t) { t = String(t || ""); return t.charAt(0).toUpperCase() + t.slice(1); }
/* An assignment's state as a badge. */
function memAsgBadge(a) {
  return { tone: ["marked", "submitted"].includes(a.state) ? "ok" : a.state === "todo" ? "warn" : "due", text: mp9AsgState(a) };
}

Object.assign(MemPortal.prototype, {
  /* ── Learn → Homework ──────────────────────────────────────────────────────────────────────────────────── */
  memHomework() {
    const go = scr => () => this.go(scr), me = this.me();
    return {
      title: "Homework", lead: "What your instructors have set, and this week’s lessons.",
      body: this.memNeed(["dash"], () => {
        const d = this.dd("dash") || {}, A = d.assignments || [], v = this.learnVals(go), cur = this.dd("cur");
        const ev = (d.events || []);
        return <>
          {this.memHandIn()}
          <UiSection title="Set for you">
            {A.length ? <UiCard flush><UiList label="Homework" rows={A.map(a => ({ id: a.assignmentId, icon: "ph ph-clipboard-text", title: a.title,
                meta: [(a.track || me.track || "Club") + (a.proofLabel ? " · " + a.proofLabel : ""), a.dueAt ? "due " + mp9Date(a.dueAt, { weekday: "short", day: "numeric", month: "short" }) : ""].filter(Boolean).join(" · "),
                badge: memAsgBadge(a), onClick: () => this.setState({ handIn: a.assignmentId }) }))}/></UiCard>
              : <UiCard><UiState kind="empty" title="Nothing set right now.">Your instructors set homework here.</UiState></UiCard>}
          </UiSection>
          <UiSection title="This week’s lessons" link={{ label: "All my lessons", href: "/learn", go: p => this.memGo(p) }}>
            {cur ? ((cur.units || []).length ? <UiCard flush><UiList label="Lessons" rows={v.lessons.map((l, i) => ({ id: "l" + i, icon: "ph ph-book-open-text", title: l.t, meta: l.div, end: l.next, onClick: l.open }))}/></UiCard>
                : <UiCard><UiState kind="empty" title="No lessons published yet.">Your instructor publishes the term’s lessons here.</UiState></UiCard>)
              : this.memNeed(["cur"], () => null, "Your lessons")}
          </UiSection>
          {ev.length ? <UiSection title="Coming up"><UiCard flush><UiList label="Events" rows={ev.map((e, i) => { const x = v.events[i] || {}; const going = x.going === "true";
            return { id: e.eventId, icon: "ph ph-calendar-check", title: e.title, meta: x.when, badge: going ? { tone: "ok", text: "Going" } : null,
              actions: [{ icon: going ? "ph ph-x-circle" : "ph ph-check-circle", label: going ? "I can’t go" : "I’ll go", onClick: x.pick }] }; })}/></UiCard></UiSection> : null}
          {cur && (cur.units || []).length ? <UiSection title="Study helper"><UiCard><NggStudyGate render={() => <CurStudyHelper units={cur.units}/>}/></UiCard></UiSection> : null}
        </>;
      }, "Your homework"),
    };
  },
  /* The hand-in (assign-desk.jsx AsdHandIn, the study bundle): opened from a row, or from a course page in Learn
     (/dashboard/learn?handin=ID), and spent once closed so a refresh does not reopen it. */
  memHandIn() {
    const s = this.state, q = new URLSearchParams(typeof location !== "undefined" ? location.search : "").get("handin");
    const handId = s.handIn || (q && q !== s.handInSeen ? q : null);
    const hand = handId ? ((this.dd("dash") || {}).assignments || []).find(a => a.assignmentId === handId) : null;
    if (!hand) return null;
    const shut = msg => { this.setState({ handIn: null, handInSeen: handId }); mp9DropHandIn(); if (msg) { this.refresh(["dash", "today"]); this.toast(msg); } };
    return <UiSection title={"Hand in: " + hand.title}><UiCard>
      <NggStudyGate key={hand.assignmentId} render={() => <AsdHandIn a={hand} filesMax={(this.dd("dash") || {}).assignmentFilesMax || 5} onClose={() => shut()} onDone={msg => shut(msg || "Handed in.")}/>}/>
    </UiCard></UiSection>;
  },

  /* ── School → Report: upload, check, plan, send ────────────────────────────────────────────────────────── */
  memReport() {
    return {
      title: "Report", lead: "Your school report each term: we read it, you check it, you plan, your mentor approves.",
      body: this.memNeed(["res"], () => {
        const R = this.rsVals(scr => () => this.go(scr)), r = R.rs, ac = R.ac;
        const at = r.sent ? 4 : r.onUpload ? 0 : r.onCheck ? 1 : 2;
        return <>
          {r.dueBanner ? <UiNotice tone="warn" icon="ph ph-calendar-blank" title={r.dueT}>{r.dueS}</UiNotice> : null}
          <UiCard><div className="ui-stack">
            <div className="ui-row-group">
              <UiField as="select" label="Term" value={r.termV} onChange={r.onTerm}>{r.terms.map(t => <option key={t} value={t}>{t}</option>)}</UiField>
            </div>
            <UiSteps label="Your report, step by step" steps={["Upload", "Check", "Plan", "Send"]} at={at}/>
            <div><h2 className="ui-h2">{r.headT}</h2><p className="ui-p">{r.headS}</p></div>
          </div></UiCard>
          {r.onUpload ? <UiSection title="Your report card"><UiCard><div className="ui-stack">
            <p className="ui-p">A clear photo of each page, or the PDF your school sent. Up to 10 MB.</p>
            <div className="ui-head-act">
              <UiFile label={r.reading ? "Reading " + r.file + "…" : "Choose a photo or PDF"} accept="image/*,application/pdf" onChange={r.onFile} busy={r.reading}/>
              <UiButton icon="ph ph-camera" onClick={r.typeIn} disabled={r.reading}>Take a photo</UiButton>
            </div></div></UiCard></UiSection> : null}
          {r.onCheck ? <UiSection title="Check what we read"><UiCard><div className="ui-stack">
            <p className="ui-p">{r.checkMeta}</p>
            <UiTable caption="Subjects and scores" cols={[{ key: "s", label: "Subject" }, { key: "score", label: "Score", num: true }, { key: "last", label: "Last term", num: true }, { key: "x", label: "" }]}
              rows={r.rows.map((x, i) => ({ id: "r" + i,
                s: <input className="ui-input" aria-label={"Subject " + (i + 1)} value={x.s} onChange={x.onS}/>,
                score: <input className="ui-input" inputMode="numeric" aria-label={"Score for " + (x.s || "subject " + (i + 1))} value={x.score} onChange={x.onScore}/>,
                last: <>{x.last}{x.d ? <> <UiBadge tone={/^\+/.test(x.d) ? "ok" : "due"}>{x.d}</UiBadge></> : null}</>,
                x: <UiButton kind="ghost" icon="ph ph-trash" label={"Remove " + (x.s || "this row")} onClick={x.rm}/> }))}/>
            <div className="ui-head-act"><UiButton icon="ph ph-plus" onClick={r.addRow}>Add a subject</UiButton></div>
            {r.hasCls ? <UiField as="select" label={r.clsLabel} hint={r.clsHint} value={r.clsV} onChange={r.onCls}>
              <option value="">Choose…</option>{r.clsOpts.map(o => <option key={o} value={o}>{o}</option>)}</UiField> : null}
            {r.askPromo ? <UiField as="select" label={r.promoLabel} value={r.promoV} onChange={r.onPromo} error={r.promoBd === "#b0361c" ? "Say whether this report promotes you." : undefined}>
              <option value="">Choose…</option><option value="promoted">Promoted to the next class</option><option value="repeated">Repeating this class</option></UiField> : null}
            {r.ckHint ? <UiNotice tone="due" icon="ph ph-warning-circle" title="Every subject needs a name and a score from 0 to 100."/> : null}
            <div className="ui-head-act"><UiButton kind="primary" onClick={r.toPlan}>These are right</UiButton></div>
          </div></UiCard></UiSection> : null}
          {r.onPlan || r.sent ? <UiStats stats={r.kpis.map(k => ({ label: k.k, value: k.v, note: k.s }))}/> : null}
          {r.onPlan ? this.memPlan(r) : null}
          {r.sent ? <>
            <UiSection title="Where it is"><UiCard flush><UiList rows={r.timeline.map((x, i) => ({ id: "tl" + i, icon: x.icon.replace("ph-fill ", "ph "), tone: /check/.test(x.icon) ? "ok" : "", title: x.t, meta: x.s }))}/></UiCard></UiSection>
            {r.reminders.length ? <UiSection title="Your reminders"><UiCard flush><UiList rows={r.reminders.map((x, i) => ({ id: "rm" + i, icon: x.icon, title: x.t, meta: x.s }))}/></UiCard></UiSection> : null}
          </> : null}
          {r.sent && ac.items.length ? <UiSection title="This week’s check-in"><UiCard><div className="ui-stack">
            <p className="ui-p">{ac.meta} · {ac.kept}</p>
            {ac.items.map((it, i) => <div key={i} className="ui-stack">
              <p className="ui-p"><b>{it.t}</b> · {it.prog}</p>
              <UiChoice one ask label={"Did you keep to it?"} options={it.res.map(x => ({ id: x.l, label: x.l, on: x.on === "true", onClick: x.pick || x.go }))}/>
              {it.askWhy ? <UiField label="What got in the way?" value={it.why} onChange={it.onWhy}/> : null}
            </div>)}
            <div className="ui-head-act"><UiButton kind="primary" onClick={ac.submit} disabled={ac.op < 1}>{ac.submitL}</UiButton></div>
          </div></UiCard></UiSection> : null}
          {r.hist.length ? <UiSection title="Earlier terms"><UiCard flush><UiList rows={r.hist.map((h, i) => ({ id: "h" + i, icon: "ph ph-exam", title: h.t, meta: h.s, end: h.avg }))}/></UiCard></UiSection> : null}
        </>;
      }, "Your report"),
    };
  },
  memPlan(r) {
    return <UiSection title="Your plan">{r.aiBusy ? <UiCard><UiState kind="loading" title="Drafting your plan"/></UiCard> : <div className="ui-stack">
      {r.summary ? <UiCard><p className="ui-p">{r.summary}</p></UiCard> : null}
      {r.flags.map((f, i) => <UiNotice key={i} tone="warn" icon="ph ph-flag" title={f.l}/>)}
      {r.plan.map((x, i) => <UiCard key={i}><div className="ui-stack">
        <div className="ui-row-group"><h3 className="ui-h2">{x.s}</h3><UiBadge>{x.now}</UiBadge><UiBadge tone="info">{"Aim: " + x.target}</UiBadge>
          <UiButton kind="ghost" icon="ph ph-minus" label="Lower the aim" onClick={x.tDn}/><UiButton kind="ghost" icon="ph ph-plus" label="Raise the aim" onClick={x.tUp}/></div>
        <UiField label="What you’ll do" value={x.act} onChange={x.onAct}/>
        <UiChoice label={"Days for " + x.s} options={x.days.map(d => ({ id: d.l, label: d.l, on: d.on === "true", onClick: d.go }))}/>
        <div className="ui-cols">
          <UiField as="select" label="Time" value={x.time} onChange={x.onTime}>{x.times.map(t => <option key={t.v} value={t.v}>{t.l}</option>)}</UiField>
          <UiField as="select" label="Place" value={x.place} onChange={x.onPlace}>{x.places.map(t => <option key={t.v} value={t.v}>{t.l}</option>)}</UiField>
        </div>
        <p className="ui-p">{x.whenSay}</p>
        <div className="ui-cols">
          <UiField as="select" label="How" hint={x.methodWhy} value={x.method} onChange={x.onMethod}>{r.methods.map(m => <option key={m} value={m}>{m}</option>)}</UiField>
          <UiField as="select" label="Who helps" value={x.help} onChange={x.onHelp}>{r.helpers.map(m => <option key={m} value={m}>{m}</option>)}</UiField>
        </div>
      </div></UiCard>)}
      <UiCard><div className="ui-stack">
        <UiField label="One habit for the term (optional)" value={r.habit} onChange={r.onHabit}/>
        <UiSection title="Who sees it"><UiList rows={r.to.map(t => ({ id: t.l, icon: t.on === "true" ? "ph ph-check-square" : "ph ph-square", title: t.l, meta: t.s + (t.lock ? " · always" : ""), onClick: t.lock ? undefined : t.go }))}/></UiSection>
        <UiSwitch on={r.commitA === "true"} onClick={r.toggleCommit} label="I’ll keep to this plan" hint="Your mentor reads it and approves it with you."/>
        {r.sendHint ? <UiNotice tone="due" icon="ph ph-warning-circle" title="Say you’ll keep to it first."/> : null}
        <div className="ui-head-act"><UiButton kind="primary" onClick={r.send}>Send my results and plan</UiButton></div>
      </div></UiCard>
    </div>}</UiSection>;
  },

  /* ── Club → Saturday: the day, the mission, attendance ──────────────────────────────────────────────────── */
  memSaturday() {
    const oc = this.dd("oc"), online = !!(oc && !oc.notOnline && !oc.unknown);
    if (online) return this.memSaturdayOnline(oc);
    return {
      title: "Saturday", lead: "This week’s plan at the centre, your mission, and your attendance.",
      body: this.memNeed(["dash", "oc"], () => {
        const v = this.satVals(scr => () => this.go(scr)), rec = this.dd("rec"), R = rec ? this.recordsVals() : null, s = this.state;
        return <>
          <UiStats stats={[{ label: "Date", value: v.sat.date }, { label: "Time", value: v.sat.time }].concat(R ? [{ label: "Attended this term", value: R.rec.attended + " of " + R.rec.ran, note: R.rec.pct }] : [])}/>
          <UiSection title="The day">{typeof FormationDay === "function" ? <UiCard><FormationDay audience="member" centre={this.me().centre || ""} compact={true}/></UiCard>
            : <UiCard flush><UiList rows={v.plan.map((b, i) => ({ id: "p" + i, icon: "ph ph-clock", title: b.a, meta: b.t }))}/></UiCard>}</UiSection>
          <UiSection title={"Missions · " + v.missionsMeta}>
            {((this.dd("dash") || {}).today || []).length ? <UiCard flush><UiList label="Missions" rows={((this.dd("dash") || {}).today || []).map((m, i) => { const x = v.missions[i];
              return { id: m.missionId, icon: "ph ph-flag-banner", title: m.title, meta: [m.prompt, x.sub].filter(Boolean).join(" · "),
                badge: { tone: x.label === "Done" ? "ok" : x.label === "Ready" ? "warn" : x.label === "Try again" ? "due" : "info", text: x.label },
                onClick: x.hasCta ? x.act : undefined, end: x.hasCta ? x.cta : null }; })}/></UiCard>
              : <UiCard><UiState kind="empty" title="No missions this week.">When the week’s mission opens, it shows here.</UiState></UiCard>}
          </UiSection>
          {(this.dd("oc") || {}).unknown && typeof Mp9Online === "function" ? <UiSection title="Online"><UiCard><Mp9Online toast={t => this.toast(t)}/></UiCard><MemOnlineStandard toast={t => this.toast(t)}/></UiSection> : null}
          <UiSection title="What your mentor saw"><UiCard><Mp9Evals data={this.dd("evals")} err={s.er.evals} busy={!!s.ld.evals} retry={() => this.load("evals")} latestOnly={true} mentor={this.mentorInfo().first}/></UiCard></UiSection>
          {R ? <UiSection title="Attendance" link={R.daysMore ? { label: "Show every day", onClick: R.showDays } : null}>
            <UiCard flush><UiTable caption="Days at the centre" cols={[{ key: "d", label: "Day" }, { key: "st", label: "" }, { key: "i", label: "In", num: true }, { key: "o", label: "Out", num: true }]}
              rows={R.days.map((x, i) => ({ id: "d" + i, d: x.d, st: x.st ? <UiBadge tone={x.st === "Present" ? "ok" : x.st === "Late" ? "warn" : "due"}>{x.st}</UiBadge> : "", i: x.i, o: x.o }))}/></UiCard>
          </UiSection> : this.memNeed(["rec"], () => null, "Attendance")}
        </>;
      }, "Saturday"),
    };
  },

  /* ── Club → Saturday, for an NGG Online member: there is no centre day, so the screen leads with the live
     classes, the month against the standard (3 of every 4) and the class checks waiting; then the week's
     missions and what the mentor saw. No formation timetable, no "days at the centre". */
  memSaturdayOnline(oc) {
    return {
      title: "Saturday", lead: "Your live classes, the checks after them, and this week’s mission.",
      body: this.memNeed(["dash"], () => {
        const v = this.satVals(scr => () => this.go(scr)), s = this.state;
        return <>
          <UiCard><Mp9Online toast={t => this.toast(t)}/></UiCard>
          <MemOnlineStandard toast={t => this.toast(t)} data={oc} reload={() => this.load("oc")}/>
          <UiSection title={"Missions · " + v.missionsMeta}>
            {((this.dd("dash") || {}).today || []).length ? <UiCard flush><UiList label="Missions" rows={((this.dd("dash") || {}).today || []).map((m, i) => { const x = v.missions[i];
              return { id: m.missionId, icon: "ph ph-flag-banner", title: m.title, meta: [m.prompt, x.sub].filter(Boolean).join(" · "),
                badge: { tone: x.label === "Done" ? "ok" : x.label === "Ready" ? "warn" : x.label === "Try again" ? "due" : "info", text: x.label },
                onClick: x.hasCta ? x.act : undefined, end: x.hasCta ? x.cta : null }; })}/></UiCard>
              : <UiCard><UiState kind="empty" title="No missions this week.">When the week’s mission opens, it shows here.</UiState></UiCard>}
          </UiSection>
          <UiSection title="What your mentor saw"><UiCard><Mp9Evals data={this.dd("evals")} err={s.er.evals} busy={!!s.ld.evals} retry={() => this.load("evals")} latestOnly={true} mentor={this.mentorInfo().first}/></UiCard></UiSection>
        </>;
      }, "Saturday"),
    };
  },

  /* ── Club → Mentor: the conversation first, what to bring to Saturday beside it ─────────────────────────── */
  memMentor() {
    const M = this.mentorInfo();
    return {
      title: M.has ? M.name : "My mentor", lead: M.has ? M.role + " · " + this.mentorVals(scr => () => this.go(scr)).replyT : M.role,
      actions: M.has ? <UiButton icon="ph ph-arrows-left-right" onClick={() => this.openSheet({ k: "change" })}>Ask for a change</UiButton> : null,
      body: this.memNeed(["chat"], () => {
        const v = this.mentorVals(scr => () => this.go(scr)), c = this.chatVals(), mine = this.dd("mine") || {};
        const items = c.crows.filter(x => !x.isEmpty).map(x => x.isDay ? { id: x.key, day: x.day }
          : { id: x.key, mine: /is-mine/.test(x.cls), text: x.hasT ? (x.hasAbout ? x.about + "\n" : "") + x.t : "", audio: x.hasAudio ? x.audio : "", meta: x.showMeta ? (x.showWho ? x.who + " · " : "") + x.when : "",
            act: x.canRead ? { icon: x.readIcon, label: x.readL, onClick: x.read } : null });
        return <UiCols>
          <UiSection title="Messages"><UiCard flush>
            <UiChat items={items} logRef={this.chatLogRef} label={"Messages with " + M.first} empty={(c.crows.find(x => x.isEmpty) || {}).t}/>
            {c.hasQuietNote ? <div className="ui-card-pad"><UiNotice tone="info" icon="ph ph-moon" title={c.quietNote}/></div> : null}
            {c.showQuick && M.has ? <div className="ui-card-pad"><UiChoice label="Quick replies" options={v.quick.map(q => ({ id: q.l, label: q.l, onClick: q.go }))}/></div> : null}
            {M.has ? <div className="ui-compose">
              {c.vRec ? <div className="ui-row-group"><UiBadge tone="due">Recording {c.vSecs}</UiBadge><UiButton onClick={c.vStop}>Stop</UiButton></div>
                : c.vDone ? <div className="ui-row-group">{c.vReady ? <audio controls src={c.vUrl} aria-label="Listen to your voice note"/> : <UiBadge>Getting it ready…</UiBadge>}
                    <UiButton kind="primary" onClick={c.vSend} disabled={!c.vReady}>Send voice note</UiButton><UiButton kind="ghost" onClick={c.vRedo}>Record again</UiButton></div>
                : <>
                  <UiField as="textarea" label={"Message " + M.first} hint={c.msgNear ? c.msgCount : undefined} value={c.msg} onChange={c.onMsg} onKeyDown={c.onMsgKey} aria-label="Message"/>
                  {c.vIdle ? <UiButton kind="ghost" icon="ph ph-microphone" label="Record a voice note" onClick={c.vStart}/> : null}
                  <UiButton kind="primary" icon="ph ph-paper-plane-tilt" onClick={c.sendMsg} disabled={!String(c.msg || "").trim()}>Send</UiButton>
                </>}
            </div> : null}
          </UiCard></UiSection>
          <div className="ui-stack">
            {M.has && v.hasCd ? <UiSection title={"Before Saturday · " + v.cd}><UiCard><div className="ui-stack">
              <p className="ui-p">Pick up to three things to talk about. {v.prepMeta}.</p>
              <UiChoice label="Things to talk about" options={v.topics.map(t => ({ id: t.l, label: t.l, on: t.on === "true", disabled: t.off, onClick: t.go }))}/>
              <UiField label="Anything else (optional)" value={v.note} onChange={v.onNote}/>
              <div className="ui-head-act"><UiButton onClick={v.sendPrep} disabled={v.prepSent}>{v.prepBtn}</UiButton></div>
            </div></UiCard></UiSection> : null}
            <UiSection title="Next steps">
              {v.steps.length ? <UiCard flush><UiList label="Next steps" rows={v.steps.map((x, i) => ({ id: "st" + i, icon: x.on === "true" ? "ph ph-check-square" : "ph ph-square", tone: x.on === "true" ? "ok" : "", title: x.t, meta: x.due, onClick: x.go }))}/></UiCard>
                : <UiCard><UiState kind="empty" title={v.stepsMeta}/></UiCard>}
            </UiSection>
            {M.has && c.feedback.length && !c.fbSent ? <UiSection title="How it’s going"><UiCard><div className="ui-stack">
              {c.feedback.map((f, k) => <UiChoice key={k} one ask label={f.q} options={f.opts.map(o => ({ id: o.o, label: o.o, on: o.on === "true", onClick: o.pick }))}/>)}
              <p className="ui-p">Only your coordinator sees these answers, not {M.first}.</p>
              <div className="ui-head-act"><UiButton onClick={c.sendFb} disabled={!c.fbReady}>Send</UiButton></div>
            </div></UiCard></UiSection> : M.has && c.fbSent && c.feedback.length ? <UiNotice tone="ok" icon="ph ph-check-circle" title="Thanks. Your coordinator has your answers."/> : null}
            {/* Who can read this conversation is said, not assumed: a child is told the supporting mentor writes here too and that their own mentor sees all of it. */}
            {v.hasSupport ? <UiSection title="Also helping you"><UiCard flush><UiList rows={v.support.map((x, i) => ({ id: "sp" + i, icon: "ph ph-user", title: x.name, meta: x.focus + x.until }))}/>
              <div className="ui-card-pad"><p className="ui-p">They write in this conversation too, and {M.first} sees everything.</p></div></UiCard></UiSection> : null}
            {M.has ? <UiSection title="What we agreed"><UiCard flush><UiList rows={c.agreement.map((t, i) => ({ id: "ag" + i, icon: "ph ph-handshake", title: t }))}/></UiCard></UiSection> : null}
          </div>
        </UiCols>;
      }, "Your messages"),
    };
  },

  /* ── Club → Reflect: how the week went, the weekly review, the study coach ──────────────────────────────── */
  memReflect() {
    return {
      title: "Reflect", lead: "How your week went, worked out from the record, and three minutes to plan the next one.",
      body: this.memNeed(["comp"], () => {
        const v = this.compVals(scr => () => this.go(scr)), cp = v.cp;
        const at = cp.steps.findIndex(x => x.fw === 700);
        return <>
          <UiCard><div className="ui-stack">
            <div className="ui-row-group"><h2 className="ui-h2">{v.comp.verdict}</h2>{v.comp.week ? <UiBadge>{v.comp.week}</UiBadge> : null}</div>
            {v.comp.why ? <p className="ui-p">{v.comp.why}</p> : null}
          </div></UiCard>
          <UiCard flush><UiList label="This week" rows={cp.pulse.map((p, i) => ({ id: "p" + i, icon: p.icon.replace("ph-fill ", "ph "), tone: /warning/.test(p.icon) ? "warn" : /check/.test(p.icon) ? "ok" : "", title: p.k, meta: p.v, onClick: p.go }))}/></UiCard>
          <UiSection title={"Weekly review · " + cp.revMeta}><UiCard>{cp.revDone ? <div className="ui-row-group"><p className="ui-p">{cp.doneT}</p><UiButton kind="ghost" onClick={cp.redo}>Change it</UiButton></div>
            : <div className="ui-stack">
              <UiSteps label="Weekly review" steps={cp.steps.map(x => x.l)} at={at < 0 ? 0 : at}/>
              {cp.s1 ? <><UiChoice ask label="This week I…" options={cp.wins.map(w => ({ id: w.l, label: w.l, on: w.on === "true", onClick: w.go }))}/>
                <UiField label="One thing I’m proud of (optional)" value={cp.proud} onChange={cp.onProud}/></> : null}
              {cp.s2 ? <><UiChoice ask label="What got in the way" options={cp.blocks.map(w => ({ id: w.l, label: w.l, on: w.on === "true", onClick: w.go }))}/>
                {cp.fixes.length ? <UiList rows={cp.fixes.map((f, i) => ({ id: "f" + i, icon: "ph ph-lightbulb", title: f.k, meta: f.t }))}/> : null}</> : null}
              {cp.s3 ? <><UiField label="Next week I want to" value={cp.wish} onChange={cp.onWish}/>
                <UiField label="It would mean" value={cp.outcome} onChange={cp.onOutcome}/>
                <UiField label="What could get in the way" value={cp.obstacle} onChange={cp.onObstacle}/>
                <UiField label="My if-then plan" placeholder={cp.planPh} value={cp.plan} onChange={cp.onPlan} error={cp.planBd === "#b0361c" ? "Write your if-then plan first." : undefined}/>
                <UiSwitch on={cp.shareA === "true"} onClick={cp.toggleShare} label={cp.shareT}/></> : null}
              <div className="ui-head-act">{cp.canBack ? <UiButton kind="ghost" onClick={cp.back}>Back</UiButton> : null}<UiButton kind="primary" onClick={cp.next}>{cp.nextL}</UiButton></div>
            </div>}</UiCard></UiSection>
          <UiSection title="Ask the study coach"><UiCard flush>
            {cp.chatEmpty ? <div className="ui-card-pad"><UiList label="Start with" rows={cp.starters.map((x, i) => ({ id: "s" + i, icon: x.icon, title: x.t, meta: x.s, onClick: x.go }))}/></div>
              : <UiChat label="The study coach" items={cp.msgs.map((m, i) => ({ id: "c" + i, mine: m.al === "flex-end", text: m.text }))}/>}
            <form className="ui-compose" onSubmit={cp.send}>
              <UiField label="Ask anything about studying" value={cp.q} onChange={cp.onQ}/>
              <button type="submit" className="ui-btn" disabled={cp.busy || !String(cp.q || "").trim()}>{cp.busy ? "Thinking…" : "Ask"}</button>
              {cp.canEnd ? <UiButton kind="ghost" onClick={cp.endChat}>Keep a summary</UiButton> : null}
            </form>
          </UiCard></UiSection>
          {v.compEarlier.length ? <UiSection title="Earlier weeks"><UiCard flush><UiList rows={v.compEarlier.map((h, i) => ({ id: "e" + i, icon: "ph ph-calendar", title: h.v, meta: h.w + (h.hasN ? " · " + h.n : "") }))}/></UiCard></UiSection> : null}
        </>;
      }, "Your week"),
    };
  },

  /* ── Club → Projects: what you were put on, with your team; then the club’s posts ──────────────────────── */
  memProjects() {
    return {
      title: "Projects", lead: "Projects your mentor or centre put you on, and what your club is sharing.",
      actions: <UiButton icon="ph ph-users-three" href="/community" go={p => this.memGo(p)}>NGG Community</UiButton>,
      body: <>
        {this.memNeed(["prj"], () => { const v = this.assignedVals();
          return <UiSection title="My projects">{v.assigned.length ? <div className="ui-stack">{v.assigned.map(p => this.memProject(p))}</div>
            : <UiCard><UiState kind="empty" title="No projects for you right now.">When your mentor or centre puts you on one, it shows here.</UiState></UiCard>}</UiSection>; }, "Your projects")}
        {this.memNeed(["feed"], () => { const f = this.feedVals().feed.filter(x => x.id !== "none");
          return <UiSection title="From your club">{f.length ? <div className="ui-stack">{f.map(p => <UiCard key={p.id}><div className="ui-stack">
            <p className="ui-p"><b>{p.by}</b> · {p.when}</p><p>{p.t}</p>
            <div className="ui-row-group">
              <UiButton kind="ghost" icon={p.lkIcon.replace("ph-fill ", "ph ")} onClick={p.like}>{p.likesN}</UiButton>
              <UiButton kind="ghost" icon={p.chIcon.replace("ph-fill ", "ph ")} onClick={p.cheer}>{p.cheersN}</UiButton>
              <UiButton kind="ghost" icon="ph ph-chat-circle" onClick={p.toggle}>{p.cN + (p.cN === 1 ? " comment" : " comments")}</UiButton>
            </div>
            {p.open ? <><UiList rows={p.cmts.map((c, i) => ({ id: "c" + i, icon: "ph ph-user", title: c.w, meta: c.t + (c.pending ? " · waiting for an adult to check it" : "") }))}/>
              <form className="ui-compose" onSubmit={p.send}><UiField label="Write a comment" value={p.draft} onChange={p.onDraft}/><button type="submit" className="ui-btn">Post</button></form></> : null}
          </div></UiCard>)}</div> : <UiCard><UiState kind="empty" title="Nothing from your club yet."/></UiCard>}</UiSection>; }, "Your club’s posts")}
      </>,
    };
  },
  memProject(p) {
    return <UiCard key={p.key}><div className="ui-stack">
      <div><p className="ui-p">{p.eyebrow}</p><h3 className="ui-h2">{p.t}</h3>{p.hasD ? <p className="ui-p">{p.d}</p> : null}</div>
      <UiProgress value={+p.pctN} max={100} text={p.cdLabel + (p.dueL ? " · " + p.dueL : "")}/>
      {p.hasMates ? <UiSection title={p.groupL}><UiList rows={p.mates.map((m, i) => ({ id: "m" + i, icon: m.icon.replace("ph-fill ", "ph "), tone: /check/.test(m.icon) ? "ok" : "", title: m.name }))}/></UiSection> : null}
      {p.hasTeam ? <UiSection title={p.roleL}><p className="ui-p">{p.roleWhat}</p>
        <UiChoice one label="Roles in your group" options={p.roles.map(r => ({ id: r.label, label: r.label + " · " + r.sub, on: r.on === "true", disabled: r.dis, onClick: r.pick }))}/></UiSection> : null}
      {p.hasTeam ? <UiSection title="Team board">{p.boardEmpty ? <UiState kind="empty" title="Nothing on the board yet."/>
        : <UiList rows={p.board.map((b, i) => ({ id: "b" + i, icon: "ph ph-note", title: b.who + " · " + b.kindL, meta: b.body + (b.when ? " · " + b.when : "") + (b.held ? " · an adult is checking it" : "") }))}/>}
        {p.canPost ? <div className="ui-stack"><UiChoice one ask label="Kind of post" options={p.postKinds.map(k => ({ id: k.t, label: k.t, on: k.on === "true", onClick: k.pick }))}/>
          <UiField as="textarea" label="Post to your team" placeholder={p.postPh} value={p.postText} onChange={p.onPostText}/>
          <div className="ui-head-act"><UiButton onClick={p.sendPost} disabled={p.postOff}>Post to the team</UiButton></div></div> : null}</UiSection> : null}
      {p.canMark ? <UiSection title="Finish your part"><div className="ui-stack">
        <UiField as="textarea" label="What you did" value={p.note} onChange={p.onNote}/>
        <UiField as="textarea" label="What you learned" value={p.learned} onChange={p.onLearned} hint={p.markHint}/>
        <div className="ui-head-act"><UiButton onClick={p.mark} disabled={p.markOff}>Mark my part done</UiButton></div></div></UiSection> : null}
      {p.isDone ? <UiNotice tone="ok" icon="ph ph-check-circle" title={p.doneL} action={p.canUndo ? { text: "Not done yet", kind: "ghost", onClick: p.undo } : null}/> : null}
      {p.isExcused ? <UiNotice tone="info" icon="ph ph-info" title={p.excusedL}/> : null}
      {p.hasReviews ? <UiSection title="Review your teammates">{p.reviews.map((r, i) => <div key={i} className="ui-stack">
        <p className="ui-p"><b>{r.name}</b></p>
        {r.rows.map((row, k) => <UiChoice key={k} one ask label={row.q} options={row.opts.map(o => ({ id: o.l, label: o.l, on: o.on === "true", onClick: o.pick }))}/>)}
        <UiField as="textarea" label="Something they did well" value={r.praise} onChange={r.onPraise}/>
        <div className="ui-head-act"><UiButton onClick={r.send} disabled={r.off}>Send review</UiButton></div></div>)}</UiSection> : null}
      {p.hasSum ? <UiSection title={p.sumL}><p className="ui-p">{p.sumScores}</p><UiList rows={p.sumPraise.map((x, i) => ({ id: "pr" + i, icon: "ph ph-quotes", title: x.t }))}/></UiSection> : null}
      {p.sumWait ? <p className="ui-p">{p.sumWaitL}</p> : null}
    </div></UiCard>;
  },

  /* ── Club → Opportunities ──────────────────────────────────────────────────────────────────────────────── */
  memOpps() {
    return {
      title: "Opportunities", lead: "Bootcamps, competitions and volunteering, matched to your age.",
      body: this.memNeed(["opps"], () => { const items = this.oppItems(), v = this.oppsVals();
        return items.length ? <UiCard flush><UiList label="Opportunities" rows={v.opps.map(o => ({ id: o.id, icon: "ph ph-trophy", title: o.t, meta: [o.org, o.type, o.why].filter(Boolean).join(" · "),
            badge: { tone: /^Closes/.test(o.close) ? "warn" : "", text: o.close }, href: o.url || undefined,
            actions: [{ icon: o.saved ? "ph-fill ph-bookmark-simple" : "ph ph-bookmark-simple", label: o.saved ? "Saved · remove" : "Save", onClick: o.save },
              { icon: "ph ph-chat-circle-text", label: "Ask my mentor about it", onClick: o.ask }] }))}/></UiCard>
          : <UiCard><UiState kind="empty" title="Nothing open right now.">Staff add bootcamps, competitions and volunteering here.</UiState></UiCard>; }, "Opportunities"),
    };
  },

  /* ── Me → Progress: the goal, the skills, the courage, the week ─────────────────────────────────────────── */
  memProgress() {
    const s = this.state;
    return {
      title: "Progress", lead: "What you’re working towards, and how your mentor sees you growing.",
      body: this.memNeed(["mine"], () => {
        const go = scr => () => this.go(scr), j = this.dd("courage") ? this.journeyVals() : null, L = this.liVals(go).li, G = this.growVals(go), W = this.wellVals().wl;
        return <>
          <UiStats stats={this.memMomentum().concat(j ? [{ label: "Courage", value: j.courage.label, note: "Seen " + j.courage.date }] : [])}/>
          <UiSection title="My goal">{j ? <UiCard><div className="ui-stack">
            <div><h3 className="ui-h2">{j.goal.t}</h3>{j.goal.why ? <p className="ui-p">{j.goal.why}</p> : null}</div>
            {j.milestones.length ? <UiSteps label="Goal milestones" steps={j.milestones.map(m => m.t)} at={j.milestones.findIndex(m => m.s === "Now") < 0 ? j.milestones.length : j.milestones.findIndex(m => m.s === "Now")}/> : null}
          </div></UiCard> : this.memNeed(["courage"], () => null, "Your goal")}</UiSection>
          <UiSection title={"Life skills · " + L.month}>
            <UiCard><div className="ui-stack">
              <UiChoice one label="Whose view" options={L.modes.map(m => ({ id: m.l, label: memCap(m.l), on: m.on === "true", onClick: m.go }))}/>
              <UiTable caption="Life skills" cols={[{ key: "l", label: "Skill" }, { key: "v", label: L.isBoth ? "You · " + L.mentor : "Score", num: true }, { key: "d", label: L.isMine ? "" : "Change", num: true }]}
                rows={L.rows.map((r, i) => ({ id: "li" + i, l: <><b>{r.l}</b>{r.h ? <><br/><span className="ui-p">{r.h}</span></> : null}{r.gap ? <> <UiBadge tone="warn">You see it differently</UiBadge></> : null}</>,
                  v: L.isMine ? <span className="ui-row-group"><UiButton kind="ghost" icon="ph ph-minus" label={"Lower " + r.l} onClick={r.dn}/>{r.self}<UiButton kind="ghost" icon="ph ph-plus" label={"Raise " + r.l} onClick={r.up}/></span> : r.vT,
                  d: L.isMine ? "" : r.dT }))}/>
              {L.isMine ? <div className="ui-row-group"><UiButton onClick={L.saveSelf} disabled={L.saveOp < 1}>{L.saveL}</UiButton><p className="ui-p">{L.saveNote}</p></div> : null}
              <UiDetails rows={[["Strongest", L.strong], ["To work on", L.focus], ["Total", String(L.tot) + " · " + L.delta]]}/>
              <p className="ui-p">{L.focusNote}</p>
              <div className="ui-head-act"><UiButton onClick={L.pickFocus} disabled={!!s.liAsked}>{L.fL}</UiButton></div>
            </div></UiCard>
          </UiSection>
          <UiSection title="Future me">{G.fsEditing ? <UiCard><div className="ui-stack">
            <UiField as="textarea" label={G.fsLead} placeholder={G.fsPh} value={G.fsD.statement} onChange={G.fsOnStatement}/>
            {G.fsDSteps.map(x => <UiField key={x.l} label={x.l} placeholder={x.ph} value={x.v} onChange={x.on}/>)}
            <p className="ui-p">{memCap(G.fsShareNote)}</p>
            <div className="ui-head-act"><UiButton onClick={G.fsSave} disabled={G.fsCantA === "true"}>Save</UiButton>{G.fsCanCancel ? <UiButton kind="ghost" onClick={G.fsCancel}>Cancel</UiButton> : null}</div>
          </div></UiCard> : <UiCard flush>
            <div className="ui-card-pad"><p className="ui-p">{G.fsLead}</p><h3 className="ui-h2">{G.fsStatement}</h3><p className="ui-p">{G.fsMeta}</p></div>
            <UiList label="Steps" rows={G.fsSteps.map((x, i) => ({ id: "fs" + i, icon: x.pressed === "true" ? "ph ph-check-circle" : "ph ph-circle", tone: x.pressed === "true" ? "ok" : "", title: x.t, onClick: x.toggle }))}/>
            <div className="ui-card-pad"><UiButton kind="ghost" onClick={G.fsStartEdit}>Change it</UiButton></div>
          </UiCard>}</UiSection>
          <UiSection title="This week’s courage dare"><UiCard><div className="ui-stack">
            {G.drPick ? <><UiChoice one label="Pick a dare" options={G.drOpts.map(o => ({ id: o.t, label: o.t, icon: o.icon, on: o.on === "true", onClick: o.pick }))}/>
              <div className="ui-head-act"><UiButton onClick={G.drTake} disabled={G.drCantTakeA === "true"}>Take this dare</UiButton></div></> : null}
            {G.drOn ? <><h3 className="ui-h2">{G.drDare}</h3><div className="ui-head-act"><UiButton onClick={G.drDid}>I did it</UiButton><UiButton kind="ghost" onClick={G.drChange}>Pick another</UiButton></div></> : null}
            {G.drReflect ? <>{this.memCompose(G.cDare)}<UiButton kind="ghost" onClick={G.drBack}>Back</UiButton></> : null}
            {G.drDone ? <UiNotice tone="ok" icon="ph ph-check-circle" title={G.drDoneText}/> : null}
            <p className="ui-p">{G.drCount}</p>
          </div></UiCard></UiSection>
          <UiSection title="Look back"><UiCard><div className="ui-stack">
            <p className="ui-p">{G.lb.when} · {G.lb.date}</p><p>{G.lb.t}</p>
            {G.lbOpen ? <><p className="ui-p"><b>{G.lbPrompt}</b></p>{this.memCompose(G.cLb)}<UiButton kind="ghost" onClick={G.lbSkip}>Show me another</UiButton></> : null}
            {G.lbDone ? <UiNotice tone="ok" icon="ph ph-check-circle" title={G.lbDoneText}/> : null}
          </div></UiCard></UiSection>
          <UiSection title={"Your week · " + W.meta}><UiCard>{W.asking ? <div className="ui-stack">
            {W.qs.map(q => <UiChoice key={q.l} one ask label={q.l} options={q.opts.map(o => ({ id: o.l, label: o.l, on: o.on === "true", onClick: o.go }))}/>)}
            <div className="ui-head-act"><UiButton onClick={W.save} disabled={W.op < 1}>Save</UiButton></div>
          </div> : <div className="ui-stack">
            <UiDetails rows={W.trend.map(t => [t.l, t.now])}/>{W.tip ? <UiNotice tone={W.tipBg === "#fdf6e3" ? "warn" : "ok"} icon="ph ph-lightbulb" title={W.tip}/> : null}
            <UiButton kind="ghost" onClick={W.redo}>Change my answers</UiButton></div>}</UiCard></UiSection>
          <UiSection title="What your mentor saw on Saturdays"><UiCard><Mp9Evals data={this.dd("evals")} err={s.er.evals} busy={!!s.ld.evals} retry={() => this.load("evals")} latestOnly={false} mentor={this.mentorInfo().first}/></UiCard></UiSection>
        </>;
      }, "Your progress"),
    };
  },
  /* A reflection composer (growVals' comp): write, a voice note, a photo, or high-low-next; shared or kept. */
  memCompose(x) {
    return <div className="ui-stack">
      <UiChoice one label="How you’ll say it" options={x.fmts.map(f => ({ id: f.l, label: f.l, icon: f.icon, on: f.on === "true", onClick: f.pick }))}/>
      {x.isWrite ? <UiField as="textarea" label="Your words" placeholder={x.ph} value={x.text} onChange={x.onText}/> : null}
      {x.isHln ? <><UiField label={x.hL} value={x.h} onChange={x.onH}/><UiField label={x.lL} value={x.l} onChange={x.onL}/><UiField label={x.nL} value={x.n} onChange={x.onN}/></> : null}
      {x.isVoice ? <div className="ui-row-group">{x.recIdle ? <UiButton icon="ph ph-microphone" onClick={x.recStart}>Record</UiButton> : null}
        {x.recOn ? <UiButton onClick={x.recStop}>Stop</UiButton> : null}{x.recDone ? <><UiBadge>{x.recLen}</UiBadge><UiButton kind="ghost" onClick={x.recRedo}>Record again</UiButton></> : null}</div> : null}
      {x.isPhoto ? (x.hasPhoto ? <UiButton kind="ghost" onClick={x.removePhoto}>Remove the photo</UiButton> : <UiFile label={x.photoHint} accept="image/*" onChange={x.addPhoto}/>) : null}
      <UiSwitch on={x.shareAria === "true"} onClick={x.toggleShare} label={x.shareT} hint={x.shareHelp}/>
      <div className="ui-head-act"><UiButton onClick={x.send} disabled={x.cantA === "true"}>{x.sendL}</UiButton></div>
    </div>;
  },

  /* ── Me → Achievements: every achievement with its levels (a game; certificates are My record) ───────────── */
  memAchievements() {
    return { title: "Achievements", lead: "Each one has levels. Tap a medal to see them, or to pin it to your showcase.",
      body: typeof RwAchievementsPage === "function" ? <RwAchievementsPage/> : <UiCard><UiState kind="loading" title="Loading your achievements"/></UiCard> };
  },

  /* ── Me → My record: what NGG issued and checked. Each item has an issuer and a date; certificates verify ─── */
  memRecord() {
    return {
      title: "My record", lead: "What NGG has issued and checked. Each certificate can be verified by anyone you show it to.",
      actions: <UiButton icon="ph ph-download-simple" onClick={() => this.passportVals().downloadPassport()}>Download my passport</UiButton>,
      body: this.memNeed(["dash", "rec"], () => {
        const rec = this.dd("rec") || {}, certs = (rec.certificates || []).filter(c => !c.revoked);
        const stats = (this.dd("dash") || {}).stats || {}, awards = (stats.badges || []).map(b => ({ k: b, t: (stats.badgeLabels || {})[b] || b }));
        const A = this.dd("ach") ? this.achVals() : null, done = A ? A.outList.filter(x => x.st === "Confirmed") : [];
        return <>
          <UiSection title="Certificates">{certs.length ? <UiCard flush><UiList label="Certificates" go={p => nggGo(p)} rows={certs.map(c => ({ id: c.certId, icon: "ph ph-certificate", tone: "ok",
              title: c.title || "Certificate " + c.certId, meta: [c.certId, c.daysPresent ? c.daysPresent + " days · " + c.attendanceRate + "%" : "", String(c.issuedAt || "").slice(0, 10)].filter(Boolean).join(" · "),
              badge: { tone: "ok", text: "Verified" }, href: "/cert/" + c.certId }))}/></UiCard>
            : <UiCard><UiState kind="empty" title="No certificates yet.">A certificate comes with a finished term, a course level or a typing test.</UiState></UiCard>}</UiSection>
          <UiSection title="Learning outside NGG">{done.length ? <UiCard flush><UiList label="Confirmed learning outside NGG" rows={done.map((x, i) => ({ id: "o" + i, icon: "ph ph-check-circle", tone: "ok",
              title: x.t, meta: x.s, badge: { tone: "ok", text: "Confirmed" } }))}/></UiCard>
            : <UiCard><UiState kind="empty" title="Nothing confirmed yet." action={<UiButton kind="ghost" onClick={() => this.go("work")}>Add it in My work</UiButton>}>
                When an instructor confirms something you did outside NGG, it is listed here.</UiState></UiCard>}</UiSection>
          {awards.length ? <UiSection title="Awards from NGG"><UiCard flush><UiList label="Awards from NGG" rows={awards.map(x => ({ id: x.k, icon: "ph ph-star", title: x.t, meta: "Given by NGG" }))}/></UiCard></UiSection> : null}
        </>;
      }, "Your record"),
    };
  },

  /* ── Me → My work: the portfolio, and learning outside NGG waiting for an instructor ───────────────────────── */
  memWork() {
    const v = this.state.workView || "portfolio";
    return {
      title: "My work", lead: "What you made, and what you learnt outside NGG. An instructor checks it before your family sees it.",
      body: this.memNeed(["dash"], () => {
        const PF = this.st("mp9.portfolio", []), A = this.dd("ach") ? this.achVals() : null;
        const open = A ? A.outList.filter(x => x.st !== "Confirmed") : [];
        return <>
          <UiTabs label="My work" current={v} items={[{ id: "portfolio", label: "Portfolio", onClick: () => this.setState({ workView: "portfolio" }) },
            { id: "outside", label: "Outside NGG", onClick: () => this.setState({ workView: "outside" }) }]}/>
          {v === "portfolio" ? <UiSection title="Portfolio" link={PF.length ? { label: "Add a piece", onClick: () => this.openSheet({ k: "portfolio" }) } : null}>
            {PF.length ? <UiCard flush><UiList label="Portfolio" rows={PF.map((x, i) => ({ id: "pf" + i, icon: "ph ph-folder-simple", title: x.t, meta: x.k, href: x.url || undefined }))}/></UiCard>
              : <UiCard><UiState kind="empty" title="Add your first piece of work." action={<UiButton kind="primary" onClick={() => this.openSheet({ k: "portfolio" })}>Add a piece</UiButton>}>
                  A design, a project, a story, some code.</UiState></UiCard>}
          </UiSection> : !A ? <UiCard><UiState kind="loading" title="Loading your learning outside NGG"/></UiCard>
          : <UiSection title="Outside NGG" link={A.outForm ? null : { label: "Add something", onClick: A.outOpen }}>
            {A.outForm ? <UiCard><div className="ui-stack">
              {A.outFields.map(f => <UiField key={f.f} label={f.f} placeholder={f.ph} value={f.v} onChange={f.on}/>)}
              <UiField as="textarea" label="Notes" hint="If there’s no file or link, say what you did in a few sentences." value={A.outNotes} onChange={A.outOnNotes}/>
              <UiFile label={A.outFileL} accept="image/*,video/*,application/pdf" multiple onChange={A.outOnFiles}/>
              <div className="ui-head-act"><UiButton kind="primary" onClick={A.outSend} disabled={A.outCant}>Send to an instructor</UiButton><UiButton kind="ghost" onClick={A.outCancel}>Cancel</UiButton></div>
            </div></UiCard> : null}
            {open.length ? <UiCard flush><UiList label="Waiting for a check" rows={open.map((x, i) => ({ id: "o" + i, icon: "ph ph-hourglass-medium", title: x.t, meta: x.s + (x.hasNote ? " · " + x.note : ""),
              badge: { tone: x.st === "Sent back" ? "due" : "warn", text: x.st }, actions: x.canRemove ? [{ icon: "ph ph-trash", label: "Remove " + x.t, onClick: x.remove }] : null }))}/></UiCard>
              : A.outForm ? null : <UiCard><UiState kind="empty" title="Nothing waiting.">A course online, a coding site, a book club: send it and an instructor confirms it. Confirmed ones are in My record.</UiState></UiCard>}
          </UiSection>}
        </>;
      }, "Your work"),
    };
  },

  /* ── Today → League: this week's group, by member ID, and the session's standings (domain/rewards.php) ──── */
  memLeague() {
    return { title: "League", lead: "A new week starts every Monday. Earn XP anywhere in NGG to climb.",
      body: typeof RwLeaguePage === "function" ? <RwLeaguePage/> : <UiCard><UiState kind="loading" title="Loading the league"/></UiCard> };
  },

  /* ── Me → Journal: the Journal is its own app; this is what you wrote and what your mentor said ─────────── */
  memJournal() {
    return {
      title: "Journal", lead: "Your entries and your mentor’s replies. Writing opens the Journal app.",
      actions: <UiButton kind="primary" icon="ph ph-pencil-simple-line" href={MP9_JOURNAL_URL + "?write=1"} go={p => nggGo(p)}>Write in my journal</UiButton>,
      body: this.memNeed(["jm"], () => { const v = this.journalVals(), q = this.qlineVals();
        return <>
          <UiCard><div className="ui-stack">
            <p className="ui-p">Today’s question{v.hasJStreak ? " · " + v.jStreak : ""}</p><h2 className="ui-h2">{v.jPrompt}</h2>
            {v.canReadJ ? <div className="ui-head-act"><UiButton kind="ghost" icon="ph ph-speaker-high" onClick={v.jRead}>{v.jReadL}</UiButton></div> : null}
          </div></UiCard>
          <UiSection title="One line about today"><UiCard><div className="ui-stack">
            <UiChoice one label="How was it" options={q.qMoods.map(m => ({ id: m.m, label: m.m, on: m.on === "true", onClick: m.pick }))}/>
            <UiField label="Your line" value={q.qText} onChange={q.onQText}/>
            <div className="ui-row-group"><UiButton onClick={q.qSave} disabled={q.qCant}>Save it</UiButton>{q.qHasLast ? <p className="ui-p">{q.qLast}</p> : null}</div>
          </div></UiCard></UiSection>
          <UiSection title="Recent entries">{v.hasJEntries ? <div className="ui-stack">{v.jEntries.map((e, i) => <UiCard key={i} flush>
            <UiList rows={[{ id: "e", icon: e.visIcon.replace("ph-fill ", "ph "), title: e.t || "An entry", meta: e.when + " · " + e.visL }]}/>
            {e.hasReplies ? <UiChat label="Replies" items={e.replies.map((r, k) => ({ id: "r" + k, text: r.t, meta: r.from + " · " + r.when }))}/> : null}
          </UiCard>)}</div> : <UiCard><UiState kind="empty" title="You haven’t written yet.">One line is enough. It starts your streak.</UiState></UiCard>}</UiSection>
        </>; }, "Your journal"),
    };
  },

  /* ── Me: who you are. The records and the showcase first; the place's pages are listed after (structure C) ── */
  memMe() {
    const me = this.me();
    return {
      title: "Me", lead: "Who you are, and what you have earned.",
      body: <>
        <UiCard><div className="me-head">{me.photo ? <img className="ui-photo" src={nggPhotoSrc(me.photo)} alt="Your photo"/> : <UiAvatar name={me.name}/>}
          <div><h2 className="ui-h2">{me.name}</h2><p className="ui-p">{me.id || "Your number comes with your first card"}{me.centre ? " · " + me.centre + " centre" : ""}</p></div></div></UiCard>
        {typeof RwRecords === "function" ? <UiSection title="Personal records"><RwRecords/></UiSection> : null}
        {typeof RwShowcase === "function" ? <RwShowcase/> : null}
      </>,
    };
  },

  /* ── Me → Genius ID: the record, the card, sign-in, family, devices ─────────────────────────────────────── */
  memId(who) {
    const s = this.state;
    return {
      title: "Genius ID", lead: "Your record as the desk holds it, your card, and how you sign in.",
      actions: <><UiButton icon="ph ph-qr-code" onClick={() => this.openSheet({ k: "gate" })}>Gate pass</UiButton><UiButton icon="ph ph-pencil-simple" onClick={() => this.openSheet({ k: "profile" })}>Edit profile</UiButton></>,
      body: (() => { const v = this.meVals(), sv = this.sheetVals(scr => () => this.go(scr)), me = this.me();
        return <>
          <UiCard><div className="ui-row-group">{me.photo ? <img className="ui-photo" src={nggPhotoSrc(me.photo)} alt="Your photo"/> : <UiAvatar name={me.name}/>}
            <div><h2 className="ui-h2">{me.name}</h2><p className="ui-p">{me.id || "Your card number comes with your first card"}{me.centre ? " · " + me.centre + " centre" : ""}</p>{v.hasBio ? <p className="ui-p">{v.bioShown}</p> : null}</div></div></UiCard>
          <UiSection title="My record" link={{ label: "Something wrong? Ask to correct it", onClick: v.askProfileChange }}><UiCard><UiDetails rows={v.profileRows.map(r => [r.l, r.none ? "" : r.v])}/></UiCard></UiSection>
          {/* Sign out lives here as well as in the sidebar: on a phone the sidebar is not drawn, and this is where Me's
              account settings are, so it is reachable at every width. */}
          {/* A mentor or instructor who opens their member portal had no way to their own desk from it (audit, 28 Dec 2026). */}
          {typeof window !== "undefined" && window.__nggPortal ? <UiSection title="My other portal"><UiCard flush><UiList go={p => nggGo(p)} rows={[
            window.__nggPortal === "instructor" ? { id: "work", icon: "ph ph-chalkboard-teacher", title: "Instructor Portal", meta: "Your classes", href: "/instructor" }
              : { id: "work", icon: "ph ph-handshake", title: "Mentor Portal", meta: "Your mentees", href: "/mentor" }]}/></UiCard></UiSection> : null}
          <UiSection title="Sign-in and password"><UiCard flush><UiList rows={[{ id: "pw", icon: "ph ph-key", title: sv.signin.email, meta: sv.signin.pwState, onClick: sv.openPassword, end: "Change password" },
            { id: "out", icon: "ph ph-sign-out", title: "Sign out", meta: "Of this device", onClick: () => nggPortalSignOut(this.props.onSignOut) }]}/></UiCard></UiSection>
          <UiSection title="My family"><UiCard><div className="ui-stack">
            <p className="ui-p">Give a parent or guardian your Anchor Circle code so they can follow your progress.</p>
            <div className="ui-row-group"><UiBadge>{v.codeText}</UiBadge><UiButton kind="ghost" onClick={v.toggleCode}>{v.codeLabel}</UiButton></div>
            <UiDetails rows={[["Linked", v.circle.linked.join(", ")]]}/>
          </div></UiCard></UiSection>
          <UiSection title="Devices signed in" link={v.devices.length > 1 ? { label: "Sign out of the others", onClick: v.signOutAll } : null}>
            <UiCard flush><UiList rows={v.devices.map((x, i) => ({ id: "dv" + i, icon: "ph ph-device-mobile", title: x.t, meta: x.when, badge: x.cur ? { tone: "ok", text: "This one" } : null,
              actions: x.notCur ? [{ icon: "ph ph-sign-out", label: "Sign out of " + x.t, onClick: x.signOut }] : null }))}/></UiCard></UiSection>
          <UiSection title="How your portal reads"><UiCard><div className="ui-stack">
            <UiChoice one label="Words" options={[["simple", "Plain words"], ["full", "Full words"]].map(([k, l]) => ({ id: k, label: l, on: this.viewMode() === k, onClick: () => this.setView(k) }))}/>
            <p className="ui-p">Plain words uses simpler names for the same pages. Nothing moves.</p></div></UiCard></UiSection>
          {/* These draw their own box and hide themselves when they do not apply (no registration open, no centre
              Wi-Fi, not a volunteer), so they are not wrapped: a heading over nothing is the empty card this replaced. */}
          {typeof RclProgress === "function" ? <RclProgress who="member"/> : null}
          {typeof Mp9Wifi === "function" ? <Mp9Wifi toast={t => this.toast(t)}/> : null}
          {typeof Mp9VolWallet === "function" ? <Mp9VolWallet/> : null}
          <UiSection title="My data"><UiCard><div className="ui-stack">
            <div className="ui-head-act"><UiButton icon="ph ph-download-simple" onClick={sv.exportData}>Download my data</UiButton></div>
            {sv.delAsk ? <UiButton kind="danger" onClick={sv.startDel}>Ask to delete my account</UiButton>
              : <UiNotice tone="due" icon="ph ph-warning" title="Your centre lead calls your guardian before anything is deleted." action={{ text: "Send the request", kind: "danger", onClick: sv.doDel }}>
                  <UiButton kind="ghost" onClick={sv.cancelDel}>Keep my account</UiButton></UiNotice>}
          </div></UiCard></UiSection>
        </>; })(),
    };
  },

  /* ── Me → Genius ID → Money ────────────────────────────────────────────────────────────────────────────── */
  memMoney() {
    const s = this.state;
    return {
      title: "Money", crumb: "Money", lead: "Your dues, fines and training place. Your parent or guardian pays from the family account.",
      body: <>
        {(() => { const a = this.accVals().acc; return <UiStats stats={[{ label: "To pay now", value: this.accVals().balance, note: a.pill, tone: this.accVals().owes ? "due" : "ok" }]
          .concat(a.stats.map(x => ({ label: x.k, value: x.v, note: x.s })))}/>; })()}
        {this.memNeed(["stmt", "comp9"], () => { const v = this.moneyVals(scr => () => this.go(scr));
          return <>
            <UiSection title="What’s owed">{v.owedNone ? <UiCard><UiState kind="empty" title="Nothing owed."/></UiCard>
              : <UiCard flush><UiList rows={v.owedList.map((o, i) => ({ id: "ow" + i, icon: "ph ph-receipt", title: o.w, meta: o.s, end: o.a }))}/></UiCard>}</UiSection>
            <UiSection title="Training place"><UiNotice tone={v.mou.fg === "#9b2c14" ? "due" : v.mou.fg === "#1d6b30" ? "ok" : "info"} icon="ph ph-graduation-cap" title={v.mou.cost + " · " + v.mou.status}>{v.mou.note}</UiNotice></UiSection>
            <UiSection title="Fines"><UiCard flush><UiList rows={v.finesList.map((f, i) => ({ id: "fn" + i, icon: "ph ph-gavel", title: f.t, meta: f.d, end: f.a, badge: f.st ? { tone: "due", text: f.st } : null }))}/></UiCard></UiSection>
            <UiSection title="Statement" link={v.ledgerMore ? { label: "Show all " + v.ledgerN, onClick: v.showLedger } : null}>
              {v.ledger.length ? <UiCard flush><UiTable caption="Statement" cols={[{ key: "d", label: "Date" }, { key: "w", label: "What" }, { key: "c", label: "Charge", num: true }, { key: "p", label: "Paid", num: true }, { key: "bal", label: "Balance", num: true }]}
                rows={v.ledger.map((l, i) => ({ id: "lg" + i, d: l.d, w: <>{l.w}{l.sub ? <><br/><span className="ui-p">{l.sub}</span></> : null}</>, c: l.c, p: l.p, bal: l.bal }))}/></UiCard>
                : <UiCard><UiState kind="empty" title="Nothing on your statement yet."/></UiCard>}
            </UiSection>
          </>; }, "Your account")}
        <UiSection title="Ask my parent to pay"><UiCard><Mp9AskParent toast={t => this.toast(t)} focus={!!s.askFocus} onFocused={() => this.setState({ askFocus: false })}/></UiCard></UiSection>
      </>,
    };
  },

  /* ── Me → Help: the people who keep you safe, then the desk ─────────────────────────────────────────────── */
  memHelp() {
    const v = this.helpVals();
    return {
      title: "Help", lead: "Tell someone trained to help. Only they see what you write.",
      actions: <UiButton kind="primary" icon="ph ph-phone" href={v.sg.tel}>Call {v.sg.name}</UiButton>,
      body: <>
        <UiCols>
          <UiSection title="Tell us what’s happening"><UiCard>{v.concernSent ? <div className="ui-stack">
            <UiNotice tone="ok" icon="ph ph-check-circle" title={"Sent to " + v.sg.name + "."}>{v.cRef && v.cRef !== "sent" ? "Your reference is " + v.cRef + ". " : ""}They’ll talk to you today.</UiNotice>
            <UiButton kind="ghost" onClick={v.resetConcern}>Tell us something else</UiButton></div>
            : <div className="ui-stack">
              <UiChoice one ask label="What it’s about" options={v.cats.map(c => ({ id: c.c, label: c.c, on: c.on === "true", onClick: c.pick }))}/>
              {v.hasCat ? <><UiField as="textarea" label="Say what happened" hint="Even one sentence. You don’t have to say everything." value={v.cText} onChange={v.onCText}/>
                <div className="ui-head-act"><UiButton onClick={v.sendConcern}>Send it privately</UiButton></div></> : null}
            </div>}</UiCard></UiSection>
          <div className="ui-stack">
            <UiSection title="Who reads it"><UiCard flush><UiList rows={[{ id: "sg", icon: "ph ph-shield-check", title: v.sg.name, meta: v.sg.role, href: v.sg.tel, end: "Call" }]}/></UiCard></UiSection>
            <UiSection title="Something else"><UiCard flush><UiList rows={[
              { id: "sup", icon: "ph ph-lifebuoy", title: "Ask NGG", meta: "When something isn’t working", onClick: () => this.go("support") },
              { id: "rec", icon: "ph ph-tray", title: "My requests", meta: "Leave, a new ID card, correcting your details, an appeal", onClick: () => this.go("records") },
              { id: "idea", icon: "ph ph-lightbulb", title: "Share an idea", meta: "Or tell us how NGG is going for you", onClick: () => this.openSheet({ k: "idea" }) }]}/></UiCard></UiSection>
          </div>
        </UiCols>
      </>,
    };
  },
  memSupport() {
    const q = new URLSearchParams(location.search), no = Number(q.get("case")) || 0;
    return {
      title: "Ask NGG", crumb: "Ask NGG", lead: "When something in NGG isn’t working. The team replies here and by email.",
      body: typeof NggSupportDesk === "function" ? <UiCard><NggSupportDesk api={NGGApi.member.support} initialCase={no} source="portal"
        safeguard={{ text: "Tell " + this.sgInfo().name + " instead", onClick: () => this.go("help") }}
        onCase={n => { try { history.replaceState(history.state, "", "/dashboard/support" + (n ? "?case=" + n : "")); } catch (_) {} }}/></UiCard>
        : <UiCard><UiState kind="error" title="The help desk didn’t load." onRetry={() => location.reload()}/></UiCard>,
    };
  },

  /* ── Me → Help → My requests ───────────────────────────────────────────────────────────────────────────── */
  memRecords() {
    return {
      title: "My requests", crumb: "My requests", lead: "What you’ve asked the desk for, and its replies.",
      body: this.memNeed(["reqs"], () => { const v = this.recordsVals();
        return <>
          <UiSection title="Ask the desk"><UiCard><div className="ui-stack">
            <UiChoice one ask label="What you need" options={v.reqKinds.map(k => ({ id: k.k, label: k.k, on: k.on === "true", onClick: k.pick }))}/>
            {v.rHas ? <>{v.rFields.map(f => <UiField key={f.f} as={/Why|why|What|Anything|Say/.test(f.f) ? "textarea" : "input"} type={/YYYY/.test(f.f) ? "date" : undefined}
                label={f.f.replace(/ \(YYYY-MM-DD[^)]*\)/, "")} value={f.v} onChange={f.on}/>)}
              {v.rNoticeOn ? <UiNotice tone="warn" icon="ph ph-clock" title={v.rNotice}/> : null}
              <div className="ui-head-act"><UiButton onClick={v.rSend} disabled={v.rCant}>Send to the desk</UiButton><UiButton kind="ghost" onClick={v.rCancel}>Cancel</UiButton></div></> : null}
          </div></UiCard></UiSection>
          <UiSection title="My requests">{(this.dd("reqs") || {}).requests && this.dd("reqs").requests.length ? <UiCard flush><UiList rows={v.reqList.map(x => ({ id: x.key, icon: "ph ph-tray", title: x.t,
              meta: x.when + (x.hasReply ? " · " + x.reply.split("\n\n").slice(-1)[0] : ""), badge: { tone: x.sText === "Approved" || x.sText === "Thanked" ? "ok" : x.sText === "Declined" ? "due" : x.sText === "Withdrawn" ? "" : "warn", text: x.sText },
              actions: x.canWithdraw ? [{ icon: "ph ph-arrow-u-up-left", label: "Withdraw " + x.t, onClick: x.withdraw }] : null }))}/></UiCard>
            : <UiCard><UiState kind="empty" title="You haven’t asked the desk anything yet."/></UiCard>}</UiSection>
        </>; }, "Your requests"),
    };
  },
});

/* NGG Online: the month against the standard (3 of every 4 live classes) and the check after each class
   (domain/online-standard.php). Built from the kit; it sits under the live classes on the Saturday screen. */
function MemOnlineStandard({ toast, data, reload }) {
  const [own, setOwn] = React.useState(null), [err, setErr] = React.useState(""), [open, setOpen] = React.useState(null);
  const fetchOwn = React.useCallback(() => {
    NGGApi.member.onlineClasses().then(r => { setOwn(r); setErr(""); }).catch(e => setErr((e && e.code) === "not_online" ? "skip" : "error"));
  }, []);
  React.useEffect(() => { if (!data) fetchOwn(); }, [data, fetchOwn]);
  const load = data && reload ? reload : fetchOwn, d = data || own;
  if (err === "skip") return null;
  if (err) return <UiCard><UiState kind="error" title="Your class checks didn’t load." onRetry={load}/></UiCard>;
  if (!d) return <UiCard><UiState kind="loading"/></UiCard>;
  const st = d.standard, checks = d.checks || [];
  const day = s => new Intl.DateTimeFormat(typeof NGG_LOCALE === "string" ? NGG_LOCALE : undefined, { weekday: "long", day: "numeric", month: "long" }).format(new Date(s + "T12:00:00Z"));
  return <>
    {st && st.due ? <UiCard>
      <UiProgress value={st.present} max={st.due} label="Live classes this month"
        text={st.present + " of " + st.due + " live classes this month" + (st.late ? " · late " + st.late : "") + (st.meets ? " · on track" : " · aim for " + st.need)}/>
      <p className="ui-p">NGG Online asks for at least 3 of every 4 classes. Joining more than 10 minutes after the start counts as late.</p>
    </UiCard> : null}
    <UiSection title="Class checks">
      {open ? <UiCard><MemClassCheck item={open} toast={toast} done={() => { setOpen(null); load(); }}/></UiCard>
        : checks.length ? <UiCard flush><UiList label="Class checks to answer" rows={checks.map(c => ({ id: c.classId + c.date, icon: "ph ph-check-square", title: c.title,
            meta: day(c.date) + (c.attended ? "" : " · from the recording"), badge: { tone: "warn", text: "To answer" }, onClick: () => setOpen(c) }))}/></UiCard>
        : <UiCard><UiState kind="empty" title="No class check waiting.">After each live class, a few questions on it appear here for three days.</UiState></UiCard>}
    </UiSection>
  </>;
}

/* One check: the lesson's own questions (or two recall questions), marked the moment it is sent. */
function MemClassCheck({ item, toast, done }) {
  const [q, setQ] = React.useState(null), [err, setErr] = React.useState(""), [a, setA] = React.useState({}), [busy, setBusy] = React.useState(false), [res, setRes] = React.useState(null);
  const load = React.useCallback(() => {
    setErr("");
    NGGApi.member.onlineCheck(item.classId, item.date).then(r => { if (r.done) setRes(r); else setQ(r); }).catch(e => setErr((e && e.data && e.data.detail) || "This check didn’t load."));
  }, [item.classId, item.date]);
  React.useEffect(() => { load(); }, [load]);
  if (err) return <UiState kind="error" title={err} onRetry={load}/>;
  if (res) return <div className="ui-stack" role="status">
    <UiStats stats={[{ label: "Your score", value: res.pct + "%", note: res.feedback, tone: res.pct >= 50 ? "ok" : "due" }]}/>
    {(res.notes || []).map(n => <p key={n} className="ui-p">{n}</p>)}
    <UiButton onClick={done}>Back to class checks</UiButton>
  </div>;
  if (!q) return <UiState kind="loading"/>;
  const qs = q.questions || [];
  const missing = qs.filter(x => a[x.id] === undefined || a[x.id] === "").length;
  const send = async () => {
    if (busy || missing) return;
    setBusy(true);
    try { setRes(await NGGApi.member.onlineCheckSubmit(item.classId, item.date, a)); }
    catch (e) { toast((e && e.data && e.data.detail) || "It didn’t send. Your answers are still here: try again."); }
    finally { setBusy(false); }
  };
  return <form className="ui-stack" onSubmit={e => { e.preventDefault(); send(); }} aria-label={"Class check: " + q.title}>
    <p className="ui-p">{q.title} · a few questions on the class. Answer in your own words; your mentor sees how you did.</p>
    {qs.map((x, i) => x.kind === "mcq"
      ? <UiChoice key={x.id} one ask label={(i + 1) + ". " + x.prompt} options={(x.options || []).map((o, k) => ({ id: x.id + k, label: o, on: a[x.id] === k, onClick: () => setA(Object.assign({}, a, { [x.id]: k })) }))}/>
      : <UiField key={x.id} as="textarea" rows={3} label={(i + 1) + ". " + x.prompt} value={a[x.id] || ""} maxLength={2000}
          onChange={e => setA(Object.assign({}, a, { [x.id]: e.target.value }))}/>)}
    <div className="ui-stack">
      <UiButton kind="primary" onClick={send} disabled={busy || !!missing}>{busy ? "Sending…" : "Send my answers"}</UiButton>
      <UiButton kind="ghost" onClick={done}>Not now</UiButton>
    </div>
    {missing ? <p className="ui-p" role="status">{missing === 1 ? "One question" : missing + " questions"} still to answer.</p> : null}
  </form>;
}
