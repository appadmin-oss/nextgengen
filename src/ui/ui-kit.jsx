/* ============================================================================================================
   NGG UI — the components every portal is built from (docs/design/NGG-UI.md). Public bundle, so any portal can
   use them. Styles: the @ngg-ui block at the top of styles-app.css. These take DATA, never styles: a portal that
   needs a look this kit cannot give asks for a component, it does not pass a style.
   ============================================================================================================ */

/* A link or a button, from one declaration: `href` makes it a link (cmd-click works), `onClick` alone a button.
   `go(e)` on an href is run for a plain click so an app can move without a page load. */
function uiAct(props, cls, children, extra) {
  const { href, onClick, go, label, current, disabled, external } = props;
  const common = Object.assign({ className: cls, "aria-label": label || undefined }, extra || {});
  if (href) {
    /* `external`: a page outside NGG (a class room, a recording) opens in a new tab and says so to a screen reader. */
    if (external) return <a {...common} href={href} target="_blank" rel="noopener noreferrer">{children}<span className="ui-sr"> (opens in a new tab)</span></a>;
    const click = e => {
      if (disabled) { e.preventDefault(); return; }
      if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button) return;
      if (go) { e.preventDefault(); go(href, e); } else if (onClick) onClick(e);
    };
    return <a {...common} href={href} onClick={click} aria-current={current ? "page" : undefined} aria-disabled={disabled || undefined}>{children}</a>;
  }
  return <button {...common} type="button" onClick={onClick} disabled={disabled} aria-current={current ? "page" : undefined}>{children}</button>;
}

/* ── The frame ───────────────────────────────────────────────────────────────────────────────────────────── */
/* places: [{ id, label, icon, href, badge, dot, group }]. The first five are the phone's bottom bar; a place with
   `group` starts a labelled group in the sidebar. account: { name, line, photo, onSignOut }. */
/* NAVIGATION-STACKS.md (owner, 27 Dec 2026: "structure tabs like Apple"). `places` are the top level (sidebar; a
   bottom bar on a phone). The current place may carry `pages`: drawn nested under it in the sidebar, the open one
   marked, as an iPad sidebar does. `back` ({ label, href }) is the way up from a page to its place's home, drawn in
   the top bar in place of the crumbs: a page has one way back, never a row of tabs. */
function UiApp({ brand, places, current, onGo, account, context, crumbs, back, topEnd, footer, children }) {
  const go = onGo ? (href => onGo(href)) : null;
  let lastGroup = null;
  const nav = (places || []).map(p => {
    const head = p.group && p.group !== lastGroup ? <div className="ui-nav-h" key={"h-" + p.group}>{p.group}</div> : null;
    lastGroup = p.group || lastGroup;
    const pages = p.id === current && p.pages && p.pages.length ? p.pages : null;
    return <React.Fragment key={p.id}>{head}
      {uiAct({ href: p.href, go, current: p.id === current && !(pages && pages.some(x => x.current)) }, "ui-nav-a" + (p.id === current ? " is-open" : ""), <>
        <i className={p.icon} aria-hidden="true"/><span>{p.label}</span>
        {p.badge ? <UiBadge tone="warn">{p.badge}</UiBadge> : null}
      </>)}
      {pages ? <ul className="ui-nav-sub" aria-label={p.label}>{pages.map(x => <li key={x.id || x.href}>
        {uiAct({ href: x.href, go, current: x.current }, "ui-nav-s", <><span>{x.label}</span>{x.badge ? <UiBadge tone="warn">{x.badge}</UiBadge> : null}</>)}</li>)}</ul> : null}
    </React.Fragment>;
  });
  return <div className="ui-app">
    <a className="ui-skip" href="#ui-main">Skip to the page</a>
    <aside className="ui-side" aria-label="Main">
      {brand ? <a className="ui-brand" href={brand.href || "/"}>{brand.logo ? <img src={brand.logo} alt=""/> : null}<span><b>{brand.name}</b>{brand.line ? <small>{brand.line}</small> : null}</span></a> : null}
      {context || null}
      <nav className="ui-nav" aria-label="Places">{nav}</nav>
      <div className="ui-side-foot">
        {footer || null}
        {account ? <UiAccount {...account}/> : null}
      </div>
    </aside>
    <div className="ui-main">
      <header className="ui-top">
        {back ? uiAct({ href: back.href, go }, "ui-back", <><i className="ph ph-caret-left" aria-hidden="true"/><span>{back.label}</span></>, { "aria-label": "Back to " + back.label })
        : <div className="ui-crumbs">{(crumbs || []).map((c, i) => i === crumbs.length - 1
          ? <b key={i} aria-current="page">{c}</b> : <React.Fragment key={i}><span>{c}</span><i className="ph ph-caret-right" aria-hidden="true"/></React.Fragment>)}</div>}
        <div className="ui-top-end">{topEnd || null}</div>
      </header>
      <main id="ui-main" tabIndex={-1}>{children}</main>
    </div>
    <nav className="ui-tabbar" aria-label="Places">
      {(places || []).slice(0, 5).map(p => <React.Fragment key={p.id}>{uiAct({ href: p.href, go, current: p.id === current }, "ui-tab-a", <>
        <i className={p.icon} aria-hidden="true"/><span>{p.short || p.label}</span>{p.badge || p.dot ? <span className="ui-dot" aria-label="Something new"/> : null}
      </>)}</React.Fragment>)}
    </nav>
  </div>;
}

