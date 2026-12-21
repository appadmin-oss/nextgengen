/* ============================================================================
   FEES IN THE FAMILY ACCOUNT — fintech-shaped, and calm (owner, 2 Dec 2026: "Add fintech-style UX and features
   to the finance-related parts of the NGG family. Make it well-structured and less overwhelming. The dashboard
   is not money-first. It is awareness-first").

   What it replaces drew everything at once, top to bottom: the balance, its lines, two pay buttons, the bank
   details, a plan, fines, what is coming, the training place, a five-filter statement, then pay-ahead, "I have
   paid", currency and documents under that. Every part stays; what changes is the shape:

     · ONE card says where the account stands — the figure, a status in words, and four round quick actions
       (Pay, Transfer, Plan, Statement), the way a banking app opens;
     · a transfer is a sheet with each detail one tap to COPY, not a block of text to retype into a bank app;
     · a transfer being checked is a three-step tracker (sent → being checked → recorded), so "where is my
       money" has an answer on screen instead of a paragraph;
     · the rest is in three tabs — Overview (what the figure is made of, what is coming, fines), Activity (the
       statement, by month), and Plan (when there is one, or one is offered) — and the rarer tools (pay ahead,
       tell us you paid, documents) under "More", one tap away rather than at the foot of a long page.

   Values come from the controller (fp3-app.jsx: out.mo, out.pp, fp3PlanView); this file only draws them.
   ========================================================================== */

function fp3Copy(text, what) {
  const done = () => toast.success((what || "Copied") + " copied");
  try {
    if (navigator.clipboard && navigator.clipboard.writeText) return navigator.clipboard.writeText(String(text)).then(done, () => toast.info("Select it and copy: " + text));
  } catch (_) {}
  toast.info("Select it and copy: " + text);
}

/** The account's one card: where it stands, in a figure and in words, and what you can do about it. */
function Fp4Balance({ mo, tone, actions, note }) {
  return <section className="fp4m-card" aria-labelledby="fp4m-lab">
    <div className="fp4m-card-top"><span id="fp4m-lab" className="fp4m-lab">{mo.lab}</span><span className={"fp4m-status is-" + tone.k}>{tone.l}</span></div>
    <p className="fp4m-amt">{mo.amount}</p>
    <p className="fp4m-sub">{mo.sub}</p>
    {actions.length ? <div className="fp4m-acts">{actions.map(a => a.href
      ? <a key={a.l} className="fp4m-act" href={a.href} target="_blank" rel="noopener"><span className="fp4m-act-i"><i className={a.icon} aria-hidden="true"/></span>{a.l}</a>
      : <button key={a.l} type="button" className="fp4m-act" onClick={a.go}><span className="fp4m-act-i"><i className={a.icon} aria-hidden="true"/></span>{a.l}</button>)}</div> : null}
    {note ? <p className="fp4m-why">{note}</p> : null}
  </section>;
}

/** A transfer the desk is checking, as steps. */
function Fp4Tracker({ amount, claim, onCancel }) {
  /* "It didn't go through" (owner, 12 Dec 2026): two taps, the second with an optional reason, and the hold is gone. */
  const [ask, setAsk] = React.useState(false), [why, setWhy] = React.useState(""), [busy, setBusy] = React.useState(false);
  const steps = [["You sent it", "done"], ["The desk checks it against the bank", "now"], ["Recorded on the account", "next"]];
  return <section className="fp4m-box" aria-label="Your bank transfer">
    <p className="fp4m-box-h">Your transfer of {amount}</p>
    {claim && onCancel ? <div className="fp4m-cancel">
      {!ask ? <button type="button" className="fp4m-chipbtn" onClick={() => setAsk(true)}>It didn’t go through</button> : <>
        <label className="fp4m-cancel-l" htmlFor="fp4m-cancel-why">What happened? (optional)</label>
        <input id="fp4m-cancel-why" className="fp4m-cancel-in" value={why} maxLength={300} placeholder="e.g. the bank reversed it" onChange={e => setWhy(e.target.value)}/>
        <p className="fp4m-note">This tells the centre not to look for it, and paying opens again straight away. If the money does arrive later, the centre will still find it.</p>
        <span className="fp4m-cancel-acts">
          <button type="button" className="fp4m-go" disabled={busy} onClick={() => { setBusy(true); onCancel(why).catch(() => setBusy(false)); }}>{busy ? "Withdrawing…" : "Yes, it didn’t go through"}</button>
          <button type="button" className="fp4m-go is-ghost" disabled={busy} onClick={() => setAsk(false)}>Keep waiting</button>
        </span></>}
    </div> : null}
    <ol className="fp4m-track">{steps.map(([t, s]) => <li key={t} className={"is-" + s}><span aria-hidden="true">{s === "done" ? <i className="ph-bold ph-check"/> : null}</span>{t}{s === "now" ? <small>Usually within two working days. Paying all of it again is paused until then, so nobody pays twice; other charges can still be paid.</small> : null}</li>)}</ol>
  </section>;
}

