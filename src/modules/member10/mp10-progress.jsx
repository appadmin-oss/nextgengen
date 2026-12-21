/* ============================================================================
   PROGRESS — the member portal's growth screen, in the redesign's language (owner, 2 Dec 2026: "This progress
   page is terrible and not in the new design").

   The v10 boards redesign Today only (HANDOFF-REDESIGN §4.4), so this is drawn from their parts rather than a
   board: the four stat tiles of the 9–13 desktop board (streak, XP to the next level, badges, the Leadership
   Index), the segmented control of Learn v2, and white cards on #fafaf9. What it replaces was a two-colour stack
   of ten-segment bars per skill with the score and its change in a second column — three readings of one number.
   Now each skill is one bar and one number: the mentor's score, the change since last month as a word-coloured
   chip, and, side by side, your own score as a gold marker on the same bar, so the gap is a distance you can see.

   It renders the screen's tab strip and its Scorecard; the other tabs (This week, Wellness, Journey) follow it in
   the compiled view. Every value comes from the controller: liVals (the scorecard), journeyVals' tally,
   momentumVals and subTabs — nothing here computes a score.
   ========================================================================== */

function MpgTile({ icon, tone, k, v, s, bar }) {
  return <div className="mpg-tile">
    <span className={"mpg-tile-i is-" + tone}><i className={icon} aria-hidden="true"/></span>
    <span className="mpg-tile-k">{k}</span>
    <span className="mpg-tile-v">{v}</span>
    {bar !== undefined ? <span className="mpg-bar is-thin" aria-hidden="true"><span style={{ width: bar + "%" }}/></span> : null}
    <span className="mpg-tile-s">{s}</span>
  </div>;
}

/** A skill row: one bar, one number. In "mine" the number becomes a stepper. */
function MpgSkill({ r, mode, mentor }) {
  const mScore = r.vT === "–" ? null : parseInt(String(r.vT).split(" · ").pop(), 10);
  const mine = mode === "mine", both = mode === "both";
  const val = mine ? r.self : mScore, has = val !== null && !isNaN(val);
  const dTone = /^\+/.test(r.dT) ? "is-up" : /^-/.test(r.dT) ? "is-down" : "";
  // One line: the name, one bar, the number. The description shows only while you score yourself, where it
  // helps you choose; otherwise it is the name's tooltip, so seven skills fit on one screen.
  return <li className={"mpg-skill" + (mine ? " is-mine" : "")}>
    <span className="mpg-skill-n" title={mine ? undefined : r.h}><b>{r.l}</b>{r.gap ? <span className="mpg-chip is-warn">Talk about this</span> : null}{mine ? <small>{r.h}</small> : null}</span>
    <span className={"mpg-bar" + (mine ? " is-gold" : "")} role="img" aria-label={both ? mentor + " " + (mScore === null || isNaN(mScore) ? "has not scored" : mScore) + ", you " + r.self + ", out of 10" : has ? val + " out of 10" : "Not scored yet"}>
      <span style={{ width: (has ? val * 10 : 0) + "%" }}/>
      {both ? <i className="mpg-mark" style={{ left: (r.self * 10) + "%" }}/> : null}
    </span>
    {mine ? <span className="mpg-step" role="group" aria-label={"My score for " + r.l}>
        <button type="button" onClick={r.dn} aria-label={"Lower " + r.l}><i className="ph-bold ph-minus" aria-hidden="true"/></button>
        <span aria-live="polite">{r.self}</span>
        <button type="button" onClick={r.up} aria-label={"Raise " + r.l}><i className="ph-bold ph-plus" aria-hidden="true"/></button>
      </span>
      : <span className="mpg-score"><b>{has ? val : "–"}</b>{!both && r.dT !== "–" ? <span className={"mpg-chip " + dTone}>{r.dT}</span> : null}</span>}
  </li>;
}