function UiAccount({ name, line, photo, onSignOut }) {
  return <div className="ui-account">
    <UiAvatar name={name} photo={photo}/>
    <div className="ui-account-t"><b>{name}</b>{line ? <small>{line}</small> : null}</div>
    {onSignOut ? <UiButton kind="ghost" icon="ph ph-sign-out" label="Sign out" onClick={onSignOut}/> : null}
  </div>;
}

/* ── A page ──────────────────────────────────────────────────────────────────────────────────────────────── */
/* tabs: { items: [{ id, label, href, badge }], current, onGo }. One row only — a tab has no tabs (NGG-UI §2.2). */
function UiPage({ title, lead, actions, tabs, children }) {
  return <div className="ui-page">
    <div className="ui-head">
      <div className="ui-head-t"><h1 className="ui-h1">{title}</h1>{lead ? <p className="ui-lead">{lead}</p> : null}</div>
      {actions ? <div className="ui-head-act">{actions}</div> : null}
    </div>
    {tabs ? <UiTabs {...tabs}/> : null}
    <div className="ui-stack">{children}</div>
  </div>;
}

function UiTabs({ items, current, onGo, label }) {
  const ref = React.useRef(null);
  const key = e => {
    if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
    const all = Array.from(ref.current.querySelectorAll(".ui-tab")); const i = all.indexOf(document.activeElement);
    if (i < 0) return; e.preventDefault(); all[(i + (e.key === "ArrowRight" ? 1 : all.length - 1)) % all.length].focus();
  };
  return <div className="ui-tabs" role="tablist" aria-label={label || "Pages"} ref={ref} onKeyDown={key}>
    {(items || []).map(t => uiAct({ href: t.href, go: onGo, onClick: t.onClick }, "ui-tab",
      <>{t.label}{t.badge ? <UiBadge tone="warn">{t.badge}</UiBadge> : null}</>,
      { key: t.id, role: "tab", "aria-selected": t.id === current ? "true" : "false", tabIndex: t.id === current ? 0 : -1 }))}
  </div>;
}

/* Two columns on a wide page (main, then aside), one on a narrow one. */
function UiCols({ children }) { return <div className="ui-cols">{children}</div>; }

function UiSection({ title, link, children, label }) {
  const id = React.useId ? React.useId() : undefined;
  return <section aria-labelledby={id} aria-label={title ? undefined : label}>
    {title ? <div className="ui-sec-h"><h2 className="ui-h2" id={id}>{title}</h2>
      {link ? uiAct(link, "ui-link", link.label) : null}</div> : null}
    {children}
  </section>;
}

function UiCard({ children, flush, accent, label }) {
  return <div className={"ui-card" + (flush ? " is-flush" : "") + (accent ? " is-accent" : "")} aria-label={label}>{children}</div>;
}

/* rows: [{ id, icon, tone, title, meta, end, badge, href, external, onClick }]. A row that goes somewhere gets a chevron. */
/* A row may carry its own small buttons (`actions`: [{ icon, label, onClick }]), beside the row, never inside it:
   a button inside a link is two controls in one, which a keyboard and a screen reader cannot tell apart. */
