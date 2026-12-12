/* ============================================================================
   WORKSHOPS — /learn/workshops and /learn/workshop/<slug>/<step>
   ===========================================================================

   Step-by-step builds: a café menu, a role-playing game, a spreadsheet. 23 of
   them, adapted from freeCodeCamp.org's
   open curriculum as it stood on 12 June 2023 (CC BY-SA 4.0 — the last revision
   under that licence; docs/curriculum/STRENGTH-PLAN.md has the reasoning).
   tools/fcc-workshops.js turns that snapshot into assets/workshops/<slug>.json;
   tools/fcc-workshops-fixes.js holds NGG's repairs, each with its reason.

   A step is the smallest thing worth checking: read one short instruction,
   change a few lines, press Check. The checks run in the learner's own
   sandbox (assets/sandbox/code-sandbox.html, message 'ngg-page', with the kit
   assets/sandbox/workshop-kit.js), never on the server and never on this page.
   tests/workshops.test.js proves every step's checks pass on a right answer
   and do not all pass on the starting code.

   One hint at a time: the first check that fails says what to do next, in
   words. The rest wait. That is how the original works, and why it works:
   a learner fixes one thing, presses Check again, and is never shown a wall
   of red.

   Progress is a bookmark (domain/learn.php → member.learn.workshop.save):
   which steps their page passed and where they were. Edits in progress are
   kept on this device, per step, so a closed tab loses nothing.

   Every workshop page carries its credit line, the licence, and what NGG
   changed — the licence requires it and the learner deserves to know whose
   lesson it is.

   The Cat Photo App is left out (owner, 12 Dec 2026: "I do not want the cat photo
   app"; tools/fcc-workshops.js LEFT_OUT). Its place at the start is taken by NGG's
   own open-ended projects (src/modules/learn/lrn-project.jsx), listed first on
   this page.
   ========================================================================== */

const WS_KIT_URL = "/assets/sandbox/workshop-kit.js";
const WS_CACHE = {};
let wsKitText = null;

function wsFetchJson(url) {
  if (!WS_CACHE[url]) WS_CACHE[url] = fetch(url, { credentials: "same-origin" }).then(r => { if (!r.ok) throw new Error("http_" + r.status); return r.json(); })
    .catch(e => { delete WS_CACHE[url]; throw e; });
  return WS_CACHE[url];
}
function wsKit() {
  if (wsKitText) return Promise.resolve(wsKitText);
  return fetch(WS_KIT_URL, { credentials: "same-origin" }).then(r => { if (!r.ok) throw new Error("kit"); return r.text(); }).then(t => (wsKitText = t));
}
function wsHref(slug, n) { return "/learn/workshop/" + encodeURIComponent(slug) + (n ? "/" + n : ""); }
function wsLink(path) {
  return { href: path, onClick: e => { if (e.metaKey || e.ctrlKey || e.shiftKey) return; e.preventDefault(); lrnGo(path); } };
}

/* freeCodeCamp's step text is Markdown with a little inline HTML (<dfn>, <strong>, <code>). CurriculumText renders
   Markdown as React text — it never injects HTML — so the few tags it knows become their Markdown, and any other
   tag outside a code span is dropped rather than shown as angle brackets. */
