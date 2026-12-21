/* ============================================================================
   THE LEARNER DESIGN STUDIO (/studio/design) — a poster, layer by layer.

   A document is {w, h, paper, layers[]}; a layer is a rectangle, ellipse, text box or photo with
   its position, size, colours and order. One renderer (artSync) draws it for the editor, the
   exports and the marking desk's read-only view, so what a learner sees is what they hand in.

   FAST: the canvas is updated, not rebuilt. artSync keeps one Fabric object per layer id and sets
   only what changed, decodes each photo once (artImages), and loads a poster's fonts before it
   draws text — a canvas does not wait for a web font, it draws the fallback and never redraws.
   ========================================================================== */

const artPresets = { "A4 portrait": [794, 1123], "Square post": [1080, 1080], "Story": [1080, 1920], "Poster": [1123, 1587], "Slide": [1280, 720] };
/** Faces a poster may use: the ones assets/fonts/fonts.css declares, so the canvas and the export draw the same. */
const ART_FONTS = ["Source Sans 3", "Epilogue", "Archivo Black", "Instrument Serif", "Caveat", "JetBrains Mono"];

function artLayer(type, extra = {}) {
  return { id: studioUuid(), type, name: type === "text" ? "Heading" : type === "image" ? "Photo" : type === "ellipse" ? "Ellipse" : "Rectangle",
    x: 48, y: 80, w: 260, h: 120, fill: "#243967", stroke: "#243967", outline: 0, radius: 0, opacity: 1, angle: 0, visible: true, locked: false,
    text: "Your headline", font: "Source Sans 3", size: 56, ...extra };
}
function artStarter() {
  return { w: 794, h: 1123, paper: "#f7ebce", layers: [
    artLayer("rect", { name: "Cobalt panel", x: 55, y: 58, w: 684, h: 540, fill: "#23449b", stroke: "#23449b" }),
    artLayer("ellipse", { name: "Sun", x: 261, y: 106, w: 310, h: 310, fill: "#ffc451", stroke: "#ffc451" }),
    artLayer("rect", { name: "Horizon", x: 55, y: 382, w: 684, h: 216, fill: "#df6246", stroke: "#df6246" }),
    artLayer("text", { name: "Event title", text: "OPEN STUDIO", x: 55, y: 663, w: 684, fill: "#192744", stroke: "#192744", font: "Archivo Black", size: 78 }),
    artLayer("text", { name: "Invitation", text: "Saturday · 10 am\nAba Arts Club", x: 55, y: 819, w: 650, fill: "#192744", stroke: "#192744", font: "Source Sans 3", size: 42 })] };
}
function artValid(data) {
  return data && [data.w, data.h].every(n => Number.isFinite(n) && n >= 80 && n <= 2400) && /^#[0-9a-f]{6}$/i.test(data.paper) &&
    Array.isArray(data.layers) && data.layers.length <= 100 && new Set(data.layers.map(l => l && l.id)).size === data.layers.length &&
    data.layers.every(l => l && typeof l.id === "string" && ["rect", "ellipse", "text", "image"].includes(l.type) &&
      [l.x, l.y, l.w, l.h, l.size, l.angle, l.opacity, l.radius, l.outline].every(Number.isFinite) && l.w > 0 && l.h > 0 &&
      typeof l.name === "string" && typeof l.text === "string" && typeof l.font === "string" &&
      /^#[0-9a-f]{6}$/i.test(l.fill) && /^#[0-9a-f]{6}$/i.test(l.stroke) &&
      (l.type !== "image" || /^data:image\/(?:png|jpeg|webp);base64,/.test(l.src)));
}

/* Each photo decoded once per page, however many times the poster is redrawn. */
const artImages = new Map();
function artImage(src) {
  if (!artImages.has(src)) artImages.set(src, new Promise((resolve, reject) => {
    const img = new Image(); img.onload = () => resolve(img); img.onerror = () => { artImages.delete(src); reject(new Error("A photo could not be read.")); }; img.src = src;
  }));
  return artImages.get(src);
}
const artFontsReady = new Set();
async function artFonts(layers) {
  const want = [...new Set(layers.filter(l => l.type === "text").map(l => l.font))].filter(f => !artFontsReady.has(f));
  if (!want.length || !document.fonts || !document.fonts.load) return false;
  await Promise.all(want.map(f => document.fonts.load('40px "' + f + '"').catch(() => null)));
  want.forEach(f => artFontsReady.add(f));
  return true;
}

/**
 * Bring a Fabric canvas in line with a document: one object per layer id, created once and then only `set`.
 * `objs` is the id → object map the canvas keeps between calls (a fresh Map draws from nothing, as exports do).
 */