function UiList({ rows, go, label }) {
  return <ul className="ui-list" aria-label={label}>{(rows || []).map(r => {
    const main = r.href || r.onClick ? uiAct({ href: r.href, onClick: r.onClick, go, external: r.external }, "ui-row", <UiRowBody {...r}/>) : <div className="ui-row"><UiRowBody {...r}/></div>;
    return <li key={r.id || r.title}>{r.actions && r.actions.length ? <div className="ui-row-wrap">{main}
      <span className="ui-row-acts">{r.actions.map(a => <UiButton key={a.label} kind="ghost" icon={a.icon} label={a.label} onClick={a.onClick}/>)}</span></div> : main}</li>;
  })}</ul>;
}
function UiRowBody({ icon, tone, title, meta, end, badge, href, onClick }) {
  return <>
    {icon ? <span className={"ui-row-ic" + (tone ? " is-" + tone : "")} aria-hidden="true"><i className={icon}/></span> : null}
    <span className="ui-row-t"><b>{title}</b>{meta ? <small>{meta}</small> : null}
      {badge ? <span className="ui-row-tag" aria-hidden="true"><UiBadge tone={badge.tone}>{badge.text}</UiBadge></span> : null}</span>
    {end || badge || href || onClick ? <span className="ui-row-end">{badge ? <UiBadge tone={badge.tone}>{badge.text}</UiBadge> : null}{end || null}
      {href || onClick ? <i className="ph ph-caret-right" aria-hidden="true"/> : null}</span> : null}
  </>;
}

/* stats: [{ label, value, note, tone }]. A stat with no value is left out, never drawn as a dash (NGG-UI §2.7). */
function UiStats({ stats }) {
  const shown = (stats || []).filter(s => s && s.value !== undefined && s.value !== null && s.value !== "" && s.value !== "—");
  if (!shown.length) return null;
  return <div className="ui-stats">{shown.map(s => <div className="ui-stat" key={s.label}>
    <p className="ui-stat-l">{s.label}</p><p className="ui-stat-v">{s.value}</p>{s.note ? <p className={"ui-stat-n" + (s.tone ? " is-" + s.tone : "")}>{s.note}</p> : null}
  </div>)}</div>;
}

function UiButton(props) {
  const { kind, icon, children, label } = props;
  const cls = "ui-btn" + (kind ? " is-" + kind : "") + (icon && !children ? " is-icon" : "");
  return uiAct(props, cls, <>{icon ? <i className={icon} aria-hidden="true"/> : null}{children}</>, { title: !children && label ? label : undefined });
}

function UiBadge({ tone, children }) { return <span className={"ui-badge" + (tone ? " is-" + tone : "")}>{children}</span>; }

/* kind: loading | empty | error. An error needs onRetry: an error with no way forward is not allowed (§2.8). */
function UiState({ kind, title, children, onRetry, action }) {
  if (kind === "loading") return <div className="ui-state" role="status" aria-busy="true"><span className="ui-sr">{title || "Loading"}</span>
    <span className="ui-skel" style={{ width: "60%" }}/><span className="ui-skel" style={{ width: "40%" }}/></div>;
  return <div className={"ui-state" + (kind === "error" ? " is-error" : "")} role={kind === "error" ? "alert" : "status"}>
    <b>{title || (kind === "error" ? "This didn’t load." : "Nothing here yet.")}</b>
    {children ? <span>{children}</span> : null}
    {kind === "error" ? <UiButton onClick={onRetry}>Try again</UiButton> : action || null}
  </div>;
}

/* as: input | select | textarea. Text is 16px so a phone does not zoom into it. */
function UiField({ label, hint, error, as, id, children, ...rest }) {
  const auto = React.useId ? React.useId() : "f";
  const fid = id || auto, hid = hint || error ? fid + "-h" : undefined;
  const Tag = as === "select" ? "select" : as === "textarea" ? "textarea" : "input";
  return <div className="ui-field">
    <label htmlFor={fid}>{label}</label>
    <Tag id={fid} className="ui-input" aria-describedby={hid} aria-invalid={error ? "true" : undefined} {...rest}>{Tag === "select" ? children : undefined}</Tag>
    {error ? <small id={hid} className="is-error">{error}</small> : hint ? <small id={hid}>{hint}</small> : null}
  </div>;
}