/** Bank transfer details, each one tap to copy. */
function Fp4Transfer({ bank, onClose }) {
  return <section className="fp4m-box" aria-labelledby="fp4m-tr-h">
    <div className="fp4m-box-top"><h2 id="fp4m-tr-h" className="fp4m-box-h">Pay by bank transfer</h2><button type="button" className="fp4m-x" onClick={onClose} aria-label="Close the transfer details"><i className="ph ph-x" aria-hidden="true"/></button></div>
    <dl className="fp4m-dl">{bank.map(b => <div key={b.k} className="fp4m-dl-r"><dt>{b.k}</dt><dd><span className={/no\.|Amount|Reference/.test(b.k) ? "is-code" : ""}>{b.v}</span>
      <button type="button" className="fp4m-copy" onClick={() => fp3Copy(b.k === "Amount" ? String(b.v).replace(/[^\d.]/g, "") : String(b.v), b.k)} aria-label={"Copy " + b.k.toLowerCase()}><i className="ph ph-copy" aria-hidden="true"/>Copy</button></dd></div>)}</dl>
    <p className="fp4m-note">Use the reference as the narration and keep the slip. A member of staff records it and a second checks it against the bank, usually within two working days. Please don’t pay online as well.</p>
  </section>;
}

function Fp4Row({ icon, t, s, amount, tone, tag, children }) {
  return <li className="fp4m-row"><span className={"fp4m-row-i" + (tone ? " is-" + tone : "")}><i className={icon} aria-hidden="true"/></span>
    <span className="fp4m-row-t"><b>{t}</b>{s ? <small>{s}</small> : null}{children}</span>
    {amount ? <span className={"fp4m-row-a" + (tone === "in" ? " is-in" : "")}>{amount}{tag ? <small>{tag}</small> : null}</span> : null}</li>;
}