async function artSync(canvas, f, data, objs, signal) {
  const fontsLoaded = await artFonts(data.layers);
  const photos = await Promise.all(data.layers.map(l => l.type === "image" ? artImage(l.src) : null));
  if (signal && signal.aborted) return;
  const seen = new Set();
  data.layers.forEach((l, i) => {
    seen.add(l.id);
    const base = { left: l.x, top: l.y, originX: "left", originY: "top", angle: l.angle, fill: l.fill, stroke: l.stroke, strokeWidth: l.outline, opacity: l.opacity,
      visible: l.visible, selectable: !l.locked, evented: !l.locked, lockMovementX: l.locked, lockMovementY: l.locked, objectCaching: true };
    let o = objs.get(l.id);
    const kind = l.type + (l.type === "image" ? ":" + l.src.length + l.src.slice(-24) : "");
    if (o && o.studioKind !== kind) { canvas.remove(o); o = null; }
    if (l.type === "text") {
      const props = { ...base, text: l.text, width: l.w, fontSize: l.size, fontFamily: l.font, splitByGrapheme: false, scaleX: 1, scaleY: 1 };
      if (!o) o = new f.Textbox(l.text, props); else o.set(props);
      if (fontsLoaded && o.initDimensions) o.initDimensions();
    } else if (l.type === "ellipse") {
      const props = { ...base, rx: l.w / 2, ry: l.h / 2, scaleX: 1, scaleY: 1 };
      if (!o) o = new f.Ellipse(props); else o.set(props);
    } else if (l.type === "image") {
      const img = photos[i], crop = Math.min(.45, Math.max(0, Number(l.crop) || 0)), iw = img.naturalWidth, ih = img.naturalHeight;
      const cw = iw * (1 - 2 * crop), ch = ih * (1 - 2 * crop);
      const props = { ...base, cropX: iw * crop, cropY: ih * crop, width: cw, height: ch, scaleX: l.w / cw, scaleY: l.h / ch };
      if (!o) o = new f.FabricImage(img, props); else o.set(props);
    } else {
      const props = { ...base, width: l.w, height: l.h, rx: l.radius, ry: l.radius, scaleX: 1, scaleY: 1 };
      if (!o) o = new f.Rect(props); else o.set(props);
    }
    o.studioId = l.id; o.studioKind = kind; o.setCoords();
    if (!objs.has(l.id) || !canvas.getObjects().includes(o)) { objs.set(l.id, o); canvas.add(o); }
    if (canvas.getObjects().indexOf(o) !== i && canvas.moveObjectTo) canvas.moveObjectTo(o, i);
  });
  for (const [id, o] of objs) if (!seen.has(id)) { canvas.remove(o); objs.delete(id); }
  canvas.backgroundColor = data.paper;
  canvas.requestRenderAll();
}

async function artExport(data, format) {
  const f = await loadVendor("fabric"), canvas = new f.StaticCanvas(document.createElement("canvas"), { width: data.w, height: data.h, enableRetinaScaling: false });
  try {
    await artSync(canvas, f, data, new Map()); canvas.renderAll();
    if (format === "SVG") return new Blob([canvas.toSVG()], { type: "image/svg+xml" });
    if (format === "PDF") {
      const lib = await loadVendor("jspdf");
      const pdf = new lib.jsPDF({ unit: "px", hotfixes: ["px_scaling"], orientation: data.w > data.h ? "landscape" : "portrait", format: [data.w, data.h] });
      pdf.addImage(canvas.toDataURL({ format: "png" }), "PNG", 0, 0, data.w, data.h);
      return pdf.output("blob");
    }
    return await canvas.toBlob({ format: "png" });
  } finally { await canvas.dispose(); }
}

/* ── Design check: what a poster can be measured on ─────────────────────────────────────────────
   One engine for the learner's "Check my poster" and the marker's view of a hand-in (and the facts
   the AI grader is given), so the three can never disagree. Each finding names its layer, says what
   is wrong in a learner's words, and where a fix is mechanical, offers it. */