/* A file picker that reads as a button. The input stays in the page (not display:none), so it keeps focus and a
   keyboard opens it; the label shows where focus is. */
function UiFile({ label, accept, onChange, busy, capture, multiple }) {
  return <label className={"ui-btn ui-file" + (busy ? " is-busy" : "")}>
    <input type="file" accept={accept} onChange={onChange} disabled={busy} capture={capture} multiple={multiple}/>
    <i className={busy ? "ph ph-spinner" : "ph ph-upload-simple"} aria-hidden="true"/>{label}</label>;
}

function UiAvatar({ name, photo }) {
  const ini = String(name || "?").trim().split(/\s+/).slice(0, 2).map(w => w[0] || "").join("").toUpperCase();
  return <span className="ui-avatar" aria-hidden="true">{photo ? <img src={photo} alt=""/> : ini}</span>;
}

/* value 0..max, with the words a screen reader and a glance both need (`text`). */
function UiProgress({ value, max, text, label }) {
  const pct = Math.max(0, Math.min(100, max ? Math.round((value / max) * 100) : 0));
  return <div className="ui-progress"><span className="ui-progress-bar" role="progressbar" aria-label={label || text || "Progress"} aria-valuemin={0} aria-valuemax={max} aria-valuenow={value} aria-valuetext={text}>
    <span style={{ width: pct + "%" }}/></span>{text ? <span>{text}</span> : null}</div>;
}

/* ── Choices and a switch ────────────────────────────────────────────────────────────────────────────────── */
/* options: [{ id, label, icon, on, onClick, disabled }]. Toggle chips: each says whether it is pressed. `one` makes
   it a single choice (a radio group), so a screen reader says "1 of 4". */
/* Chips. `label` names the group; with `ask` it is also SHOWN above the chips, as the question they answer — a row
   of answers with no visible question ("Not really · A bit · Yes" four times) is not a form. */
function UiChoice({ options, label, one, ask }) {
  const qid = React.useId ? React.useId() : undefined;
  const chips = <div className="ui-choice" role={one ? "radiogroup" : "group"} aria-label={ask ? undefined : label} aria-labelledby={ask ? qid : undefined}>
    {(options || []).map(o => <button key={o.id || o.label} type="button" className="ui-chip" onClick={o.onClick} disabled={o.disabled}
      role={one ? "radio" : undefined} aria-checked={one ? (o.on ? "true" : "false") : undefined} aria-pressed={one ? undefined : (o.on ? "true" : "false")}>
      {o.icon ? <i className={o.icon} aria-hidden="true"/> : null}{o.label}</button>)}
  </div>;
  return ask ? <div className="ui-ask"><p id={qid} className="ui-ask-q">{label}</p>{chips}</div> : chips;
}
function UiSwitch({ on, onClick, label, hint }) {
  return <button type="button" className="ui-switch" role="switch" aria-checked={on ? "true" : "false"} onClick={onClick}>
    <span className="ui-switch-track" aria-hidden="true"/><span><b>{label}</b>{hint ? <small>{hint}</small> : null}</span></button>;
}

/* ── A notice, steps, details, a table ───────────────────────────────────────────────────────────────────── */
/* tone: ok | warn | due | info. A notice is a status the page is in (offline, a standing, a deadline), not decoration. */
function UiNotice({ tone, icon, title, children, action }) {
  const urgent = tone === "due" || tone === "warn";
  return <div className={"ui-notice" + (tone ? " is-" + tone : "")} role={urgent ? "alert" : "status"}>
    {icon ? <i className={icon} aria-hidden="true"/> : null}
    <div className="ui-notice-t">{title ? <b>{title}</b> : null}{children ? <span>{children}</span> : null}</div>
    {action ? <UiButton {...action}>{action.text}</UiButton> : null}
  </div>;
}
/* steps: [label]; at: the index of the current one (steps before it are done). */
function UiSteps({ steps, at, label }) {
  return <ol className="ui-steps" aria-label={label || "Steps"}>{(steps || []).map((s, i) =>
    <li key={s} className={i < at ? "is-done" : ""} aria-current={i === at ? "step" : undefined}>{i < at ? <span className="ui-sr">Done: </span> : null}{s}</li>)}</ol>;
}
/* rows: [[label, value]]. An empty value says so in words. */
function UiDetails({ rows, empty }) {
  return <dl className="ui-dl">{(rows || []).map(([l, v]) => <div key={l}><dt>{l}</dt>
    <dd className={v ? "" : "is-none"}>{v || empty || "Not on record"}</dd></div>)}</dl>;
}
/* cols: [{ key, label, num }]; rows: [{ id, ...cells }]. */
function UiTable({ cols, rows, caption }) {
  return <div className="ui-table-wrap"><table className="ui-table">{caption ? <caption className="ui-sr">{caption}</caption> : null}
    <thead><tr>{cols.map(c => <th key={c.key} scope="col" className={c.num ? "is-num" : ""}>{c.label}</th>)}</tr></thead>
    <tbody>{(rows || []).map((r, i) => <tr key={r.id || i}>{cols.map(c => <td key={c.key} className={c.num ? "is-num" : ""}>{r[c.key]}</td>)}</tr>)}</tbody>
  </table></div>;
}

