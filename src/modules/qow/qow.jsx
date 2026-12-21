/* ============================================================================
   Quote of the week (home page) — one saying a week, Hausa → Igbo → Yorùbá.

   The rotation and the audio live in api/_lib/domain/wisdom.php. A stored clip
   (a staff voice-over, or a native-language rendering made once) plays first;
   failing that, the browser's own voice is used ONLY if it has one for the
   language — reading Yorùbá with an English voice is worse than silence.

   It is built for somebody learning the saying, not only reading it:
   - Speed: the saying can be heard at three quarters or half speed. Clips keep
     their pitch (the browser's own time-stretch), so slower is not deeper.
   - Loop: the reading starts again after a pause until it is stopped, which
     is how a line is learned by ear.
   - English too: after the saying, a breath, then its meaning in English —
     how a person would teach it, rather than two recordings pressed together.
   - Share: the share card (qow-card.jsx) — the saying as an image in three
     sizes and six palettes — with the plain text one press away.
   A clip that will not play says so and offers the button again; it never
   leaves the control looking like it is working.
   ========================================================================== */

const QOW_LANG = { hausa: "Hausa", igbo: "Igbo", yoruba: "Yorùbá" };
const QOW_NATIVE = {
  hausa:  { riddle: "Kacici-kacici", proverb: "Karin magana" },
  igbo:   { riddle: "Gwam gwam gwam", proverb: "Ilụ" },
  yoruba: { riddle: "Àlọ́", proverb: "Òwe" },
};
const QOW_KIND = { riddle: "Riddle", proverb: "Proverb", quote: "Quote" };
/* The speeds offered, and how the status line names each. */
const QOW_RATES = [[1, "1×", ""], [0.75, "0.75×", "slower"], [0.5, "0.5×", "at half speed"]];
const QOW_GAP_MS = 700;      // between the saying and its English
const QOW_LOOP_MS = 1600;    // between one reading and the next, when looping
const QOW_TTS_RATE = 0.9;    // the browser voice's own pace before any slowing

function qowBrowserVoice(code) {
  try {
    if (!code || !window.speechSynthesis) return null;
    return speechSynthesis.getVoices().find(v => (v.lang || "").toLowerCase().split(/[-_]/)[0] === code) || null;
  } catch (_) { return null; }
}
function qowRead(key, fallback) { try { const v = localStorage.getItem(key); return v === null ? fallback : v; } catch (_) { return fallback; } }
function qowWrite(key, v) { try { localStorage.setItem(key, String(v)); } catch (_) {} }
/** A stored speed, or 1 when it is missing or not one we offer. */
function qowStoredRate() { const r = parseFloat(qowRead("ngg_qow_rate", "1")); return QOW_RATES.some(x => x[0] === r) ? r : 1; }

/* `variant`: "page" is the home page's full-bleed section; "community" is the
   same component as a card at the top of the Community's Today feed. One
   component, so the player, the reveals and the share card cannot drift
   between the two — only the housing differs, and that is CSS (.qow-cm). */