function artLum(hex) {
  const c = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255).map(v => v <= .03928 ? v / 12.92 : Math.pow((v + .055) / 1.055, 2.4));
  return .2126 * c[0] + .7152 * c[1] + .0722 * c[2];
}
function artContrast(a, b) { const x = artLum(a), y = artLum(b); return (Math.max(x, y) + .05) / (Math.min(x, y) + .05); }
/** The colour behind a layer's centre: the topmost shape under it, else the paper. Null over a photo (it can't be read). */
function artBehind(data, l) {
  const cx = l.x + l.w / 2, cy = l.y + l.h / 2, i = data.layers.indexOf(l);
  for (let j = i - 1; j >= 0; j--) {
    const u = data.layers[j];
    if (!u.visible || u.type === "text" || u.opacity < .5) continue;
    const inside = u.type === "ellipse" ? Math.pow((cx - (u.x + u.w / 2)) / (u.w / 2), 2) + Math.pow((cy - (u.y + u.h / 2)) / (u.h / 2), 2) <= 1
      : cx >= u.x && cx <= u.x + u.w && cy >= u.y && cy <= u.y + u.h;
    if (inside) return u.type === "image" ? null : u.fill;
  }
  return data.paper;
}
function artCheck(data) {
  const out = [], texts = data.layers.filter(l => l.type === "text" && l.visible);
  const margin = Math.round(Math.min(data.w, data.h) * .04), small = Math.max(14, Math.round(data.w / 40));
  const add = (level, text, layer, fix) => out.push({ level, text, id: layer ? layer.id : "", fix: fix || null });
  if (!texts.length) add("bad", "There is no text. A poster needs words to say what it is for.");
  for (const l of texts) {
    if (!l.text.trim()) { add("bad", "“" + l.name + "” is an empty text box.", l, { label: "Remove it", del: true }); continue; }
    const bg = artBehind(data, l);
    if (bg) {
      const ratio = artContrast(l.fill, bg), need = l.size >= 32 ? 3 : 4.5;
      if (ratio < need) {
        const best = artContrast("#ffffff", bg) >= artContrast("#111111", bg) ? "#ffffff" : "#111111";
        add("bad", "“" + l.text.split("\n")[0].slice(0, 28) + "” is hard to read: contrast " + ratio.toFixed(1) + ":1, it needs " + need + ":1.", l, { label: "Use " + (best === "#ffffff" ? "white" : "near-black") + " text", set: { fill: best, stroke: best } });
      }
    }
    if (l.size < small) add("warn", "“" + l.text.split("\n")[0].slice(0, 28) + "” is " + Math.round(l.size) + " px. On this poster, text under " + small + " px is hard to read from across a room.", l, { label: "Make it " + small + " px", set: { size: small } });
    if (l.x < margin || l.y < margin || l.x + l.w > data.w - margin || l.y + l.h > data.h - margin)
      add("warn", "“" + l.name + "” touches the edge. Printers trim edges; keep text " + margin + " px inside.", l,
        { label: "Move inside", set: { x: Math.min(Math.max(l.x, margin), data.w - margin - Math.min(l.w, data.w - 2 * margin)), y: Math.min(Math.max(l.y, margin), data.h - margin - l.h), w: Math.min(l.w, data.w - 2 * margin) } });
  }
  for (const l of data.layers) {
    if (!l.visible) continue;
    if (l.x >= data.w || l.y >= data.h || l.x + l.w <= 0 || l.y + l.h <= 0) add("bad", "“" + l.name + "” is off the poster, so it won't print.", l, { label: "Bring it back", set: { x: margin, y: margin } });
  }
  if (texts.length >= 2) {
    const sizes = texts.map(l => l.size).sort((a, b) => a - b), mid = sizes[Math.floor(sizes.length / 2)];
    if (sizes[sizes.length - 1] < mid * 1.5) add("warn", "No headline stands out. Make the most important words clearly bigger than the rest.", texts.reduce((a, b) => a.size >= b.size ? a : b));
    const edges = [];
    for (const l of texts) if (!edges.some(x => Math.abs(x - l.x) <= 4)) edges.push(l.x);
    if (edges.length > 2) add("warn", "Your text starts at " + edges.length + " different left edges. Lining it up looks calmer.", null, { label: "Line up the text", align: Math.min(...texts.map(l => l.x)) });
    for (let i = 0; i < texts.length; i++) for (let j = i + 1; j < texts.length; j++) {
      const a = texts[i], b = texts[j];
      if (a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h) add("warn", "“" + a.name + "” and “" + b.name + "” overlap.", b);
    }
  }
  const fonts = new Set(texts.map(l => l.font));
  if (fonts.size > 3) add("warn", fonts.size + " fonts on one poster. Two or three look more deliberate.");
  const colours = new Set(data.layers.filter(l => l.visible && l.type !== "image").map(l => l.fill.toLowerCase()));
  if (colours.size > 6) add("warn", colours.size + " colours. A small palette (four or five) holds a poster together.");
  if (!out.some(f => f.level === "bad")) add("good", out.length ? "Nothing blocks printing. The notes above would make it stronger." : "Readable, inside the margins, one clear headline. Ready to print.");
  return out;
}
/** Five colours from a photo, for a palette that belongs to the poster (a coarse colour histogram, most common first). */
async function artPalette(src) {
  const img = await artImage(src), c = document.createElement("canvas"), s = 48;
  c.width = s; c.height = s; const g = c.getContext("2d"); g.drawImage(img, 0, 0, s, s);
  const px = g.getImageData(0, 0, s, s).data, bins = new Map();
  for (let i = 0; i < px.length; i += 4) {
    if (px[i + 3] < 128) continue;
    const k = (px[i] >> 5) + "," + (px[i + 1] >> 5) + "," + (px[i + 2] >> 5);
    const b = bins.get(k) || { n: 0, r: 0, g: 0, b: 0 }; b.n++; b.r += px[i]; b.g += px[i + 1]; b.b += px[i + 2]; bins.set(k, b);
  }
  const hex = b => "#" + [b.r / b.n, b.g / b.n, b.b / b.n].map(v => Math.round(v).toString(16).padStart(2, "0")).join("");
  const picked = [];
  for (const b of [...bins.values()].sort((a, b) => b.n - a.n)) {
    const h = hex(b);
    if (picked.every(p => artContrast(p, h) > 1.25)) picked.push(h);
    if (picked.length === 5) break;
  }
  return picked;
}

/** The check, listed: each finding selects its layer, and a mechanical fix is one press. */
function ArtCheckList({ data, onFix, onPick }) {
  const found = artCheck(data);
  return <ul className="std-checks">{found.map((f, i) => <li key={i} className={"is-" + f.level}>
    <i className={"ph " + (f.level === "bad" ? "ph-warning-octagon" : f.level === "warn" ? "ph-warning" : "ph-check-circle")} aria-hidden="true"/>
    <span className="std-check-t">{f.id && onPick ? <button type="button" className="std-linkbtn" onClick={() => onPick(f.id)}>{f.text}</button> : f.text}</span>
    {f.fix && onFix ? <button type="button" className="std-btn is-quiet is-sm" onClick={() => onFix(f)}>{f.fix.label}</button> : null}
  </li>)}</ul>;
}

/* A new layer is sized to THIS poster and centred on it, each later one stepped down and right so a second press
   never lands exactly on the first. It used to be a fixed 260 × 120 box at (48, 80): on a poster that wrapped a 56 px
   heading one word to a line, in the corner, on top of whatever artwork was there. It goes in the first empty band
   from the top; only on a full poster does it fall back to the centre, stepped so it never sits exactly on the last. */