function wsMd(md) {
  return wsBoldCode(String(md || "").split(/(```[\s\S]*?```|`[^`\n]*`)/g).map((part, i) => {
    if (i % 2) return part;
    return part.replace(/<(dfn|em|i)>([\s\S]*?)<\/\1>/gi, "*$2*").replace(/<(strong|b)>([\s\S]*?)<\/\1>/gi, "**$2**")
      .replace(/<code>([\s\S]*?)<\/code>/gi, "`$1`").replace(/<br\s*\/?>/gi, "\n").replace(/<\/?[a-z][^>]*>/gi, "");
  }).join(""));
}

/* The catalogue: what a learner sees on a card. freeCodeCamp's titles ("Learn CSS Grid by Building a Magazine") name the
   skill first; a child picks a project by WHAT they make, so the card leads with the thing (Magazine) and names the
   skill under it. The order is the learning order — freeCodeCamp's own sequence for the 2023 course (easiest first),
   and for JavaScript, games and forms before data structures, fetch and functional programming — never A to Z. */
const WS_INFO = {
  "learn-basic-css-by-building-a-cafe-menu": ["Café Menu", "CSS: colours, fonts and spacing", "ph-coffee"],
  "learn-css-colors-by-building-a-set-of-colored-markers": ["Coloured Markers", "CSS colours and gradients", "ph-palette"],
  "learn-html-forms-by-building-a-registration-form": ["Sign-up Form", "HTML forms", "ph-clipboard-text"],
  "learn-the-css-box-model-by-building-a-rothko-painting": ["Rothko Painting", "The CSS box model", "ph-frame-corners"],
  "learn-css-flexbox-by-building-a-photo-gallery": ["Photo Gallery", "Flexbox layout", "ph-images"],
  "learn-typography-by-building-a-nutrition-label": ["Nutrition Label", "Typography", "ph-text-aa"],
  "learn-accessibility-by-building-a-quiz": ["Quiz Page", "Pages everyone can use", "ph-question"],
  "learn-more-about-css-pseudo-selectors-by-building-a-balance-sheet": ["Balance Sheet", "CSS pseudo-selectors", "ph-table"],
  "learn-intermediate-css-by-building-a-picasso-painting": ["Picasso Painting", "More CSS: position and shapes", "ph-paint-brush"],
  "learn-responsive-web-design-by-building-a-piano": ["Piano", "Pages that fit any screen", "ph-piano-keys"],
  "learn-css-variables-by-building-a-city-skyline": ["City Skyline", "CSS variables", "ph-buildings"],
  "learn-css-grid-by-building-a-magazine": ["Magazine", "CSS Grid layout", "ph-newspaper"],
  "learn-css-animation-by-building-a-ferris-wheel": ["Ferris Wheel", "CSS animation", "ph-circle-notch"],
  "learn-css-transforms-by-building-a-penguin": ["Penguin", "CSS transforms", "ph-bird"],
  "learn-basic-javascript-by-building-a-role-playing-game": ["Role-Playing Game", "JavaScript: variables, functions, events", "ph-sword"],
  "learn-form-validation-by-building-a-calorie-counter": ["Calorie Counter", "Checking what people type", "ph-fork-knife"],
  "learn-modern-javascript-methods-by-building-football-team-cards": ["Football Team Cards", "Modern JavaScript methods", "ph-soccer-ball"],
  "learn-regular-expressions-by-building-a-spam-filter": ["Spam Filter", "Patterns in text (regular expressions)", "ph-funnel"],
  "learn-data-structures-by-building-a-shopping-cart": ["Shopping Cart", "Classes and objects", "ph-shopping-cart"],
  "learn-advanced-array-methods-by-building-a-statistics-calculator": ["Statistics Calculator", "Array methods", "ph-calculator"],
  "learn-basic-algorithmic-thinking-by-building-a-number-sorter": ["Number Sorter", "Sorting step by step", "ph-sort-ascending"],
  "learn-fetch-and-promises-by-building-an-fcc-authors-page": ["Authors Page", "Fetching data from the web", "ph-books"],
  "learn-functional-programming-by-building-a-spreadsheet": ["Spreadsheet", "Functional programming", "ph-grid-four"],
};
const WS_SEQ = Object.keys(WS_INFO);
function wsInfo(slug, title) {
  const i = WS_INFO[slug];
  if (i) return { name: i[0], skill: i[1], icon: i[2], order: WS_SEQ.indexOf(slug) };
  return { name: String(title || slug).replace(/^Learn .*? by Building (an? )?/i, "") || String(title || slug), skill: "", icon: "ph-code", order: 999 };
}

/* Bold text that holds code ("**Change `a` to `b`.**") — the renderer does not nest code in bold and would show the
   backticks. Split it: the words stay bold, each code span stands on its own. */
function wsBoldCode(md) {
  let fence = false;
  return md.split("\n").map(line => {
    if (/^\s*```/.test(line)) { fence = !fence; return line; }
    if (fence || line.indexOf("**") < 0 || line.indexOf("`") < 0) return line;
    return line.replace(/\*\*([^*\n]*`[^*\n]*)\*\*/g, (m, inner, at, all) => {
      // Only real bold: not inside a code span (an even number of backticks before it), and its own code spans closed.
      if ((all.slice(0, at).match(/`/g) || []).length % 2 || (inner.match(/`/g) || []).length % 2) return m;
      return inner.split(/(`[^`\n]*`)/g).map((t, k) => (k % 2 ? t
        : t.replace(/^(\s*)(\S[\s\S]*?\S|\S)?(\s*)$/, (x, a, b, c) => (b && !/^[.,;:!?)]+$/.test(b) ? a + "**" + b + "**" + c : x)))).join("");
    });
  }).join("\n");
}

/* The step's files, by name, from the workshop's deduplicated text store. */
function wsFiles(ws, refs) {
  const out = {};
  Object.keys(refs || {}).forEach(k => { out[k] = ws.blobs[refs[k]]; });
  return out;
}
const WS_ORDER = ["index.html", "styles.css", "script.js"];
const WS_LANG = { "index.html": "HTML", "styles.css": "CSS", "script.js": "JavaScript" };

