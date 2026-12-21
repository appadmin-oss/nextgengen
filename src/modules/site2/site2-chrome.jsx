/* ============================================================================
   The public site's shared behaviour (redesign v2, docs/design/HANDOFF-REDESIGN.md §4.2).

   Every site design carries its own header and footer markup, compiled into
   its own view; what those pieces DO lives here, once, so ten pages cannot
   grow ten slightly different menus:

   - Internal links (<a href="/…">) navigate inside the app (History API and
     the router's own popstate), instead of reloading the whole bundle.
   - The header's <details data-dd> menus: one open at a time, closed by an
     outside click or Escape, with focus returned to the menu's own button.
   - The phone menu sheet locks the page's scroll and keeps Tab inside it.
   - The welcome chip cycles every 3 seconds through five greetings, each
     carrying its own `lang` (owner decision §1.3). Still under reduced motion.
   - The hero film: its pause button always works, it never plays under
     reduced motion, and it pauses while it is off screen.
   - Scroll reveals, counters, the footer's reel and lettering: a static
     page under reduced motion, never a page that waits for motion to show.

   One hook, `useSite2Chrome(rootRef, deps)`, wired by each page's controller.
   It reads only the DOM inside the root it is given.
   ========================================================================== */

const S2_GREETINGS = [["Ẹ káàbọ̀!", "yo"], ["Nnọọ!", "ig"], ["Barka da zuwa!", "ha"], ["Una welcome!", "pcm"], ["Welcome!", "en"]];

function s2Reduce() {
  try { return !!(window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches); } catch (_) { return false; }
}

/* Lagos wall-clock time, whatever the visitor's own zone: sessions run on Lagos time. */
function s2LagosNow() {
  const n = new Date();
  return new Date(n.getTime() + (n.getTimezoneOffset() + 60) * 60000);
}

/* A link the app can open itself: same origin, a path the router knows, a
   plain left click with no modifier, and nothing asking for a new tab. */