function artPlaced(type, data) {
  const margin = Math.round(data.w * .06);
  const size = type === "text" ? Math.max(24, Math.round(data.w / 14)) : 0;
  const w = type === "text" ? data.w - 2 * margin : Math.round(Math.min(data.w, data.h) * .33);
  const h = type === "text" ? Math.round(size * 1.3) : w, x = Math.round((data.w - w) / 2);
  const boxes = data.layers.filter(l => l.visible !== false).map(l => [l.x, l.y, l.x + l.w, l.y + l.h]);
  const clear = y => boxes.every(([x1, y1, x2, y2]) => x + w <= x1 || x >= x2 || y + h <= y1 || y >= y2);
  for (let y = margin; y + h <= data.h - margin; y += 8) if (clear(y)) return artLayer(type, { w, h, x, y, ...(size ? { size } : {}) });
  const step = 24 * (data.layers.filter(l => l.type === type).length % 8);
  return artLayer(type, { w, h, x, y: Math.min(Math.round((data.h - h) / 2) + step, data.h - h), ...(size ? { size } : {}) });
}
const ART_TOOLS = [["Text", "text", "ph-text-t", "T"], ["Rectangle", "rect", "ph-square", "R"], ["Ellipse", "ellipse", "ph-circle", "O"]];
const ART_ALIGN = [["Align left", "ph-align-left", "x", 0], ["Align centre", "ph-align-center-horizontal", "x", 1], ["Align right", "ph-align-right", "x", 2],
  ["Align top", "ph-align-top", "y", 0], ["Align middle", "ph-align-center-vertical", "y", 1], ["Align bottom", "ph-align-bottom", "y", 2]];

/* ── Share to the Community ──────────────────────────────────────────────────────────────────────
   A design is made to be seen. This posts the poster as an image to a Community channel — the one for
   the member's design course when there is one, else The Commons — through the same upload and the same
   community.post the composer uses, so the post is an ordinary post: moderated, reportable, deletable by
   its author, and shown with the author's name inside the Community only. It is drawn by artExport, so
   what is posted is exactly what the learner exported. */
const ART_SHARE_COURSES = ["Graphic Design", "Tech Product Design", "Branding", "Digital Content Creation"];
function ArtShare({ data, title }) {
  const [open, setOpen] = React.useState(false);
  const [channels, setChannels] = React.useState(null);
  const [channel, setChannel] = React.useState("");
  const [caption, setCaption] = React.useState("");
  const [alt, setAlt] = React.useState("");
  const [busy, setBusy] = React.useState("");
  const [done, setDone] = React.useState(null);
  const [err, setErr] = React.useState("");
  const trigger = React.useRef(null), first = React.useRef(null);
  const load = () => {
    setErr("");
    Promise.resolve().then(() => NGGApi.member.community.channels()).then(r => {
      const list = (r.channels || []).filter(c => c.kind === "commons" || c.kind === "course" || c.kind === "club" || !c.kind);
      setChannels(list);
      const course = list.find(c => ART_SHARE_COURSES.includes(c.name));
      setChannel(c => c || (course || list.find(c => c.slug === "commons") || list[0] || {}).slug || "commons");
    }).catch(e => setErr((e && (e.message || e.code)) || "The channels did not load."));
  };
  const show = () => { setOpen(true); setDone(null); setErr(""); if (!alt) setAlt(title || ""); if (!channels) load(); setTimeout(() => first.current && first.current.focus(), 0); };
  const close = () => { setOpen(false); setTimeout(() => trigger.current && trigger.current.focus(), 0); };
  async function share(e) {
    e.preventDefault();
    if (!alt.trim()) { setErr("Say in a few words what the poster shows, for people who cannot see it."); return; }
    setErr(""); setBusy("Drawing your poster…");
    try {
      const blob = await artExport(data, "PNG");
      const file = new File([blob], (title || "design").replace(/[^\w -]+/g, "").trim().slice(0, 60) + ".png", { type: "image/png" });
      setBusy("Uploading…");
      const up = await NGGApi.uploadFile(file, "post", pct => setBusy("Uploading… " + Math.max(1, pct) + "%"));
      setBusy("Posting…");
      await NGGApi.member.community.post({ kind: "post", channel, body: caption.trim(), mediaType: "image", mediaUrl: up.url, mediaFormat: "png",
        mediaBytes: file.size, altText: alt.trim() });
      const ch = (channels || []).find(c => c.slug === channel);
      setDone({ name: ch ? ch.name : "the Community" });
      setCaption("");
    } catch (x) {
      const code = String((x && (x.code || x.message)) || "");
      setErr(/uploads_disabled|503/.test(code) ? "Sharing pictures needs storage set up on this site. Ask a coordinator (Settings → Media storage). Your design is safe."
        : (x && x.data && x.data.message) ? x.data.message
        : "It could not be shared (" + (code || "failed") + "). Your design is safe; try again.");
    }
    finally { setBusy(""); }
  }
  return <>
    <button ref={trigger} type="button" className="std-btn is-quiet" aria-haspopup="dialog" aria-expanded={open} onClick={() => (open ? close() : show())}>
      <i className="ph ph-share-network" aria-hidden="true"/>Share</button>
    {open ? <div className="art-share" role="dialog" aria-label="Share to the Community" onKeyDown={e => { if (e.key === "Escape") close(); }}>
      {done ? <div className="art-share-done" role="status">
        <p><i className="ph ph-check-circle" aria-hidden="true"/> Posted to {done.name}.</p>
        <div className="art-share-row"><a className="std-btn" href="/community">Open the Community</a><button type="button" className="std-btn is-quiet" onClick={close}>Done</button></div>
      </div> : <form onSubmit={share}>
        <h2 className="art-share-h">Share to the Community</h2>
        <p className="art-share-note">Your poster is posted as a picture with your name, for members to see, like and comment on. You can delete it later.</p>
        <label className="std-field"><span>Channel</span>
          <select ref={first} value={channel} onChange={e => setChannel(e.target.value)} disabled={!channels}>
            {!channels ? <option>Loading channels…</option> : channels.map(c => <option key={c.slug} value={c.slug}>{c.name}</option>)}
          </select></label>
        <label className="std-field"><span>Say something about it (optional)</span>
          <textarea rows={3} maxLength={2000} value={caption} onChange={e => setCaption(e.target.value)} placeholder="What it is for, what you tried, what you'd like feedback on"/></label>
        <label className="std-field"><span>What the poster shows</span>
          <input maxLength={160} value={alt} onChange={e => setAlt(e.target.value)} aria-describedby="art-share-alt"/>
          <small id="art-share-alt" className="std-quiet">Read aloud to people who cannot see the picture.</small></label>
        {err ? <p className="std-alert" role="alert">{err}{!channels ? <> <button type="button" className="std-btn" onClick={load}>Try again</button></> : null}</p> : null}
        {busy ? <p className="std-quiet" role="status" aria-live="polite">{busy}</p> : null}
        <div className="art-share-row">
          <button type="submit" className="std-btn is-live" disabled={!!busy || !channels}>Post</button>
          <button type="button" className="std-btn is-quiet" onClick={close} disabled={!!busy}>Cancel</button>
        </div>
      </form>}
    </div> : null}
  </>;
}