/* The editable region in the learner's CURRENT text: it starts where the step's starting code said, and ends as
   many lines further on as the file has grown (the lines after it are untouched by the step). */
function wsRegion(step, seed, files) {
  if (!step.edit || typeof files[step.edit.file] !== "string") return null;
  const grew = files[step.edit.file].split("\n").length - String(seed[step.edit.file] || "").split("\n").length;
  return { file: step.edit.file, from: step.edit.from, to: Math.max(step.edit.from - 1, step.edit.to + grew) };
}

/** One sandbox frame that speaks 'ngg-page'. send(msg) → the check results (or [] for a preview). The preview frame
    also brings back what the page printed (console.log) and any error, for the Console panel. */
function useWsFrame(title, hidden) {
  const frame = React.useRef(null), pending = React.useRef(null), resolve = React.useRef(null);
  const [logs, setLogs] = React.useState([]);
  React.useEffect(() => {
    const on = ev => {
      const w = frame.current && frame.current.contentWindow;
      if (!w || ev.source !== w) return;
      const d = ev.data || {};
      if (d.type === "ngg-ready" && pending.current) { w.postMessage(pending.current, "*"); pending.current = null; }
      if (d.type === "ngg-tests" && resolve.current) { const r = resolve.current; resolve.current = null; r(Array.isArray(d.results) ? d.results : []); }
      if (d.type === "ngg-console" && !hidden) setLogs(l => l.length >= 200 ? l : l.concat([{ level: String(d.level || "log"), text: String(d.text || "") }]));
    };
    window.addEventListener("message", on); return () => window.removeEventListener("message", on);
  }, [hidden]);
  const send = React.useCallback((msg, waitMs) => new Promise(res => {
    if (resolve.current) resolve.current(null);
    resolve.current = waitMs ? res : null;
    pending.current = msg;
    setLogs([]);
    if (frame.current) frame.current.src = "/assets/sandbox/code-sandbox.html?r=" + Date.now();
    if (!waitMs) { res([]); return; }
    setTimeout(() => { if (resolve.current === res) { resolve.current = null; res(null); } }, waitMs);
  }), []);
  const el = <iframe ref={frame} className={hidden ? "ws-checker" : "ws-preview"} title={title} aria-hidden={hidden ? "true" : undefined}
    tabIndex={hidden ? -1 : undefined} sandbox="allow-scripts allow-forms allow-modals" src="about:blank"/>;
  return { send, el, logs };
}

/* ── The editor ───────────────────────────────────────────────────────────────
   A real code editor (vendor/ngg-editor/ngg-editor.js — CodeMirror 6 with Emmet; tools/code-editor/), loaded the first
   time a workshop opens and cached after that. Until it arrives, or if it cannot load, the same text is in a plain
   text box, so nobody is ever without a way to work. */
const WS_EDITOR_URL = "/vendor/ngg-editor/ngg-editor.js";
let wsEdP = null;
function wsEditorLib() {
  if (window.NGGEditor) return Promise.resolve(window.NGGEditor);
  if (!wsEdP) wsEdP = new Promise((res, rej) => {
    const s = document.createElement("script");
    s.src = WS_EDITOR_URL; s.async = true;
    s.onload = () => (window.NGGEditor ? res(window.NGGEditor) : rej(new Error("editor")));
    s.onerror = () => { wsEdP = null; rej(new Error("editor")); };
    document.head.appendChild(s);
  });
  return wsEdP;
}
const WS_CM_LANG = { "index.html": "html", "styles.css": "css", "script.js": "js" };