function s2InternalHref(a, e) {
  if (!a || e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return "";
  if (a.target && a.target !== "_self") return "";
  if (a.hasAttribute("download")) return "";
  const raw = a.getAttribute("href") || "";
  if (!raw.startsWith("/") || raw.startsWith("//")) return "";
  /* Files and the API are not pages. */
  if (/^\/(api|assets|vendor|uploads)\//.test(raw) || /\.[a-z0-9]{2,5}($|\?)/i.test(raw.split("#")[0])) return "";
  return raw;
}

function s2Navigate(href) {
  const [path, hash] = href.split("#");
  const same = path === window.location.pathname + window.location.search || (path === window.location.pathname && !path.includes("?"));
  if (same && hash) {
    const el = document.getElementById(hash);
    if (el) { el.scrollIntoView({ behavior: s2Reduce() ? "auto" : "smooth", block: "start" }); try { history.replaceState(history.state, "", href); } catch (_) {} return; }
  }
  try { history.pushState({}, "", href); } catch (_) { window.location.href = href; return; }
  window.dispatchEvent(new PopStateEvent("popstate"));
  if (!hash) { try { window.scrollTo(0, 0); } catch (_) {} }
  else {
    /* The page it lands on renders after the router settles; give it a frame or two. */
    let n = 0;
    (function find() { const el = document.getElementById(hash); if (el) el.scrollIntoView({ block: "start" }); else if (n++ < 30) setTimeout(find, 100); })();
  }
}

/* Count a number up once it is seen. The final figure is always written, so
   a tab left in the background still ends on the real number. */
function s2Count(el) {
  if (el.getAttribute("data-done")) return;
  el.setAttribute("data-done", "1");
  const to = +el.getAttribute("data-count"), suf = el.getAttribute("data-suf") || "";
  if (!(to > 0) || s2Reduce()) { el.textContent = (to || 0).toLocaleString("en") + suf; return; }
  const t0 = performance.now(), d = 1400;
  const step = () => { const k = Math.min(1, (performance.now() - t0) / d), ez = 1 - Math.pow(1 - k, 3); el.textContent = Math.round(to * ez).toLocaleString("en") + suf; if (k < 1) requestAnimationFrame(step); };
  requestAnimationFrame(step);
  setTimeout(() => { el.textContent = to.toLocaleString("en") + suf; }, d + 300);
}

function s2Show(t) {
  if (t.hasAttribute("data-rev")) { t.style.opacity = "1"; t.style.transform = "none"; return; }
  if (t.hasAttribute("data-count")) { s2Count(t); return; }
  if (t.hasAttribute("data-reel")) { t.setAttribute("data-in", "1"); if (t.firstElementChild) t.firstElementChild.style.transform = "none"; return; }
  if (t.hasAttribute("data-word")) { t.setAttribute("data-in", "1"); t.querySelectorAll("[data-fl]").forEach(x => { x.style.transform = "none"; x.style.opacity = "1"; }); }
}

/* The menus a site page's header carries. The home's header marks its
   dropdowns with data-dd and its phone sheet with .ng-mob; the other site
   pages' shared header (.hd) uses details.dd for the dropdowns (Programmes,
   For parents, Sign in) and details.mb for the phone sheet. One controller
   serves both. The sheet's own accordion (details.acc) is not a menu. */
const S2_DD = "details[data-dd],details.dd,details.mb";
const S2_DD_OPEN = "details[data-dd][open],details.dd[open],details.mb[open]";
const S2_SHEET_OPEN = "details.ng-mob[open],details.mb[open]";
function useSite2Chrome(rootRef, deps) {
  /* Links, menus, the phone sheet, the greeting and the film: wired once per mount. */
  React.useEffect(() => {
    const root = rootRef.current;
    if (!root) return undefined;
    const reduce = s2Reduce();

    const closeMenus = (except, refocus) => {
      root.querySelectorAll(S2_DD_OPEN).forEach(d => {
        if (d === except) return;
        d.removeAttribute("open");
        if (refocus) { const s = d.querySelector("summary"); if (s) s.focus(); }
      });
    };
    const onClick = (e) => {
      const t = e.target;
      root.querySelectorAll(S2_DD_OPEN).forEach(d => { if (!d.contains(t)) d.removeAttribute("open"); });
      /* The footer mark spins once when pressed (the design's data-spin). The class is taken off and put back
         so a second press replays it; reduced motion is honoured by the stylesheet. */
      const spin = t.closest && t.closest("[data-spin]");
      if (spin) { spin.classList.remove("s2-spin"); void spin.offsetWidth; spin.classList.add("s2-spin"); }
      const a = t.closest && t.closest("a[href]");
      const href = s2InternalHref(a, e);
      if (!href) return;
      e.preventDefault();
      closeMenus(null, false);
      s2Navigate(href);
    };
    /* A click outside the page's root (the router's own chrome, a toast) still closes a menu. */
    const onDocClick = (e) => { if (!root.contains(e.target)) closeMenus(null, false); };
    const onKey = (e) => {
      if (e.key === "Escape") {
        const open = root.querySelectorAll(S2_DD_OPEN);
        if (open.length) { e.preventDefault(); closeMenus(null, true); }
        return;
      }
      if (e.key !== "Tab") return;
      const sheet = root.querySelector(S2_SHEET_OPEN);
      if (!sheet) return;
      const f = [...sheet.querySelectorAll("summary, a[href], button:not([disabled]), input, [tabindex]:not([tabindex='-1'])")].filter(x => x.offsetParent !== null || x.tagName === "SUMMARY");
      if (!f.length) return;
      const first = f[0], last = f[f.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    };
    const onToggle = (e) => {
      const d = e.target;
      if (!d.matches || !d.matches(S2_DD)) return;
      if (d.open) closeMenus(d, false);
      if (d.classList.contains("ng-mob") || d.classList.contains("mb")) document.documentElement.classList.toggle("s2-lock", d.open);
    };
    root.addEventListener("click", onClick);
    document.addEventListener("click", onDocClick, true);
    root.addEventListener("keydown", onKey);
    root.addEventListener("toggle", onToggle, true);

    /* The welcome chip: a real word in a real language, with its lang. */
    let gi = Math.floor(Math.random() * S2_GREETINGS.length);
    const greet = (first) => {
      root.querySelectorAll("[data-greet]").forEach(el => {
        const g = S2_GREETINGS[gi];
        if (first || reduce) { el.textContent = g[0]; el.lang = g[1]; return; }
        el.classList.add("is-out");
        setTimeout(() => { el.textContent = g[0]; el.lang = g[1]; el.classList.remove("is-out"); }, 230);
      });
    };
    greet(true);

    /* The shared header (.hd) marks the page it is on. */
    const here = window.location.pathname.replace(/\/+$/, "") || "/";
    root.querySelectorAll(".hd a.nl[href], .hd a.ml[href]").forEach(a => {
      const on = (a.getAttribute("href") || "").split(/[?#]/)[0] === here;
      a.classList.toggle("on", on);
      if (on) a.setAttribute("aria-current", "page"); else a.removeAttribute("aria-current");
    });
    const greetT = setInterval(() => { gi = (gi + 1) % S2_GREETINGS.length; greet(false); }, 3000);

    /* The film. A visitor's pause sticks; scrolling away pauses, coming back resumes. */
    const vid = root.querySelector("[data-ng-vid]");
    const vbtn = root.querySelector("[data-ng-vbtn]");
    let userPaused = reduce;
    const setBtn = (paused) => { if (!vbtn) return; vbtn.classList.toggle("is-paused", paused); vbtn.setAttribute("aria-label", paused ? "Play video" : "Pause video"); };
    if (vid) {
      vid.removeAttribute("autoplay");
      if (reduce) { vid.pause(); setBtn(true); } else { const p = vid.play(); if (p && p.catch) p.catch(() => setBtn(true)); }
    }
    const onVbtn = () => {
      if (!vid) return;
      if (vid.paused) { userPaused = false; const p = vid.play(); if (p && p.catch) p.catch(() => {}); setBtn(false); }
      else { userPaused = true; vid.pause(); setBtn(true); }
    };
    if (vbtn) vbtn.addEventListener("click", onVbtn);
    let vio = null;
    if (vid && "IntersectionObserver" in window) {
      vio = new IntersectionObserver(es => es.forEach(en => {
        if (!en.isIntersecting) { if (!vid.paused) vid.pause(); }
        else if (!userPaused && vid.paused) { const p = vid.play(); if (p && p.catch) p.catch(() => {}); }
      }), { threshold: 0.2 });
      vio.observe(vid);
    }

    return () => {
      root.removeEventListener("click", onClick);
      document.removeEventListener("click", onDocClick, true);
      root.removeEventListener("keydown", onKey);
      root.removeEventListener("toggle", onToggle, true);
      document.documentElement.classList.remove("s2-lock");
      clearInterval(greetT);
      if (vbtn) vbtn.removeEventListener("click", onVbtn);
      if (vio) vio.disconnect();
    };
  }, []);

  /* Reveals, counters and the footer's reel. Re-scanned whenever the page's
     data changes, because a list that arrives late brings new elements.
     ONE observer for the life of the page, never one per scan: an element hidden
     for its reveal is marked scanned, so if a re-scan's cleanup disconnected the
     observer watching it, no later scan would pick it up and the section stayed
     invisible for good — which is what visitors saw whenever data arrived after
     the first paint (reduced-motion screenshots never hid anything, so never
     showed it). */
  const ioRef = React.useRef(null);
  React.useEffect(() => () => { if (ioRef.current) ioRef.current.disconnect(); ioRef.current = null; }, []);
  React.useEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    const sel = "[data-rev]:not([data-s2]),[data-count]:not([data-done]),[data-reel]:not([data-in]),[data-word]:not([data-in])";
    const els = [...root.querySelectorAll(sel)].filter(el => !el.hasAttribute("data-s2"));
    if (s2Reduce() || !("IntersectionObserver" in window)) { els.forEach(el => { el.setAttribute("data-s2", "1"); s2Show(el); }); return; }
    if (!ioRef.current) {
      const io = new IntersectionObserver(es => es.forEach(en => {
        if (en.isIntersecting || en.boundingClientRect.bottom < 0) { s2Show(en.target); io.unobserve(en.target); }
      }), { rootMargin: "0px 0px -8% 0px", threshold: 0.12 });
      ioRef.current = io;
    }
    const io = ioRef.current;
    els.forEach(el => {
      el.setAttribute("data-s2", "1");
      if (el.hasAttribute("data-rev")) {
        /* Only what is still below the fold waits to be revealed; what is
           already on screen at load is simply there. */
        const r = el.getBoundingClientRect();
        if (r.top < innerHeight * 0.9) return;
        el.style.opacity = "0"; el.style.transform = "translateY(20px)";
        el.style.transition = "opacity .8s cubic-bezier(.2,.8,.2,1), transform .8s cubic-bezier(.2,.8,.2,1)";
      }
      io.observe(el);
    });
  }, deps || []);
}

/* The next Saturday session, counted in Lagos time: { days, today }. */
function s2NextSaturday() {
  const lag = s2LagosNow();
  const t = new Date(lag); t.setDate(t.getDate() + (6 - t.getDay() + 7) % 7); t.setHours(10, 0, 0, 0);
  const today = lag.getDay() === 6 && lag.getHours() < 14;
  if (t <= lag && !today) t.setDate(t.getDate() + 7);
  return { days: today ? 0 : Math.ceil((t - lag) / 86400000), date: t, today };
}

/* "Sat 6 December" — a real date a family can put in a diary. */
function s2DayLabel(d) {
  try { return d.toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "long" }); } catch (_) { return d.toDateString(); }
}

/* Footer columns: every link a real page. */
const S2_FOOT_COLS = [
  { h: "Programmes", links: [["Summer School", "/summer"], ["The Club", "/club"], ["Anchor Twelve", "/anchor"], ["Find a centre", "/centres"]] },
  { h: "Families", links: [["For parents", "/parents"], ["Apply", "/join"], ["Family account", "/family"], ["Fees & support", "/parents#cost"]] },
  { h: "Organisation", links: [["About Afrovanguard", "/about"], ["Volunteer", "/volunteers"], ["Partner with us", "/contact"], ["Help & support", "/support"]] },
];
function s2FootCols() { return S2_FOOT_COLS.map(c => ({ h: c.h, links: c.links.map(l => ({ t: l[0], href: l[1] })) })); }

/* Social icons: only channels whose address is a real profile (CONTACT in
   data.js). A bare platform homepage is a placeholder, and an icon that lands
   on instagram.com/ reads as broken — the old footer's rule, kept. */
const S2_SOCIAL_PATHS = {
  instagram: ["Instagram", "#d62976", "M7 2h10a5 5 0 0 1 5 5v10a5 5 0 0 1-5 5H7a5 5 0 0 1-5-5V7a5 5 0 0 1 5-5zm0 2a3 3 0 0 0-3 3v10a3 3 0 0 0 3 3h10a3 3 0 0 0 3-3V7a3 3 0 0 0-3-3H7zm5 3.5a4.5 4.5 0 1 1 0 9 4.5 4.5 0 0 1 0-9zm0 2a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5zM17.3 5.4a1.3 1.3 0 1 1 0 2.6 1.3 1.3 0 0 1 0-2.6z"],
  tiktok: ["TikTok", "#0b0b0c", "M12.525.02c1.31-.02 2.61-.01 3.91-.02.08 1.53.63 3.09 1.75 4.17 1.12 1.11 2.7 1.62 4.24 1.79v4.03c-1.44-.05-2.89-.35-4.2-.97-.57-.26-1.1-.59-1.62-.93-.01 2.92.01 5.84-.02 8.75-.08 1.4-.54 2.79-1.35 3.94-1.31 1.92-3.58 3.17-5.91 3.21-1.43.08-2.86-.31-4.08-1.03-2.02-1.19-3.44-3.37-3.65-5.71-.02-.5-.03-1-.01-1.49.18-1.9 1.12-3.72 2.58-4.96 1.66-1.44 3.98-2.13 6.15-1.72.02 1.48-.04 2.96-.04 4.44-.99-.32-2.15-.23-3.02.37-.63.41-1.11 1.04-1.36 1.75-.21.51-.15 1.07-.14 1.61.24 1.64 1.82 3.02 3.5 2.87 1.12-.01 2.19-.66 2.77-1.61.19-.33.4-.67.41-1.06.1-1.79.06-3.57.07-5.36.01-4.03-.01-8.05.02-12.07z"],
  youtube: ["YouTube", "#ff0000", "M23.498 6.186a3.016 3.016 0 0 0-2.122-2.136C19.505 3.545 12 3.545 12 3.545s-7.505 0-9.377.505A3.017 3.017 0 0 0 .502 6.186C0 8.07 0 12 0 12s0 3.93.502 5.814a3.016 3.016 0 0 0 2.122 2.136c1.871.505 9.376.505 9.376.505s7.505 0 9.377-.505a3.015 3.015 0 0 0 2.122-2.136C24 15.93 24 12 24 12s0-3.93-.502-5.814zM9.545 15.568V8.432L15.818 12l-6.273 3.568z"],
  x: ["X", "#0b0b0c", "M18.901 1.153h3.68l-8.04 9.19L24 22.846h-7.406l-5.8-7.584-6.638 7.584H.474l8.6-9.83L0 1.154h7.594l5.243 6.932ZM17.61 20.644h2.039L6.486 3.24H4.298Z"],
};
function s2Socials() {
  const src = (typeof CONTACT === "object" && CONTACT && CONTACT.socials) || {};
  return Object.keys(S2_SOCIAL_PATHS).filter(k => {
    try { return new URL(src[k]).pathname.replace(/\/+$/, "").length > 0; } catch (_) { return false; }
  }).map(k => ({ l: S2_SOCIAL_PATHS[k][0], brand: S2_SOCIAL_PATHS[k][1], d: S2_SOCIAL_PATHS[k][2], href: src[k] }));
}

/* The footer's Saturday letter: the real newsletter op, with every outcome said. */
function useS2Newsletter(source) {
  const [st, setSt] = React.useState({ email: "", tried: false, busy: false, done: false, err: "" });
  const ok = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(st.email.trim());
  const submit = () => {
    if (st.busy) return;
    if (!ok) { setSt(s => ({ ...s, tried: true, err: "" })); return; }
    setSt(s => ({ ...s, busy: true, err: "" }));
    NGGApi.public.newsletter(st.email.trim(), source)
      .then(r => setSt(s => r && r.ok ? { ...s, busy: false, done: true } : { ...s, busy: false, err: "We couldn’t add you just now. Try again in a moment." }))
      .catch(() => setSt(s => ({ ...s, busy: false, err: "We couldn’t reach the server. Check your connection and try again." })));
  };
  const bad = st.tried && !ok;
  return {
    footEmail: st.email, onFootEmail: e => setSt(s => ({ ...s, email: e.target.value, err: "" })),
    onFootKey: e => { if (e.key === "Enter") submit(); }, footSub: submit,
    footDone: st.done, footNotDone: !st.done,
    footInv: bad ? "true" : "false", footLine: bad || st.err ? "#ff5a3c" : "rgba(255,255,255,.16)",
    footMsg: st.err || (bad ? "That doesn’t look like an email address yet." : st.busy ? "Adding you…" : "Unsubscribe in one tap, any time."),
    footMsgC: bad || st.err ? "#ff9b73" : "#8f97b8",
  };
}

/* Footer and responsive values every site page shares, from the page's width. */
function s2Layout(w) {
  const mobile = w < 760, narrow = w < 1000;
  return {
    mobile, notMobile: !mobile, narrow,
    tapH: mobile ? "44px" : "38px", tapH2: mobile ? "40px" : "34px",
    fLinkPad: mobile ? "10px 0" : "0 0 2px", fLinkGap: mobile ? "0" : "12px", fBarLinkPad: mobile ? "12px 0" : "0",
    fPadTop: mobile ? "56px" : "clamp(72px, 9vw, 120px)", fRule: mobile ? "40px 0 32px" : "clamp(48px, 6vw, 72px) 0 clamp(40px, 5vw, 56px)",
    fColGap: mobile ? "28px 16px" : "36px 24px", fBarDir: mobile ? "column" : "row", fBarAlign: mobile ? "flex-start" : "center",
    fBarGap: mobile ? "14px" : "8px 24px", fBarMt: mobile ? "36px" : "clamp(48px, 6vw, 72px)", fBarPt: mobile ? "24px" : "0",
    fBarBt: mobile ? "1px solid rgba(255,255,255,.1)" : "0", fSpD: mobile ? "none" : "block", fCopyW: mobile ? "100%" : "auto",
    fWmSize: mobile ? "30vw" : "clamp(80px, 16vw, 232px)", fWmH: mobile ? "25vw" : "clamp(72px, 13.5vw, 196px)",
    footBrandSpan: narrow ? "1 / -1" : "auto", footTopCols: narrow ? "minmax(0, 1fr)" : "minmax(0, 1.2fr) minmax(0, 1fr)",
    footCols: mobile ? "repeat(2, minmax(0, 1fr))" : narrow ? "repeat(4, minmax(0, 1fr))" : "minmax(0, 1.6fr) repeat(4, minmax(0, 1fr))",
    footWord: "Genius".split("").map((t, i, a) => ({ t, i: String(i), d: (i * 0.07) + "s", rot: ((i % 2 ? 1 : -1) * 6) + "deg", c: i === a.length - 1 ? "#f5b026" : "rgba(255,255,255,.92)" })),
    year: String(new Date().getFullYear()),
    toTop: () => window.scrollTo({ top: 0, behavior: s2Reduce() ? "auto" : "smooth" }),
  };
}

/* The page's own width, not the window's (CLAUDE.md §11: a media query lies
   the moment a panel stops being the width of the window). */
function useS2Width(rootRef) {
  const [w, setW] = React.useState(() => Math.round(window.innerWidth || 1280));
  React.useEffect(() => {
    const el = rootRef.current;
    if (!el) return undefined;
    const set = () => { const n = Math.round(el.clientWidth || window.innerWidth); setW(p => Math.abs(p - n) > 8 ? n : p); };
    set();
    if ("ResizeObserver" in window) { const ro = new ResizeObserver(set); ro.observe(el); return () => ro.disconnect(); }
    window.addEventListener("resize", set); return () => window.removeEventListener("resize", set);
  }, []);
  return w;
}

/* The centres line in the footer: "2 centres in Alimosho, Lagos". */
function s2CentresLine(centres) {
  const list = Array.isArray(centres) ? centres : [];
  const areas = [...new Set(list.map(c => String(c.area || "").trim()).filter(Boolean))];
  return {
    centreCount: list.length ? list.length.toLocaleString("en") : "",
    centreNoun: !list.length ? "Every Saturday, near you" : (list.length === 1 ? "centre" : "centres") + (areas.length && areas.length <= 2 ? " in " + areas.join(" and ") : areas.length ? " in " + areas.length + " areas" : ""),
  };
}