function StudioDesignEdit({ data, change, title, inspector, readOnly = false, disabledTools = [] }) {
  const el = React.useRef(), host = React.useRef(), fc = React.useRef(), objs = React.useRef(new Map()), clipboard = React.useRef(), undo = React.useRef([]), redo = React.useRef([]);
  const latest = React.useRef(); latest.current = { data, change };
  const [selected, select] = React.useState([]), [ready, setReady] = React.useState(0), [error, setError] = React.useState(""), [snap, setSnap] = React.useState(true), [zoom, setZoom] = React.useState(1);
  const [retry, reload] = React.useReducer(n => n + 1, 0), [size, setSize] = React.useState(0), [busyExport, setBusyExport] = React.useState("");
  const layer = data.layers.find(l => l.id === selected[0]);
  function edit(next) { if (readOnly) return; undo.current.push(latest.current.data); if (undo.current.length > (document.documentElement.classList.contains("lite") ? 8 : 32)) undo.current.shift(); redo.current = []; change(next); }
  function patch(props) { edit({ ...data, layers: data.layers.map(l => selected.includes(l.id) && (!l.locked || Object.hasOwn(props, "locked")) ? { ...l, ...props } : l) }); }
  function history(back) { const from = back ? undo : redo, to = back ? redo : undo; if (!from.current.length) return; to.current.push(data); change(from.current.pop()); }
  function insert(layers) { if (data.layers.length + layers.length > 100) { setError("One poster holds up to 100 layers."); return; } edit({ ...data, layers: data.layers.concat(layers) }); select(layers.map(l => l.id)); }
  function copy() { clipboard.current = data.layers.filter(l => selected.includes(l.id)); }
  function paste() { if (disabledTools.includes("paste")) return; if (clipboard.current && clipboard.current.length) insert(clipboard.current.map(l => ({ ...l, id: studioUuid(), x: l.x + 10, y: l.y + 10, name: l.name + " copy", locked: false }))); }
  function remove() { edit({ ...data, layers: data.layers.filter(l => !selected.includes(l.id) || l.locked) }); select([]); }
  function nudge(x, y) { edit({ ...data, layers: data.layers.map(l => selected.includes(l.id) && !l.locked ? { ...l, x: l.x + x, y: l.y + y } : l) }); }
  function reorder(direction) { const list = data.layers.slice(), i = list.findIndex(l => layer && l.id === layer.id); if (i < 0 || i + direction < 0 || i + direction >= list.length) return; [list[i], list[i + direction]] = [list[i + direction], list[i]]; edit({ ...data, layers: list }); }
  function align(axis, at) {
    const dim = axis === "x" ? "w" : "h", span = axis === "x" ? data.w : data.h;
    edit({ ...data, layers: data.layers.map(l => !selected.includes(l.id) || l.locked ? l : { ...l, [axis]: [0, (span - l[dim]) / 2, span - l[dim]][at] }) });
  }
  function distribute(axis) {
    const width = axis === "x" ? "w" : "h", items = data.layers.filter(l => selected.includes(l.id) && !l.locked).sort((a, b) => a[axis] - b[axis]);
    if (items.length < 3) return;
    const end = items[items.length - 1], gap = (end[axis] + end[width] - items[0][axis] - items.reduce((s, l) => s + l[width], 0)) / (items.length - 1);
    let pos = items[0][axis]; const offsets = new Map(items.map(l => { const p = pos; pos += l[width] + gap; return [l.id, p]; }));
    edit({ ...data, layers: data.layers.map(l => offsets.has(l.id) ? { ...l, [axis]: offsets.get(l.id) } : l) });
  }
  /* A photo is shrunk on the device before it joins the poster: at most 1000 px on its long side, WebP. It is sent
     to the server once, with the save that adds it. */
  async function imageFile(file) {
    if (!file) return;
    try {
      if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) throw Error("Use a JPEG, PNG or WebP photo.");
      const bitmap = await createImageBitmap(file);
      const scale = Math.min(1, 1000 / Math.max(bitmap.width, bitmap.height)), c = document.createElement("canvas");
      c.width = Math.round(bitmap.width * scale); c.height = Math.round(bitmap.height * scale); c.getContext("2d").drawImage(bitmap, 0, 0, c.width, c.height); if (bitmap.close) bitmap.close();
      const w = Math.min(data.w / 2, c.width);
      insert([artLayer("image", { name: file.name.replace(/\.[a-z0-9]+$/i, "").slice(0, 60) || "Photo", src: c.toDataURL("image/webp", .78), w, h: w * c.height / c.width })]);
    } catch (e) { setError(e.message); }
  }
  /** Apply a design-check fix: set fields on its layer, remove it, or line up every visible text layer. */
  function fixFinding(f) {
    const fx = f.fix;
    if (fx.del) { edit({ ...data, layers: data.layers.filter(l => l.id !== f.id) }); select([]); return; }
    if (fx.align != null) { edit({ ...data, layers: data.layers.map(l => l.type === "text" && l.visible && !l.locked ? { ...l, x: fx.align } : l) }); return; }
    edit({ ...data, layers: data.layers.map(l => l.id === f.id ? { ...l, ...fx.set } : l) }); select([f.id]);
  }
  const [palette, setPalette] = React.useState(null);
  async function readPalette(src) { try { setPalette(await artPalette(src)); } catch (e) { setError(e.message); } }
  async function exportAs(format) {
    setBusyExport(format); setError("");
    try { studioDownload(await artExport(data, format), title + "." + format.toLowerCase()); }
    catch (e) { setError(e.message); } finally { setBusyExport(""); }
  }
  const handlers = React.useRef(); handlers.current = { select, snap, edit, selected };
  React.useEffect(() => {
    let dead = false, c; setError("");
    loadVendor("fabric").then(f => {
      if (dead) return; f.config.configure({ devicePixelRatio: Math.min(window.devicePixelRatio || 1, 2) });
      c = readOnly ? new f.StaticCanvas(el.current) : new f.Canvas(el.current, { preserveObjectStacking: true, selection: false });
      fc.current = c; objs.current = new Map();
      c.on("mouse:down", e => { const id = e.target && e.target.studioId; handlers.current.select(id ? [id] : []); });
      c.on("object:modified", e => {
        const o = e.target, current = latest.current.data, l = current.layers.find(l => l.id === o.studioId); if (!l) return;
        const round = n => handlers.current.snap ? Math.round(n / 8) * 8 : Math.round(n);
        const guide = (n, mid) => Math.abs(n - mid) <= 5 ? mid : round(n);
        const width = Math.max(1, o.getScaledWidth() - l.outline), height = Math.max(1, o.getScaledHeight() - l.outline);
        const changed = { ...l, x: guide(o.left, (current.w - width) / 2), y: guide(o.top, (current.h - height) / 2), angle: o.angle, w: width, h: height };
        if (l.type === "text") changed.size = Math.max(6, Math.round(l.size * o.scaleY));
        handlers.current.edit({ ...current, layers: current.layers.map(x => x.id === l.id ? changed : x) });
      });
      setReady(n => n + 1);
    }).catch(e => { if (!dead) setError(e.message); });
    const ro = new ResizeObserver(entries => setSize(entries[0].contentRect.width)); ro.observe(host.current);
    return () => { dead = true; ro.disconnect(); fc.current = null; objs.current = new Map(); if (c) c.dispose(); };
  }, [retry, readOnly]);
  React.useEffect(() => {
    const c = fc.current; if (!c || !size) return;
    const k = Math.min(size / data.w, (readOnly ? 560 : 680) / data.h) * zoom;
    c.setDimensions({ width: Math.round(data.w * k), height: Math.round(data.h * k) }); c.setZoom(k);
    const abort = new AbortController();
    artSync(c, window.fabric, data, objs.current, abort.signal).then(() => {
      if (abort.signal.aborted || !c.setActiveObject) return;
      const o = objs.current.get(handlers.current.selected[0]); if (o) c.setActiveObject(o); c.requestRenderAll();
    }).catch(e => { if (!abort.signal.aborted) setError(e.message); });
    return () => abort.abort();
  }, [data, size, ready, zoom]);
  React.useEffect(() => { const c = fc.current; if (!c || !c.setActiveObject) return; const o = objs.current.get(selected[0]); if (o) c.setActiveObject(o); else c.discardActiveObject(); c.requestRenderAll(); }, [selected]);
  React.useEffect(() => {
    if (readOnly) return;
    function key(e) {
      if (e.target.closest("input,textarea,select,[contenteditable=true]") || e.altKey) return;
      const cmd = e.ctrlKey || e.metaKey, k = e.key.toLowerCase();
      if (cmd && k === "z") history(!e.shiftKey); else if (cmd && k === "y") history(false); else if (cmd && k === "c") copy(); else if (cmd && k === "v") paste(); else if (cmd && k === "d") { copy(); paste(); }
      else if (!cmd && selected.length && k.startsWith("arrow")) { const n = e.shiftKey ? 10 : 1; nudge(k === "arrowleft" ? -n : k === "arrowright" ? n : 0, k === "arrowup" ? -n : k === "arrowdown" ? n : 0); }
      else if (!cmd && selected.length && (k === "delete" || k === "backspace")) remove();
      else if (!cmd && ["t", "r", "o"].includes(k)) insert([artPlaced({ t: "text", r: "rect", o: "ellipse" }[k], data)]); else return;
      e.preventDefault();
    }
    window.addEventListener("keydown", key); return () => window.removeEventListener("keydown", key);
  });

  const preset = Object.keys(artPresets).find(k => artPresets[k][0] === data.w && artPresets[k][1] === data.h) || "";
  return <section className="std-stage-wrap" aria-label="Poster">
    {!readOnly ? <div className="std-tools" role="toolbar" aria-label="Add and edit">
      {ART_TOOLS.map(([name, t, icon, key]) => <button key={t} type="button" className="std-tool" title={name + " (" + key + ")"} onClick={() => insert([artPlaced(t, data)])}><i className={"ph " + icon} aria-hidden="true"/><span>{name}</span></button>)}
      {!disabledTools.includes("photo") ? <label className="std-tool std-file"><i className="ph ph-image" aria-hidden="true"/><span>Photo</span><input type="file" aria-label="Photo" accept="image/png,image/jpeg,image/webp" onChange={e => { imageFile(e.target.files[0]); e.target.value = ""; }}/></label> : null}
      <span className="std-tools-gap" aria-hidden="true"/>
      <button type="button" className="std-tool" aria-label="Undo" title="Undo (Ctrl Z)" disabled={!undo.current.length} onClick={() => history(true)}><i className="ph ph-arrow-counter-clockwise" aria-hidden="true"/><span>Undo</span></button>
      <button type="button" className="std-tool" aria-label="Redo" title="Redo (Ctrl Y)" disabled={!redo.current.length} onClick={() => history(false)}><i className="ph ph-arrow-clockwise" aria-hidden="true"/><span>Redo</span></button>
      <button type="button" className="std-tool" aria-label="Zoom out" disabled={zoom <= .5} onClick={() => setZoom(z => Math.max(.5, z - .25))}><i className="ph ph-magnifying-glass-minus" aria-hidden="true"/><span>Out</span></button>
      <button type="button" className="std-tool" aria-label="Fit" aria-pressed={zoom === 1} onClick={() => setZoom(1)}><i className="ph ph-corners-in" aria-hidden="true"/><span>Fit</span></button>
      <button type="button" className="std-tool" aria-label="Zoom in" disabled={zoom >= 2} onClick={() => setZoom(z => Math.min(2, z + .25))}><i className="ph ph-magnifying-glass-plus" aria-hidden="true"/><span>In</span></button>
    </div> : null}
    {error ? <p className="std-alert" role="alert">{error} <button type="button" className="std-btn" onClick={() => { setError(""); reload(); }}>Try again</button></p> : null}
    {!ready ? <p className="std-quiet" role="status">Loading the drawing tools…</p> : null}
    <div className={"dsn-artboard std-artboard" + (zoom > 1 ? " is-zoomed" : "")} ref={host}><canvas ref={el} aria-label={title}/></div>
    {!readOnly ? <>
      {!disabledTools.includes("export") ? <div className="std-export" role="group" aria-label="Export">
        <span className="std-label">Export</span>
        {["PNG", "SVG", "PDF"].map(format => <button key={format} type="button" className="std-btn is-quiet" aria-label={"Export " + format} disabled={!!busyExport} onClick={() => exportAs(format)}>
          {busyExport === format ? "…" : format}</button>)}
        {!disabledTools.includes("share") ? <ArtShare data={data} title={title}/> : null}
      </div> : null}
      <StudioProperties inspector={inspector}>
        <details className="std-sec std-check" open={!layer}>
          <summary className="std-sec-h"><i className="ph ph-seal-check" aria-hidden="true"/>Check my poster</summary>
          <ArtCheckList data={data} onFix={fixFinding} onPick={id => select([id])}/>
        </details>
        {layer ? <section className="std-sec" aria-labelledby="std-layer-h">
          <h2 id="std-layer-h" className="std-sec-h">{selected.length > 1 ? selected.length + " layers" : layer.name}<span className="std-sr" aria-live="polite"> selected</span></h2>
          <label className="std-field"><span>Layer name</span><input value={layer.name} onChange={e => patch({ name: e.target.value })}/></label>
          {layer.type === "text" ? <>
            <label className="std-field"><span>Text</span><textarea aria-label="Layer text" rows={3} value={layer.text} onChange={e => patch({ text: e.target.value })}/></label>
            <div className="std-two">
              <label className="std-field"><span>Font</span><select value={layer.font} onChange={e => patch({ font: e.target.value })}>{(ART_FONTS.includes(layer.font) ? ART_FONTS : [layer.font, ...ART_FONTS]).map(s => <option key={s}>{s}</option>)}</select></label>
              <label className="std-field"><span>Type size</span><input type="number" min="6" value={Math.round(layer.size)} onChange={e => { if (e.target.value !== "") patch({ size: Math.max(6, +e.target.value) }); }}/></label>
            </div>
          </> : null}
          <div className="std-two">
            {[["Left", "x"], ["Top", "y"], ["Width", "w"], ["Height", "h"], ["Rotation", "angle"], [layer.type === "rect" ? "Corner radius" : "Stroke width", layer.type === "rect" ? "radius" : "outline"]].map(([label, k]) =>
              <label key={k} className="std-field"><span>{label}</span><input type="number" value={Math.round(layer[k])} onChange={e => { if (e.target.value !== "") patch({ [k]: ["w", "h"].includes(k) ? Math.max(1, +e.target.value) : +e.target.value }); }}/></label>)}
          </div>
          <div className="std-two">
            {["fill", "stroke"].map(k => <label key={k} className="std-field std-colour"><span>{k === "fill" ? (layer.type === "text" ? "Colour" : "Fill") : "Outline colour"}</span>
              <span className="std-colour-row"><input type="color" aria-label={(k === "fill" ? "Fill" : "Outline") + " colour"} value={layer[k]} onChange={e => patch({ [k]: e.target.value })}/>
                <input aria-label={k + " hex"} key={layer.id + layer[k]} defaultValue={layer[k]} pattern="#[0-9a-fA-F]{6}" onBlur={e => { if (e.target.checkValidity()) patch({ [k]: e.target.value.toLowerCase() }); else e.target.reportValidity(); }}/></span></label>)}
          </div>
          <label className="std-field"><span>Opacity · {Math.round(layer.opacity * 100)}%</span><input type="range" min="0" max="1" step=".05" value={layer.opacity} onChange={e => patch({ opacity: +e.target.value })}/></label>
          {layer.type === "image" ? <>
            <label className="std-field"><span>Crop from each edge</span><input type="range" min="0" max=".45" step=".01" value={layer.crop || 0} onChange={e => patch({ crop: +e.target.value })}/></label>
            <button type="button" className="std-btn is-quiet" onClick={() => readPalette(layer.src)}><i className="ph ph-palette" aria-hidden="true"/>Colours from this photo</button>
          </> : null}
          {palette ? <div className="std-palette" role="group" aria-label="Colours from the photo">
            {palette.map(c => <button key={c} type="button" className="std-swatch" style={{ background: c }} aria-label={"Fill with " + c} title={"Fill with " + c} onClick={() => patch({ fill: c, stroke: c })}/>)}
          </div> : null}
          <div className="std-icons" role="group" aria-label="Align">
            {ART_ALIGN.map(([label, icon, axis, at]) => <button key={label} type="button" className="std-icon" aria-label={label} title={label} onClick={() => align(axis, at)}><i className={"ph " + icon} aria-hidden="true"/></button>)}
          </div>
          {selected.length >= 3 ? <div className="std-row"><button type="button" className="std-btn is-quiet" onClick={() => distribute("x")}>Space horizontally</button><button type="button" className="std-btn is-quiet" onClick={() => distribute("y")}>Space vertically</button></div> : null}
          <div className="std-icons" role="group" aria-label="Arrange">
            <button type="button" className="std-icon" aria-label="Bring forward" title="Bring forward" onClick={() => reorder(1)}><i className="ph ph-stack-plus" aria-hidden="true"/></button>
            <button type="button" className="std-icon" aria-label="Send backward" title="Send backward" onClick={() => reorder(-1)}><i className="ph ph-stack-minus" aria-hidden="true"/></button>
            <button type="button" className="std-icon" aria-label="Duplicate" title="Duplicate (Ctrl D)" onClick={() => { copy(); paste(); }}><i className="ph ph-copy" aria-hidden="true"/></button>
            <button type="button" className="std-icon" aria-label="Lock" title="Lock" aria-pressed={layer.locked} onClick={() => patch({ locked: !layer.locked })}><i className={"ph " + (layer.locked ? "ph-lock" : "ph-lock-open")} aria-hidden="true"/></button>
            <button type="button" className="std-icon" aria-label="Hide" title="Hide" aria-pressed={!layer.visible} onClick={() => patch({ visible: !layer.visible })}><i className={"ph " + (layer.visible ? "ph-eye" : "ph-eye-slash")} aria-hidden="true"/></button>
            <button type="button" className="std-icon is-bad" aria-label="Delete" title="Delete" onClick={remove}><i className="ph ph-trash" aria-hidden="true"/></button>
          </div>
        </section> : <p className="std-quiet std-sec">Choose a layer on the poster or in the list to change it.</p>}
        <section className="std-sec" aria-labelledby="std-layers-h">
          <h2 id="std-layers-h" className="std-sec-h">Layers <span className="std-count">{data.layers.length}</span></h2>
          <ul className="std-layers">{data.layers.slice().reverse().map(l => { const on = selected.includes(l.id); return <li key={l.id} className={on ? "is-on" : ""}>
            <input type="checkbox" aria-label={"Also select " + l.name} checked={on} onChange={e => select(e.target.checked ? [l.id, ...selected.filter(x => x !== l.id)] : selected.filter(id => id !== l.id))}/>
            <button type="button" className="std-layer" aria-pressed={on && selected.length === 1} onClick={() => select([l.id])}>
              <i className={"ph " + ({ text: "ph-text-t", rect: "ph-square", ellipse: "ph-circle", image: "ph-image" }[l.type])} aria-hidden="true"/><span>{l.name}</span></button>
            {l.locked ? <i className="ph ph-lock std-layer-flag" aria-label="Locked"/> : null}{!l.visible ? <i className="ph ph-eye-slash std-layer-flag" aria-label="Hidden"/> : null}
          </li>; })}</ul>
        </section>
        <section className="std-sec" aria-labelledby="std-board-h">
          <h2 id="std-board-h" className="std-sec-h">Poster</h2>
          <div className="std-two">
            <label className="std-field"><span>Size</span><select value={preset} onChange={e => { if (!e.target.value) return; const [w, h] = artPresets[e.target.value]; edit({ ...data, w, h }); }}>
              {!preset ? <option value="">{data.w} × {data.h}</option> : null}{Object.keys(artPresets).map(k => <option key={k}>{k}</option>)}</select></label>
            <label className="std-field std-colour"><span>Paper</span><input type="color" aria-label="Paper colour" value={data.paper} onChange={e => edit({ ...data, paper: e.target.value })}/></label>
          </div>
          <button type="button" className="std-btn is-quiet" aria-pressed={snap} onClick={() => setSnap(!snap)}><i className="ph ph-grid-four" aria-hidden="true"/>Snap to grid and centre guides</button>
          <details className="std-keys"><summary>Keyboard</summary><p>T text · R rectangle · O ellipse. Arrow keys move a layer, Shift for 10 px. Delete removes it. Ctrl or Command with C, V, D or Z copies, pastes, duplicates or undoes.</p></details>
        </section>
      </StudioProperties>
    </> : null}
  </section>;
}
const studioDesignSpec = { kind: "design", title: "Design Studio", noun: "poster", icon: "ph ph-frame-corners", invitation: "Posters, flyers and posts — made layer by layer, saved as you go.",
  defaultTitle: "Open Studio poster", starter: artStarter, valid: artValid, editor: StudioDesignEdit, check: artCheck, Checks: ArtCheckList };
function LearnerDesignStudio() { return <StudioShell spec={studioDesignSpec}/>; }
studioDesignSpec.previews = async data => ({ png: await artExport(data, "PNG") });
studioSpecs.set("design", studioDesignSpec);