function WsCode({ name, text, region, onChange, onRun }) {
  const host = React.useRef(null), ed = React.useRef(null), cb = React.useRef(null);
  cb.current = { onChange, onRun };
  const [lib, setLib] = React.useState(window.NGGEditor ? "ready" : "loading");
  React.useEffect(() => {
    if (lib !== "loading") return undefined;
    let off = false;
    wsEditorLib().then(() => { if (!off) setLib("ready"); }).catch(() => { if (!off) setLib("failed"); });
    return () => { off = true; };
  }, [lib]);
  React.useEffect(() => {
    if (lib !== "ready" || !host.current) return undefined;
    const h = window.NGGEditor.create(host.current, { doc: text, lang: WS_CM_LANG[name] || "html", label: (WS_LANG[name] || "Code") + " — " + name,
      region, onChange: v => cb.current.onChange(v), onRun: () => cb.current.onRun() });
    ed.current = h;
    if (region) h.goToLine(region.from, true);
    return () => { h.destroy(); ed.current = null; };
  }, [lib, name]); // eslint-disable-line react-hooks/exhaustive-deps
  React.useEffect(() => { if (ed.current) ed.current.setDoc(text); }, [text]);
  const rf = region ? region.from : 0, rt = region ? region.to : 0;
  React.useEffect(() => { if (ed.current) ed.current.setRegion(rf ? { from: rf, to: rt } : null); }, [rf, rt]);
  if (lib !== "ready") return (
    <textarea className="lp-editor ws-editor" spellCheck="false" autoCapitalize="off" autoCorrect="off" aria-label={(WS_LANG[name] || "Code") + " — " + name}
      rows={18} value={text} onChange={e => onChange(e.target.value)}
      onKeyDown={e => { if ((e.ctrlKey || e.metaKey) && e.key === "Enter") { e.preventDefault(); onRun(); } }}/>);
  return <div className="ws-cm" ref={host}/>;
}

/* What this step's change looks like when it is done: the step's lines in the code the NEXT step starts from (the
   last step: its solution), with NGG's repairs applied — the same "right answer" tests/workshops.test.js checks. */
function wsAnswer(ws, n, step, seed) {
  if (!step.edit) return "";
  const refs = n < ws.steps.length ? ws.steps[n].files : step.solution;
  if (!refs) return "";
  let next = wsFiles(ws, refs)[step.edit.file];
  if (typeof next !== "string") return "";
  (step.verify || []).forEach(v => { if (v.file === step.edit.file && next.includes(v.find)) next = next.replace(v.find, v.replace); });
  const grew = next.split("\n").length - String(seed[step.edit.file] || "").split("\n").length;
  return next.split("\n").slice(step.edit.from - 1, Math.max(step.edit.from - 1, step.edit.to + grew)).join("\n").replace(/^\n+|\s+$/g, "");
}

function WsCredit({ ws }) {
  const c = ws.credit || {};
  return (
    <footer className="ws-credit">
      <p>{c.line} <a href={c.url} target="_blank" rel="noopener noreferrer">The original</a> · <a href={c.licenceUrl} target="_blank" rel="noopener noreferrer">{c.licence}</a> · <a href="/assets/workshops/LICENSE.md" target="_blank" rel="noopener noreferrer">Licence and changes</a></p>
      <p className="ws-credit-sub">{c.changes} {c.shareAlike}</p>
    </footer>
  );
}