/* ── A sheet: a dialog. Escape and the close button close it, focus goes in and comes back to what opened it. ── */
function UiSheet({ title, onClose, children, actions }) {
  const ref = React.useRef(null);
  React.useEffect(() => {
    const back = document.activeElement;
    const el = ref.current; /* A field first, then the first control in the body; the close button only when there is nothing else. */
    const first = el && (el.querySelector(".ui-stack input:not([type=file]), .ui-stack select, .ui-stack textarea") || el.querySelector(".ui-stack button, .ui-stack a[href]"));
    (first || el) && (first || el).focus();
    const key = e => {
      if (e.key === "Escape") { e.stopPropagation(); onClose && onClose(); return; }
      if (e.key !== "Tab" || !el) return;
      const f = Array.from(el.querySelectorAll("a[href], button:not([disabled]), input, select, textarea, [tabindex='0']"));
      if (!f.length) return; const a = f[0], z = f[f.length - 1];
      if (e.shiftKey && document.activeElement === a) { e.preventDefault(); z.focus(); } else if (!e.shiftKey && document.activeElement === z) { e.preventDefault(); a.focus(); }
    };
    document.addEventListener("keydown", key, true);
    return () => { document.removeEventListener("keydown", key, true); try { back && back.focus && back.focus(); } catch (_) {} };
  }, []);
  return <div className="ui-sheet-back" onClick={e => { if (e.target === e.currentTarget && onClose) onClose(); }}>
    <div className="ui-sheet" role="dialog" aria-modal="true" aria-label={title} ref={ref} tabIndex={-1}>
      <div className="ui-sheet-h"><h2 className="ui-h2">{title}</h2>{onClose ? <UiButton kind="ghost" icon="ph ph-x" label="Close" onClick={onClose}/> : null}</div>
      <div className="ui-stack">{children}{actions ? <div className="ui-head-act">{actions}</div> : null}</div>
    </div>
  </div>;
}

/* ── A conversation ──────────────────────────────────────────────────────────────────────────────────────── */
/* items: [{ id, day } | { id, mine, text, meta, audio }]. The log is a live region, so a reply is read out. */
/* A message may carry one small action (m.act: { icon, label, onClick }), e.g. "Read aloud". */
function UiChat({ items, label, logRef, empty }) {
  return <div className="ui-chat" role="log" aria-live="polite" aria-label={label || "Messages"} ref={logRef}>
    {(items || []).length ? items.map(m => m.day ? <div className="ui-chat-day" key={m.id}>{m.day}</div>
      : <div className={"ui-msg" + (m.mine ? " is-mine" : "")} key={m.id}>
          {m.text ? <div className="ui-msg-b">{m.text}</div> : null}
          {m.audio ? <audio controls src={m.audio} preload="none" aria-label={m.audioLabel || "Voice note"}/> : null}
          {m.meta || m.act ? <div className="ui-msg-meta">{m.meta ? <small>{m.meta}</small> : null}
            {m.act ? <UiButton kind="ghost" icon={m.act.icon} label={m.act.label} onClick={m.act.onClick}/> : null}</div> : null}
        </div>) : <UiState kind="empty" title={empty || "No messages yet."}/>}
  </div>;
}
