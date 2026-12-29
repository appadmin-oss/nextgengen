/* Instructor Portal v2 — a hand-written view over the SAME controller as v6.

   ip6-app.jsx renders (nggDesign() === "v2" ? Ip6ViewV2 : Ip6View)(v): the data,
   the API calls, the timers, the offline queue and every handler are v6's.
   This file only decides how `v` looks. Rules (docs/design/IMPLEMENTING-A-DESIGN.md):
   · every value and handler Ip6View uses is used here;
   · the root keeps `i6-app` (shared resets, 44px targets, the tests' hook) and
     every other class is `iv2-*` (styles-app.css, end);
   · landmarks, roles, aria and labels are v6's, so tests/instructor-v6.test.js
     runs against both (`NGG_DESIGN=v2 node tests/instructor-v6.test.js`).
   Type: staff tools run on Source Sans 3 alone (canvas Type board). */

const iv2Ic = (cls, fallback) => "ph " + (cls ? String(cls).replace(/^ph\s+/, "") : fallback);
/* Colours the controller computes from data (a level, a status, a cell) are
   passed through; selection and hover come from aria in CSS. */
const iv2Paint = (o) => o ? { background: o.bg, color: o.fg, borderColor: o.ring || o.bd } : null;

/* Navigation: one simple left menu of six (owner's choice). Pages with parts show
   tabs inside the page. Every v6 screen has exactly one home. */
const IV2_TOP = [
  { key: "today", label: "Today", icon: "ph-house", home: "today", ids: ["today"] },
  { key: "class", label: "Class", icon: "ph-chalkboard-teacher", home: "roll", ids: ["plan", "curriculum", "roll", "teach", "exit", "log"] },
  { key: "marking", label: "Marking", icon: "ph-pen-nib", home: "marking", ids: ["marking", "assignments", "skills"] },
  { key: "students", label: "Students", icon: "ph-users-three", home: "students", ids: ["students", "analytics", "student", "results"] },
  { key: "messages", label: "Messages", icon: "ph-chat-circle", home: "community", ids: ["community"] },
  { key: "help", label: "Help", icon: "ph-lifebuoy", home: "support", ids: ["support", "academy", "report"] },
];
const IV2_LABEL = { students: "Class list", analytics: "Class progress", log: "Session log" };
function iv2Model(v) {
  const scr = {}; let cur = "";
  dcL(v.screenTree).forEach(a => {
    const kids = dcL(a.kids);
    if (!kids.length) { const id = { Today: "today", "Summer School": "summer" }[a.label] || a.label.toLowerCase(); scr[id] = { id, l: a.label, go: a.go, badge: a.badge }; if (a.on) cur = id; }
    kids.forEach(k => { scr[k.id] = { id: k.id, l: IV2_LABEL[k.id] || k.l, go: k.go, badge: k.badge }; if (k.cur) cur = k.id; });
  });
  const on = v.on || {};
  if (on.student || on.results) cur = cur && IV2_TOP[1].ids.includes(cur) ? cur : "student";
  if (on.report) cur = "report";
  const top = IV2_TOP.find(t => t.ids.includes(cur)) || (cur === "summer" ? null : IV2_TOP[0]);
  const tops = IV2_TOP.map(t => ({ ...t, on: t === top, go: (scr[t.home] || {}).go, badge: t.ids.map(id => scr[id] && scr[id].badge).filter(Boolean).length }));
  if (scr.summer) tops.push({ key: "summer", label: "Summer School", icon: "ph-sun", on: cur === "summer", go: scr.summer.go, badge: 0 });
  const tabs = !top ? [] : top.ids.filter(id => scr[id] && id !== "student" && id !== "results" && id !== "report").map(id => ({ ...scr[id], cur: id === cur }));
  return { cur, top, tops, tabs: tabs.length > 1 ? tabs : [], scr };
}