/* ── The list ─────────────────────────────────────────────────────────────── */
function LearnWorkshops() {
  const [ix, setIx] = React.useState(null);
  const [pix, setPix] = React.useState(null);
  const [mine, setMine] = React.useState({});
  const [pmine, setPmine] = React.useState({});
  const [err, setErr] = React.useState("");
  const load = () => {
    setErr("");
    Promise.all([wsFetchJson("/assets/workshops/index.json"), wsFetchJson("/assets/projects/index.json")])
      .then(([w, p]) => { setIx(w); setPix(p.projects || []); }).catch(() => setErr("failed"));
  };
  React.useEffect(() => {
    load();
    NGGApi.member.workshops().then(r => { const m = {}; (r.workshops || []).forEach(w => { m[w.slug] = w; }); setMine(m); }).catch(() => {});
    NGGApi.member.projects().then(r => { const m = {}; (r.projects || []).forEach(w => { m[w.slug] = w; }); setPmine(m); }).catch(() => {});
  }, []);
  React.useEffect(() => { document.title = "Projects and workshops · Learn · NGG"; }, []);
  if (err) return <ErrorState title="Couldn't load the builds" code={err} onRetry={load}/>;
  if (!ix || !pix) return <div className="lrn-wait" role="status" aria-label="Loading the builds"/>;
  const groups = [
    { key: "Responsive Web Design", h: "Build web pages, step by step", sub: "HTML for what is on the page, CSS for how it looks. Each step asks for one small change." },
    { key: "JavaScript", h: "Make pages do things, step by step", sub: "JavaScript: a game, a calorie counter, a shopping cart, a spreadsheet." },
  ];
  const all = (ix.workshops || []).map(w => Object.assign({}, w, wsInfo(w.slug, w.title), { mine: mine[w.slug] || {} }))
    .sort((a, b) => a.order - b.order || a.title.localeCompare(b.title));
  /* The build they were last in — a project or a workshop — if they have not finished it, gets its own card at the
     top: one tap back in. */
  const unfinished = all.filter(w => w.mine.at && (w.mine.passed || 0) < w.steps)
    .map(w => ({ at: w.mine.updatedAt, icon: w.icon, name: w.name, done: w.mine.passed || 0, of: w.steps, unit: "steps",
      href: wsHref(w.slug, Math.min(w.steps, w.mine.at)), go: "Carry on at step " + Math.min(w.steps, w.mine.at) }))
    .concat(pix.filter(p => (pmine[p.slug] || {}).at && (pmine[p.slug].passed || 0) < p.missions).map(p => {
      const s = pmine[p.slug];
      return { at: s.updatedAt, icon: p.icon, name: p.title, done: s.passed || 0, of: p.missions, unit: "missions",
        href: npjHref(p.slug, Math.min(p.missions, (s.passed || 0) + 1)), go: "Carry on with mission " + Math.min(p.missions, (s.passed || 0) + 1) };
    }));
  const open = unfinished.sort((a, b) => String(b.at || "").localeCompare(String(a.at || "")))[0] || null;
  const started = all.some(w => w.mine.at) || pix.some(p => (pmine[p.slug] || {}).at);
  return (
    <div className="ws-list">
      <p className="ws-lede"><b>Projects</b> are real problems you solve your own way: many answers are right, and a check only stops you when your work breaks a principle — it tells you which, and why. <b>Workshops</b> walk you through a build one small step at a time. Your place is saved in both.</p>
      {open && <a className="ws-resume" {...wsLink(open.href)}>
        <span className="ws-ico is-big" aria-hidden="true"><i className={"ph " + open.icon}/></span>
        <span className="ws-resume-t"><small>Pick up where you left off</small><b>{open.name}</b>
          <span className="ws-bar" aria-hidden="true"><span style={{ width: Math.round(open.done * 100 / Math.max(1, open.of)) + "%" }}/></span>
          <small>{open.done} of {open.of} {open.unit} done</small></span>
        <span className="ws-resume-go">{open.go} <i className="ph ph-arrow-right" aria-hidden="true"/></span>
      </a>}
      <NpjCards ix={pix} mine={pmine} first={!started}/>
      {groups.map((g, gi) => {
        const list = all.filter(w => w.course === g.key);
        return (
          <section key={g.key} className={"ws-group is-" + (gi ? "js" : "web")} aria-labelledby={"ws-g-" + g.key.replace(/\W+/g, "")}>
            <h2 id={"ws-g-" + g.key.replace(/\W+/g, "")} className="ws-group-h">{g.h}</h2>
            <p className="ws-group-sub">{g.sub}</p>
            <ol className="ws-cards">
              {list.map(w => {
                const p = w.mine, done = p.passed || 0, pct = Math.round(done * 100 / Math.max(1, w.steps));
                const resume = p.at ? Math.min(w.steps, p.at) : 1, built = done >= w.steps;
                return (
                  <li key={w.slug}>
                    <a className={"ws-card" + (built ? " is-built" : "")} {...wsLink(wsHref(w.slug, resume))}>
                      <span className="ws-card-top">
                        <span className="ws-ico" aria-hidden="true"><i className={"ph " + (built ? "ph-check-fat" : w.icon)}/></span>
                        {built ? <span className="ws-chip is-ok">Built</span> : null}
                      </span>
                      <span className="ws-card-t">{w.name}</span>
                      {w.skill && <span className="ws-card-s">{w.skill}</span>}
                      <span className="ws-card-m">{w.steps} steps{done && !built ? " · " + done + " done" : ""}</span>
                      {done > 0 && !built && <span className="ws-bar" aria-hidden="true"><span style={{ width: pct + "%" }}/></span>}
                      <span className="ws-card-go">{built ? "Open it again" : done || p.at ? "Carry on" : "Start"} <i className="ph ph-arrow-right" aria-hidden="true"/></span>
                    </a>
                  </li>);
              })}
            </ol>
          </section>);
      })}
      <footer className="ws-credit">
        <p>The projects are NGG’s own. The workshops are adapted from <a href="https://www.freecodecamp.org" target="_blank" rel="noopener noreferrer">freeCodeCamp.org</a>’s open curriculum (June 2023), shared under <a href="https://creativecommons.org/licenses/by-sa/4.0/" target="_blank" rel="noopener noreferrer">CC BY-SA 4.0</a>. <a href="/assets/workshops/LICENSE.md" target="_blank" rel="noopener noreferrer">Licence and changes</a>.</p>
      </footer>
    </div>
  );
}