function Mp10Progress({ li, gt, tally, mom }) {
  const mode = li.isMine ? "mine" : li.isBoth ? "both" : "mentor";
  const lv = tally.level || 1, toNext = /(\d+) XP/.exec(tally.next || ""), xpLeft = toNext ? +toNext[1] : 0;
  return <div className="mpg">
    <div className="mpg-tiles">
      <MpgTile icon="ph-fill ph-fire" tone="rose" k="Streak" v={mom.streak + (mom.streak === 1 ? " day" : " days")} s={mom.best ? "Best: " + mom.best + " days" : "Write in your journal to start one"}/>
      <MpgTile icon="ph-fill ph-star" tone="gold" k={"Level " + lv} v={tally.rank} bar={lv >= 5 ? 100 : Math.max(0, Math.min(100, Math.round((250 - xpLeft) / 250 * 100)))} s={tally.next}/>
      <MpgTile icon="ph-fill ph-medal" tone="green" k="Badges" v={String(tally.badges || 0)} s={tally.badges ? "In your passport" : "Your first one is close"}/>
      <MpgTile icon="ph-fill ph-chart-line-up" tone="blue" k="Leadership Index" v={li.tot === "–" ? "–" : li.tot + " / 100"} s={li.delta}/>
    </div>

    <div className="mpg-tabs" role="tablist" aria-label="My growth">{gt.tabs.map(t => <button key={t.l} type="button" role="tab" aria-selected={t.on} className="mpg-tab" onClick={t.go}><i className={t.icon} aria-hidden="true"/>{t.l}</button>)}</div>

    {gt.score ? <>
      <section id="scorecard" className="mpg-card" aria-labelledby="mpg-li-h">
        <div className="mpg-card-head">
          <div><h2 id="mpg-li-h" className="mpg-h">My Leadership Index</h2><p className="mpg-sub">Scored by {li.mentor} every month · {li.month}</p></div>
          <div className="mpg-seg" role="tablist" aria-label="View">{li.modes.map(m => <button key={m.l} type="button" role="tab" aria-selected={m.on} className="mpg-seg-b" onClick={m.go}>{m.l}</button>)}</div>
        </div>
        {li.isMine ? <p className="mpg-lede">How would you score yourself this month? Be honest. There are no wrong answers, and it helps {li.mentor} understand you.</p> : null}
        <ul className="mpg-skills">{li.rows.map(r => <MpgSkill key={r.l} r={r} mode={mode} mentor={li.mentor}/>)}</ul>
        {li.isBoth ? <p className="mpg-key"><span><i className="mpg-key-m"/>{li.mentor}</span><span><i className="mpg-key-y"/>You</span><span>“Talk about this” means you see it 2 or more points apart.</span></p> : null}
        {li.isMine ? <div className="mpg-save"><button type="button" className="mpg-go" onClick={li.saveSelf} aria-disabled={li.saveOp < 1 ? "true" : undefined}>{li.saveL}</button><span className="mpg-sub">{li.saveNote}</span></div> : null}
      </section>
      <div className="mpg-three">
        <section className="mpg-card is-soft" aria-label="Strongest"><span className="mpg-k is-green">Strongest</span><b className="mpg-big">{li.strong}</b><p className="mpg-sub">{li.strongNote}</p></section>
        <section className="mpg-card is-soft" aria-label="Grow next"><span className="mpg-k is-gold">Grow next</span><b className="mpg-big">{li.focus}</b><p className="mpg-sub">{li.focusNote}</p>
          <button type="button" className={"mpg-go is-sm" + (/^Sent/.test(li.fL) ? " is-done" : "")} onClick={li.pickFocus}>{li.fL}</button></section>
        <section className="mpg-card is-soft" aria-label="Over time"><span className="mpg-k">Over time</span>
          <div className="mpg-chart" role="img" aria-label={"Your index by month: " + li.trend.filter(b => b.v !== "").map(b => b.m + " " + b.v).join(", ")}>{li.trend.map((b, i) =>
            <div key={i} className="mpg-col"><span className="mpg-col-v">{b.v}</span><span className={"mpg-col-b" + (i === li.trend.length - 1 && b.v !== "" ? " is-now" : "")} style={{ height: b.h }}/><span className="mpg-col-m">{b.m}</span></div>)}</div>
        </section>
      </div>
      <p className="mpg-sub mpg-foot">Not a ranking: only you, {li.mentor} and your family see these.</p>
    </> : null}
  </div>;
}
