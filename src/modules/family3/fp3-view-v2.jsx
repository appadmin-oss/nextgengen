/* Family Portal v2 — a hand-written view over the SAME controller as v3.

   How it plugs in: fp3-app.jsx renders
     (nggDesign() === "v2" ? Fp3ViewV2 : Fp3View)(this.renderVals())
   so the data, the API calls, the URL state, the sheets and every handler are
   v3's, untouched. This file only decides how `v` looks. Rules it keeps:
   · every value and handler Fp3View uses is used here (nothing dropped);
   · the root keeps `fp3-app` (the portal's shared resets, 44px targets and the
     tests' hooks), and every other class is `fv2-*` (styles-app.css, end);
   · landmarks, ids, roles and aria are the same as v3, so tests/family-ui.test.js
     passes against both (`NGG_DESIGN=v2 node tests/family-ui.test.js`). */

function fv2Hello(v) {
  // v3 greets with the email when the guardian has no name on file.
  const h = String(v.hello || "");
  return /@/.test(h) ? h.replace(/,\s*\S+@\S+\s*$/, "") : h;
}
function fv2Split(h) {
  // v3's hero line is "Tobi · In since 09:12, 12 min late": the name becomes the label, the rest the headline.
  const t = String(h || ""), i = t.indexOf(" · ");
  return i === -1 ? ["", t] : [t.slice(0, i), t.slice(i + 3)];
}
const fv2Ic = (cls, fallback) => "ph " + (cls ? String(cls).replace(/^ph\s+/, "") : fallback);