/* ── One step ─────────────────────────────────────────────────────────────── */
function LearnWorkshop({ slug, n }) {
  const [ws, setWs] = React.useState(null);
  const [err, setErr] = React.useState("");
  React.useEffect(() => {
    setWs(null); setErr("");
    wsFetchJson("/assets/workshops/" + encodeURIComponent(slug) + ".json").then(setWs).catch(() => setErr("not_found"));
  }, [slug]);
  React.useEffect(() => { if (ws) document.title = (ws.title !== ws.original ? ws.title : wsInfo(ws.slug, ws.title).name) + " · Workshops · NGG"; }, [ws]);
  /* No step in the address (a Coding lesson's "Build it here"): carry on at their bookmark — the step they last
     opened — or start at step 1. The address is replaced, so Back returns to the lesson, not to this hop. */
  React.useEffect(() => {
    if (n) return undefined;
    let off = false;
    const to = at => { if (!off) lrnGo(wsHref(slug, Math.max(1, at || 1)), true); };
    NGGApi.member.workshops().then(r => to(((r.workshops || []).find(w => w.slug === slug) || {}).at)).catch(() => to(1));
    return () => { off = true; };
  }, [slug, n]);
  if (err) return (
    <div className="lrn-empty"><i className="ph ph-question" aria-hidden="true"/><h2>That workshop isn’t here.</h2>
      <a className="lrn-btn" {...wsLink("/learn/workshops")}>All workshops</a></div>);
  if (!ws || !n) return <div className="lrn-wait" role="status" aria-label="Loading the workshop"/>;
  const total = ws.steps.length, at = Math.min(total, Math.max(1, n || 1));
  return <WsStep key={slug + "/" + at} ws={ws} n={at}/>;
}