function Ip6ViewV2(v) {
  const T = dcT, L = dcL, B = dcB;
  const M = iv2Model(v);
  const courseSwitch = (
    <div className="iv2-cp">
      <button type="button" onClick={v.cpToggle} aria-expanded={v.cpOpenA} aria-haspopup="listbox" aria-label={"Course: " + dcS(v.cs?.name) + ". Change course"} className="iv2-cp-b">
        <span className="iv2-tag" style={{ background: v.cs?.tagBg, color: v.cs?.tagFg }}>{T(v.cs?.short)}</span>
        <span className="iv2-cp-n">{T(v.cs?.name)}</span>
        <i aria-hidden="true" className="ph ph-caret-up-down"/>
      </button>
      {v.cpOpen && (
        <div className="iv2-pop">
          <div className="iv2-search"><i aria-hidden="true" className="ph ph-magnifying-glass"/><input value={v.cpQ} onChange={v.onCpQ} onKeyDown={v.cpKey} autoFocus={B(true)} placeholder="Search your courses" aria-label="Search your courses"/></div>
          <div role="listbox" aria-label="Your courses" className="iv2-pop-l">
            {L(v.cpList).map((c, i) => (
              <button key={i} type="button" role="option" aria-selected={c?.on} onClick={c?.pick} className="iv2-opt">
                <span className="iv2-tag" style={{ background: c?.tagBg, color: c?.tagFg }}>{T(c?.short)}</span>
                <span className="iv2-opt-t"><b>{T(c?.name)}</b><span>{T(c?.sub)}</span></span>
                {c?.cur && <i aria-hidden="true" className="ph ph-check"/>}
              </button>
            ))}
          </div>
          {v.cpNone && <span className="iv2-mut iv2-pad">{"No course matches “" + dcS(v.cpQ) + "”."}</span>}
        </div>
      )}
    </div>
  );
  const wide = !!v.wide, narrow = !!v.narrow, on = v.on || {};
  const pageTitle = M.cur === "today" || !M.scr[M.cur] ? v.title : (M.top ? M.top.label : v.title);
  const pageEyebrow = v.subtitle;
  return (
    <div ref={v.rootRef} className={"i6-app iv2" + (wide ? " is-wide" : " is-narrow")}>
      <div className="iv2-col">
        {/* ── The chrome: one simple left menu. Course, concern and you sit in it too. ── */}
        {wide && (
          <aside className="iv2-menu" aria-label="Instructor portal menu">
            <a href="/" className="iv2-logo" aria-label="Next Generation Genius: website home" title="Website home"><img src="/assets/logo.png" alt="" width="30" height="30"/><b>Instructor</b></a>
            {courseSwitch}
            <nav aria-label="Instructor portal" className="iv2-menu-n">
              {M.tops.map((t, i) => <button key={i} type="button" onClick={t.go} aria-current={t.on ? "page" : undefined} className="iv2-menu-b"><i aria-hidden="true" className={"ph " + t.icon}/><span>{t.label}</span>{t.badge > 0 && <span className="iv2-count">{t.badge}</span>}</button>)}
            </nav>
            <button type="button" onClick={v.goReport} className="iv2-concern"><i aria-hidden="true" className="ph ph-shield-warning"/>Report a concern</button>
            <div className="iv2-who">
              <span className="iv2-av iv2-av-dark">{T(v.me?.initials)}</span>
              <span className="iv2-who-t"><b>{T(v.me?.name)}</b><span>{T(v.me?.role)}</span></span>
              <button type="button" onClick={v.signOutMe} aria-label="Sign out" title="Sign out" className="iv2-icon-b"><i aria-hidden="true" className="ph ph-sign-out"/></button>
            </div>
          </aside>
        )}
        {narrow && (
          <header className="iv2-appbar">
            {v.showBack && <button type="button" onClick={v.back} aria-label={v.backL ? "Back to " + v.backL : "Back"} className="iv2-icon-b"><i aria-hidden="true" className="ph ph-arrow-left"/></button>}
            {courseSwitch}
            <span className="iv2-grow"/>
            {v.timerOn && <button type="button" onClick={v.stopTimer} className="iv2-timer">{T(v.timerText)}</button>}
            <button type="button" onClick={v.goReport} aria-label="Report a concern" className="iv2-concern iv2-concern-i"><i aria-hidden="true" className="ph ph-shield-warning"/></button>
            <button type="button" onClick={v.askSignOut} aria-label="Sign out" className="iv2-icon-b iv2-icon-plain"><span className="iv2-av iv2-av-dark">{T(v.me?.initials)}</span></button>
          </header>
        )}

        <main className="iv2-main">
          {v.mainSlot}
          <div className="iv2-page">

            <div className="iv2-title">
              <div>
                {wide && v.showBack && <button type="button" onClick={v.back} className="iv2-back"><i aria-hidden="true" className="ph ph-caret-left"/>{T(v.backL)}</button>}
                <span className="iv2-mut">{T(pageEyebrow)}</span><h1 className="iv2-h1">{T(pageTitle)}</h1></div>
              {wide && v.timerOn && <button type="button" onClick={v.stopTimer} className="iv2-timer"><i aria-hidden="true" className="ph ph-timer"/>{T(v.timerText)}<i aria-hidden="true" className="ph ph-stop"/></button>}
            </div>
            {M.tabs.length > 0 && (
              <nav aria-label={M.top.label} className="iv2-tabs">
                {M.tabs.map((k, i) => <button key={i} type="button" onClick={k.go} aria-current={k.cur ? "page" : undefined} className="iv2-tab">{T(k.l)}{k.badge && <span className="iv2-dotb" aria-label={k.badge + " to do"}/>}</button>)}
              </nav>
            )}

            {v.rw?.netBar && (
              <div role="status" className="iv2-net" style={{ background: v.rw?.netBg, borderColor: v.rw?.netBd, color: v.rw?.netFg }}>
                <div className="iv2-net-r">
                  <i aria-hidden="true" className={iv2Ic(v.rw?.netIcon, "ph-wifi-slash")}/>
                  <span>{T(v.rw?.netT)}</span>
                  {v.rw?.hasQueue && <button type="button" onClick={v.rw?.toggleQueue} aria-expanded={v.rw?.queueOpenA} className="iv2-link">{T(v.rw?.queueL)}</button>}
                  <button type="button" onClick={v.rw?.retry} className="iv2-btn iv2-btn-s iv2-btn-line">Retry now</button>
                </div>
                {v.rw?.queueOpen && <ul className="iv2-queue">{L(v.rw?.queue).map((x, i) => <li key={i}><i aria-hidden="true" className={iv2Ic(x?.icon, "ph-clock")}/><span>{T(x?.label)}</span><span className="iv2-small">{T(x?.at)}</span></li>)}</ul>}
              </div>
            )}
            {v.rw?.roBar && <div role="note" className="iv2-note"><i aria-hidden="true" className="ph ph-eye"/><span>{T(v.rw?.roT)}</span></div>}

            {/* ── Today ── */}
            {on.today && <>
              <section className="iv2-hero">
                <div className="iv2-hero-t">
                  <span className="iv2-live"><span className="iv2-live-dot"/>{"Your class · " + dcS(v.course?.time)}</span>
                  <h2 className="iv2-hero-h">{"Week " + dcS(v.course?.week) + " · " + dcS(v.course?.unit)}</h2>
                  <span className="iv2-mut">{dcS(v.course?.room) + " · " + dcS(v.hereN) + " here"}</span>
                </div>
                <div role="group" aria-label="Activity timer" className="iv2-timers">
                  <i aria-hidden="true" className="ph ph-timer"/>
                  {L(v.timers).map((t, i) => <button key={i} type="button" onClick={t?.start}>{T(t?.n)}</button>)}
                </div>
                <div className="iv2-plan">
                  {L(v.plan).map((p, i) => <span key={i} data-cur={Number(p?.fw) >= 600 || p?.fw === "bold" ? "true" : undefined}><span className="iv2-plan-t">{T(p?.t)}</span>{T(p?.a)}</span>)}
                </div>
              </section>
              <section aria-labelledby="loop-h" className="iv2-card">
                <div className="iv2-card-h"><h2 id="loop-h" className="iv2-h2">Today’s teaching loop</h2><span className="iv2-mut">{T(v.loopMeta)}</span></div>
                <ol className="iv2-loop">
                  {L(v.loop).map((l, i) => (
                    <li key={i}>
                      <button type="button" onClick={l?.go} style={{ background: l?.bg, borderColor: l?.bd }}>
                        <span className="iv2-loop-n"><i aria-hidden="true" className={iv2Ic(l?.icon, "ph-circle")} style={{ color: l?.ic }}/>{T(l?.n)}</span>
                        <span className="iv2-loop-t">{T(l?.t)}</span>
                        <span className="iv2-small" style={{ color: l?.fg }}>{T(l?.s)}</span>
                      </button>
                    </li>
                  ))}
                </ol>
                <button type="button" onClick={v.nextAct?.go} className="iv2-btn iv2-btn-dark iv2-self"><i aria-hidden="true" className={iv2Ic(v.nextAct?.icon, "ph-arrow-right")}/>{T(v.nextAct?.l)}</button>
                {v.hasWarn && <div role="note" className="iv2-note iv2-note-warn"><i aria-hidden="true" className="ph ph-warning"/><span>{T(v.warnText)}</span></div>}
              </section>
              <h2 className="iv2-h2">Your class at a glance</h2>
              <div className="iv2-cards">
                {L(v.todayCards).map((c, i) => (
                  <button key={i} type="button" onClick={c?.go} className="iv2-gl">
                    <span className="iv2-ib"><i aria-hidden="true" className={iv2Ic(c?.icon, "ph-circle")}/></span>
                    <span className="iv2-gl-t"><span className="iv2-gl-h">{T(c?.t)}</span><span style={{ color: c?.tone }}>{T(c?.d)}</span></span>
                    <i aria-hidden="true" className="ph ph-caret-right"/>
                  </button>
                ))}
              </div>
            </>}

            {/* ── Plan ── */}
            {on.plan && <>
              <section className="iv2-card iv2-goal">
                <label className="iv2-field"><span>Lesson goal</span><input value={v.goal} onChange={v.onGoal} aria-label="Lesson goal"/></label>
                <span className="iv2-budget"><b style={{ color: v.phTotFg }}>{T(v.phTot)}</b><span className="iv2-mut">{T(v.phBudgetL)}</span></span>
              </section>
              <section className="iv2-card iv2-row iv2-soft">
                <span className="iv2-ib" style={{ background: v.cs?.tagBg, color: v.cs?.tagFg }}><i aria-hidden="true" className={iv2Ic(v.cs?.icon, "ph-toolbox")}/></span>
                <span><b>{T(v.cs?.kitT)}</b><span className="iv2-mut">{T(v.cs?.kit)}</span></span>
              </section>
              {v.hasCarry && <div role="note" className="iv2-note"><i aria-hidden="true" className="ph ph-arrow-bend-down-right"/><span>{T(v.carryText)}</span></div>}
              <ol className="iv2-phases">
                {L(v.phases).map((p, i) => (
                  <li key={i} className="iv2-card">
                    <div className="iv2-phase-h">
                      <span className="iv2-ib"><i aria-hidden="true" className={iv2Ic(p?.icon, "ph-circle")}/></span>
                      <span className="iv2-phase-t"><b>{dcS(p?.n) + ". " + dcS(p?.t)}</b><span className="iv2-mut">{T(p?.why)}</span></span>
                      <span role="group" aria-label={dcS(p?.t) + " minutes"} className="iv2-step">
                        <button type="button" onClick={p?.dn} aria-label="Shorter"><i aria-hidden="true" className="ph ph-minus"/></button>
                        <span>{dcS(p?.m) + " min"}</span>
                        <button type="button" onClick={p?.up} aria-label="Longer"><i aria-hidden="true" className="ph ph-plus"/></button>
                      </span>
                    </div>
                    {p?.isReview && <div className="iv2-sub">{L(v.retr).map((r, j) => <div key={j} className="iv2-retr"><span><span className="iv2-tag">{T(r?.tag)}</span> {T(r?.q)}</span><button type="button" onClick={r?.swap} className="iv2-btn iv2-btn-s iv2-btn-line"><i aria-hidden="true" className="ph ph-arrows-clockwise"/>Swap</button></div>)}</div>}
                    {p?.isHinge && <div className="iv2-sub"><b>{T(v.hinge?.q)}</b><span className="iv2-mut">{T(v.hinge?.optsText)}</span></div>}
                    {p?.isGuided && <span className="iv2-sub iv2-mut">{T(v.pairText)}</span>}
                    <input value={p?.note} onChange={p?.onNote} placeholder={p?.ph} aria-label={"Notes for " + dcS(p?.t)} className="iv2-input"/>
                  </li>
                ))}
              </ol>
              <div className="iv2-actions iv2-sticky">
                <button type="button" onClick={v.resetPlan} className="iv2-btn iv2-btn-line">Reset</button>
                <button type="button" onClick={v.startTeach} className="iv2-btn iv2-btn-dark"><i aria-hidden="true" className="ph ph-play"/>Teach this lesson</button>
              </div>
            </>}

            {/* ── Teach ── */}
            {on.teach && <>
              {v.rollOpen && <div role="note" className="iv2-note iv2-note-warn"><i aria-hidden="true" className="ph ph-warning"/><span>{"Roll isn’t closed. Cold call uses the " + dcS(v.hereN) + " marked here."}</span><button type="button" onClick={v.goRoll} className="iv2-btn iv2-btn-s iv2-btn-line">Take the roll</button></div>}
              <div aria-hidden="true" className="iv2-segs">{L(v.tSegs).map((g, i) => <span key={i} style={{ flex: g?.f, background: g?.bg }}/>)}</div>
              <section aria-live="polite" className="iv2-teach">
                <div className="iv2-teach-h">
                  <span className="iv2-teach-t">
                    <span className="iv2-k">{"Phase " + dcS(v.tp?.n) + " of " + dcS(v.tp?.of)}</span>
                    <span className="iv2-teach-n">{T(v.tp?.t)}</span>
                    <span className="iv2-teach-c">{T(v.tp?.cue)}</span>
                  </span>
                  <span className="iv2-clock" style={{ color: v.tp?.clockFg }}>{T(v.tp?.clock)}</span>
                </div>
                {v.tp?.hasNote && <span className="iv2-teach-note">{T(v.tp?.note)}</span>}
                <div className="iv2-teach-a">
                  <button type="button" onClick={v.tPause} className="iv2-btn iv2-btn-ghost"><i aria-hidden="true" className={iv2Ic(v.tp?.pIcon, "ph-pause")}/>{T(v.tp?.pL)}</button>
                  <button type="button" onClick={v.tAdd} className="iv2-btn iv2-btn-ghost">+2 min</button>
                  <span className="iv2-grow"/>
                  <button type="button" onClick={v.tNext} className="iv2-btn iv2-btn-gold">{T(v.tp?.nextL)}<i aria-hidden="true" className="ph ph-arrow-right"/></button>
                </div>
              </section>
              <div className="iv2-two">
                <section aria-labelledby="cc-h" className="iv2-card">
                  <div className="iv2-card-h"><h2 id="cc-h" className="iv2-h2">Cold call</h2><span className="iv2-mut">{T(v.ccMeta)}</span></div>
                  <div aria-live="polite" className="iv2-cc">{T(v.ccName)}</div>
                  <div className="iv2-actions">
                    <button type="button" onClick={v.ccPick} className="iv2-btn iv2-btn-dark">Call on someone</button>
                    {v.ccHas && <button type="button" onClick={v.ccLater} className="iv2-btn iv2-btn-line">Come back to them</button>}
                  </div>
                  {v.ccHas && <div role="group" aria-label="How did they answer?" className="iv2-chipset">{L(v.ccOut).map((o, i) => <button key={i} type="button" onClick={o?.go} aria-pressed={o?.on} style={{ background: o?.bg, borderColor: o?.ring }}><i aria-hidden="true" className={iv2Ic(o?.icon, "ph-circle")}/>{T(o?.l)}</button>)}</div>}
                  <span className="iv2-small">Ask the question first, pause, then call a name. Everyone present is called once before anyone twice. Press C.</span>
                </section>
                <section aria-labelledby="hq-h" className="iv2-card">
                  <div className="iv2-card-h"><h2 id="hq-h" className="iv2-h2">Hinge check</h2><span className="iv2-mut">{T(v.hqMeta)}</span></div>
                  <span className="iv2-q">{T(v.hinge?.q)}</span>
                  <div className="iv2-hq">
                    {L(v.hq).map((h, i) => (
                      <div key={i} style={{ background: h?.bg, borderColor: h?.bd }}>
                        <span><b>{T(h?.k)}</b> {T(h?.l)}</span>
                        <button type="button" onClick={h?.dn} aria-label={"One fewer " + dcS(h?.k)}><i aria-hidden="true" className="ph ph-minus"/></button>
                        <span className="iv2-hq-n">{T(h?.n)}</span>
                        <button type="button" onClick={h?.up} aria-label={"One more " + dcS(h?.k)}><i aria-hidden="true" className="ph ph-plus"/></button>
                      </div>
                    ))}
                  </div>
                  {v.hqHas && <div role="status" className="iv2-note" style={{ background: v.hqBg, color: v.hqFg }}><b>{dcS(v.hqPct) + " right."}</b> {T(v.hqAdvice)}</div>}
                  <span className="iv2-small">Everyone shows an answer at once (fingers or mini-whiteboards). Count the hands, then decide.</span>
                </section>
              </div>
            </>}

            {/* ── Exit ticket ── */}
            {on.exit && <>
              <section className="iv2-card iv2-soft"><span className="iv2-k">{"Exit ticket · week " + dcS(v.course?.week)}</span><span className="iv2-q">{T(v.exitQ)}</span></section>
              <div className="iv2-kpis">{L(v.exSum).map((k, i) => <div key={i}><span className="iv2-mut">{T(k?.l)}</span><span className="iv2-kpi" style={{ color: k?.fg }}>{T(k?.n)}</span></div>)}</div>
              <section aria-label="Results" className="iv2-card iv2-flush">
                <div className="iv2-card-h iv2-pad"><span className="iv2-mut">{T(v.exMeta)}</span><button type="button" onClick={v.exAllGot} className="iv2-btn iv2-btn-s iv2-btn-line">Mark the rest “Got it”</button></div>
                {L(v.exRows).map((r, i) => (
                  <div key={i} className="iv2-prow">
                    <span className="iv2-av">{T(r?.initials)}</span><span className="iv2-prow-n">{T(r?.name)}</span>
                    <div role="radiogroup" aria-label={r?.name} className="iv2-seg">{L(r?.opts).map((o, j) => <button key={j} type="button" role="radio" aria-checked={o?.on} onClick={o?.pick} style={iv2Paint(o)}>{T(o?.l)}</button>)}</div>
                  </div>
                ))}
              </section>
              <section aria-labelledby="mc-h" className="iv2-card">
                <h2 id="mc-h" className="iv2-h2">What tripped them up?</h2>
                {v.hqHint && <span className="iv2-mut">{T(v.hqHintT)}</span>}
                <div className="iv2-chipset">{L(v.miscs).map((m, i) => <button key={i} type="button" aria-pressed={m?.on} onClick={m?.pick} style={{ borderColor: m?.ring, borderWidth: m?.bw }}>{T(m?.l)}</button>)}</div>
              </section>
              <section aria-labelledby="wf-h" className="iv2-card">
                <h2 id="wf-h" className="iv2-h2">Whole-class feedback</h2>
                {L(v.wcf).map((w, i) => <div key={i} className="iv2-kv"><span className="iv2-k">{T(w?.k)}</span><span>{T(w?.t)}</span></div>)}
                <div className="iv2-row-end"><span className="iv2-small">Read it to the class at the start of next Saturday instead of writing comments on every answer.</span><button type="button" onClick={v.shareWcf} className="iv2-btn iv2-btn-s iv2-btn-line"><i aria-hidden="true" className="ph ph-share-network"/>{T(v.shareWcfL)}</button></div>
              </section>
              <div className="iv2-actions iv2-sticky"><button type="button" onClick={v.exSave} className="iv2-btn iv2-btn-dark" style={{ opacity: v.exOp }}>{T(v.exSaveL)}</button></div>
            </>}

            {/* ── Community ── */}
            {on.community && <>
              <section className="iv2-card iv2-soft">
                <div className="iv2-row"><span className="iv2-ib"><i aria-hidden="true" className="ph ph-users-three"/></span><span><h2 className="iv2-h2">Your class channel is in Community</h2><span className="iv2-mut">{dcS(v.cs?.channel) + " · " + dcS(v.cmMeta) + ". Posts, questions, homework and showcases live there."}</span></span></div>
                <div className="iv2-actions">
                  <a href={v.cmUrl} target="_blank" rel="noopener" className="iv2-btn iv2-btn-dark">{"Open " + dcS(v.cs?.channel)}<i aria-hidden="true" className="ph ph-arrow-up-right"/></a>
                  {L(v.cmCompose).map((c, i) => <a key={i} href={c?.url} target="_blank" rel="noopener" className="iv2-btn iv2-btn-line"><i aria-hidden="true" className={iv2Ic(c?.icon, "ph-pencil-simple")}/>{T(c?.l)}</a>)}
                </div>
              </section>
              <section aria-labelledby="nq-h" className="iv2-card">
                <div className="iv2-card-h"><h2 id="nq-h" className="iv2-h2">Waiting for you</h2><span className="iv2-mut">{T(v.cmNeedMeta)}</span></div>
                {L(v.cmNeed).map((q, i) => <div key={i} className="iv2-item"><span className="iv2-av">{T(q?.ini)}</span><span className="iv2-item-t"><b>{dcS(q?.who) + " · " + dcS(q?.kind)}</b><span className="iv2-mut">{T(q?.body)}</span></span><a href={q?.url} target="_blank" rel="noopener" className="iv2-btn iv2-btn-s iv2-btn-line">{T(q?.cta)}<i aria-hidden="true" className="ph ph-arrow-up-right"/></a></div>)}
                {v.cmNeedNone && <div className="iv2-empty"><i aria-hidden="true" className="ph ph-check-circle"/>Every question has a reply.</div>}
              </section>
              {v.hwHas && (
                <section aria-labelledby="hw-h" className="iv2-card">
                  <div className="iv2-card-h"><h2 id="hw-h" className="iv2-h2">{"Homework · " + dcS(v.hw?.t)}</h2><span className="iv2-mut">{"Due " + dcS(v.hw?.due)}</span></div>
                  <div className="iv2-meter"><span className="iv2-bar"><span style={{ width: v.hw?.pct }}/></span><span>{dcS(v.hw?.n) + " of " + dcS(v.hw?.of) + " handed in"}</span></div>
                  {v.hw?.hasMissing && <div className="iv2-chipset iv2-chipset-static"><span className="iv2-k">Not yet:</span>{L(v.hw?.missing).map((m, i) => <span key={i} className="iv2-chip">{T(m)}</span>)}</div>}
                  <div className="iv2-actions">
                    <button type="button" onClick={v.hw?.nudge} className="iv2-btn iv2-btn-dark" style={{ opacity: v.hw?.nOp }}><i aria-hidden="true" className="ph ph-bell-ringing"/>{T(v.hw?.nudgeL)}</button>
                    <a href={v.hw?.url} target="_blank" rel="noopener" className="iv2-btn iv2-btn-line">Review hand-ins in Community<i aria-hidden="true" className="ph ph-arrow-up-right"/></a>
                  </div>
                </section>
              )}
            </>}

            {/* ── Roll ── */}
            {on.roll && <>
              <label className="iv2-search iv2-search-l">
                <i aria-hidden="true" className="ph ph-magnifying-glass"/>
                <input value={v.q} onChange={v.onQ} placeholder="Search the class" aria-label="Search the class"/>
                {v.hasQ && <button type="button" onClick={v.clearQ} aria-label="Clear" className="iv2-icon-b"><i aria-hidden="true" className="ph ph-x"/></button>}
              </label>
              {v.rollOpen && <button type="button" onClick={v.allHere} className="iv2-btn iv2-btn-line iv2-self"><i aria-hidden="true" className="ph ph-checks"/>Mark everyone here</button>}
              <div className="iv2-roll">
                {L(v.roll).map((x, i) => (
                  <div key={i} className="iv2-roll-r">
                    <button type="button" onClick={x?.open} className="iv2-roll-who"><span className="iv2-av">{T(x?.initials)}</span><span className="iv2-item-t"><b>{T(x?.name)}</b><span className="iv2-small">{T(x?.pct)}</span></span></button>
                    <button type="button" onClick={x?.toggle} disabled={B(v.rollClosed)} aria-pressed={x?.h} className="iv2-here" style={{ background: x?.bg, color: x?.fg, borderColor: x?.bd }}><i aria-hidden="true" className={iv2Ic(x?.icon, "ph-circle")}/>{T(x?.label)}</button>
                  </div>
                ))}
                {v.rollEmpty && <p className="iv2-empty">No one matches.</p>}
              </div>
              <div className="iv2-actions iv2-sticky">
                {v.rollOpen && <button type="button" onClick={v.closeRoll} className="iv2-btn iv2-btn-dark">{"Close roll · " + dcS(v.hereN) + " here, " + dcS(v.awayN) + " away"}</button>}
                {v.rollClosed && <div className="iv2-note iv2-note-ok"><i aria-hidden="true" className="ph ph-lock-simple"/><span>Roll closed.</span><button type="button" onClick={v.reopenRoll} className="iv2-btn iv2-btn-s iv2-btn-line">Reopen</button></div>}
              </div>
            </>}

            {/* ── Session log ── */}
            {on.log && <>
              {v.logFiled && <div role="status" className="iv2-note iv2-note-ok"><i aria-hidden="true" className="ph ph-check-circle"/>{"Filed for week " + dcS(v.course?.week) + ". You can still add remarks."}</div>}
              <section className="iv2-card">
                {L(v.logPrompts).map((p, i) => <label key={i} className="iv2-field"><span>{T(p?.p)}</span><textarea value={p?.v} onChange={p?.on} rows="2"/></label>)}
                {v.logOpen && <button type="button" onClick={v.fileLog} disabled={B(v.logCant)} className="iv2-btn iv2-btn-dark iv2-self" style={{ opacity: v.logOp }}>File session log</button>}
              </section>
              <section className="iv2-card iv2-flush">
                <div className="iv2-card-h iv2-pad"><h2 className="iv2-h2">Remarks</h2><span className="iv2-mut">Short notes on each child. Their mentor sees them; guardians don't.</span></div>
                {L(v.remRows).map((r, i) => (
                  <div key={i} className="iv2-acc">
                    <button type="button" onClick={r?.toggle} aria-expanded={r?.open} className="iv2-acc-b">
                      <span className="iv2-av">{T(r?.initials)}</span>
                      <span className="iv2-item-t"><b>{T(r?.name)}</b>{r?.hasN && <span className="iv2-small">{T(r?.last)}</span>}</span>
                      {r?.hasN && <span className="iv2-badge iv2-badge-soft">{T(r?.n)}</span>}
                      <i aria-hidden="true" className="ph ph-caret-down"/>
                    </button>
                    {r?.open && (
                      <div className="iv2-acc-p">
                        <div className="iv2-chipset">{L(r?.chips).map((c, j) => <button key={j} type="button" onClick={c?.add}>{T(c?.c)}</button>)}</div>
                        <form onSubmit={v.addRem} className="iv2-inline-form"><input value={v.remText} onChange={v.onRem} aria-label="Write a remark" placeholder="Or write your own" className="iv2-input"/><button type="submit" className="iv2-btn iv2-btn-dark iv2-btn-s">Add</button></form>
                      </div>
                    )}
                  </div>
                ))}
              </section>
            </>}

            {/* ── Skills ── */}
            {on.skills && <>
              <div role="tablist" aria-label="Skill" className="iv2-pills">{L(v.skTabs).map((t, i) => <button key={i} type="button" role="tab" aria-selected={t?.on} onClick={t?.pick}>{T(t?.t)}</button>)}</div>
              <section className="iv2-card">
                <span className="iv2-k">{"Skill " + dcS(v.skN) + " of " + dcS(v.skTotal)}</span>
                <span className="iv2-h2">{T(v.skTitle)}</span>
                <div aria-hidden="true" className="iv2-dist">{L(v.skDist).map((d, i) => <span key={i} style={{ width: d?.w, background: d?.bg }}/>)}</div>
                <div className="iv2-legend">{L(v.skDist).map((d, i) => <span key={i}><span style={{ background: d?.bg }}/><strong>{T(d?.n)}</strong> {T(d?.l)}</span>)}</div>
              </section>
              <section aria-labelledby="pl-h" className="iv2-card iv2-soft">
                <div className="iv2-card-h iv2-card-h-start"><i aria-hidden="true" className="ph ph-sparkle"/><h2 id="pl-h" className="iv2-h2">Mixed-level plan</h2>{v.planIdle && <button type="button" onClick={v.runPlan} className="iv2-btn iv2-btn-s iv2-btn-dark iv2-push">Suggest how to teach it</button>}</div>
                {v.hasPairs && <><div className="iv2-chipset iv2-chipset-static">{L(v.pairs).map((p, i) => <span key={i} className="iv2-chip">{T(p?.a)}<i aria-hidden="true" className="ph ph-arrows-left-right"/>{T(p?.b)}</span>)}</div><span className="iv2-small">Pairs: each "not yet" student with someone at "can teach it".</span></>}
                {v.planBusy && <span className="iv2-mut">Reading the board…</span>}
                {v.planHas && L(v.planLines).map((l, i) => <div key={i} className="iv2-kv"><span className="iv2-k">{T(l?.k)}</span><span>{T(l?.t)}</span></div>)}
              </section>
              <section aria-labelledby="an-h" className="iv2-card">
                <button type="button" onClick={v.toggleAnch} aria-expanded={v.skAnchA} className="iv2-acc-b iv2-acc-plain"><h2 id="an-h" className="iv2-h3">What each level looks like</h2><i aria-hidden="true" className={iv2Ic(v.skAnchChev, "ph-caret-down")}/></button>
                {v.skAnchOpen && <><div className="iv2-anchors">{L(v.skAnchors).map((a, i) => <div key={i} style={{ background: a?.bg, color: a?.fg }}><b>{T(a?.l)}</b><span>{T(a?.d)}</span></div>)}</div><span className="iv2-small">Mark what you saw today, not what you expect. Moving a student up needs one line of evidence.</span></>}
              </section>
              <section className="iv2-card iv2-flush">
                {L(v.skRows).map((r, i) => (
                  <div key={i} className="iv2-prow iv2-prow-wrap">
                    <div className="iv2-prow-who"><span className="iv2-av">{T(r?.initials)}</span><span className="iv2-prow-n">{T(r?.name)}</span>{r?.hasDelta && <span className="iv2-chip iv2-chip-ok"><i aria-hidden="true" className="ph ph-arrow-up"/>{T(r?.delta)}</span>}</div>
                    <div role="radiogroup" aria-label={"Level for " + dcS(r?.name)} className="iv2-seg">{L(r?.opts).map((o, j) => <button key={j} type="button" role="radio" aria-checked={o?.on} onClick={o?.pick} style={iv2Paint(o)}>{T(o?.l)}</button>)}</div>
                    {r?.evOn && <input value={r?.evV} onChange={r?.onEv} placeholder={r?.evPh} aria-label={r?.evPh} className="iv2-input" style={{ borderColor: r?.evBd }}/>}
                  </div>
                ))}
              </section>
              <div className="iv2-actions iv2-sticky"><button type="button" onClick={v.skSave} className="iv2-btn iv2-btn-dark">Save marks for this skill</button></div>
            </>}

            {/* ── Marking ── */}
            {on.marking && <>
              {v.mkHas && (
                <section className="iv2-card">
                  <div className="iv2-card-h"><span className="iv2-k">{"Answer " + dcS(v.mk?.n) + " of " + dcS(v.mk?.of) + " · " + dcS(v.mk?.unit)}</span><span className="iv2-pager"><button type="button" onClick={v.mkPrev} aria-label="Previous answer" className="iv2-icon-b"><i aria-hidden="true" className="ph ph-caret-left"/></button><button type="button" onClick={v.mkNext} aria-label="Next answer" className="iv2-icon-b"><i aria-hidden="true" className="ph ph-caret-right"/></button></span></div>
                  <span className="iv2-h3">{T(v.mk?.who)}</span>
                  <span className="iv2-q">{T(v.mk?.q)}</span>
                  <div className="iv2-answer">{T(v.mk?.a)}</div>
                  <div className="iv2-score"><span className="iv2-k">Mark</span>{L(v.mk?.scores).map((x, i) => <button key={i} type="button" onClick={x?.pick} aria-pressed={x?.on} style={{ background: x?.bg, color: x?.fg }}>{T(x?.v)}</button>)}<span className="iv2-mut">{"of " + dcS(v.mk?.max)}</span></div>
                  <label className="iv2-field">
                    <span className="iv2-field-h"><span>{"Feedback for " + dcS(v.mk?.who)}</span><button type="button" onClick={v.draftFb} disabled={B(v.mkCant)} className="iv2-btn iv2-btn-s iv2-btn-line" style={{ opacity: v.mkOp }}><i aria-hidden="true" className="ph ph-sparkle"/>Draft for me</button></span>
                    <textarea value={v.mk?.fb} onChange={v.onFb} rows="3" placeholder="What was right, and one thing to add"/>
                    {v.fbBusy && <span className="iv2-small">Drafting… edit it before you save.</span>}
                  </label>
                  <button type="button" onClick={v.saveMk} disabled={B(v.mkCant)} className="iv2-btn iv2-btn-dark iv2-self" style={{ opacity: v.mkOp }}>Save and next</button>
                </section>
              )}
              {v.mkAll && <div role="status" className="iv2-card iv2-empty"><i aria-hidden="true" className="ph ph-check-circle"/><b>All clear</b><span className="iv2-mut">Every written answer is marked.</span></div>}
              <section className="iv2-card">
                <h2 className="iv2-h2">Assignments</h2>
                {L(v.assignments).map((a, i) => (
                  <div key={i} className="iv2-item">
                    <span className="iv2-item-t"><b>{T(a?.t)}</b><span className="iv2-small">{dcS(a?.div) + " · due " + dcS(a?.due) + " · " + dcS(a?.sub) + " of " + dcS(a?.of) + " submitted"}</span><span className="iv2-bar"><span style={{ width: a?.w }}/></span></span>
                    <button type="button" className="iv2-btn iv2-btn-s iv2-btn-line">{"Grade " + dcS(a?.toGrade)}</button>
                  </div>
                ))}
              </section>
              {v.examsBox}
            </>}

            {/* ── Curriculum ── */}
            {on.curriculum && v.currBox}
            <div className="iv2-up">
              <span className="iv2-mut">{T(v.u?.doneLine)}</span>
              <button type="button" onClick={v.u?.upload} className="iv2-btn iv2-btn-s iv2-btn-line"><i aria-hidden="true" className="ph ph-upload-simple"/>Add material</button>
              {v.u?.canPublish && <button type="button" onClick={v.u?.pub} className="iv2-btn iv2-btn-s iv2-btn-dark">Publish</button>}
            </div>

            {/* ── Students ── */}
            {on.students && <>
              <section className="iv2-card iv2-row iv2-soft">
                <i aria-hidden="true" className="ph ph-map-trifold iv2-big-i"/>
                <span className="iv2-grow"><b>Where is each child in the curriculum?</b> Place the whole class in one go: each child has a suggested year, with the reason.</span>
                <button type="button" onClick={v.openPlace} className="iv2-btn iv2-btn-dark iv2-btn-s">Place the class</button>
              </section>
              <div className="iv2-card iv2-flush">
                {L(v.studentRows).map((x, i) => (
                  <button key={i} type="button" onClick={x?.open} className="iv2-srow">
                    <span className="iv2-av">{T(x?.initials)}</span>
                    <span className="iv2-item-t"><b>{T(x?.name)}</b><span className="iv2-small">{"Attended " + dcS(x?.attendText) + " · mostly " + dcS(x?.top)}</span></span>
                    <span aria-hidden="true" className="iv2-cells">{L(x?.cells).map((c, j) => <span key={j} title={c?.t} style={{ background: c?.bg }}/>)}</span>
                    <i aria-hidden="true" className="ph ph-caret-right"/>
                  </button>
                ))}
              </div>
            </>}

            {/* ── One student ── */}
            {on.student && <>
              <section className="iv2-card iv2-row">
                <span className="iv2-av iv2-av-l">{T(v.st?.initials)}</span>
                <span className="iv2-item-t"><span className="iv2-k">Strongest · next to work on</span><b className="iv2-h3">{dcS(v.stStrong) + " · " + dcS(v.stNext)}</b></span>
              </section>
              <div className="iv2-kpis">{L(v.stK).map((k, i) => <div key={i}><span className="iv2-mut">{T(k?.k)}</span><span className="iv2-kpi">{T(k?.v)}</span></div>)}</div>
              <div role="tablist" aria-label="Student record" className="iv2-tabs">{L(v.stTabs).map((t, i) => <button key={i} type="button" role="tab" aria-selected={t?.on} onClick={t?.pick} className="iv2-tab">{T(t?.l)}</button>)}</div>
              {v.st_overview && <>
                <section className="iv2-card">
                  <div className="iv2-quote"><span className="iv2-k">Your note</span>{T(v.st?.note)}</div>
                  <span className="iv2-small">{"You see " + dcS(v.st?.first) + " as their instructor. Mentor notes, check-ins and family details stay with their mentor (" + dcS(v.st?.mentor) + ") and the centre lead."}</span>
                </section>
                <section className="iv2-card iv2-soft">
                  <div className="iv2-card-h iv2-card-h-start"><i aria-hidden="true" className="ph ph-sparkle"/><span className="iv2-h3">Progress note for the mentor</span>{v.sumIdle && <button type="button" onClick={v.runSum} className="iv2-btn iv2-btn-s iv2-btn-dark iv2-push">Write it from the record</button>}</div>
                  {v.sumBusy && <span className="iv2-mut">Reading skills, work and attendance…</span>}
                  {v.sumHas && <><p>{T(v.sumText)}</p><div className="iv2-actions"><button type="button" onClick={v.sendSum} className="iv2-btn iv2-btn-dark">{"Send to " + dcS(v.st?.mentor)}</button><button type="button" onClick={v.runSum} className="iv2-btn iv2-btn-line">Rewrite</button></div></>}
                </section>
              </>}
              {v.st_assess && <>
                <section aria-label="Skills" className="iv2-card">
                  <div className="iv2-card-h iv2-card-h-col"><h2 className="iv2-h2">{"Mark " + dcS(v.st?.first) + "’s skills"}</h2><span className="iv2-mut">Four levels, not scores. Moving up needs one line of what you saw.</span></div>
                  {v.asNoSkills && <p className="iv2-mut">No skills are set for this course yet. The club admin adds them in the Control Room.</p>}
                  {L(v.asRows).map((r, i) => (
                    <div key={i} className="iv2-prow iv2-prow-wrap iv2-prow-in">
                      <div className="iv2-prow-who"><span className="iv2-prow-n">{T(r?.t)}</span><span className="iv2-small">{T(r?.now)}</span></div>
                      <div role="radiogroup" aria-label={r?.t} className="iv2-seg">{L(r?.opts).map((o, j) => <button key={j} type="button" role="radio" aria-checked={o?.on} onClick={o?.go} style={{ background: o?.bg, color: o?.fg }}><span aria-hidden="true" className="iv2-lvl" style={{ background: o?.dot }}/>{T(o?.l)}</button>)}</div>
                      {r?.needEv && <input value={r?.ev} onChange={r?.onEv} aria-label="What you saw" placeholder={r?.evPh} className="iv2-input"/>}
                    </div>
                  ))}
                  {v.asHasSkills && <button type="button" onClick={v.asSave} disabled={B(v.asSaveOff)} className="iv2-btn iv2-btn-dark iv2-self" style={{ opacity: v.asSaveOp }}>{T(v.asSaveL)}</button>}
                </section>
                <section aria-label="Written note" className="iv2-card">
                  <h2 className="iv2-h2">{"A note on " + dcS(v.st?.first)}</h2>
                  <div role="radiogroup" aria-label="What kind of note" className="iv2-seg">{L(v.asKinds).map((k, i) => <button key={i} type="button" role="radio" aria-checked={k?.on} onClick={k?.go} style={{ background: k?.bg, color: k?.fg }}>{T(k?.l)}</button>)}</div>
                  <textarea value={v.asNote} onChange={v.onAsNote} rows="3" aria-label="Your note" placeholder={v.asNotePh} className="iv2-input"/>
                  <div className="iv2-row-end"><button type="button" onClick={v.asSendNote} disabled={B(v.asNoteOff)} className="iv2-btn iv2-btn-dark" style={{ opacity: v.asNoteOp }}>Save the note</button><span className="iv2-small">{"It goes on their record, where their mentor (" + dcS(v.st?.mentor) + ") reads it. A worrying note is flagged to the safeguarding lead."}</span></div>
                </section>
                <section aria-label="Course checklist" className="iv2-card iv2-row">
                  <i aria-hidden="true" className="ph ph-list-checks iv2-big-i"/>
                  <span className="iv2-grow"><b>{"Where is " + dcS(v.st?.first) + " in the course?"}</b>{" The portal estimates it from the lessons done online. Tick what " + dcS(v.st?.first) + " has really done."}</span>
                  <button type="button" onClick={v.openCheck} className="iv2-btn iv2-btn-s iv2-btn-line">Tick what they’ve done</button>
                </section>
                <section aria-label="Lesson answers" className="iv2-card iv2-row">
                  <i aria-hidden="true" className="ph ph-pen-nib iv2-big-i"/>
                  {v.asHasAns && <><span className="iv2-grow">{T(v.asAnsL)}</span><button type="button" onClick={v.asMark} className="iv2-btn iv2-btn-s iv2-btn-dark">Mark them</button></>}
                  {v.asNoAns && <span className="iv2-grow iv2-mut">{"No lesson answers from " + dcS(v.st?.first) + " are waiting for you."}</span>}
                </section>
              </>}
              {v.st_skills && (
                <section className="iv2-card">
                  <div className="iv2-card-h"><h2 className="iv2-h2">Six-week history</h2><span className="iv2-mut">{T(v.stHistL)}</span></div>
                  {L(v.stHist).map((k, i) => <div key={i} className="iv2-hist"><span>{T(k?.t)}</span><span aria-hidden="true" className="iv2-spark">{L(k?.bars).map((b, j) => <span key={j} title={b?.tip} style={{ height: b?.h, background: b?.bg }}/>)}</span><b>{T(k?.now)}</b></div>)}
                </section>
              )}
              {v.st_work && <>
                <p role="status" className="iv2-mut">{T(v.stCur)}</p>
                <section className="iv2-card">{L(v.stWork).map((w, i) => <div key={i} className="iv2-item"><span className="iv2-wk">{"WK " + dcS(w?.w)}</span><span className="iv2-item-t"><span>{T(w?.t)}</span><span className="iv2-bar"><span style={{ width: w?.w100 }}/></span></span><span style={{ color: w?.fg }}>{T(w?.s)}</span></div>)}</section>
              </>}
              {v.st_attendance && (
                <section className="iv2-card">
                  <div aria-hidden="true" className="iv2-att">{L(v.stAtt).map((a, i) => <span key={i} style={{ background: a?.bg }}/>)}</div>
                  {L(v.stAtt).map((a, i) => <div key={i} className="iv2-kv3"><span>{T(a?.d)}</span><span style={{ color: a?.fg }}>{T(a?.st)}</span><span className="iv2-mut">{"In " + dcS(a?.inT)}</span></div>)}
                </section>
              )}
              {v.st_remarks && <section className="iv2-card">{L(v.stRemHist).map((r, i) => <div key={i} className="iv2-kv"><span className="iv2-small">{T(r?.d)}</span><span>{T(r?.t)}</span></div>)}</section>}
            </>}

            {/* ── Analytics ── */}
            {on.analytics && <>
              <div className="iv2-row-end"><span className="iv2-mut">Levels describe what students can do. Use these to plan, not to rank.</span><div role="radiogroup" aria-label="Range" className="iv2-seg">{L(v.anaRanges).map((r, i) => <button key={i} type="button" role="radio" aria-checked={r?.on} onClick={r?.pick}>{T(r?.l)}</button>)}</div></div>
              <div className="iv2-kpis">{L(v.kpis).map((k, i) => <div key={i}><span className="iv2-mut">{T(k?.k)}</span><span className="iv2-kpi">{T(k?.v)}</span><span className="iv2-small">{T(k?.d)}</span></div>)}</div>
              <div className="iv2-two">
                <section className="iv2-card">
                  <h2 className="iv2-h2">Attendance by Saturday</h2>
                  <div className="iv2-cols">{L(v.attBars).map((b, i) => <div key={i} title={b?.lbl}><span className="iv2-small">{T(b?.n)}</span><span style={{ height: b?.h }}/></div>)}</div>
                  <div className="iv2-cols-l">{L(v.attBars).map((b, i) => <span key={i}>{T(b?.w)}</span>)}</div>
                </section>
                <section className="iv2-card">
                  <h2 className="iv2-h2">Where the class is on each skill</h2>
                  {L(v.skillAvg).map((k, i) => <div key={i} className="iv2-hist"><span>{T(k?.t)}</span><span aria-hidden="true" className="iv2-dist">{L(k?.dist).map((d, j) => <span key={j} style={{ width: d?.w, background: d?.bg }}/>)}</span><span className="iv2-small">{dcS(k?.up) + " moved up"}</span></div>)}
                  <div className="iv2-legend iv2-legend-lv"><span><span className="lv1"/>Not yet</span><span><span className="lv2"/>Getting there</span><span><span className="lv3"/>Can do it</span><span><span className="lv4"/>Can teach it</span></div>
                </section>
              </div>
              <section className="iv2-card">
                <h2 className="iv2-h2">Every student, every skill</h2>
                <div className="iv2-heat-w">
                  <div className="iv2-heat" style={{ "--iv2-n": L(v.heatHead).length }}>
                    <div className="iv2-heat-h"><span/>{L(v.heatHead).map((h, i) => <span key={i}>{T(h?.t)}</span>)}<span>Attend.</span></div>
                    {L(v.heat).map((r, i) => <button key={i} type="button" onClick={r?.open} className="iv2-heat-r"><span className="iv2-heat-n">{T(r?.name)}</span>{L(r?.cells).map((c, j) => <span key={j} title={c?.tip} style={{ background: c?.bg, color: c?.fg }}>{T(c?.t)}</span>)}<span style={{ color: r?.attFg }}>{T(r?.att)}</span></button>)}
                  </div>
                </div>
              </section>
              <section className="iv2-card">
                <h2 className="iv2-h2">Lessons</h2>
                {L(v.units).map((u, i) => <div key={i} className="iv2-item"><span className="iv2-wk">{"WK " + dcS(u?.w)}</span><span className="iv2-item-t"><span>{T(u?.t)}</span><span className="iv2-meter"><span className="iv2-bar"><span style={{ width: u?.pct }}/></span><span className="iv2-small">{T(u?.doneOf)}</span></span></span><span className="iv2-small">{dcS(u?.avg) + " avg"}</span></div>)}
              </section>
              <div className="iv2-two">
                <section className="iv2-card"><h2 className="iv2-h2">Needs support</h2>{v.hasWatch && L(v.watch).map((w, i) => <button key={i} type="button" onClick={w?.open} className="iv2-srow"><span className="iv2-av">{T(w?.initials)}</span><span className="iv2-item-t"><b>{T(w?.name)}</b><span className="iv2-small">{T(w?.why)}</span></span><i aria-hidden="true" className="ph ph-caret-right"/></button>)}</section>
                <section className="iv2-card"><h2 className="iv2-h2">Ready to stretch</h2>{v.hasStretch && L(v.stretch).map((w, i) => <button key={i} type="button" onClick={w?.open} className="iv2-srow"><span className="iv2-av">{T(w?.initials)}</span><span className="iv2-item-t"><b>{T(w?.name)}</b><span className="iv2-small">{T(w?.why)}</span></span><i aria-hidden="true" className="ph ph-caret-right"/></button>)}</section>
              </div>
            </>}

            {/* ── Support ── */}
            {on.support && <>
              <section className="iv2-card">
                <h2 className="iv2-h2">I need help with…</h2>
                {L(v.supportOpts).map((o, i) => <button key={i} type="button" onClick={o?.pick} className="iv2-srow"><span className="iv2-item-t"><b>{T(o?.t)}</b></span><i aria-hidden="true" className="ph ph-caret-right"/></button>)}
              </section>
              <button type="button" onClick={v.goReport} className="iv2-btn iv2-btn-warn iv2-self"><i aria-hidden="true" className="ph ph-shield-warning"/>Report a concern about a young person</button>
              <section className="iv2-card">
                <h2 className="iv2-h2">Instructor Academy</h2>
                {L(v.academy).map((a, i) => <div key={i} className="iv2-item"><i aria-hidden="true" className="ph ph-graduation-cap iv2-big-i"/><span className="iv2-item-t"><b>{T(a?.m)}</b><span className="iv2-small">{T(a?.s)}</span></span></div>)}
              </section>
            </>}

            {/* ── Report a concern ── */}
            {on.report && <>
              <div role="note" className="iv2-note iv2-note-bad"><i aria-hidden="true" className="ph ph-phone-call"/><span>If a child is in immediate danger, call 112 first, then the safeguarding officer.</span></div>
              {v.notSent && (
                <section className="iv2-card">
                  <label className="iv2-field">Which child?<select value={v.cKid} onChange={v.onCKid} aria-label="Which child">{L(v.kidOpts).map((o, i) => <option key={i} value={o?.id}>{T(o?.name)}</option>)}</select></label>
                  <div className="iv2-chipset">{L(v.cats).map((c, i) => <button key={i} type="button" aria-pressed={c?.on} onClick={c?.pick}>{T(c?.c)}</button>)}</div>
                  {v.hasCat && <><textarea rows="5" value={v.cText} onChange={v.onCText} aria-label="What happened" placeholder="What happened, in the young person's words where you can" className="iv2-input"/><button type="button" onClick={v.sendConcern} className="iv2-btn iv2-btn-warn iv2-self">Send to safeguarding</button></>}
                </section>
              )}
              {v.sent && <div className="iv2-card iv2-empty"><span className="iv2-note iv2-note-ok"><i aria-hidden="true" className="ph ph-check-circle"/>{"Received by the safeguarding officer. Reference " + dcS(v.cRef) + "."}</span><button type="button" onClick={v.resetConcern} className="iv2-btn iv2-btn-line">Report something else</button></div>}
            </>}

            {/* ── Results ── */}
            {on.results && <>
              {v.rsLoading && <div role="status" aria-label="Loading results" className="iv2-skel">{L(v.rsSkel).map((k, i) => <div key={i}><span/><span><span/><span/></span><span/></div>)}</div>}
              {v.rsErr && <div role="alert" className="iv2-note iv2-note-bad"><i aria-hidden="true" className="ph ph-warning-circle"/><span><b>We couldn’t load results</b> {T(v.rsErrT)}</span><button type="button" onClick={v.rw?.retry} className="iv2-btn iv2-btn-s iv2-btn-line">Try again</button></div>}
              <div className="iv2-kpis">{L(v.rsK).map((k, i) => <div key={i}><span className="iv2-mut">{T(k?.l)}</span><span className="iv2-kpi">{T(k?.v)}</span><span className="iv2-small">{T(k?.s)}</span></div>)}</div>
              <div className="iv2-filter">
                <div className="iv2-search"><i aria-hidden="true" className="ph ph-magnifying-glass"/><input value={v.rsQ} onChange={v.rsOnQ} placeholder="Search students" aria-label="Search students"/></div>
                <div role="tablist" aria-label="Filter results" className="iv2-pills">{L(v.rsF).map((f, i) => <button key={i} type="button" role="tab" aria-selected={f?.on} onClick={f?.pick}>{dcS(f?.l) + " · " + dcS(f?.n)}</button>)}</div>
              </div>
              <div className="iv2-card iv2-flush">
                {L(v.rsRows).map((r, i) => (
                  <div key={i} className="iv2-acc">
                    <button type="button" onClick={r?.toggle} aria-expanded={r?.exp} className="iv2-acc-b">
                      <span className="iv2-av">{T(r?.initials)}</span>
                      <span className="iv2-item-t"><b>{T(r?.name)}</b><span className="iv2-small" style={{ color: r?.stFg }}><i aria-hidden="true" className={iv2Ic(r?.stIcon, "ph-circle")}/> {T(r?.stT)}</span></span>
                      <span className="iv2-rs-n"><b>{T(r?.avgT)}</b><span className="iv2-small" style={{ color: r?.dFg }}>{T(r?.dT)}</span></span>
                      <i aria-hidden="true" className={iv2Ic(r?.chev, "ph-caret-down")}/>
                    </button>
                    {r?.isOpen && (
                      <div className="iv2-acc-p">
                        {r?.up && <>
                          <div className="iv2-subs">{L(r?.subs).map((x, j) => <div key={j} style={{ borderColor: x?.bd }}><span>{T(x?.s)}</span><span><b>{T(x?.sc)}</b> <span className="iv2-small" style={{ color: x?.dFg }}>{T(x?.dT)}</span></span></div>)}</div>
                          <section className="iv2-gp"><span className="iv2-k"><i aria-hidden="true" className="ph ph-plant"/> Growth plan</span><span>{T(r?.summary)}</span><span className="iv2-small">Drafted by AI from the report card, agreed with the mentor before it went live.</span></section>
                          <div className="iv2-plan-l">{L(r?.plan).map((p, j) => <div key={j}><div className="iv2-card-h"><b>{T(p?.s)}</b><span className="iv2-chip">{T(p?.method)}</span></div><span>{T(p?.what)}</span><span className="iv2-small"><i aria-hidden="true" className="ph ph-calendar-blank"/> {T(p?.when)}</span><div className="iv2-meter"><span aria-hidden="true" className="iv2-bar"><span style={{ width: p?.w, background: p?.barBg }}/></span><span className="iv2-small">{T(p?.adhT)}</span></div></div>)}</div>
                          <label className="iv2-field"><span>{"Note for " + dcS(r?.mentor) + " (mentor)"}</span><textarea value={r?.noteV} onChange={r?.onNote} rows="2" placeholder="e.g. Strong in class on fractions this week; plan is working."/></label>
                          <div className="iv2-actions"><button type="button" onClick={r?.sendNote} className="iv2-btn iv2-btn-s iv2-btn-dark"><i aria-hidden="true" className="ph ph-paper-plane-tilt"/>Send note</button><button type="button" onClick={r?.ack} disabled={B(r?.acked)} className="iv2-btn iv2-btn-s iv2-btn-line" style={{ opacity: r?.ackOp }}><i aria-hidden="true" className="ph ph-check"/>{T(r?.ackL)}</button></div>
                          <details className="iv2-details"><summary><i aria-hidden="true" className="ph ph-clock-counter-clockwise"/>History</summary><div>{L(r?.audit).map((a, j) => <div key={j} className="iv2-kv"><span className="iv2-small">{T(a?.when)}</span><span><strong>{T(a?.who)}</strong> {T(a?.what)}</span></div>)}</div></details>
                        </>}
                        {r?.missing && <div className="iv2-row-end"><span className="iv2-mut">{"No results this term yet. An automatic reminder went to " + dcS(r?.first) + " and the family on Monday."}</span><button type="button" onClick={r?.nudge} className="iv2-btn iv2-btn-s iv2-btn-line">Remind again</button></div>}
                      </div>
                    )}
                  </div>
                ))}
                {v.rsNone && <div className="iv2-empty"><i aria-hidden="true" className="ph ph-magnifying-glass"/><b>No students match</b><span className="iv2-mut">Try another name or filter.</span></div>}
              </div>
              {v.rsMore && <button type="button" onClick={v.rsShowMore} className="iv2-btn iv2-btn-line iv2-self">{T(v.rsMoreL)}</button>}
              <span className="iv2-small">Results are private to the student, their family, mentor, instructors and NGG admin.</span>
            </>}

            {/* ── More (phone) ── */}
            {on.more && <>
              <div className="iv2-card iv2-flush">{L(v.moreList).map((m, i) => <button key={i} type="button" onClick={m?.go} className="iv2-srow"><i aria-hidden="true" className={iv2Ic(m?.icon, "ph-circle") + " iv2-big-i"}/><span className="iv2-item-t"><b>{T(m?.label)}</b></span>{m?.hasBadge && <span className="iv2-badge">{T(m?.badge)}</span>}<i aria-hidden="true" className="ph ph-caret-right"/></button>)}</div>
              <button type="button" onClick={v.signOutMe} className="iv2-btn iv2-btn-line iv2-self"><i aria-hidden="true" className="ph ph-sign-out"/>Sign out</button>
            </>}
          </div>
          {v.mainSlotEnd}
        </main>

        {narrow && (
          <nav aria-label="Instructor portal" className="iv2-tabbar">
            {M.tops.map((t, i) => (
              <button key={i} type="button" onClick={t.go} aria-current={t.on ? "page" : undefined} className="iv2-tb">
                <span className="iv2-tb-i"><i aria-hidden="true" className={"ph " + t.icon}/>{t.badge > 0 && <span className="iv2-pip"/>}</span>
                {t.label}
              </button>
            ))}
          </nav>
        )}
      </div>

      {v.rw?.sessOn && (
        <div className="iv2-scrim">
          <div role="alertdialog" aria-modal="true" aria-labelledby="sess-h" className="iv2-dialog">
            <i aria-hidden="true" className="ph ph-clock-countdown iv2-big-i"/>
            <h2 id="sess-h" className="iv2-h2">Still there?</h2>
            <span className="iv2-mut">To protect student records, you’ll be signed out after 30 minutes without activity. Anything unsent stays saved on this device.</span>
            <div className="iv2-actions"><button type="button" onClick={v.rw?.stay} className="iv2-btn iv2-btn-dark">Stay signed in</button><button type="button" onClick={v.rw?.signOut} className="iv2-btn iv2-btn-line">Sign out</button></div>
          </div>
        </div>
      )}
      {v.toastOn && <div role="status" className="iv2-toast"><span>{T(v.toastText)}</span>{v.toastUndo && <button type="button" onClick={v.toastUndoFn}>Undo</button>}</div>}
    </div>
  );
}