function Fp4Overview({ mo, pp, first, onAppeal }) {
  return <>
    {mo.hasLines ? <section className="fp4m-sec" aria-labelledby="fp4m-in-h"><h2 id="fp4m-in-h" className="fp4m-h">What makes up {mo.amount}</h2>
      <ul className="fp4m-list">{mo.lines.map((l, i) => <Fp4Row key={i} icon={l.icon} t={l.label} s={l.detail} amount={l.amount}/>)}</ul></section> : null}
    {mo.hasFines ? <section className="fp4m-sec" aria-labelledby="fp4m-fn-h"><h2 id="fp4m-fn-h" className="fp4m-h">Fines</h2>
      <ul className="fp4m-list">{mo.fines.map((x, i) => <Fp4Row key={i} icon="ph ph-warning" tone="warn" t={x.reason} s={x.when} amount={x.amount}>
        <span className="fp4m-row-acts">{x.canPay ? <button type="button" className="fp4m-chipbtn" onClick={x.pay}>Pay this fine</button> : null}{x.canAppeal ? <button type="button" className="fp4m-chipbtn" onClick={x.appeal}>Appeal it</button> : null}</span>
      </Fp4Row>)}</ul></section> : null}
    <section className="fp4m-sec" aria-labelledby="fp4m-nx-h"><h2 id="fp4m-nx-h" className="fp4m-h">Coming up</h2>
      <ul className="fp4m-list">{mo.next.map((x, i) => <Fp4Row key={i} icon="ph ph-calendar-blank" t={x.label} s={x.when} amount={x.amount}/>)}</ul>
      <details className="fp4m-more"><summary>How fees work</summary><p>{mo.termsL}</p></details>
    </section>
    {pp ? <section className="fp4m-sec is-quiet" aria-labelledby="fp4m-pp-h">
      <div className="fp4m-sec-top"><h2 id="fp4m-pp-h" className="fp4m-h">{pp.h}</h2><span className="fp4m-chip">{pp.chip}</span></div>
      <p className="fp4m-pp"><b>{pp.cost}</b> {pp.costL}</p>
      <div className="fp4m-pp-bar" role="img" aria-label={pp.aria}><span style={{ flex: pp.tFlex }}><i style={{ width: pp.tFill }}/></span><span style={{ flex: pp.sFlex }}><i className="is-s" style={{ width: pp.sFill }}/></span></div>
      <p className="fp4m-note">{pp.tL} · {pp.sL}. {pp.note}</p>
    </section> : null}
    <p className="fp4m-note">Something wrong? <button type="button" className="fp4m-link" onClick={onAppeal}>Question a charge</button>. Nothing here affects whether {first} can come in on a Saturday.</p>
  </>;
}

function Fp4Activity({ mo }) {
  return <section className="fp4m-sec" aria-labelledby="fp4m-st-h">
    <div className="fp4m-sec-top"><h2 id="fp4m-st-h" className="fp4m-h">Activity <small>{mo.stCount}</small></h2><a className="fp4m-chipbtn" href={mo.stPdf} target="_blank" rel="noopener" aria-label="Download the statement as a PDF"><i className="ph ph-file-pdf" aria-hidden="true"/>Statement</a></div>
    <div className="fp4m-filters" role="tablist" aria-label="Show">{mo.stTabs.map(t => <button key={t.l} type="button" role="tab" aria-selected={t.sel} className="fp4m-filter" onClick={t.onClick}>{t.l}</button>)}</div>
    {mo.stEmpty ? <p className="fp4m-empty">{mo.stEmptyL}</p> : <ul className="fp4m-list">{mo.rows.map((r, i) => r.head
      ? <li key={i} className="fp4m-month"><span>{r.month}</span><span>{r.net}</span></li>
      : <Fp4Row key={i} icon={r.icon} t={r.note} s={r.when} amount={r.amount} tone={/^−/.test(r.amount) ? "in" : ""} tag={r.hasTag ? r.tag : ""}/>)}</ul>}
    {mo.stMore ? <button type="button" className="fp4m-morebtn" onClick={mo.showMore}>{mo.stMoreL}</button> : null}
  </section>;
}

function Fp4Plan({ mo, openPlan, payPlan }) {
  if (mo.planOn) { const p = mo.plan;
    return <section className="fp4m-sec" aria-labelledby="fp4m-pl-h">
      <div className="fp4m-sec-top"><h2 id="fp4m-pl-h" className="fp4m-h">Payment plan</h2><span className="fp4m-chip">{p.healthL}</span></div>
      <p className="fp4m-pp"><b>{p.summary}</b></p>
      <div className="fp4m-bar" role="progressbar" aria-label={p.aria} aria-valuemin="0" aria-valuemax="100" aria-valuenow={p.pct}><i style={{ width: p.pctW }}/></div>
      {p.warnOn ? <p className="fp4m-warn" role="status"><i className="ph ph-warning" aria-hidden="true"/>{p.warn}</p> : null}
      <ul className="fp4m-list">{p.items.map((it, i) => <Fp4Row key={i} icon={it.icon} tone={/check/.test(it.icon) ? "in" : /warning/.test(it.icon) ? "warn" : ""} t={it.label} s={it.sub} amount={it.amount}/>)}</ul>
      {p.canPay ? <button type="button" className="fp4m-go" onClick={payPlan}><i className="ph ph-lock-simple" aria-hidden="true"/>{p.payL}</button> : null}
      <p className="fp4m-note">{p.agreedL}</p>
    </section>; }
  return <section className="fp4m-sec" aria-labelledby="fp4m-po-h"><h2 id="fp4m-po-h" className="fp4m-h">Can’t pay it all at once?</h2><p className="fp4m-note">{mo.planOfferL}</p>
    <button type="button" className="fp4m-go is-ghost" onClick={openPlan}>Set up a payment plan</button></section>;
}