function Fp3ViewV2(v) {
  const T = dcT, L = dcL;
  const narrow = !!v.narrow, wide = !!v.wide;
  return (
    <div ref={v.rootRef} className={"fp3-app fv2" + (wide ? " is-wide" : " is-narrow")}>

      {/* ═══ Signed out ═══ */}
      {v.signedOut && (
        <div className="fv2-si">
          <div className="fv2-si-card">
            <div className="fv2-brand"><img src="/assets/logo.png" alt="" width="36" height="36"/><span>NGG Family</span></div>
            <h1 className="fv2-h1">{T(v.siH)}</h1>
            <p className="fv2-mut">{T(v.siP)}</p>
            <div className="fv2-form">
              {v.siEmailStep && <>
                <label className="fv2-field">Your email<input type="email" value={v.siEmail} onChange={v.onSiEmail} onKeyDown={v.onSiKey} placeholder="the one you gave NGG" autoComplete="email"/></label>
                <button type="button" className="fv2-btn fv2-btn-dark" onClick={v.siSend}>Email me a sign-in code</button>
                <button type="button" className="fv2-btn fv2-btn-line" onClick={v.siToDesk}>I have a code from staff</button>
              </>}
              {v.siDeskStep && <>
                <label className="fv2-field">Your email<input type="email" value={v.siEmail} onChange={v.onSiEmail} onKeyDown={v.onSiKey} placeholder="the one you gave NGG" autoComplete="email"/></label>
                <label className="fv2-field">Code from staff<input value={v.siDesk} onChange={v.onSiDesk} onKeyDown={v.onSiKey} placeholder="XXXX-XXXX" autoComplete="off" autoCapitalize="characters" spellCheck="false"/></label>
                <button type="button" className="fv2-btn fv2-btn-dark" onClick={v.siDeskGo}>Sign in</button>
                <button type="button" className="fv2-btn fv2-btn-line" onClick={v.siBack}>Email me a code instead</button>
              </>}
              {v.siCodeStep && <>
                <label className="fv2-field">6-digit code<input inputMode="numeric" value={v.siCode} onChange={v.onSiCode} onKeyDown={v.onSiKey} placeholder="••• •••" autoComplete="one-time-code" className="fv2-code"/></label>
                <button type="button" className="fv2-btn fv2-btn-dark" onClick={v.siVerify}>Sign in</button>
                <button type="button" className="fv2-btn fv2-btn-line" onClick={v.siBack}>Use a different email</button>
              </>}
              {v.siHasErr && <span role="alert" className="fv2-err">{T(v.siErr)}</span>}
            </div>
            <p className="fv2-small">This is for parents and guardians of NGG members. Children sign in on the member app with their own code.</p>
          </div>
        </div>
      )}

      {/* ═══ Signed in ═══ */}
      {v.signedIn && (
        <div className="fv2-shell">
          {wide && (
            <aside aria-label="Family" className="fv2-side">
              <a className="fv2-brand" href="/family" aria-label="NGG Family, Today" onClick={e => { const t = L(v.sideItems)[0]; if (t && t.onClick) { e.preventDefault(); t.onClick(); } }}><img src="/assets/logo.png" alt="" width="32" height="32"/><span>NGG Family</span></a>
              <nav aria-label="Sections" className="fv2-snav">
                <span className="fv2-k">{T(v.ctxL)}</span>
                {L(v.sideItems).map((n, i) => (
                  <button key={i} type="button" onClick={n?.onClick} aria-current={n?.cur} aria-keyshortcuts={n?.kbd} title={n?.tip} className="fv2-snav-b">
                    <i aria-hidden="true" className={fv2Ic(n?.icon, "ph-circle")}/>
                    <span className="fv2-snav-l">{T(n?.label)}{n?.hasHint && <span className="fv2-snav-h">{T(n?.hint)}</span>}</span>
                    {n?.hasBadge && <span className="fv2-badge">{T(n?.badge)}</span>}
                  </button>
                ))}
              </nav>
              <button type="button" onClick={v.toAccount} className="fv2-me">
                <span className="fv2-av fv2-av-dark">{T(v.gIni)}</span>
                <span className="fv2-me-t"><b>{/@/.test(String(v.gName || "")) ? "Your account" : T(v.gName)}</b><span>{T(v.gEmail)}</span></span>
                <i aria-hidden="true" className="ph ph-gear-six"/>
              </button>
            </aside>
          )}

          <div className="fv2-col">
            {narrow && (
              <header className="fv2-top">
                <button type="button" onClick={v.openSw} aria-haspopup="dialog" aria-label={v.swAria} className="fv2-sw">
                  <span className="fv2-av" style={{ background: v.cur?.tone }}>{T(v.cur?.ini)}<span className="fv2-dot" style={{ background: v.cur?.dot }}/></span>
                  <span className="fv2-sw-t"><b><span>{T(v.cur?.name)}</span>{v.multi && <i aria-hidden="true" className="ph ph-caret-down"/>}</b><span>{T(v.cur?.sub)}</span></span>
                </button>
                {v.hasNeeds && (
                  <button type="button" onClick={v.toNeeds} aria-label={v.needsH} className="fv2-icon-b">
                    <i aria-hidden="true" className="ph ph-bell-simple"/><span className="fv2-pip">{T(v.needsN)}</span>
                  </button>
                )}
                <button type="button" onClick={v.toAccount} aria-label="Your account" className="fv2-icon-b"><span className="fv2-av fv2-av-dark fv2-av-s">{T(v.gIni)}</span></button>
              </header>
            )}

            <main className="fv2-main">
              {v.mainSlot}
              <div className="fv2-page">

                {/* Children: underline tabs on a wide screen (the switcher sheet on a phone). */}
                {wide && (
                  <div className="fv2-kids">
                    <span id="fv2-kids-l" className="fv2-k">{"Your children · " + dcS(v.kidsN)}</span>
                    <div className="fv2-kids-row" aria-labelledby="fv2-kids-l" role="group">
                      {L(v.wardList).map((w, i) => (
                        <button key={i} type="button" onClick={w?.onClick} aria-current={w?.cur} aria-label={w?.aria} className="fv2-kid">
                          <span className="fv2-av fv2-av-s" style={{ background: w?.tone }}>{T(w?.ini)}</span>
                          <b>{T(w?.name)}</b>
                          <span className="fv2-kid-s"><span className="fv2-dot fv2-dot-i" style={{ background: w?.dot }}/>{T(w?.sub)}</span>
                          {w?.hasAlerts && <span className="fv2-badge" title={w?.alertL}>{T(w?.alerts)}</span>}
                        </button>
                      ))}
                      <button type="button" onClick={v.toAdd} aria-label="Add a child" title="Add a child" className="fv2-kid-add"><i aria-hidden="true" className="ph ph-plus"/></button>
                    </div>
                    {v.hasNeeds && (
                      <button type="button" onClick={v.toNeeds} className="fv2-needs">
                        <i aria-hidden="true" className="ph ph-bell-simple-ringing"/>
                        <span><b>{T(v.needsH)}</b> <span>{T(v.needsS)}</span></span>
                        <i aria-hidden="true" className="ph ph-arrow-right"/>
                      </button>
                    )}
                  </div>
                )}

                {v.showWardHead && (
                  <div className="fv2-whead">
                    {wide && <span className="fv2-av fv2-av-l" style={{ background: v.wd?.tone }}>{T(v.wd?.ini)}</span>}
                    <div><h1 className="fv2-h1">{T(v.viewTitle)}</h1><span className="fv2-mut">{T(v.wdMeta)}</span></div>
                  </div>
                )}
                {v.hasSub && (
                  <div role="tablist" aria-label={v.subAria} className="fv2-tabs">
                    {L(v.subTabs).map((t, i) => (
                      <button key={i} type="button" role="tab" aria-selected={t?.sel} onClick={t?.onClick} className="fv2-tab">
                        {T(t?.l)}{t?.hasN && <span className="fv2-badge">{T(t?.n)}</span>}
                      </button>
                    ))}
                  </div>
                )}

                {/* ── Today: is my child there → what do I need to do → how are they doing ── */}
                {v.isToday && <>
                  <div className="fv2-greet"><h1 className="fv2-greet-h">{T(fv2Hello(v))}</h1><span>{T(v.nowL)}</span></div>
                  <div className="fv2-today">
                    <div className="fv2-stack">
                      <section aria-labelledby="hero-n" className="fv2-hero" style={{ "--fv2-tone": v.st?.bg, "--fv2-st": v.st?.fg }}>
                        <div className="fv2-hero-top">
                          <span className="fv2-hero-i"><i aria-hidden="true" className={fv2Ic(v.st?.icon, "ph-clock")}/></span>
                          <span className="fv2-hero-k">{fv2Split(v.st?.h)[0]}</span>
                        </div>
                        <h2 id="hero-n" className="fv2-hero-h"><span className="fv2-sr">{fv2Split(v.st?.h)[0] + " · "}</span>{fv2Split(v.st?.h)[1]}</h2>
                        <p className="fv2-hero-p">{T(v.st?.s)}</p>
                        {v.st?.hasAct && <button type="button" onClick={v.st?.act} className="fv2-btn fv2-btn-dark fv2-self">{T(v.st?.actL)}</button>}
                        {L(v.ttShown).length > 0 && (
                          <ol className="fv2-day" aria-label="Today’s classes">
                            {L(v.ttShown).map((c, i) => (
                              <li key={i}><span className="fv2-day-t">{T(c?.time)}</span><span className="fv2-day-m"><b>{T(c?.name)}</b> <span>{T(c?.sub)}</span></span>{c?.hasTag && <span className="fv2-chip">{T(c?.tag)}</span>}</li>
                            ))}
                          </ol>
                        )}
                        {v.hasTT && <button type="button" onClick={v.toggleTT} aria-expanded={v.ttOpenA} className="fv2-link-b fv2-self">{T(v.ttL)}<i aria-hidden="true" className={fv2Ic(v.ttIcon, "ph-caret-down")}/></button>}
                      </section>

                      {v.hasTodo && (
                        <section aria-labelledby="todo-h" className="fv2-needs-you">
                          <div className="fv2-sec-h"><h2 id="todo-h" className="fv2-h2">For you to do</h2><span className="fv2-badge">{T(v.todoN)}</span></div>
                          <div className="fv2-list">
                            {L(v.todo).map((t, i) => (
                              <button key={i} type="button" onClick={t?.onClick} className="fv2-todo">
                                <span className="fv2-ib fv2-ib-gold"><i aria-hidden="true" className={fv2Ic(t?.icon, "ph-check-square")}/></span>
                                <span className="fv2-todo-t"><b>{T(t?.h)}</b><span>{T(t?.s)}</span></span>
                                <span className="fv2-todo-cta">{T(t?.cta)}<i aria-hidden="true" className={fv2Ic(t?.icon2, "ph-arrow-right")}/></span>
                              </button>
                            ))}
                            {v.todoMore && <button type="button" onClick={v.toggleTodo} className="fv2-more">{T(v.todoMoreL)}</button>}
                          </div>
                        </section>
                      )}
                    </div>

                    <aside className="fv2-rail" aria-label="At a glance">
                      <div className="fv2-glance">
                        {L(v.tiles).map((k, i) => (
                          <button key={i} type="button" onClick={k?.onClick} className="fv2-stat">
                            <span className="fv2-stat-l"><i aria-hidden="true" className={fv2Ic(k?.icon, "ph-circle")}/>{T(k?.l)}</span>
                            <span className="fv2-stat-v">{T(k?.v)}</span>
                            <span className="fv2-stat-s">{T(k?.s)}</span>
                          </button>
                        ))}
                      </div>
                      <section aria-labelledby="inbox-h" className="fv2-inbox">
                        <div className="fv2-sec-h"><h2 id="inbox-h" className="fv2-h3">Latest from NGG</h2><button type="button" onClick={v.toInbox} className="fv2-link-b">All<i aria-hidden="true" className="ph ph-caret-right"/></button></div>
                        {L(v.inbox).map((m, i) => (
                          <button key={i} type="button" onClick={m?.onClick} className="fv2-msg">
                            <span className="fv2-dot fv2-dot-i" style={{ background: m?.dot }}/>
                            <span className="fv2-msg-t"><b>{T(m?.h)}</b><span>{T(m?.b)}</span></span>
                            <span className="fv2-small">{T(m?.t)}</span>
                          </button>
                        ))}
                        {v.inboxState === "loading" && <p className="fv2-inbox-note" role="status">Loading the latest…</p>}
                        {v.inboxState === "empty" && <p className="fv2-inbox-note">Nothing new from NGG yet. Messages from the centre and the mentor show here.</p>}
                        {v.inboxState === "error" && <p className="fv2-inbox-note is-err" role="alert">{T(v.inboxErr)} <button type="button" onClick={v.retryInbox} className="fv2-link-b">Try again</button></p>}
                      </section>
                    </aside>
                  </div>
                </>}

                {/* ── Saturdays ── */}
                {v.isAtt && v.subRecord && <>
                  <section className="fv2-card fv2-rate">
                    <span className="fv2-ring" style={{ background: v.att?.ring }}><span>{T(v.att?.rate)}</span></span>
                    <div><b className="fv2-h3">{T(v.att?.h)}</b><span className="fv2-mut">{T(v.att?.s)}</span></div>
                  </section>
                  <section aria-labelledby="att-strip" className="fv2-card">
                    <h2 id="att-strip" className="fv2-h3">The last 14 Saturdays</h2>
                    <div className="fv2-strip">
                      {L(v.att?.strip).map((d, i) => <span key={i} title={d?.t} style={{ background: d?.c, color: d?.fg }}><i aria-hidden="true" className={fv2Ic(d?.icon, "ph-dot")}/></span>)}
                    </div>
                    <div className="fv2-legend"><span><span className="is-in"/>In</span><span><span className="is-late"/>Late</span><span><span className="is-miss"/>Missed</span><span><span className="is-none"/>No class</span></div>
                  </section>
                  {v.att?.hasLate && (
                    <section aria-labelledby="att-late" className="fv2-card">
                      <div className="fv2-card-h"><h2 id="att-late" className="fv2-h3">Late arrivals</h2></div>
                      {L(v.att?.late).map((l, i) => <div key={i} className="fv2-line"><i aria-hidden="true" className={fv2Ic(l?.icon, "ph-clock")}/><span>{T(l?.date)}</span><b>{T(l?.min)}</b></div>)}
                    </section>
                  )}
                  <section aria-labelledby="att-rules" className="fv2-card">
                    <h2 id="att-rules" className="fv2-h3">How a Saturday works</h2>
                    {L(v.dayRules).map((r, i) => <div key={i} className="fv2-line"><i aria-hidden="true" className={fv2Ic(r?.icon, "ph-check")}/><span>{T(r?.t)}</span></div>)}
                  </section>
                  <button type="button" onClick={v.newLeave} className="fv2-btn fv2-btn-dark fv2-self"><i aria-hidden="true" className="ph ph-paper-plane-tilt"/>{T(v.leaveL)}</button>
                </>}
                {v.isAtt && v.subComing && <>
                  <section aria-label="Coming up" className="fv2-card">
                    {L(v.evs).map((e, i) => (
                      <div key={i} className="fv2-ev">
                        <span className="fv2-date"><span>{T(e?.mm)}</span><b>{T(e?.dd)}</b></span>
                        <div className="fv2-ev-b">
                          <div className="fv2-ev-t"><b>{T(e?.title)}</b>{e?.expected && <span className="fv2-chip fv2-chip-gold">Families expected</span>}</div>
                          <span className="fv2-mut">{dcS(e?.when) + " · " + dcS(e?.where)}</span>
                          {e?.canRsvp && (
                            <div role="radiogroup" aria-label="Your answer" className="fv2-seg">
                              {L(e?.opts).map((o, j) => <button key={j} type="button" role="radio" aria-checked={o?.sel} onClick={o?.onClick}>{T(o?.l)}</button>)}
                            </div>
                          )}
                          {e?.hasState && <span className="fv2-small" style={{ color: e?.stc }}>{T(e?.state)}</span>}
                        </div>
                      </div>
                    ))}
                  </section>
                  <span className="fv2-foot">Parent sessions are part of membership. If you can’t come, the centre shares the notes afterwards.</span>
                </>}

                {/* ── Growth ── */}
                {v.isProg && v.subLessons && <>
                  <section aria-labelledby="pg-l" className="fv2-card">
                    <div className="fv2-card-h"><h2 id="pg-l" className="fv2-h3">Lessons this term</h2>{v.lr?.hasOver && <span className="fv2-chip fv2-chip-warn">{T(v.lr?.overL)}</span>}</div>
                    <div className="fv2-prog"><span className="fv2-big">{T(v.lr?.done)}</span><span className="fv2-mut">{T(v.lr?.of)}</span></div>
                    <div className="fv2-bar"><div style={{ width: v.lr?.pct }}/></div>
                    <div className="fv2-list">
                      {L(v.lr?.next).map((u, i) => (
                        <div key={i} className="fv2-item"><span className="fv2-ib"><i aria-hidden="true" className={fv2Ic(u?.icon, "ph-book-open")}/></span><span><b>{T(u?.title)}</b><span className="fv2-mut">{T(u?.sub)}</span></span></div>
                      ))}
                    </div>
                    <span className="fv2-small">{T(v.lr?.note)}</span>
                  </section>
                  <section aria-labelledby="pg-a" className="fv2-card">
                    <div className="fv2-card-h"><h2 id="pg-a" className="fv2-h3">Achievements</h2><span className="fv2-mut">{T(v.fa?.lead)}</span></div>
                    {L(v.fa?.items).map((a, i) => <div key={i} className="fv2-item"><span className="fv2-ib fv2-ib-gold"><i aria-hidden="true" className={fv2Ic(a?.icon, "ph-medal")}/></span><span><b>{T(a?.t)}</b><span className="fv2-mut">{T(a?.s)}</span></span></div>)}
                    {L(v.fa?.next).map((n, i) => <div key={"n" + i} className="fv2-item is-next"><span className="fv2-ib"><i aria-hidden="true" className={fv2Ic(n?.icon, "ph-target")}/></span><span>{T(n?.t)}</span></div>)}
                  </section>
                </>}
                {v.isProg && v.subMentor && <>
                  <section aria-labelledby="pg-m" className="fv2-card">
                    <div className="fv2-card-h fv2-card-h-col"><h2 id="pg-m" className="fv2-h3">{T(v.mt?.h)}</h2><span className="fv2-mut">{T(v.mt?.s)}</span></div>
                    {v.mt?.booked && <div role="status" className="fv2-note fv2-note-ok"><i aria-hidden="true" className="ph ph-calendar-check"/><b>{T(v.mt?.bookedL)}</b><button type="button" onClick={v.mt?.book} className="fv2-link-b">Change the time</button></div>}
                    <div className="fv2-actions">
                      {v.mt?.free && <button type="button" onClick={v.mt?.book} className="fv2-btn fv2-btn-dark">Book a meeting</button>}
                      <button type="button" onClick={v.mt?.ask} className="fv2-btn fv2-btn-line">Ask a question</button>
                    </div>
                  </section>
                  <section aria-labelledby="pg-c" className="fv2-card fv2-quote">
                    <div className="fv2-card-h"><h2 id="pg-c" className="fv2-h3">Mentor’s weekly check-in</h2><span className="fv2-chip" style={{ background: v.cm?.bg, color: v.cm?.fg }}><span className="fv2-dot fv2-dot-i" style={{ background: v.cm?.dot }}/>{T(v.cm?.rating)}</span></div>
                    <p className="fv2-q">{T(v.cm?.summary)}</p>
                    <span className="fv2-small">{dcS(v.cm?.by) + " · " + dcS(v.cm?.period)}</span>
                  </section>
                  <section aria-labelledby="pg-k" className="fv2-card fv2-row">
                    <span className="fv2-ib" style={{ background: v.cd?.ibg, color: v.cd?.ifg }}><i aria-hidden="true" className={fv2Ic(v.cd?.icon, "ph-shield-check")}/></span>
                    <div><h2 id="pg-k" className="fv2-h3">{T(v.cd?.h)}</h2><span className="fv2-mut">{T(v.cd?.s)}</span></div>
                  </section>
                  <section className="fv2-card fv2-soft">
                    <div className="fv2-card-h fv2-card-h-start"><i aria-hidden="true" className="ph ph-lock-key"/><h2 className="fv2-h3">{T(v.priv?.h)}</h2></div>
                    <div className="fv2-chips">{L(v.priv?.items).map((p, i) => <span key={i} className="fv2-chip"><i aria-hidden="true" className="ph ph-eye-slash"/>{T(p)}</span>)}</div>
                    <p className="fv2-mut">{T(v.priv?.p)}</p>
                  </section>
                </>}
                {v.isProg && v.subScore && v.sc?.has && <>
                  <section aria-labelledby="sc-h" className="fv2-card">
                    <div className="fv2-score-h">
                      <div>
                        <h2 id="sc-h" className="fv2-h3">{"NGG Leadership Index · " + dcS(v.sc?.session)}</h2>
                        <div className="fv2-score"><span className="fv2-big">{T(v.sc?.total)}</span><span className="fv2-mut">of 100</span><span className="fv2-chip" style={{ background: v.sc?.dbg, color: v.sc?.dfg }}>{T(v.sc?.delta)}</span></div>
                        <span className="fv2-small">{"Scored by " + dcS(v.sc?.by) + " · " + dcS(v.sc?.taken)}</span>
                      </div>
                      <div className="fv2-chips">
                        <span className="fv2-chip"><i aria-hidden="true" className="ph ph-arrow-up"/>Strongest: <b>{T(v.sc?.hi)}</b></span>
                        <span className="fv2-chip fv2-chip-gold"><i aria-hidden="true" className="ph ph-plant"/>Growing next: <b>{T(v.sc?.lo)}</b></span>
                      </div>
                    </div>
                    <div className="fv2-skills">
                      {L(v.sc?.rows).map((r, i) => (
                        <div key={i} role="img" aria-label={r?.aria} className="fv2-skill">
                          <div className="fv2-skill-t"><span>{T(r?.k)}</span><b>{T(r?.v)}</b><span className="fv2-small" style={{ color: r?.dc }}>{T(r?.d)}</span></div>
                          <div className="fv2-bar fv2-bar-s"><div style={{ width: r?.w, background: r?.c }}/><span className="fv2-mark" style={{ left: r?.pw }}/></div>
                        </div>
                      ))}
                    </div>
                    <span className="fv2-small"><span className="fv2-mark-k"/>Grey mark: last session’s score</span>
                  </section>
                  <section aria-labelledby="sc-n" className="fv2-card fv2-quote"><h2 id="sc-n" className="fv2-h3">What the mentor sees</h2><p className="fv2-q">{T(v.sc?.note)}</p></section>
                  <section aria-labelledby="sc-t" className="fv2-card fv2-row fv2-soft">
                    <span className="fv2-ib fv2-ib-gold"><i aria-hidden="true" className="ph ph-house-line"/></span>
                    <div><h2 id="sc-t" className="fv2-h3">{"At home this week · " + dcS(v.sc?.lo)}</h2><span className="fv2-mut">{T(v.sc?.tip)}</span></div>
                  </section>
                </>}
                {v.isProg && v.subScore && v.sc?.none && (
                  <section className="fv2-card fv2-empty"><i aria-hidden="true" className="ph ph-chart-bar"/><b className="fv2-h3">The first scorecard comes after four Saturdays</b><span className="fv2-mut">The mentor scores ten leadership skills out of 10 each session: communication, confidence, critical thinking, initiative, team building, execution, problem solving, accountability, service and multiplication.</span></section>
                )}
                {v.isProg && v.subStudy && v.studyEl}
                {v.isProg && v.subRes && <>
                  {v.rs?.multi && <div role="radiogroup" aria-label="Session" className="fv2-seg">{L(v.rs?.tabs).map((o, i) => <button key={i} type="button" role="radio" aria-checked={o?.sel} onClick={o?.onClick}>{T(o?.l)}</button>)}</div>}
                  {v.rs?.missing && (
                    <section className="fv2-card fv2-soft">
                      <div className="fv2-row"><span className="fv2-ib fv2-ib-gold"><i aria-hidden="true" className="ph ph-file-arrow-up"/></span><div><b className="fv2-h3">{T(v.rs?.mH)}</b><span className="fv2-mut">{T(v.rs?.mS)}</span></div></div>
                      <div className="fv2-actions"><button type="button" onClick={v.rs?.remind} className="fv2-btn fv2-btn-line">{T(v.rs?.remindL)}</button><button type="button" onClick={v.rs?.upload} className="fv2-btn fv2-btn-dark"><i aria-hidden="true" className="ph ph-camera"/>Upload it for them</button></div>
                    </section>
                  )}
                  {v.rs?.processing && <section role="status" className="fv2-card fv2-row"><i aria-hidden="true" className="ph ph-spinner-gap fv2-spin"/><div><b>{T(v.rs?.pH)}</b><span className="fv2-mut">{T(v.rs?.pS)}</span></div></section>}
                  {v.rs?.has && <>
                    <section aria-labelledby="rs-h" className="fv2-card">
                      <div className="fv2-score-h">
                        <div><h2 id="rs-h" className="fv2-h3">{T(v.rs?.name)}</h2><span className="fv2-mut">{dcS(v.rs?.school) + " · " + dcS(v.rs?.uploaded)}</span></div>
                        <div className="fv2-score"><span className="fv2-big">{T(v.rs?.avg)}</span><span className="fv2-mut">average</span><span className="fv2-chip" style={{ background: v.rs?.adbg, color: v.rs?.adfg }}>{T(v.rs?.ad)}</span></div>
                      </div>
                      <div className="fv2-subjects">
                        {L(v.rs?.subjects).map((s, i) => <div key={i}><span>{T(s?.k)}</span><b>{T(s?.v)}</b><span className="fv2-chip" style={{ background: s?.gbg, color: s?.gfg }}>{T(s?.g)}</span><span className="fv2-small" style={{ color: s?.dc }}>{T(s?.d)}</span></div>)}
                      </div>
                      <button type="button" onClick={v.rs?.viewDoc} className="fv2-row-b"><i aria-hidden="true" className="ph ph-file-text"/>See the uploaded report</button>
                    </section>
                    {v.hasPlan && (
                      <section aria-labelledby="pl-h" className="fv2-card">
                        <div className="fv2-card-h fv2-card-h-start"><i aria-hidden="true" className="ph ph-compass"/><h2 id="pl-h" className="fv2-h3">Session plan</h2><span className="fv2-chip">Checked by the mentor</span></div>
                        <p>{T(v.pl?.summary)}</p>
                        <div className="fv2-chips"><span className="fv2-k">Aiming for</span>{L(v.pl?.focus).map((f, i) => <span key={i} className="fv2-chip fv2-chip-gold"><i aria-hidden="true" className="ph ph-target"/>{T(f)}</span>)}</div>
                        <div className="fv2-who">{L(v.pl?.actions).map((a, i) => <div key={i}><b>{T(a?.who)}</b><span>{T(a?.what)}</span></div>)}</div>
                        <span className="fv2-small">{T(v.pl?.by)}</span>
                        {v.pl?.acked && <div role="status" className="fv2-note fv2-note-ok"><i aria-hidden="true" className="ph ph-check-circle"/>{T(v.pl?.ackL)}</div>}
                        <div className="fv2-actions">
                          {v.pl?.open && <button type="button" onClick={v.pl?.sign} className="fv2-btn fv2-btn-dark"><i aria-hidden="true" className="ph ph-signature"/>I’ve read this plan</button>}
                          <button type="button" onClick={v.pl?.ask} className="fv2-btn fv2-btn-line">Ask the mentor</button>
                        </div>
                      </section>
                    )}
                  </>}
                </>}

                {/* ── Fees ── */}
                {v.isMoney && <div className="fv2-moneyslot">{v.moneySlot}</div>}

                {/* ── Messages ── */}
                {v.isReq && v.subReq && <>
                  <div className="fv2-kinds">
                    {L(v.reqKinds).map((k, i) => <button key={i} type="button" onClick={k?.onClick} className="fv2-kind"><span className="fv2-ib"><i aria-hidden="true" className={fv2Ic(k?.icon, "ph-chat-circle")}/></span><b>{T(k?.l)}</b><span className="fv2-mut">{T(k?.s)}</span></button>)}
                  </div>
                  <section aria-labelledby="rq-h" className="fv2-card">
                    <div className="fv2-card-h"><h2 id="rq-h" className="fv2-h3">What you’ve told the centre</h2></div>
                    {L(v.reqs).map((r, i) => (
                      <div key={i} className="fv2-req">
                        <div className="fv2-req-h"><b>{T(r?.h)}</b><span className="fv2-chip" style={{ background: r?.bg, color: r?.fg }}>{T(r?.st)}</span></div>
                        <span className="fv2-mut">{T(r?.sub)}</span>
                        {r?.hasReply && <div className="fv2-reply"><b>Desk:</b> {T(r?.reply)}</div>}
                        {r?.open && <button type="button" onClick={r?.withdraw} className="fv2-btn fv2-btn-line fv2-btn-s">Withdraw</button>}
                      </div>
                    ))}
                    {v.reqEmpty && <div className="fv2-empty-s">{"Nothing yet. If " + dcS(v.wd?.first) + " will be away, or a charge looks wrong, tell the centre here."}</div>}
                  </section>
                  <span className="fv2-foot">{"The desk sees these with your name. " + dcS(v.wd?.first) + " doesn’t see the ones you raise."}</span>
                </>}
                {v.isReq && v.subInbox && <>
                  <div role="radiogroup" aria-label="Show" className="fv2-seg">{L(v.ibCats).map((o, i) => <button key={i} type="button" role="radio" aria-checked={o?.sel} onClick={o?.onClick}>{T(o?.l)}</button>)}</div>
                  <section aria-label="Messages" className="fv2-card fv2-card-flush">
                    {L(v.ibRows).map((m, i) => (
                      <button key={i} type="button" onClick={m?.onClick} className="fv2-msg fv2-msg-l" style={{ fontWeight: m?.fw }}>
                        <span className="fv2-dot fv2-dot-i" style={{ background: m?.dot }}/>
                        <span className="fv2-ib"><i aria-hidden="true" className={fv2Ic(m?.icon, "ph-envelope-simple")}/></span>
                        <span className="fv2-msg-t"><b>{T(m?.h)}</b><span>{T(m?.b)}</span><span className="fv2-msg-m"><span className="fv2-small">{T(m?.meta)}</span>{m?.hasChip && <span className="fv2-chip" style={{ background: m?.cbg, color: m?.cfg }}>{T(m?.chip)}</span>}</span></span>
                        <i aria-hidden="true" className="ph ph-caret-right"/>
                      </button>
                    ))}
                    {v.ibEmpty && <div className="fv2-empty-s">{T(v.ibEmptyL)}</div>}
                  </section>
                  <span className="fv2-foot">Everything here is also sent by text and email. Reports need your signature so the mentor knows home has seen them.</span>
                </>}

                {/* ── Waiting for the centre ── */}
                {v.isPending && (
                  <section className="fv2-card">
                    <div className="fv2-row"><span className="fv2-av fv2-av-l" style={{ background: v.wd?.tone }}>{T(v.wd?.ini)}</span><div><h1 className="fv2-h2">{T(v.pd?.h)}</h1><span className="fv2-mut">{T(v.pd?.s)}</span></div></div>
                    <ol className="fv2-steps">
                      {L(v.pd?.steps).map((s, i) => <li key={i} style={{ "--fv2-tone": s?.bg, "--fv2-st": s?.fg }}><span className="fv2-step-i"><i aria-hidden="true" className={fv2Ic(s?.icon, "ph-circle")}/></span><div><b>{T(s?.h)}</b><span className="fv2-mut">{T(s?.s)}</span></div></li>)}
                    </ol>
                    <p className="fv2-mut">{"Your email matches the parent email on this record, but an email address on its own doesn’t prove who you are. Someone at the centre checks before anything about " + dcS(v.wd?.first) + " is shown here. If " + dcS(v.wd?.first) + " gives you their Anchor code, you can connect straight away."}</p>
                    <div className="fv2-actions"><button type="button" onClick={v.toAdd} className="fv2-btn fv2-btn-dark">Use their code instead</button><button type="button" onClick={v.pdWithdraw} className="fv2-btn fv2-btn-line">Withdraw the ask</button></div>
                  </section>
                )}

                {/* ── Add a child ── */}
                {v.isAdd && <>
                  <div className="fv2-hello"><h1 className="fv2-h1">Add a child</h1><span className="fv2-mut">{T(v.addSub)}</span></div>
                  {v.addDone && <div role="status" className="fv2-note fv2-note-ok"><i aria-hidden="true" className="ph ph-check-circle"/><div><b>{T(v.addDoneH)}</b> <span>{T(v.addDoneS)}</span></div></div>}
                  {v.needAdult && (
                    <section aria-labelledby="ad-adult" className="fv2-card fv2-form">
                      <div className="fv2-card-h fv2-card-h-col"><h2 id="ad-adult" className="fv2-h3">First, tell us about you</h2><span className="fv2-mut">A family account is for a parent or guardian aged 18 or over. You only do this once.</span></div>
                      {v.adNeedName && <label className="fv2-field">Your name<input type="text" autoComplete="name" value={v.adGName} onChange={v.onAdGName} placeholder="For example, Funke Adeyemi"/><span className="fv2-small">What we call you in the app and in messages.</span></label>}
                      <label className="fv2-field">Your date of birth<input type="date" value={v.adDob} onChange={v.onAdDob}/></label>
                      <label className="fv2-check"><input type="checkbox" checked={!!v.adDecl} onChange={v.onAdDecl}/><span>I am the parent or legal guardian of the children I connect, and I am 18 or over.</span></label>
                      {v.adultHasErr && <span role="alert" className="fv2-err">{T(v.adultErr)}</span>}
                      <button type="button" onClick={v.adAdultGo} className="fv2-btn fv2-btn-dark">Continue</button>
                    </section>
                  )}
                  {v.isAdult && <>
                    {v.hasSugg && (
                      <section aria-labelledby="ad-rec" className="fv2-card">
                        <div className="fv2-card-h fv2-card-h-col"><h2 id="ad-rec" className="fv2-h3">We found your children</h2><span className="fv2-mut">Their NGG record has your email or your phone, which you’ve proved, so one tap connects them.</span></div>
                        {L(v.sugg).map((s, i) => <div key={i} className="fv2-item"><span className="fv2-av fv2-av-s">{T(s?.ini)}</span><span><b>{T(s?.first)}</b><span className="fv2-mut">{dcS(s?.centre) + " centre · " + dcS(s?.how)}</span></span><button type="button" onClick={s?.ask} className="fv2-btn fv2-btn-line fv2-btn-s">Connect</button></div>)}
                      </section>
                    )}
                    <section aria-labelledby="ad-phone" className="fv2-card fv2-form">
                      <div className="fv2-card-h fv2-card-h-col"><h2 id="ad-phone" className="fv2-h3">With your phone number</h2><span className="fv2-mut">The number you gave the centre when your child joined. We send it a code by WhatsApp or text.</span></div>
                      <label className="fv2-field">Your phone number<input type="tel" inputMode="tel" autoComplete="tel" value={v.adPhone} onChange={v.onAdPhone} placeholder="e.g. 0803 123 4567"/></label>
                      {v.phoneSent && <>
                        <span role="status" className="fv2-note">{T(v.phoneSentS)}</span>
                        <label className="fv2-field">The code<input inputMode="numeric" autoComplete="one-time-code" value={v.adPCode} onChange={v.onAdPCode} placeholder="6 digits" className="fv2-code"/></label>
                      </>}
                      {v.phHasErr && <span role="alert" className="fv2-err">{T(v.phErr)}</span>}
                      <button type="button" onClick={v.phGo} className="fv2-btn fv2-btn-dark">{T(v.phGoL)}</button>
                    </section>
                    <section aria-labelledby="ad-code" className="fv2-card fv2-form">
                      <div className="fv2-card-h fv2-card-h-col"><h2 id="ad-code" className="fv2-h3">With their Anchor code</h2><span className="fv2-mut">It’s in their member app, under Me → Family. We then send a code to the parent contact on their NGG record to confirm it’s you. After a few wrong tries we pause for 15 minutes.</span></div>
                      <label className="fv2-field">Anchor code<input inputMode="numeric" value={v.adCode} onChange={v.onAdCode} placeholder="6 digits" className="fv2-code"/></label>
                      <label className="fv2-field">Part of their name<input value={v.adName} onChange={v.onAdName} placeholder="e.g. their first name"/></label>
                      <div role="radiogroup" aria-label="You are their" className="fv2-seg fv2-seg-wrap"><span className="fv2-k">You are their</span>{L(v.rels).map((r, i) => <button key={i} type="button" role="radio" aria-checked={r?.sel} onClick={r?.onClick}>{T(r?.l)}</button>)}</div>
                      {v.codeConfirm && <>
                        <span role="status" className="fv2-note">{T(v.codeConfirmS)}</span>
                        <label className="fv2-field">The code we sent<input inputMode="numeric" autoComplete="one-time-code" value={v.adCCode} onChange={v.onAdCCode} placeholder="6 digits" className="fv2-code"/></label>
                      </>}
                      {v.adHasErr && <span role="alert" className="fv2-err">{T(v.adErr)}</span>}
                      <button type="button" onClick={v.adGo} className="fv2-btn fv2-btn-dark">{T(v.adGoL)}</button>
                    </section>
                  </>}
                  <span className="fv2-foot">{T(v.addMax)}</span>
                </>}

                {/* ── Account ── */}
                {v.isAcc && <>
                  <h1 className="fv2-h1">Your account</h1>
                  <div className="fv2-two">
                    <section aria-labelledby="ac-p" className="fv2-card">
                      <div className="fv2-card-h"><h2 id="ac-p" className="fv2-h3">About you</h2><span className="fv2-chip"><i aria-hidden="true" className="ph ph-buildings"/>Kept by the centre</span></div>
                      {L(v.pf).map((p, i) => <div key={i} className="fv2-kv"><span className="fv2-mut">{T(p?.k)}</span><b>{T(p?.v)}</b></div>)}
                      <div className="fv2-kv-foot"><span className="fv2-small">Your details can’t be edited here, so reports, evaluations and alerts always reach the right person.</span><button type="button" onClick={v.pfAsk} className="fv2-btn fv2-btn-line fv2-btn-s">Ask to change</button></div>
                    </section>
                    <section aria-labelledby="ac-k" className="fv2-card">
                      <div className="fv2-card-h fv2-card-h-col"><h2 id="ac-k" className="fv2-h3">Who can collect</h2><span className="fv2-mut">Children leave only with someone on their list. The desk checks ID.</span></div>
                      {L(v.acColl).map((c, i) => <div key={i} className="fv2-item"><span className="fv2-av fv2-av-s">{T(c?.ini)}</span><span><b>{T(c?.name)}</b><span className="fv2-mut">{T(c?.list)}</span></span><button type="button" onClick={c?.change} aria-label={c?.changeA} className="fv2-btn fv2-btn-line fv2-btn-s">{T(c?.changeL)}</button></div>)}
                    </section>
                  </div>
                  <section aria-labelledby="ac-g" className="fv2-card">
                    <div className="fv2-card-h fv2-card-h-col"><h2 id="ac-g" className="fv2-h3">Consents</h2><span className="fv2-mut">All five are compulsory and were given on the application.</span></div>
                    <div className="fv2-grid2">{L(v.consents).map((c, i) => <div key={i} className="fv2-item"><span className="fv2-ib fv2-ib-ok"><i aria-hidden="true" className="ph ph-check"/></span><span><b>{T(c?.l)}</b><span className="fv2-mut">{T(c?.s)}</span></span></div>)}</div>
                    <div className="fv2-small">These are conditions of membership, so they can’t be changed or withdrawn here. <a href="/policies">Read the policies</a>.</div>
                  </section>
                  <section aria-labelledby="ac-c" className="fv2-card">
                    <div className="fv2-card-h"><h2 id="ac-c" className="fv2-h3">Children on this account</h2></div>
                    {L(v.accWards).map((w, i) => <div key={i} className="fv2-item"><span className="fv2-av fv2-av-s" style={{ background: w?.tone }}>{T(w?.ini)}</span><span><b>{T(w?.name)}</b><span className="fv2-mut">{T(w?.sub)}</span></span><button type="button" onClick={w?.remove} className="fv2-btn fv2-btn-line fv2-btn-s">{T(w?.removeL)}</button></div>)}
                  </section>
                  <section aria-labelledby="ac-n" className="fv2-card">
                    <h2 id="ac-n" className="fv2-h3">Messages you’ll get</h2>
                    {L(v.notes).map((n, i) => <div key={i} className="fv2-item"><span className="fv2-ib"><i aria-hidden="true" className={fv2Ic(n?.icon, "ph-bell")}/></span><span><b>{T(n?.h)}</b><span className="fv2-mut">{T(n?.s)}</span></span></div>)}
                    <span className="fv2-small">These are part of membership and can’t be switched off. When it comes to a child’s attendance and safety, home always needs to know.</span>
                  </section>
                  <section aria-labelledby="ac-s" className="fv2-card">
                    <h2 id="ac-s" className="fv2-h3">Signing in</h2>
                    <button type="button" role="switch" aria-checked={v.mfaOn} onClick={v.toggleMfa} className="fv2-switch">
                      <span><b>Two-step sign-in</b><span className="fv2-mut">Ask for a PIN from an authenticator app as well as the email code.</span></span>
                      <span className="fv2-track" aria-hidden="true"><span/></span>
                    </button>
                    <div className="fv2-actions"><button type="button" onClick={v.signOut} className="fv2-btn fv2-btn-line">Sign out</button><button type="button" onClick={v.signOutAll} className="fv2-btn fv2-btn-line">Sign out on every device</button></div>
                  </section>
                </>}
                {v.mainSlotEnd}
              </div>
            </main>

            {narrow && (
              <nav aria-label="Main" className="fv2-tabbar">
                {L(v.navItems).map((t, i) => (
                  <button key={i} type="button" onClick={t?.onClick} aria-current={t?.cur} className="fv2-tb">
                    <span className="fv2-tb-i"><i aria-hidden="true" className={fv2Ic(t?.icon, "ph-circle")}/>{t?.hasBadge && <span className="fv2-pip">{T(t?.badge)}</span>}</span>
                    <span>{T(t?.short)}</span>
                  </button>
                ))}
              </nav>
            )}
          </div>
        </div>
      )}

      {/* ═══ Child switcher ═══ */}
      {v.hasSw && (
        <div className="fv2-scrim" onClick={v.closeSw}>
          <div role="dialog" aria-modal="true" aria-labelledby="sw-h" onClick={v.stop} className="fv2-sheet">
            <span className="fv2-grab" aria-hidden="true"/>
            <h2 id="sw-h" className="fv2-h3">Whose pages?</h2>
            {L(v.wardList).map((w, i) => (
              <button key={i} type="button" onClick={w?.onPick} aria-current={w?.cur} className="fv2-pick">
                <span className="fv2-av" style={{ background: w?.tone }}>{T(w?.ini)}<span className="fv2-dot" style={{ background: w?.dot }}/></span>
                <span className="fv2-pick-t"><b>{T(w?.name)}</b><span>{T(w?.sub)}</span>{w?.alertL && <span className="fv2-alert" style={{ color: w?.alc }}>{T(w?.alertL)}</span>}</span>
                {w?.check && <i aria-hidden="true" className="ph ph-check-circle"/>}
              </button>
            ))}
            <button type="button" onClick={v.swAdd} className="fv2-pick fv2-pick-add"><span className="fv2-av fv2-av-ghost"><i aria-hidden="true" className="ph ph-plus"/></span>Add a child</button>
          </div>
        </div>
      )}

      {/* ═══ Sheets: pay, leave, appeal, card, upload, meeting, message ═══ */}
      {v.hasSheet && (
        <div className="fv2-scrim" onClick={v.closeSheet}>
          <div role="dialog" aria-modal="true" aria-labelledby="sh-h" onClick={v.stop} className="fv2-sheet">
            <div className="fv2-sheet-h"><h2 id="sh-h" className="fv2-h3">{T(v.shTitle)}</h2><button type="button" onClick={v.closeSheet} aria-label="Close" className="fv2-icon-b"><i aria-hidden="true" className="ph ph-x"/></button></div>
            <div className="fv2-form">
              {v.shDone && <>
                <div role="status" className="fv2-note fv2-note-ok"><i aria-hidden="true" className="ph ph-check-circle"/><div><b>{T(v.shDoneH)}</b> <span>{T(v.shDoneS)}</span></div></div>
                <button type="button" onClick={v.closeSheet} className="fv2-btn fv2-btn-dark">Done</button>
              </>}
              {v.shForm && <>
                <p className="fv2-mut">{T(v.shLead)}</p>
                {v.shIsPay && <>
                  {v.payPartOn && <>
                    <div role="radiogroup" aria-label="How much to pay" className="fv2-seg fv2-seg-wrap">{L(v.payModes).map((r, i) => <button key={i} type="button" role="radio" aria-checked={r?.sel} onClick={r?.onClick}>{T(r?.l)}</button>)}</div>
                    {v.payIsPart && <>
                      <label className="fv2-field">Amount to pay now (₦)<input inputMode="numeric" value={v.fAmt} onChange={v.onFAmt} placeholder={v.payPartPh} autoComplete="off"/></label>
                      <span className="fv2-small">{T(v.payPartHint)}</span>
                    </>}
                    {v.payIsPick && <>
                      <div role="group" aria-label="What to pay" className="fv2-list">
                        {L(v.payPicks).map((c, i) => <button key={i} type="button" role="checkbox" aria-checked={c?.sel} onClick={c?.onClick} className="fv2-pickrow"><i aria-hidden="true" className={fv2Ic(c?.icon, "ph-square")}/><span><b>{T(c?.label)}</b><span className="fv2-mut">{T(c?.sub)}</span></span><b className="fv2-amt">{T(c?.amount)}</b></button>)}
                      </div>
                      <span className="fv2-small">{T(v.payPickHint)}</span>
                    </>}
                  </>}
                  <div className="fv2-bank">{L(v.payLines).map((l, i) => <div key={i}><span className="fv2-k">{T(l?.k)}</span><b>{T(l?.v)}</b></div>)}</div>
                  <span className="fv2-small"><i aria-hidden="true" className="ph ph-lock-simple"/> Paystack handles the payment. NGG never sees your card.</span>
                </>}
                {v.shIsPlan && <>
                  <div role="radiogroup" aria-label="Number of instalments" className="fv2-seg fv2-seg-wrap"><span className="fv2-k">Instalments</span>{L(v.plCounts).map((r, i) => <button key={i} type="button" role="radio" aria-checked={r?.sel} onClick={r?.onClick}>{T(r?.l)}</button>)}</div>
                  <div role="radiogroup" aria-label="How often" className="fv2-seg fv2-seg-wrap"><span className="fv2-k">How often</span>{L(v.plFreqs).map((r, i) => <button key={i} type="button" role="radio" aria-checked={r?.sel} onClick={r?.onClick}>{T(r?.l)}</button>)}</div>
                  <label className="fv2-field">First instalment<input type="date" value={v.fFrom} min={v.plMin} max={v.plMax} onChange={v.onFFrom}/></label>
                  <div aria-live="polite" className="fv2-bank">{L(v.plLines).map((l, i) => <div key={i}><span className="fv2-k">{T(l?.k)}</span><b>{T(l?.v)}</b></div>)}</div>
                  <p className="fv2-small">{T(v.plTerms)}</p>
                  <label className="fv2-field">Your full name<input value={v.plName} onChange={v.onPlName} autoComplete="name"/></label>
                  <label className="fv2-check"><input type="checkbox" checked={!!v.plAgree} onChange={v.onPlAgree}/><span>I agree to these terms and to pay on the dates shown.</span></label>
                </>}
                {v.shIsLeave && <>
                  <div className="fv2-two fv2-two-tight"><label className="fv2-field">From<input type="date" value={v.fFrom} onChange={v.onFFrom}/></label><label className="fv2-field">To<input type="date" value={v.fTo} onChange={v.onFTo}/></label></div>
                  {v.shNoticeOn && <p role="status" className="fv2-note"><i aria-hidden="true" className="ph ph-info"/><span>{T(v.shNotice)}</span></p>}
                </>}
                {v.shIsAppeal && <label className="fv2-field">Which charge<select value={v.fRef} onChange={v.onFRef}>{L(v.chargeOpts).map((o, i) => <option key={i} value={o?.v}>{T(o?.l)}</option>)}</select></label>}
                {v.shIsCard && <div role="radiogroup" aria-label="What happened" className="fv2-seg fv2-seg-wrap">{L(v.cardWhy).map((r, i) => <button key={i} type="button" role="radio" aria-checked={r?.sel} onClick={r?.onClick}>{T(r?.l)}</button>)}</div>}
                {v.shIsUpload && <>
                  <label className="fv2-drop" style={{ borderColor: v.upBd }}><i aria-hidden="true" className={fv2Ic(v.upIcon, "ph-camera")}/><b>{T(v.upL)}</b><span className="fv2-mut">One clear photo of the report, with every subject and score in it.</span><input type="file" accept="image/*" onChange={v.onUpFile}/></label>
                  <div className="fv2-chips">{L(v.upChecks).map((c, i) => <span key={i} className="fv2-chip"><i aria-hidden="true" className="ph ph-check"/>{T(c)}</span>)}</div>
                </>}
                {v.shIsMeet && <div role="radiogroup" aria-label="Time" className="fv2-slots">{L(v.slots).map((s, i) => <button key={i} type="button" role="radio" aria-checked={s?.sel} onClick={s?.onClick}><i aria-hidden="true" className={fv2Ic(s?.icon, "ph-calendar-blank")}/>{T(s?.l)}</button>)}</div>}
                {v.shIsMsg && <>
                  <div className="fv2-letter"><span className="fv2-small">{T(v.msg?.meta)}</span><p>{T(v.msg?.b)}</p></div>
                  {v.msg?.signed && <span className="fv2-note fv2-note-ok"><i aria-hidden="true" className="ph ph-signature"/>{T(v.msg?.signedL)}</span>}
                </>}
                {v.shHasBody && <label className="fv2-field">{T(v.shBodyL)}<textarea value={v.fBody} onChange={v.onFBody} rows="4" placeholder={v.shBodyPh}/></label>}
                {v.shHasErr && <span role="alert" className="fv2-err">{T(v.shErr)}</span>}
                <button type="button" onClick={v.shGo} className={"fv2-btn " + (v.shIsPay ? "fv2-btn-gold" : "fv2-btn-dark")}>{T(v.shGoL)}</button>
              </>}
            </div>
          </div>
        </div>
      )}

    </div>
  );
}