function QuoteOfWeek({ variant = "page" } = {}) {
  const idp = variant === "community" ? "qow-cm" : "qow";
  const [d, setD] = React.useState(null);
  const [reveal, setReveal] = React.useState(false);
  const [open, setOpen] = React.useState(false);
  // "" (idle) | "native" | "gap" | "english" | "again" — which part of the reading is on.
  const [phase, setPhase] = React.useState("");
  const [progress, setProgress] = React.useState(0);
  const [withEn, setWithEn] = React.useState(() => qowRead("ngg_qow_en", "1") !== "0");
  const [rate, setRate] = React.useState(qowStoredRate);
  const [loop, setLoop] = React.useState(false);
  const [note, setNote] = React.useState("");          // a one-off message: copied, failed
  const [bVoice, setBVoice] = React.useState(null);
  const [sharing, setSharing] = React.useState(false);
  // The home's player (variant "home") also has: a riddle's English held back until asked
  // for, one word heard on its own, and a copied tick.
  const [hideTr, setHideTr] = React.useState(null);
  const [word, setWord] = React.useState(null);        // { i, l: "n"|"e" } while one word is spoken
  const [copied, setCopied] = React.useState(false);
  const [focused, setFocused] = React.useState(false);
  const [enVoice, setEnVoice] = React.useState(null);
  const ttsTick = React.useRef(0);
  const nativeRef = React.useRef(null);
  const enRef = React.useRef(null);
  const timer = React.useRef(0);
  const noteTimer = React.useRef(0);
  // The latest settings, for callbacks that outlive the render that made them (audio events, timers).
  const live = React.useRef({});
  live.current = { rate, loop, withEn };

  React.useEffect(() => {
    let alive = true;
    NGGApi.public.wisdomWeek().then(r => { if (alive && r && r.saying) setD(r); }).catch(() => {});
    return () => { alive = false; clearTimeout(timer.current); clearTimeout(noteTimer.current); clearInterval(ttsTick.current); };
  }, []);
  const s = d && d.saying;
  React.useEffect(() => {
    if (!s || s.audioUrl || !window.speechSynthesis) return undefined;
    const pick = () => setBVoice(qowBrowserVoice(s.langCode));
    pick();
    speechSynthesis.addEventListener("voiceschanged", pick);
    return () => { speechSynthesis.removeEventListener("voiceschanged", pick); try { speechSynthesis.cancel(); } catch (_) {} };
  }, [s]);
  React.useEffect(() => {
    if (variant !== "home" || !window.speechSynthesis) return undefined;
    const pick = () => { setEnVoice(qowBrowserVoice("en")); if (s && s.audioUrl) setBVoice(qowBrowserVoice(s.langCode)); };
    pick();
    speechSynthesis.addEventListener("voiceschanged", pick);
    return () => speechSynthesis.removeEventListener("voiceschanged", pick);
  }, [variant, s]);
  // A speed chosen mid-reading applies to the clip that is playing, at once.
  React.useEffect(() => {
    [nativeRef.current, enRef.current].forEach(a => { if (a) { a.playbackRate = rate; a.preservesPitch = true; } });
  }, [rate, s]);
  if (!s) return null;

  const lang = QOW_LANG[s.language] || "";
  const hasEn = !!(s.audioUrl && s.audioUrlEn);
  const canListen = !!(s.audioUrl || bVoice);
  const playing = phase !== "";

  const say = (text) => { clearTimeout(noteTimer.current); setNote(text); noteTimer.current = setTimeout(() => setNote(""), 4000); };
  const stop = () => {
    clearTimeout(timer.current);
    [nativeRef.current, enRef.current].forEach(a => { if (a) { a.pause(); a.currentTime = 0; } });
    try { window.speechSynthesis && speechSynthesis.cancel(); } catch (_) {}
    clearInterval(ttsTick.current);
    setPhase(""); setProgress(0); setWord(null);
  };
  const failed = () => { stop(); say("It didn’t play. Try again."); };
  const playClip = (a, p) => {
    if (!a) return failed();
    setPhase(p); setProgress(0);
    a.currentTime = 0; a.playbackRate = live.current.rate; a.preservesPitch = true;
    a.play().catch(failed);
  };
  const speak = () => {
    try { speechSynthesis.cancel(); } catch (_) {}
    const u = new SpeechSynthesisUtterance(s.text);
    u.voice = bVoice; u.lang = bVoice.lang; u.rate = QOW_TTS_RATE * live.current.rate;
    u.onend = () => { clearInterval(ttsTick.current); finished(); };
    u.onerror = e => { if (e && e.error !== "interrupted" && e.error !== "canceled") failed(); };
    setPhase("native"); setProgress(0);
    tickFor(s.text, live.current.rate);
    speechSynthesis.speak(u);
  };
  /* The browser voice reports no position, so the words follow an estimate of
     its pace (85ms a letter at 1×) — near enough to light the word being said. */
  const tickFor = (text, r) => {
    clearInterval(ttsTick.current);
    const t0 = Date.now(), est = Math.max(700, text.length * 85 / (r || 1));
    ttsTick.current = setInterval(() => setProgress(Math.min(1, (Date.now() - t0) / est)), 100);
  };
  const start = () => { if (s.audioUrl) playClip(nativeRef.current, "native"); else speak(); };
  // The end of one whole reading: start again after a pause when looping, else rest.
  const finished = () => {
    if (live.current.loop) { setPhase("again"); setProgress(1); timer.current = setTimeout(start, QOW_LOOP_MS); }
    else stop();
  };
  const nativeEnded = () => {
    if (hasEn && live.current.withEn) { setPhase("gap"); setProgress(1); timer.current = setTimeout(() => playClip(enRef.current, "english"), QOW_GAP_MS); }
    else finished();
  };
  const toggle = () => { if (playing) stop(); else { setNote(""); start(); } };

  const chooseRate = (r) => {
    setRate(r); qowWrite("ngg_qow_rate", r);
    // The browser voice cannot change pace mid-sentence, so the line starts again at the new one.
    if (!s.audioUrl && phase === "native") { live.current.rate = r; speak(); }
  };
  const onRateKey = (e, i) => {
    const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
    if (!step) return;
    e.preventDefault();
    const next = QOW_RATES[(i + step + QOW_RATES.length) % QOW_RATES.length][0];
    chooseRate(next);
    const el = e.currentTarget.parentNode.querySelector('[data-rate="' + next + '"]');
    if (el) el.focus();
  };
  const toggleEn = () => {
    const v = !withEn; setWithEn(v); qowWrite("ngg_qow_en", v ? "1" : "0");
    if (!v && (phase === "english" || phase === "gap")) finished();
  };
  const toggleLoop = () => {
    const v = !loop; setLoop(v);
    if (!v && phase === "again") stop();
  };
  /* Share opens the share card (qow-card.jsx): the saying as an image in the
     handoff's three sizes and six palettes, with the text — saying, its
     English, and the link — still one press away for a plain-text share. */
  const shareText = [s.text, s.translation ? "“" + s.translation + "”" : "", "— " + lang + " " + (QOW_KIND[s.kind] || "").toLowerCase() + ", Quote of the week at Next Generation Genius", window.location.origin + "/"].filter(Boolean).join("\n");
  const share = () => setSharing(true);
  const onTime = (e) => { const a = e.currentTarget; setProgress(a.duration ? a.currentTime / a.duration : 0); };

  const native = (QOW_NATIVE[s.language] || {})[s.kind];
  const week = d.week ? fmtDayMonth(d.week + "T12:00:00") : "";
  const pace = (QOW_RATES.find(x => x[0] === rate) || QOW_RATES[0])[2];
  const R = 26, C = 2 * Math.PI * R;
  const status = note
    || (phase === "english" ? "In English…" : phase === "gap" ? "…" : phase === "again" ? "Again in a moment…"
      : phase === "native" ? "In " + lang + (pace ? ", " + pace : "") + "…"
      : "Hear it in " + lang + (pace ? " " + pace : "") + (hasEn && withEn ? ", then English" : ""));

  if (variant === "home") return qowHome();

  /* ---- variant "home": the home page's light player, to the v9 design ----
     Same saying, same clips, same speeds, loop, English-after and share card as
     the other variants; only the housing differs. A word can be heard on its
     own only where this browser has a voice for that language — otherwise the
     words are plain text and the hint is not offered. */
  function qowHome() {
    const tr = s.translation || "";
    const riddleTr = hideTr === null ? (s.kind === "riddle") : hideTr;
    const enVoiceOk = !!enVoice;
    const nVoiceOk = !!bVoice;
    const sayWord = (t, code, voice, i, l) => {
      try { speechSynthesis.cancel(); } catch (_) {}
      [nativeRef.current, enRef.current].forEach(a => { if (a) { a.pause(); } });
      clearTimeout(timer.current); clearInterval(ttsTick.current);
      const u = new SpeechSynthesisUtterance(t);
      u.voice = voice; u.lang = voice.lang; u.rate = QOW_TTS_RATE * live.current.rate;
      u.onend = u.onerror = () => { setWord(null); setPhase(""); setProgress(0); };
      setWord({ i, l }); setPhase("word"); setProgress(0);
      speechSynthesis.speak(u);
    };
    const words = (text, l) => {
      const ws = text.split(" ").filter(Boolean), N = ws.length;
      const act = (l === "n" && phase === "native") || (l === "e" && phase === "english");
      const cur = act ? Math.min(N - 1, Math.floor(progress * N)) : (word && word.l === l ? word.i : -1);
      const other = (playing && !act && phase !== "word") || (phase === "word" && (!word || word.l !== l));
      const voice = l === "n" ? (nVoiceOk ? bVoice : null) : (enVoiceOk ? enVoice : null);
      return ws.map((t, i) => {
        const ahead = act && i > cur, now = i === cur;
        const cls = "qwh-w" + (other ? " is-other" : ahead ? " is-ahead" : phase === "word" && !now ? " is-dim" : "") + (now ? " is-now" : "") + (l === "e" && !act ? " is-soft" : "");
        if (!voice) return <span key={i} className={cls}>{t}<span className="qwh-u" aria-hidden="true"/></span>;
        const clean = l === "e" ? t.replace(/[.,!?:;“”"]/g, "") : t;
        return (
          <button key={i} type="button" className={cls} title={"Hear “" + t + "”"} aria-label={t + ", hear this word"}
                  onClick={() => sayWord(clean, l === "n" ? s.langCode : "en", voice, i, l)}>
            {t}<span className="qwh-u" aria-hidden="true"/>
          </button>
        );
      });
    };
    const copy = () => {
      const t = s.text + (tr ? "\n" + tr : "") + "\n— Quote of the week, Next Generation Genius";
      const ok = () => { setCopied(true); clearTimeout(noteTimer.current); noteTimer.current = setTimeout(() => setCopied(false), 1800); };
      const legacy = () => { try { const ta = document.createElement("textarea"); ta.value = t; ta.className = "sr-only"; document.body.appendChild(ta); ta.select(); const r = document.execCommand("copy"); ta.remove(); if (r) ok(); else say("Couldn’t copy. Select the text instead."); } catch (_) { say("Couldn’t copy. Select the text instead."); } };
      try { if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(t).then(ok).catch(legacy); else legacy(); } catch (_) { legacy(); }
    };
    const onKey = (e) => {
      if ((e.key === " " || e.key === "k") && !/INPUT|TEXTAREA|BUTTON|SELECT/.test(e.target.tagName)) {
        e.preventDefault(); if (canListen) toggle();
      }
    };
    const nativeKind = native ? " · " + native : "";
    const segs = [{ k: "n", l: lang, pct: phase === "native" ? progress * 100 : (phase === "gap" || phase === "english") ? 100 : 0, on: phase === "native" }]
      .concat(hasEn && withEn ? [{ k: "e", l: "English", pct: phase === "english" ? progress * 100 : 0, on: phase === "english" }] : []);
    const anyVoice = nVoiceOk || enVoiceOk;
    const hasExtras = (s.kind === "riddle" && s.answer) || s.meaning;
    return (
      <section id="qow" className={"qwh qwh-" + s.language + (playing && phase !== "word" ? " is-playing" : "")} aria-labelledby="qow-h" tabIndex={-1}
               onKeyDown={onKey} onFocus={() => setFocused(true)} onBlur={e => { if (!e.currentTarget.contains(e.relatedTarget)) setFocused(false); }}>
        <div className="qwh-glow" aria-hidden="true"/>
        <div className="qwh-in" data-rev="1">
          <div className="qwh-head">
            <span className="qwh-tags">
              <span id="qow-h" className="qwh-h">Quote of the week</span>
              <span className="qwh-tag"><span className="qwh-dot" aria-hidden="true"/>{lang}{nativeKind}<span className="qwh-tag-en">{QOW_KIND[s.kind] || ""}</span></span>
            </span>
            {week && <span className="qwh-week">Week of {week}</span>}
          </div>
          <blockquote className="qwh-quote">
            <p lang={s.langCode} className="qwh-text">{words(s.text, "n")}</p>
            {tr && !riddleTr && <p lang="en" className="qwh-tr">{words(tr, "e")}</p>}
            {tr && riddleTr && <button type="button" className="qwh-guess" onClick={() => setHideTr(false)}>Guess first, then show the English</button>}
            {anyVoice && <span className="qwh-hint">Tap any word to hear it on its own</span>}
          </blockquote>
          <div className="qwh-ctl">
            <div className="qwh-bar" role="toolbar" aria-label="Listening controls">
              {canListen && <>
                <button type="button" className="qwh-play" onClick={toggle} aria-pressed={playing && phase !== "word"} aria-keyshortcuts="Space"
                        aria-label={(playing ? "Stop" : "Listen to") + " the " + lang}>
                  <i className={playing ? "ph-fill ph-stop" : "ph-fill ph-play"} aria-hidden="true"/>
                </button>
                <span className="qwh-stat">
                  <span className="qwh-status" aria-live="polite">{status}</span>
                  <span className="qwh-segs" aria-hidden="true">
                    {segs.map(g => <span key={g.k} className={"qwh-seg qwh-seg-" + g.k + (g.on ? " is-on" : "")}><span className="qwh-fill" style={{ width: g.pct + "%" }}/></span>)}
                  </span>
                </span>
                <button type="button" className={"qwh-ib qwh-loop" + (loop ? " is-on" : "")} onClick={toggleLoop} aria-pressed={loop}
                        aria-label="Loop the saying" title={loop ? "Looping — press to stop" : "Loop"}>
                  <i className="ph ph-repeat" aria-hidden="true"/>
                </button>
                <div className="qwh-rates" role="radiogroup" aria-label="Speed">
                  {QOW_RATES.map(([r, label], i) => (
                    <button key={r} type="button" role="radio" data-rate={r} aria-checked={rate === r} tabIndex={rate === r ? 0 : -1}
                            className={"qwh-rate" + (rate === r ? " is-on" : "")} title={r === 1 ? "Normal speed" : "Slower"}
                            onClick={() => chooseRate(r)} onKeyDown={e => onRateKey(e, i)}>{label}</button>
                  ))}
                </div>
                <span className="qwh-sep" aria-hidden="true"/>
              </>}
              {!canListen && note && <span className="qwh-status" aria-live="polite">{note}</span>}
              {hasEn && <button type="button" className={"qwh-ib qwh-en" + (withEn ? " is-on" : "")} aria-pressed={withEn} onClick={toggleEn} title="Play the English after">
                <i className={withEn ? "ph-fill ph-check-circle" : "ph ph-circle"} aria-hidden="true"/><span className="qwh-en-l">English after</span><span className="qwh-en-s">EN</span>
              </button>}
              <button type="button" className="qwh-ib" onClick={copy} aria-label={copied ? "Copied" : "Copy the saying"} title="Copy">
                <i className={copied ? "ph-bold ph-check qwh-ok" : "ph ph-copy"} aria-hidden="true"/>
              </button>
              <button type="button" className="qwh-ib" onClick={share} aria-haspopup="dialog" aria-label="Share this saying" title="Share">
                <i className="ph ph-share-network" aria-hidden="true"/>
              </button>
            </div>
            {focused && canListen && <span className="qwh-kbd" aria-hidden="true">Press Space to play or stop</span>}
          </div>
          {hasExtras && (
            <div className={"qwh-extras" + ((s.kind === "riddle" && s.answer) && s.meaning ? " is-two" : "")}>
              {s.kind === "riddle" && s.answer && (
                <div className="qwh-card">
                  <button type="button" className="qwh-cardb" aria-expanded={reveal} aria-controls="qow-ans" onClick={() => setReveal(v => !v)}>
                    <i className="ph ph-lightbulb qwh-ci" aria-hidden="true"/><span>{reveal ? "Hide the answer" : "Reveal the answer"}</span>
                    <i className={reveal ? "ph ph-caret-up" : "ph ph-caret-down"} aria-hidden="true"/>
                  </button>
                  {reveal && <div id="qow-ans" className="qwh-ans"><b lang={s.langCode}>{s.answer}</b>{s.answerTranslation && <span>{s.answerTranslation}</span>}</div>}
                </div>
              )}
              {s.meaning && (
                <div className="qwh-card">
                  <button type="button" className="qwh-cardb" aria-expanded={open} aria-controls="qow-meaning" onClick={() => setOpen(v => !v)}>
                    <i className="ph ph-book-open-text qwh-ci" aria-hidden="true"/><span>What it means</span>
                    <i className={open ? "ph ph-caret-up" : "ph ph-caret-down"} aria-hidden="true"/>
                  </button>
                  {open && <p id="qow-meaning" className="qwh-mean">{s.meaning}</p>}
                </div>
              )}
            </div>
          )}
          {s.audioUrl && <audio ref={nativeRef} src={s.audioUrl} preload="none" onEnded={nativeEnded} onError={() => phase && failed()} onTimeUpdate={e => phase === "native" && onTime(e)}/>}
          {hasEn && <audio ref={enRef} src={s.audioUrlEn} preload="none" onEnded={finished} onError={() => phase && failed()} onTimeUpdate={e => phase === "english" && onTime(e)}/>}
          {sharing && <QowShareSheet saying={s} weekYmd={d.week} shareText={shareText} onClose={() => setSharing(false)}/>}
        </div>
      </section>
    );
  }

  return (
    <section className={"qow qow-" + s.language + (variant === "community" ? " qow-cm" : "")} aria-labelledby={idp + "-h"}>
      <div className="qow-inner">
        <div className="qow-head">
          <span className="qow-eyebrow" id={idp + "-h"}>Quote of the week{week ? " · from " + week : ""}</span>
          <span className="qow-tag">{lang}{native ? " · " + native : ""} <span className="qow-tag-en">{QOW_KIND[s.kind] || ""}</span></span>
        </div>
        <blockquote className="qow-quote" lang={s.langCode}>
          <p className={"qow-text" + (phase === "native" ? " is-speaking" : "")}>{s.text}</p>
          {s.translation && <p className={"qow-tr" + (phase === "english" ? " is-speaking" : "")} lang="en">{s.translation}</p>}
        </blockquote>

        <div className="qow-actions">
          {canListen && (
            <div className="qow-player">
              <button type="button" className={"qow-play" + (playing ? " is-on" : "")} onClick={toggle}
                      aria-pressed={playing} aria-label={(playing ? "Stop" : "Listen to") + " the " + lang}>
                <svg viewBox="0 0 60 60" aria-hidden="true" className="qow-ring">
                  <circle cx="30" cy="30" r={R} className="qow-ring-fg" strokeDasharray={C} strokeDashoffset={C * (1 - progress)}/>
                </svg>
                <span className={"qow-play-ico" + (playing ? " is-stop" : "")} aria-hidden="true"/>
              </button>
              <div className="qow-player-side">
                <span className="qow-listen" aria-live="polite">{status}</span>
                <div className="qow-opts">
                  <div className="qow-speed" role="radiogroup" aria-label="Speed">
                    {QOW_RATES.map(([r, label], i) => (
                      <button key={r} type="button" role="radio" data-rate={r} aria-checked={rate === r} tabIndex={rate === r ? 0 : -1}
                              className={"qow-speed-opt" + (rate === r ? " is-on" : "")} onClick={() => chooseRate(r)} onKeyDown={e => onRateKey(e, i)}>
                        {label}
                      </button>
                    ))}
                  </div>
                  <button type="button" className={"qow-chip" + (loop ? " is-on" : "")} aria-pressed={loop} onClick={toggleLoop}>Loop</button>
                  {hasEn && <button type="button" className={"qow-chip qow-entoggle" + (withEn ? " is-on" : "")} aria-pressed={withEn} onClick={toggleEn}>English too</button>}
                </div>
              </div>
            </div>
          )}
          {!canListen && note && <span className="qow-listen" aria-live="polite">{note}</span>}
          <span className="qow-spacer"/>
          <div className="qow-btns">
            {s.kind === "riddle" && s.answer && (
              <button type="button" className={"qow-btn" + (reveal ? " is-on" : "")} aria-pressed={reveal} onClick={() => setReveal(v => !v)}>
                {reveal ? "Hide answer" : "Reveal the answer"}
              </button>
            )}
            {s.meaning && (
              <button type="button" className={"qow-btn" + (open ? " is-on" : "")} aria-expanded={open} aria-controls={idp + "-meaning"} onClick={() => setOpen(v => !v)}>
                {open ? "Close" : "What it means"}
              </button>
            )}
            <button type="button" className="qow-btn qow-share" aria-haspopup="dialog" onClick={share}>Share</button>
          </div>
        </div>

        <div className="qow-reveals" aria-live="polite">
          {reveal && s.answer && (
            <div className="qow-answer">
              <span className="qow-k">Answer</span>
              <span className="qow-a" lang={s.langCode}>{s.answer}</span>
              {s.answerTranslation && <span className="qow-a-en">{s.answerTranslation}</span>}
            </div>
          )}
          {open && <p className="qow-meaning" id={idp + "-meaning"}><span className="qow-k">Deeper meaning</span>{s.meaning}</p>}
        </div>
        {s.audioUrl && <audio ref={nativeRef} src={s.audioUrl} preload="none" onEnded={nativeEnded} onError={() => phase && failed()} onTimeUpdate={e => phase === "native" && onTime(e)}/>}
        {sharing && <QowShareSheet saying={s} weekYmd={d.week} shareText={shareText} onClose={() => setSharing(false)}/>}
        {hasEn && <audio ref={enRef} src={s.audioUrlEn} preload="none" onEnded={finished} onError={() => phase && failed()} onTimeUpdate={e => phase === "english" && onTime(e)}/>}
      </div>
    </section>
  );
}