/** The Fees screen. `v` is the controller's money values; `more` is pay-ahead, "I have paid" and documents. */
function Fp4Money({ v, first, more, tab, setTab }) {
  const mo = v.mo, hasPlan = mo.planOn || mo.planOfferOn;
  const [transfer, setTransfer] = React.useState(false);
  const tone = mo.pending ? { k: "wait", l: "Transfer being checked" } : mo.canPay ? { k: "due", l: "To pay" } : /No fees|aren’t/.test(mo.lab) ? { k: "off", l: "No fees" } : { k: "ok", l: "All paid" };
  /* Owner, 16 Dec 2026: an action a parent cannot use is not drawn at all - no greyed-out buttons. Bank
     transfer is the fallback: the server sends mo.bank only while no online provider is set up
     (membership_transfer_bank), so Pay and Transfer are never both offered. */
  const off = !mo.canPay;
  const canOnline = mo.canPick || (!off && mo.online), canBank = !off && !mo.online && mo.bank.length > 0;
  const actions = [
    canOnline ? { l: "Pay", icon: "ph ph-lock-simple", go: v.openPay } : null,
    canBank ? { l: "Transfer", icon: "ph ph-bank", go: () => setTransfer(t => !t) } : null,
    hasPlan ? { l: "Plan", icon: "ph ph-calendar-check", go: () => setTab("plan") } : null,
    mo.stPdf ? { l: "Statement", icon: "ph ph-file-text", href: mo.stPdf } : null,
  ].filter(Boolean);
  // Money is owed and there is no way to pay it here: say what the parent CAN do, once.
  const note = !off && !canOnline && !canBank ? "Paying here isn’t set up yet. Pay at the centre, or ask them how to pay." : "";
  const tabs = [["overview", "Overview"], ["activity", "Activity"]].concat(hasPlan ? [["plan", "Plan"]] : []).concat(more ? [["more", "More"]] : []);
  const cur = tabs.some(t => t[0] === tab) ? tab : "overview";
  return <div className="fp4m">
    <Fp4Balance mo={mo} tone={tone} actions={actions} note={note}/>
    {mo.pending ? <Fp4Tracker amount={v.claimL || mo.amount} claim={v.claim} onCancel={v.cancelClaim}/> : null}
    {transfer && canBank ? <Fp4Transfer bank={mo.bank} onClose={() => setTransfer(false)}/> : null}
    <div className="fp4m-tabs" role="tablist" aria-label="Fees">{tabs.map(([k, l]) => <button key={k} type="button" role="tab" aria-selected={cur === k ? "true" : "false"} className="fp4m-tab" onClick={() => setTab(k)}>{l}</button>)}</div>
    <div role="tabpanel" aria-label={(tabs.find(t => t[0] === cur) || [])[1]}>
      {cur === "overview" ? <Fp4Overview mo={mo} pp={v.pp} first={first} onAppeal={v.appealAny}/> : null}
      {cur === "activity" ? <Fp4Activity mo={mo}/> : null}
      {cur === "plan" ? <Fp4Plan mo={mo} openPlan={v.openPlan} payPlan={v.payPlan}/> : null}
      {cur === "more" ? <div className="fp4m-extras">{more}</div> : null}
    </div>
  </div>;
}