function WsStep({ ws, n }) {
  const step = ws.steps[n - 1], total = ws.steps.length;
  const seed = React.useMemo(() => wsFiles(ws, step.files), [ws, step]);
  const names = WS_ORDER.filter(f => typeof seed[f] === "string");
  const keep = "ngg.ws." + ws.slug + "." + n;
  const [files, setFiles] = React.useState(() => {
    try { const v = JSON.parse(localStorage.getItem(keep) || "null"); if (v && names.every(f => typeof v[f] === "string")) return v; } catch (_) {}
    return seed;
  });
  const [tab, setTab] = React.useState((step.edit && step.edit.file) || names[0]);
  const [res, setRes] = React.useState(null);
  const [busy, setBusy] = React.useState(false);
  const [showAll, setShowAll] = React.useState(false);
  const [tries, setTries] = React.useState(0);
  const [peek, setPeek] = React.useState(false);
  const [pane, setPane] = React.useState("page");
  // On a phone the code and the page cannot sit side by side: one switch flips between them (CSS ignores it on wide screens).
  const [side, setSide] = React.useState("code");
  const preview = useWsFrame("Your page, as it looks now", false);
  const checker = useWsFrame("Checker", true);
  const nextBtn = React.useRef(null);
  const region = wsRegion(step, seed, files);
  const answer = React.useMemo(() => wsAnswer(ws, n, step, seed), [ws, n, step, seed]);
  const hasJs = names.includes("script.js");

  // Opening a step moves the bookmark (not a pass).
  React.useEffect(() => { NGGApi.member.workshopStep(ws.slug, n, false).catch(() => {}); }, [ws.slug, n]);
  React.useEffect(() => { try { localStorage.setItem(keep, JSON.stringify(files)); } catch (_) {} }, [keep, files]);
  // The preview follows the code, a moment after typing stops.
  React.useEffect(() => {
    const t = setTimeout(() => preview.send({ type: "ngg-page", files, mocks: ws.mocks }), 450);
    return () => clearTimeout(t);
  }, [files]); // eslint-disable-line react-hooks/exhaustive-deps
  // An error in their script is worth seeing at once: the console opens itself.
  const errs = preview.logs.filter(l => l.level === "error").length;
  React.useEffect(() => { if (errs && hasJs) setPane("console"); }, [errs, hasJs]);

  const check = () => {
    if (busy) return;
    setBusy(true); setRes(null); setShowAll(false);
    const r = wsRegion(step, seed, files);
    const editable = r ? files[r.file].split("\n").slice(r.from - 1, r.to).join("\n") : "";
    wsKit().then(kit => checker.send({ type: "ngg-page", files, editable, kit, mocks: ws.mocks,
      tests: step.hints.map((h, i) => ({ name: String(i), js: h.js })) }, 6000 + 1500 * step.hints.length))
      .then(out => {
        if (!out) { setRes({ error: "The checker took too long. If your page has a loop that never ends, fix it and check again." }); return; }
        const pass = out.length === step.hints.length && out.every(x => x.pass);
        setRes({ out, pass });
        if (pass) {
          NGGApi.member.workshopStep(ws.slug, n, true).catch(() => {});
          try { localStorage.removeItem(keep); } catch (_) {}
          if (window.NGGEditor) window.NGGEditor.confetti(n === total ? { particleCount: 220, spread: 120, startVelocity: 45 } : { particleCount: 60, spread: 55 });
          setTimeout(() => { if (nextBtn.current) nextBtn.current.focus(); }, 60);
        } else setTries(t => t + 1);
      })
      .catch(() => setRes({ error: "The checker could not load. Check your connection and try again." }))
      .then(() => setBusy(false));
  };
  const setFile = (name, v) => setFiles(f => (f[name] === v ? f : Object.assign({}, f, { [name]: v })));
  const reset = () => { setFiles(seed); setRes(null); setPeek(false); try { localStorage.removeItem(keep); } catch (_) {} };
  const failed = res && res.out ? res.out.map((x, i) => ({ x, i })).filter(o => !o.x.pass) : [];
  const first = failed[0] ? step.hints[failed[0].i] : null;
  const passing = res && res.out ? res.out.filter(x => x.pass).length : 0;
  const pct = Math.round((n - 1) * 100 / total);

  return (
    <div className="ws-step">
      {/* The page's own heading (the frame) names the build; this row says where they are in it. */}
      <nav className="ws-top" aria-label="Workshop">
        <a className="ws-back" {...wsLink("/learn/workshops")}><i className="ph ph-caret-left" aria-hidden="true"/> All workshops</a>
        <span className="ws-top-n">Step <b>{n}</b> of {total}</span>
        <span className="ws-bar" role="progressbar" aria-label="How far through this build" aria-valuemin={0} aria-valuemax={total} aria-valuenow={n - 1}><span style={{ width: pct + "%" }}/></span>
      </nav>

      <section className="ws-brief" aria-labelledby="ws-step-h">
        <h2 id="ws-step-h" className="ws-step-h"><span className="ws-step-n" aria-hidden="true">{n}</span>Step {n}</h2>
        {step.kid ? <>
          <CurriculumText text={wsMd(step.kid)}/>
          <details className="ws-orig"><summary>The original words</summary><CurriculumText text={wsMd(step.md)}/></details>
        </> : <CurriculumText text={wsMd(step.md)}/>}
        {region && <p className="ws-where"><i className="ph ph-cursor-text" aria-hidden="true"/><span>Your change goes in <code>{region.file}</code>, in the <mark className="ws-where-mark">highlighted lines</mark> (from line {region.from}).</span></p>}
      </section>

      <div className="ws-switch" role="tablist" aria-label="Show">
        <button type="button" role="tab" aria-selected={side === "code"} className={"ws-sw" + (side === "code" ? " is-on" : "")} onClick={() => setSide("code")}><i className="ph ph-code" aria-hidden="true"/> Code</button>
        <button type="button" role="tab" aria-selected={side === "out" && pane === "page"} className={"ws-sw" + (side === "out" && pane === "page" ? " is-on" : "")} onClick={() => { setSide("out"); setPane("page"); }}><i className="ph ph-browser" aria-hidden="true"/> Your page</button>
        {hasJs && <button type="button" role="tab" aria-selected={side === "out" && pane === "console"} className={"ws-sw" + (side === "out" && pane === "console" ? " is-on" : "")} onClick={() => { setSide("out"); setPane("console"); }}><i className="ph ph-terminal-window" aria-hidden="true"/> Console{errs ? <span className="ws-pane-n is-err">{errs}</span> : null}</button>}
      </div>
      <div className={"ws-work is-" + side}>
        <div className="ws-code">
          {names.length > 1 && <div className="ws-tabs" role="tablist" aria-label="Files">
            {names.map(f => <button key={f} type="button" role="tab" aria-selected={tab === f} className={"ws-tab" + (tab === f ? " is-on" : "")} onClick={() => setTab(f)}>
              {f}{step.edit && step.edit.file === f ? <span className="ws-tab-dot" aria-label="(this step’s file)"/> : null}</button>)}
          </div>}
          <WsCode key={tab} name={tab} text={files[tab]} region={region && region.file === tab ? region : null} onChange={v => setFile(tab, v)} onRun={check}/>
        </div>
        <div className="ws-view">
          <div className="ws-panes" role="tablist" aria-label="Output">
            {/* On a phone the switch above does this job. */}
            <button type="button" role="tab" aria-selected={pane === "page"} className={"ws-pane" + (pane === "page" ? " is-on" : "")} onClick={() => setPane("page")}>Your page</button>
            <button type="button" role="tab" aria-selected={pane === "console"} className={"ws-pane" + (pane === "console" ? " is-on" : "")} onClick={() => setPane("console")}>
              Console{preview.logs.length ? <span className={"ws-pane-n" + (errs ? " is-err" : "")}>{preview.logs.length}</span> : null}</button>
          </div>
          <div className={"ws-pagebox" + (pane === "page" ? "" : " is-hidden")}>{preview.el}</div>
          {pane === "console" && <div className="ws-console" role="log" aria-label="Console">
            {preview.logs.length ? preview.logs.map((l, i) => <p key={i} className={"ws-log is-" + l.level}><i className={"ph " + (l.level === "error" ? "ph-x-circle" : l.level === "warn" ? "ph-warning" : "ph-caret-right")} aria-hidden="true"/>{l.text}</p>)
              : <p className="ws-log is-empty">Nothing printed yet. Put <code>console.log("hello")</code> in your script and the words show here.</p>}
          </div>}
          {checker.el}
        </div>
      </div>

      <div className="lp-row ws-acts">
        <button type="button" className="lp-btn ws-check" onClick={check} disabled={busy} aria-keyshortcuts="Control+Enter"><i className={"ph " + (busy ? "ph-circle-notch ws-spin" : "ph-check")} aria-hidden="true"/> {busy ? "Checking…" : "Check"}</button>
        <button type="button" className="lp-btn is-ghost" onClick={reset} title="Start this step again"><i className="ph ph-arrow-counter-clockwise" aria-hidden="true"/> Start again</button>
        <span className="ws-keys"><kbd>Ctrl</kbd> + <kbd>Enter</kbd> checks · <kbd>Tab</kbd> grows Emmet like <code>ul&gt;li*3</code></span>
      </div>

      <div role="status" aria-live="polite">
        {res && res.error && <div className="lp-fb is-no"><p className="lp-fb-h"><i className="ph ph-warning" aria-hidden="true"/> Not checked</p><p>{res.error}</p></div>}
        {res && res.pass && (
          <div className="lp-fb is-ok ws-done">
            <p className="lp-fb-h"><i className="ph-fill ph-check-circle" aria-hidden="true"/> {n === total ? "You built it!" : "Step " + n + " done."}</p>
            {n < total
              ? <a ref={nextBtn} className="lp-btn" {...wsLink(wsHref(ws.slug, n + 1))}>Next step <i className="ph ph-arrow-right" aria-hidden="true"/></a>
              : <a ref={nextBtn} className="lp-btn" {...wsLink("/learn/workshops")}>Choose your next build</a>}
          </div>)}
        {res && res.out && !res.pass && first && (
          <div className="lp-fb is-no">
            <p className="lp-fb-h"><i className="ph ph-lightbulb" aria-hidden="true"/> Not yet — {passing} of {step.hints.length} checks pass</p>
            <CurriculumText text={wsMd(first.text)}/>
            {failed.length > 1 && <button type="button" className="lp-link" onClick={() => setShowAll(v => !v)} aria-expanded={showAll}>{showAll ? "Hide the other hints" : "Show all " + failed.length + " hints"}</button>}
            {showAll && <ul className="ws-hints">{failed.slice(1).map(o => <li key={o.i}><CurriculumText text={wsMd(step.hints[o.i].text)}/></li>)}</ul>}
          </div>)}
        {/* Stuck after two tries: see what the finished lines look like — and still type them yourself. Copying by hand
            is how the shape of the code goes in; a paste button would skip exactly that. */}
        {answer && tries >= 2 && !(res && res.pass) && <div className="ws-peek">
          {!peek ? <button type="button" className="lp-btn is-ghost" onClick={() => setPeek(true)}><i className="ph ph-eye" aria-hidden="true"/> Show me what it looks like</button>
            : <><p className="ws-peek-h">This is how those lines look when they are done. Type it into the highlighted lines yourself, then press Check.</p>
              <pre className="ws-peek-code" aria-label="The finished lines"><code>{answer}</code></pre></>}
        </div>}
      </div>

      {/* Moving between steps without checking is allowed (to look back, or skip ahead) but quiet: the real way on is
          the "Next step" button a passed check gives. */}
      <nav className="ws-pager" aria-label="Steps">
        {n > 1 ? <a className="ws-pg" {...wsLink(wsHref(ws.slug, n - 1))}><i className="ph ph-caret-left" aria-hidden="true"/> Step {n - 1}</a> : <span/>}
        {n < total && !(res && res.pass) ? <a className="ws-pg" {...wsLink(wsHref(ws.slug, n + 1))}>Skip to step {n + 1} <i className="ph ph-caret-right" aria-hidden="true"/></a> : <span/>}
      </nav>
      <WsCredit ws={ws}/>
    </div>
  );
}
