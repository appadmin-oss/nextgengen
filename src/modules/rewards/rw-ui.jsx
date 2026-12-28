/* ============================================================================================================
   NGG REWARDS — the screens (docs/design/REWARDS.md; owner, 28 Dec 2026: "Make the NGG portal like Duolingo +
   Google + Apple designers would … adopt the gift and prize/award motivation of Duolingo").

   One XP for the whole portal (domain/rewards.php), and what is drawn from it:
     RwTodayStrip    on Today, above the next step: the pet, the streak, today's XP against the goal, the rank.
                     Quiet on purpose: the next step keeps the screen's one filled button (TODAY-ARENA.md).
     RwQuests        Today's three quests, and the chest they open.
     RwLeagueRow     Today's one line about the league, to the League page.
     RwLeaguePage    Today → League: this week's group (member IDs only, the pet beside each) and the session's
                     standings, the end-of-session prizes go by.
     RwRecords       Me's profile: longest streak, total XP, rank and league.
     RwShowcase      Me's profile: up to three pinned achievements (RwMedalSheet pins and unpins).
     RwAchievementsPage  Me → Achievements: the closest first, then Earned | Not yet as a grid of medals.
     RwMoment        a celebration, once: a new rank, a streak milestone, last week's league result.
   The medals, rank insignia, league emblems and the chest are drawn here once (SVG), coloured by the rewards
   tokens (--rw-*, styles-app.css "@ngg-rewards"): the one bright thing on these screens, as the card is in the
   studios. Every one of them is also text; nothing is known only from a picture.
   ============================================================================================================ */

const RW_FAMILY_SAY = { habit: "Habit", effort: "Effort", club: "The Club", learn: "Learning", skill: "Skill", league: "Leagues" };
const RW_RANK_LINE = ["Where everyone starts", "Out exploring", "Learning in earnest", "Getting things done", "Finding the way",
  "Lighting the way for others", "At the front", "The top of NGG"];

/* ── One store for the rewards home, shared by the strip, the quests and the league row ───────────────────── */
const RW_STORE = { d: null, err: null, busy: false, at: 0, subs: new Set() };
function rwApi() { return typeof NGGApi !== "undefined" && NGGApi.member && NGGApi.member.rewards; }
function rwEmit() { RW_STORE.subs.forEach(f => { try { f(); } catch (_) {} }); }
function rwLoad() {
  const api = rwApi();
  if (!api || RW_STORE.busy) return;
  RW_STORE.busy = true;
  Promise.resolve().then(() => api.home()).then(r => {
    RW_STORE.busy = false; RW_STORE.at = Date.now();
    if (r && r.ok !== false) { RW_STORE.d = r; RW_STORE.err = null; } else RW_STORE.err = (r && r.error) || "load_failed";
    rwEmit();
  }).catch(e => { RW_STORE.busy = false; RW_STORE.at = Date.now(); RW_STORE.err = (e && (e.code || e.message)) || "network"; rwEmit(); });
}
function useRw() {
  const [, tick] = React.useState(0);
  React.useEffect(() => {
    const f = () => tick(n => n + 1);
    RW_STORE.subs.add(f);
    if (!RW_STORE.d || Date.now() - RW_STORE.at > 60e3) rwLoad();
    return () => { RW_STORE.subs.delete(f); };
  }, []);
  return RW_STORE;
}

/* ── Drawings ────────────────────────────────────────────────────────────────────────────────────────────── */

/** The metal of a level: bronze, silver, gold, then the top level's own. */
function rwMetal(level, levels) {
  if (!level) return "none";
  if (level >= levels) return "top";
  const f = level / levels;
  return f >= 0.66 ? "gold" : f >= 0.33 ? "silver" : "bronze";
}

/** An achievement medal: a shield in the level's metal, the family's colour inside, its icon, the level on a ribbon. */
function RwMedal({ icon, family, level, levels, size }) {
  const id = "rwm" + React.useId().replace(/[^a-z0-9]/gi, "");
  const metal = rwMetal(level, levels), px = size || 64;
  return <span className={"rw-medal rw-f-" + family + " rw-m-" + metal + (level ? "" : " is-locked")} style={{ width: px + "px" }} aria-hidden="true">
    <svg viewBox="0 0 64 72" width={px} height={Math.round(px * 72 / 64)}>
      <defs>
        <linearGradient id={id + "r"} x1="0" y1="0" x2="0" y2="1"><stop className="rw-ring-1" offset="0"/><stop className="rw-ring-2" offset="1"/></linearGradient>
        <radialGradient id={id + "c"} cx=".35" cy=".3" r=".8"><stop className="rw-core-1" offset="0"/><stop className="rw-core-2" offset="1"/></radialGradient>
      </defs>
      <path d="M32 2 L58 12 Q60 13 60 16 L60 36 Q60 54 32 68 Q4 54 4 36 L4 16 Q4 13 6 12 Z" fill={"url(#" + id + "r)"}/>
      <path d="M32 8 L53 16 L53 36 Q53 50 32 61 Q11 50 11 36 L11 16 Z" fill={"url(#" + id + "c)"}/>
      <path d="M14 18 L32 11 L50 18 L50 24 Q32 17 14 24 Z" className="rw-gloss"/>
    </svg>
    <i className={"ph-fill ph-" + icon}/>
    {level ? <b className="rw-medal-lv">{level}</b> : null}
  </span>;
}

/** A rank's insignia: chevrons for the first three ranks, stars for the next three, a laurel, then a crown. */
function RwRankEmblem({ no, size }) {
  const id = "rwr" + React.useId().replace(/[^a-z0-9]/gi, "");
  const px = size || 40, band = no >= 7 ? "top" : no >= 5 ? "gold" : no >= 3 ? "silver" : "bronze";
  const chev = no <= 2 ? no + 1 : 0, stars = no >= 3 && no <= 5 ? no - 2 : 0;
  const star = (cx, cy, r) => { const p = []; for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, rr = i % 2 ? r * 0.45 : r; p.push((cx + rr * Math.cos(a)).toFixed(1) + "," + (cy + rr * Math.sin(a)).toFixed(1)); } return p.join(" "); };
  return <span className={"rw-rank rw-m-" + band} style={{ width: px + "px" }} aria-hidden="true">
    <svg viewBox="0 0 48 48" width={px} height={px}>
      <defs><linearGradient id={id} x1="0" y1="0" x2="0" y2="1"><stop className="rw-ring-1" offset="0"/><stop className="rw-ring-2" offset="1"/></linearGradient></defs>
      <path d="M24 2 L44 10 L44 26 Q44 40 24 46 Q4 40 4 26 L4 10 Z" fill={"url(#" + id + ")"}/>
      <path d="M24 6 L40 12.5 L40 26 Q40 37 24 42 Q8 37 8 26 L8 12.5 Z" className="rw-rank-core"/>
      {Array.from({ length: chev }, (_, i) => <path key={i} d={"M13 " + (30 - i * 7) + " L24 " + (24 - i * 7) + " L35 " + (30 - i * 7)} className="rw-rank-mark is-line"/>)}
      {stars === 1 ? <polygon points={star(24, 25, 9)} className="rw-rank-mark"/> : null}
      {stars === 2 ? <><polygon points={star(17, 25, 6.5)} className="rw-rank-mark"/><polygon points={star(31, 25, 6.5)} className="rw-rank-mark"/></> : null}
      {stars === 3 ? <><polygon points={star(24, 19, 6)} className="rw-rank-mark"/><polygon points={star(15.5, 30, 5.5)} className="rw-rank-mark"/><polygon points={star(32.5, 30, 5.5)} className="rw-rank-mark"/></> : null}
      {no === 6 ? <><path d="M14 33 Q11 22 17 14 M34 33 Q37 22 31 14" className="rw-rank-mark is-line"/><polygon points={star(24, 23, 7)} className="rw-rank-mark"/></> : null}
      {no >= 7 ? <path d="M13 31 L13 18 L18.5 24 L24 15 L29.5 24 L35 18 L35 31 Z" className="rw-rank-mark"/> : null}
    </svg>
  </span>;
}

/** A league's emblem: a cut gem in the league's colour. */
function RwTierEmblem({ tier, size, locked }) {
  const id = "rwt" + React.useId().replace(/[^a-z0-9]/gi, "");
  const px = size || 44;
  return <span className={"rw-tier rw-t-" + tier + (locked ? " is-locked" : "")} style={{ width: px + "px" }} aria-hidden="true">
    <svg viewBox="0 0 48 52" width={px} height={Math.round(px * 52 / 48)}>
      <defs><linearGradient id={id} x1="0" y1="0" x2="1" y2="1"><stop className="rw-gem-1" offset="0"/><stop className="rw-gem-2" offset="1"/></linearGradient></defs>
      <path d="M24 2 L44 14 L44 38 L24 50 L4 38 L4 14 Z" fill={"url(#" + id + ")"}/>
      <path d="M24 2 L24 26 L4 14 Z M24 26 L44 14 L44 38 Z" className="rw-gem-hi"/>
      <path d="M24 26 L24 50 L4 38 Z" className="rw-gem-lo"/>
      <text x="24" y="31" textAnchor="middle" className="rw-gem-n">{tier}</text>
    </svg>
  </span>;
}

/** The chest: closed, ready (it wobbles, unless motion is reduced), or open with its light. */
function RwChest({ state, size }) {
  const px = size || 56;
  return <span className={"rw-chest is-" + (state || "closed")} style={{ width: px + "px" }} aria-hidden="true">
    <svg viewBox="0 0 64 56" width={px} height={Math.round(px * 56 / 64)}>
      {state === "open" ? <path d="M32 26 L8 0 L56 0 Z" className="rw-chest-glow"/> : null}
      <rect x="6" y="26" width="52" height="26" rx="4" className="rw-chest-box"/>
      <rect x="6" y="34" width="52" height="5" className="rw-chest-band"/>
      <g className="rw-chest-lid"><path d="M6 26 L6 18 Q6 8 32 8 Q58 8 58 18 L58 26 Z" className="rw-chest-box"/>
        <rect x="6" y="21" width="52" height="5" className="rw-chest-band"/></g>
      <rect x="27" y="28" width="10" height="12" rx="2" className="rw-chest-lock"/>
    </svg>
  </span>;
}

/** A pet's face for a list row (a small picture, not the animated pet): a member's own animal, or an egg. */
function RwPetAvatar({ species, size }) {
  const px = size || 36;
  return species ? <img className="rw-avatar" src={"/assets/pets/avatar/" + species + ".webp"} alt="" width={px} height={px} loading="lazy"/>
    : <span className="rw-avatar is-egg" style={{ width: px + "px", height: px + "px" }} aria-hidden="true"><i className="ph ph-egg"/></span>;
}

/** Today's XP against the daily goal, as a ring. */
function RwRing({ value, goal, size }) {
  const px = size || 40, r = 16, c = 2 * Math.PI * r, f = Math.max(0, Math.min(1, goal ? value / goal : 0));
  return <svg className={"rw-ring" + (f >= 1 ? " is-done" : "")} viewBox="0 0 40 40" width={px} height={px} aria-hidden="true">
    <circle cx="20" cy="20" r={r} className="rw-ring-track"/>
    <circle cx="20" cy="20" r={r} className="rw-ring-fill" strokeDasharray={c.toFixed(1)} strokeDashoffset={(c * (1 - f)).toFixed(1)} transform="rotate(-90 20 20)"/>
    {f >= 1 ? <path d="M13 20.5 L18 25 L27 15" className="rw-ring-tick"/> : null}
  </svg>;
}

/* ── Today ───────────────────────────────────────────────────────────────────────────────────────────────── */

function rwGo(path) { if (typeof nggGo === "function") nggGo(path); else location.assign(path); }

/** The strip at the top of Today. Each part opens what it is about; nothing here is the screen's main action. */
function RwTodayStrip() {
  const S = useRw(), d = S.d;
  const [sheet, setSheet] = React.useState(null);
  if (!d) return S.err ? null : <div className="rw-strip is-loading" aria-busy="true" aria-label="Loading your streak and rank"/>;
  const pet = d.pet && d.pet.animal, s = d.streak, r = d.rank, t = d.today;
  const next = r.next;
  return <>
    <div className="rw-strip-wrap"><div className="rw-strip" role="group" aria-label="Your progress today">
      <button type="button" className="rw-strip-pet" onClick={() => pet ? setSheet("pet") : rwGo("/learn/pet")} aria-label={pet ? "Your pet, " + (pet.name || pet.speciesName) : "Choose your pet"}>
        <RwPetAvatar species={pet ? pet.species : ""} size={56}/>
        {d.pet.wear ? <span className="rw-strip-wear" aria-hidden="true"><i className={"ph-fill " + (RW_ITEM_ICON[d.pet.wear] || "ph-sparkle")}/></span> : null}
      </button>
      <button type="button" className={"rw-chip" + (s.atRisk ? " is-risk" : s.todayDone ? " is-lit" : "")} onClick={() => setSheet("streak")}
        aria-label={s.current + " day streak" + (s.todayDone ? ", today done" : s.atRisk ? ", earn XP today to keep it" : "")}>
        <i className={(s.current ? "ph-fill" : "ph") + " ph-flame rw-chip-ic is-flame"} aria-hidden="true"/>
        <span><b>{s.current}</b><small>{s.current === 1 ? "day streak" : "day streak"}</small></span>
      </button>
      <div className="rw-chip" role="img" aria-label={t.xp + " of " + t.goal + " XP today"}>
        <RwRing value={t.xp} goal={t.goal} size={36}/>
        <span><b>{t.xp}</b><small>of {t.goal} XP today</small></span>
      </div>
      <button type="button" className="rw-chip" onClick={() => setSheet("rank")} aria-label={"Rank: " + r.name + (next ? ". " + next.done + " of " + next.of + " done for " + next.name : "")}>
        <RwRankEmblem no={r.no} size={34}/>
        <span><b>{r.name}</b><small>{next ? next.done + " of " + next.of + " for " + next.name : "Top rank"}</small></span>
      </button>
    </div></div>
    {sheet === "pet" ? <RwPetSheet d={d} onClose={() => setSheet(null)}/> : null}
    {sheet === "streak" ? <RwStreakSheet d={d} onClose={() => setSheet(null)}/> : null}
    {sheet === "rank" ? <RwRankSheet d={d} onClose={() => setSheet(null)}/> : null}
    <RwMoments d={d}/>
  </>;
}

const RW_ITEM_ICON = { cap: "ph-graduation-cap", shades: "ph-sunglasses", headphones: "ph-headphones", flower: "ph-flower", bowtie: "ph-bow-tie", crown: "ph-crown" };

/** The pet, moving, and what it can wear: the accessories chests have given. A season's outfit is put aside here so
 *  the child sees the item they choose. */
function RwPetSheet({ d, onClose }) {
  const pet = d.pet.animal, owned = (d.pet.items || []).filter(i => i.owned);
  const [wear, setWear] = React.useState(d.pet.wear || "");
  const put = item => { const v = item === wear ? "" : item; setWear(v);
    Promise.resolve().then(() => rwApi().wear(v)).then(() => { if (RW_STORE.d) { RW_STORE.d.pet.wear = v; rwEmit(); } }).catch(() => {}); };
  return <UiSheet title={pet.name || "Your " + pet.speciesName} onClose={onClose}>
    <div className="rw-pet-stage">{typeof CompanionPet === "function" ? <CompanionPet pet={Object.assign({}, pet, { season: null, greetToday: false })} size={180} wear={wear}/> : <RwPetAvatar species={pet.species} size={120}/>}</div>
    <p className="ui-p">{(pet.name || "Your " + pet.speciesName) + " grows as you keep your streak and finish quests. Chests give things to wear."}</p>
    {owned.length ? <ul className="rw-wardrobe" aria-label="Things to wear">{owned.map(i => <li key={i.key}>
      <button type="button" className={"rw-wear" + (wear === i.key ? " is-on" : "")} aria-pressed={wear === i.key ? "true" : "false"} onClick={() => put(i.key)}>
        <i className={"ph-fill " + (RW_ITEM_ICON[i.key] || "ph-sparkle")} aria-hidden="true"/><span>{i.name}</span></button></li>)}</ul>
      : <p className="ui-meta">Nothing to wear yet. Finish today's quests to open a chest.</p>}
    <UiButton kind="ghost" onClick={() => { onClose(); rwGo("/learn/pet"); }}>Care for {pet.name || "your pet"}</UiButton>
  </UiSheet>;
}

function RwStreakSheet({ d, onClose }) {
  const s = d.streak, wk = d.week || [], names = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
  return <UiSheet title={s.current ? s.current + " day streak" : "Start a streak"} onClose={onClose}>
    <p className="ui-p">{s.todayDone ? "Today is done. Come back tomorrow to keep it going." : s.current ? "Earn any XP today to keep it going." : "Earn any XP today, and tomorrow, and you have a streak."}</p>
    <ol className="rw-week" aria-label="This week">{wk.map((w, i) => <li key={w.day} className={(w.xp ? "is-on" : w.shield ? "is-shield" : "") + (w.today ? " is-today" : "")}>
      <span className="rw-week-dot" aria-hidden="true"><i className={w.xp ? "ph-fill ph-flame" : w.shield ? "ph-fill ph-shield-check" : w.sunday ? "ph ph-moon" : "ph ph-circle"}/></span>
      <small>{names[i]}</small><span className="rw-sr">{w.xp ? w.xp + " XP" : w.shield ? "covered by a shield" : w.future ? "to come" : w.sunday ? "Sunday, rest" : "no XP"}</span>
    </li>)}</ol>
    <UiStats stats={[{ label: "Best streak", value: s.best + (s.best === 1 ? " day" : " days") },
      { label: "Streak shields", value: s.shields + " of " + s.shieldsMax, note: "A shield covers a missed day. Chests give them." }]}/>
    <p className="ui-meta">A Sunday never breaks a streak.</p>
  </UiSheet>;
}

function RwRankSheet({ d, onClose }) {
  const r = d.rank, ranks = d.ranks || [];
  return <UiSheet title={"Rank: " + r.name} onClose={onClose}>
    {r.next ? <>
      <p className="ui-p">To become <b>{r.next.name}</b>:</p>
      <UiCard flush><UiList label={"What " + r.next.name + " needs"} rows={r.next.needs.map(q => ({ id: q.key, icon: q.ok ? "ph-fill ph-check-circle" : "ph ph-circle-dashed", tone: q.ok ? "ok" : "",
        title: q.ok ? q.need.toLocaleString() + " " + q.label : q.left.toLocaleString() + " more " + q.label, meta: q.have.toLocaleString() + " of " + q.need.toLocaleString() }))}/></UiCard>
      {r.next.needs.some(q => q.key === "proofs") ? <p className="ui-meta">A proof of mastery is a certificate, a typing test at 95% or better, or a Lab boss beaten.</p> : null}
    </> : <p className="ui-p">You hold NGG's top rank.</p>}
    <ol className="rw-ladder" aria-label="All ranks">{ranks.map((n, i) => <li key={n} className={i === r.no ? "is-now" : i < r.no ? "is-done" : ""}>
      <RwRankEmblem no={i} size={36}/><span><b>{n}</b><small>{i === r.no ? "You are here" : RW_RANK_LINE[i]}</small></span>
    </li>)}</ol>
    <p className="ui-meta">A rank once reached is yours to keep.</p>
  </UiSheet>;
}

/** Today's quests and the chest they open. */
function RwQuests() {
  const S = useRw(), d = S.d;
  const [open, setOpen] = React.useState(null);
  if (!d) return S.err ? <UiSection title="Today's quests"><UiCard><UiState kind="error" title="Your quests didn't load." onRetry={rwLoad}/></UiCard></UiSection> : null;
  const q = d.quests, chests = d.chests || [];
  return <UiSection title="Today's quests" link={{ label: "League", onClick: () => rwGo("/dashboard/league") }}>
    <UiCard flush>
      <ul className="rw-quests" aria-label="Today's quests">{q.items.map(x => <li key={x.key} className={x.done ? "is-done" : ""}>
        <span className="rw-quest-ic" aria-hidden="true"><i className={x.done ? "ph-fill ph-check-circle" : "ph ph-lightning"}/></span>
        <span className="rw-quest-t"><b>{x.title}</b><UiProgress value={x.have} max={x.need} text={x.have + " / " + x.need} label={x.title}/></span>
      </li>)}</ul>
      <div className={"rw-quest-chest" + (chests.length ? " is-ready" : "")}>
        <RwChest state={chests.length ? "ready" : "closed"} size={52}/>
        <span className="rw-quest-t"><b>{chests.length ? (chests.length === 1 ? "A chest to open" : chests.length + " chests to open") : q.done + " of " + q.of + " quests done"}</b>
          <small>{chests.length ? chests[0].label : "Finish all three to open today's chest."}</small></span>
        {chests.length ? <UiButton onClick={() => setOpen(chests[0])}>Open</UiButton> : null}
      </div>
    </UiCard>
    {open ? <RwChestSheet chest={open} d={d} onClose={() => { setOpen(null); rwLoad(); }}/> : null}
  </UiSection>;
}

/** Opening a chest: it shakes, opens, and shows what it held; an accessory can go straight on the pet. */
function RwChestSheet({ chest, d, onClose }) {
  const [st, setSt] = React.useState({ phase: "shut" });
  const reduce = typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;
  const open = () => {
    setSt({ phase: "opening" });
    Promise.resolve().then(() => rwApi().open(chest.id)).then(r => {
      if (!r || r.ok === false) return setSt({ phase: "error", err: (r && r.error) || "failed" });
      setTimeout(() => setSt({ phase: "open", prize: r.prize }), reduce ? 0 : 700);
    }).catch(() => setSt({ phase: "error" }));
  };
  const wear = item => Promise.resolve().then(() => rwApi().wear(item)).then(() => { if (RW_STORE.d) { RW_STORE.d.pet.wear = item; rwEmit(); } onClose(); });
  const pet = d.pet && d.pet.animal, p = st.prize;
  return <UiSheet title={st.phase === "open" ? "You got" : chest.label} onClose={onClose}
    actions={st.phase === "shut" ? <UiButton kind="primary" onClick={open}>Open the chest</UiButton>
      : st.phase === "open" && p && p.type === "item" && pet ? <><UiButton kind="primary" onClick={() => wear(p.item)}>Put it on {pet.name || "your pet"}</UiButton><UiButton kind="ghost" onClick={onClose}>Later</UiButton></>
      : st.phase === "open" || st.phase === "error" ? <UiButton kind="primary" onClick={onClose}>Done</UiButton> : null}>
    <div className={"rw-reveal is-" + st.phase} aria-live="polite">
      {st.phase !== "open" ? <RwChest state={st.phase === "opening" ? "ready" : "closed"} size={120}/> : null}
      {st.phase === "open" && p ? <>
        {p.type === "item" && pet && typeof CompanionPet === "function" ? <CompanionPet pet={Object.assign({}, pet, { season: null, greetToday: false })} size={150} wear={p.item}/> : null}
        {p.type === "item" && !pet ? <span className="rw-prize-ic" aria-hidden="true"><i className="ph-fill ph-t-shirt"/></span> : null}
        {p.type === "shield" ? <span className="rw-prize-ic is-shield" aria-hidden="true"><i className="ph-fill ph-shield-check"/></span> : null}
        {p.type === "xp" ? <span className="rw-prize-ic is-xp" aria-hidden="true"><i className="ph-fill ph-lightning"/></span> : null}
        <p className="rw-prize-t">{p.type === "xp" ? "+" + p.xp + " XP" : p.name}</p>
        <p className="ui-meta">{p.type === "item" ? (pet ? "For " + (pet.name || "your " + pet.speciesName) + " to wear." : "Choose your pet to wear it.") : p.type === "shield" ? "It covers a day you miss, so your streak keeps going." : "Added to today."}</p>
      </> : null}
      {st.phase === "error" ? <UiState kind="error" title="The chest didn't open." onRetry={open}/> : null}
    </div>
  </UiSheet>;
}

/** Today's one line about the league. */
function RwLeagueRow() {
  const S = useRw(), d = S.d;
  if (!d) return null;
  const L = d.league, T = d.leagueTier;
  const row = L
    ? { title: rwOrd(L.place) + " in " + L.tierName, meta: [L.passed ? "Passed " + L.passed + " this week" : "", L.place > 1 && L.toPassNext ? L.toPassNext + " XP to pass " + rwOrd(L.place - 1) : L.place === 1 ? "You are leading" : "", L.daysLeft + (L.daysLeft === 1 ? " day left" : " days left")].filter(Boolean).join(" · ") }
    : d.hidden ? { title: "You left the leagues", meta: "You still earn XP. Come back any week." }
    : { title: T.name + " league", meta: "Earn XP this week to join a group." };
  return <UiCard flush><UiList label="Your league" rows={[Object.assign({ id: "league", icon: "ph ph-trophy", onClick: () => rwGo("/dashboard/league") }, row)]}/></UiCard>;
}

function rwOrd(n) { const s = ["th", "st", "nd", "rd"], v = n % 100; return n + (s[(v - 20) % 10] || s[v] || s[0]); }

/* ── The League page ─────────────────────────────────────────────────────────────────────────────────────── */

function RwLeaguePage() {
  const [view, setView] = React.useState("week");
  const [st, setSt] = React.useState({});
  const load = k => {
    const api = rwApi(); if (!api) return;
    setSt(o => Object.assign({}, o, { [k]: { busy: true } }));
    Promise.resolve().then(() => k === "week" ? api.league() : api.session())
      .then(r => setSt(o => Object.assign({}, o, { [k]: r && r.ok !== false ? { d: r } : { err: (r && r.error) || "failed" } })))
      .catch(() => setSt(o => Object.assign({}, o, { [k]: { err: "network" } })));
  };
  React.useEffect(() => { if (!st[view]) load(view); }, [view]);
  const cur = st[view] || { busy: true };
  return <>
    <UiTabs label="League views" current={view} items={[{ id: "week", label: "This week", onClick: () => setView("week") }, { id: "session", label: "Session", onClick: () => setView("session") }]}/>
    {cur.err ? <UiCard><UiState kind="error" title="The league didn't load." onRetry={() => load(view)}/></UiCard>
      : !cur.d ? <UiCard><UiState kind="loading" title="Loading the league"/></UiCard>
      : view === "week" ? <RwWeek r={cur.d} reload={() => load("week")}/> : <RwSession r={cur.d}/>}
  </>;
}

function RwWeek({ r, reload }) {
  const b = r.board, tier = r.tier.tier;
  const hide = on => Promise.resolve().then(() => rwApi().hide(on)).then(() => { reload(); rwLoad(); });
  return <>
    {b ? <UiCard accent><div className="rw-own" role="status">
      <b>{b.passed ? "You passed " + b.passed + (b.passed === 1 ? " member" : " members") + " this week." : b.place === 1 ? "You are leading your group." : "You are " + rwOrd(b.place) + " of " + b.size + "."}</b>
      <span>{b.place > 1 ? b.toPassNext.toLocaleString() + " XP to pass " + rwOrd(b.place - 1) + ". " : ""}{b.xp.toLocaleString()} XP this week.</span>
    </div></UiCard> : null}
    <UiCard>
      <div className="rw-tiers" role="list" aria-label="The eight leagues">{r.tiers.map((n, i) => <span role="listitem" key={n} className={"rw-tiers-i" + (i + 1 === tier ? " is-now" : "")}
        aria-label={n + (i + 1 === tier ? ", your league" : i + 1 < tier ? ", passed" : ", ahead")}>
        <RwTierEmblem tier={i + 1} size={i + 1 === tier ? 52 : 26} locked={i + 1 > tier}/>{i + 1 === tier ? <b>{n}</b> : null}</span>)}</div>
      <p className="rw-week-lead">{b ? <><b>{r.tier.name} league.</b> {b.up ? "The top " + b.up + " move up" + (tier < 8 ? " to " + r.tiers[tier] : "") + ". " : ""}
        {b.down ? "The bottom " + b.down + " move down. " : ""}{b.daysLeft + (b.daysLeft === 1 ? " day left." : " days left.")}</>
        : r.hidden ? "You left the leagues. You still earn XP and keep your streak." : "Earn any XP this week and you join a group of up to 30 members who learn at your pace."}</p>
    </UiCard>
    {b ? <UiSection title={"This week · " + b.size + (b.size === 1 ? " member" : " members")}>
      <UiCard flush><ol className="rw-board" aria-label={"This week's " + r.tier.name + " league"}>{b.rows.map((x, i) => <React.Fragment key={x.place}>
        {b.up && i === b.up ? <li className="rw-board-line is-up" aria-hidden="true"><span>Promotion zone</span></li> : null}
        {b.down && i === b.size - b.down ? <li className="rw-board-line is-down" aria-hidden="true"><span>Demotion zone</span></li> : null}
        <li className={"rw-board-row" + (x.you ? " is-you" : "") + (x.zone ? " is-" + x.zone : "")}>
          <span className="rw-board-n">{x.place <= 3 ? <i className={"ph-fill ph-medal rw-podium is-" + x.place} aria-hidden="true"/> : null}<span className={x.place <= 3 ? "rw-sr" : ""}>{x.place}</span></span>
          <RwPetAvatar species={x.species} size={36}/>
          <span className="rw-board-who">{x.label}{x.you ? <small>{x.zone === "up" ? "In the promotion zone" : x.zone === "down" ? "In the demotion zone" : ""}</small> : null}</span>
          <span className="rw-board-xp">{x.xp.toLocaleString()} XP</span>
        </li></React.Fragment>)}</ol></UiCard>
    </UiSection> : null}
    {r.last ? <UiSection title="Last week"><UiCard flush><UiList rows={[{ id: "last", icon: r.last.outcome === "up" ? "ph ph-arrow-fat-up" : r.last.outcome === "down" ? "ph ph-arrow-fat-down" : "ph ph-equals",
      tone: r.last.outcome === "up" ? "ok" : "", title: rwOrd(r.last.place) + " in " + r.last.tierName + " · " + r.last.xp + " XP",
      meta: r.last.outcome === "up" ? "Moved up to " + r.last.nowIn : r.last.outcome === "down" ? "Moved to " + r.last.nowIn : "Stayed in " + r.last.nowIn }]}/></UiCard></UiSection> : null}
    <p className="ui-meta">Other members see your member ID and your pet, never your name.{" "}
      <button type="button" className="rw-link" onClick={() => hide(!r.hidden)}>{r.hidden ? "Join the leagues again" : "Leave the leagues"}</button></p>
  </>;
}

function RwSession({ r }) {
  if (!r.session) return <UiCard><UiState kind="empty" title="No session yet.">The standings start with the first day of a session.</UiState></UiCard>;
  const s = r.session, me = r.me;
  return <>
    <UiCard>
      <p className="rw-week-lead"><b>{s.name || s.code}</b> · {s.running ? s.daysLeft + (s.daysLeft === 1 ? " day left" : " days left") : "ended " + s.end}. At the end of each session the best performers get prizes. Places go by the XP earned in the session; if two are level, by active days.</p>
      {me ? <UiStats stats={[{ label: "Your place", value: rwOrd(me.place), note: "of " + me.of }, { label: "Session XP", value: me.xp.toLocaleString() }, { label: "Active days", value: me.days }]}/>
        : <p className="ui-meta">Earn XP in the session to take a place.</p>}
    </UiCard>
    <UiSection title="Top ten">{r.top.length ? <UiCard flush><ol className="rw-board">{r.top.map(x => <li key={x.place} className={"rw-board-row" + (x.you ? " is-you" : "")}>
      <span className="rw-board-n">{x.place <= 3 ? <i className={"ph-fill ph-medal rw-podium is-" + x.place} aria-hidden="true"/> : null}<span className={x.place <= 3 ? "rw-sr" : ""}>{x.place}</span></span>
      <span className="rw-board-who">{x.label}<small>{x.days} active days</small></span><span className="rw-board-xp">{x.xp.toLocaleString()} XP</span></li>)}</ol></UiCard>
      : <UiCard><UiState kind="empty" title="Nobody has a place yet."/></UiCard>}</UiSection>
    {r.centres.length ? <UiSection title="Top three at each centre">{r.centres.map(c => <UiCard key={c.centre} label={c.centre}>
      <p className="rw-centre-h">{c.centre}</p>
      <ol className="rw-board is-compact">{c.rows.map(x => <li key={x.place} className={"rw-board-row" + (x.you ? " is-you" : "")}>
        <span className="rw-board-n">{x.place}</span><span className="rw-board-who">{x.label}</span><span className="rw-board-xp">{x.xp.toLocaleString()} XP</span></li>)}</ol>
    </UiCard>)}</UiSection> : null}
  </>;
}

/* ── Me: personal records, the showcase, and the Achievements page (structure C, owner 28 Dec 2026) ──────────
   Records and awards are kept apart, as Duolingo's profile has them: the records (longest streak, total XP, rank,
   league) and the showcase sit on the Me profile; every achievement with its levels is one tap in. Certificates are
   not here: they are the record of learning (Me → My record), not a game. */

function rwToast(kind, body) { try { if (typeof toast !== "undefined" && toast[kind]) toast[kind](body); } catch (_) {} }

/** The four personal records, from the rewards home. */
function RwRecords() {
  const S = useRw(), d = S.d;
  if (!d) return S.err ? <UiCard><UiState kind="error" title="Your records didn't load." onRetry={rwLoad}/></UiCard>
    : <div className="rw-records is-loading" aria-busy="true" aria-label="Loading your records"/>;
  const tier = d.leagueTier;
  return <div className="rw-records" role="list" aria-label="Personal records">
    <div className="rw-record" role="listitem"><i className="ph-fill ph-flame is-flame" aria-hidden="true"/><b>{d.streak.best}</b><small>Longest streak</small></div>
    <div className="rw-record" role="listitem"><i className="ph-fill ph-lightning is-xp" aria-hidden="true"/><b>{d.total.toLocaleString()}</b><small>Total XP</small></div>
    <div className="rw-record" role="listitem"><RwRankEmblem no={d.rank.no} size={30}/><b>{d.rank.name}</b><small>Rank</small></div>
    <div className="rw-record" role="listitem"><RwTierEmblem tier={tier.tier} size={28}/><b>{tier.name}</b><small>League</small></div>
  </div>;
}

/** The showcase: up to three medals the member pinned, then empty places to fill. Tapping a medal opens it. */
function RwShowcase() {
  const S = useRw(), d = S.d;
  const [open, setOpen] = React.useState(null);
  if (!d) return null;
  const list = d.achievements || [], pins = (d.pins || []).map(k => list.find(a => a.key === k)).filter(Boolean);
  const earned = list.filter(a => a.level).length;
  const slots = [0, 1, 2];
  return <UiSection title="Showcase" link={{ label: earned ? "Change" : "Achievements", onClick: () => rwGo("/dashboard/achievements") }}>
    <UiCard>
      <ul className="rw-show" aria-label="Your showcase">{slots.map(i => { const a = pins[i];
        return <li key={i}>{a ? <button type="button" className="rw-show-i" onClick={() => setOpen(a.key)} aria-label={a.name + ", level " + a.level + " of " + a.levels}>
            <RwMedal icon={a.icon} family={a.family} level={a.level} levels={a.levels} size={64}/><span>{a.name}</span></button>
          : <button type="button" className="rw-show-i is-empty" onClick={() => rwGo("/dashboard/achievements")} aria-label={earned ? "An empty place. Pin an achievement" : "An empty place"}>
            <span className="rw-show-slot" aria-hidden="true"><i className="ph ph-plus"/></span><span>{earned ? "Pin one" : "Empty"}</span></button>}</li>; })}</ul>
      <p className="ui-meta">{earned ? (pins.length ? "Only you and your family see your showcase." : "Choose up to three achievements you are proud of. Only you and your family see them.")
        : "Earn your first achievement, then pin it here."}</p>
    </UiCard>
    {open ? <RwMedalSheet a={list.find(x => x.key === open)} d={d} onClose={() => setOpen(null)}/> : null}
  </UiSection>;
}

/** One achievement: its levels as a ladder, the next step, and pin or unpin. */
function RwMedalSheet({ a, d, onClose }) {
  const [busy, setBusy] = React.useState(false);
  if (!a) return null;
  const pins = d.pins || [], on = pins.includes(a.key), full = !on && pins.length >= 3;
  const steps = a.steps || [];
  const pin = () => {
    const next = on ? pins.filter(k => k !== a.key) : pins.concat([a.key]);
    setBusy(true);
    Promise.resolve().then(() => rwApi().pin(next)).then(r => {
      setBusy(false);
      if (r && r.ok === false) return rwToast("error", r.error === "too_many" ? "Your showcase holds three. Take one off first." : "That didn't save. Try again.");
      if (RW_STORE.d) { RW_STORE.d.pins = (r && r.pins) || next; rwEmit(); }
      rwToast("success", on ? a.name + " is off your showcase." : a.name + " is on your showcase.");
    }).catch(() => { setBusy(false); rwToast("error", "That didn't save. Check your connection and try again."); });
  };
  return <UiSheet title={a.name} onClose={onClose}>
    <div className="rw-sheet-head"><RwMedal icon={a.icon} family={a.family} level={a.level} levels={a.levels} size={88}/>
      <p className="ui-p">{a.level ? "Level " + a.level + " of " + a.levels : "Not earned yet"} · {RW_FAMILY_SAY[a.family] || a.family}<br/>
        <span className="ui-meta">{a.value.toLocaleString()} {a.what} so far</span></p></div>
    <ol className="rw-steps" aria-label={"The levels of " + a.name}>{steps.map((t, i) => <li key={i} className={i < a.level ? "is-done" : i === a.level ? "is-next" : ""}>
      <span className="rw-steps-bar" aria-hidden="true"/><small>{t.toLocaleString()}</small>
      <span className="rw-sr">{"Level " + (i + 1) + ": " + t.toLocaleString() + " " + a.what + (i < a.level ? ", reached" : i === a.level ? ", next" : "")}</span></li>)}</ol>
    <p className="ui-p">{a.max ? "Every level reached. Well done." : "Next: " + a.next.toLocaleString() + " " + a.what + ". You are at " + a.value.toLocaleString() + "."}</p>
    {a.level ? <><UiButton kind="ghost" icon={on ? "ph ph-push-pin-slash" : "ph ph-push-pin"} onClick={pin} disabled={busy || full}>{on ? "Take off my showcase" : "Pin to my showcase"}</UiButton>
      {full ? <p className="ui-meta">Your showcase holds three. Take one off first.</p> : null}</> : null}
  </UiSheet>;
}

/** Me → Achievements: the nearest goals first, then the medals, earned or not yet, as a grid. */
function RwAchievementsPage() {
  const S = useRw(), d = S.d;
  const [view, setView] = React.useState(null);
  const [open, setOpen] = React.useState(null);
  if (!d) return S.err ? <UiCard><UiState kind="error" title="Your achievements didn't load." onRetry={rwLoad}/></UiCard>
    : <UiCard><UiState kind="loading" title="Loading your achievements"/></UiCard>;
  const list = d.achievements || [], earned = list.filter(a => a.level), notYet = list.filter(a => !a.level);
  const v = view || (earned.length ? "earned" : "notyet");
  const shown = (v === "earned" ? earned : notYet).slice().sort((a, b) => b.level - a.level || b.pct - a.pct);
  const closest = list.filter(a => !a.max).sort((a, b) => b.pct - a.pct || (b.level ? 1 : 0) - (a.level ? 1 : 0)).slice(0, 2);
  const pins = d.pins || [];
  return <>
    {closest.length ? <UiSection title="Closest"><UiCard flush><ul className="rw-near" aria-label="Closest to their next level">{closest.map(a => <li key={a.key}>
      <button type="button" className="rw-near-i" onClick={() => setOpen(a.key)}>
        <RwMedal icon={a.icon} family={a.family} level={a.level} levels={a.levels} size={44}/>
        <span className="rw-near-t"><b>{a.name}{a.level ? " · level " + a.level : ""}</b>
          <UiProgress value={a.value} max={a.next} text={(a.next - a.value).toLocaleString() + " " + a.what + " to go"} label={a.name}/></span>
      </button></li>)}</ul></UiCard></UiSection> : null}
    <UiTabs label="Achievements" current={v} items={[{ id: "earned", label: "Earned · " + earned.length, onClick: () => setView("earned") },
      { id: "notyet", label: "Not yet · " + notYet.length, onClick: () => setView("notyet") }]}/>
    {shown.length ? <ul className="rw-grid" aria-label={v === "earned" ? "Earned achievements" : "Achievements not earned yet"}>{shown.map(a => <li key={a.key} className={a.level ? "" : "is-locked"}>
      <button type="button" className="rw-grid-i" onClick={() => setOpen(a.key)} aria-label={a.name + (a.level ? ", level " + a.level + " of " + a.levels : ", not yet") + (pins.includes(a.key) ? ", on your showcase" : "")}>
        <RwMedal icon={a.icon} family={a.family} level={a.level} levels={a.levels} size={64}/>
        <b>{a.name}</b><small>{a.level ? "Level " + a.level + " of " + a.levels : "First at " + a.next.toLocaleString()}</small>
        {pins.includes(a.key) ? <i className="ph-fill ph-push-pin rw-grid-pin" aria-hidden="true"/> : null}
      </button></li>)}</ul>
      : <UiCard><UiState kind="empty" title={v === "earned" ? "Nothing earned yet." : "You have earned them all."}>
        {v === "earned" ? "Your closest achievements are above. Keep going." : "Each one still has higher levels."}</UiState></UiCard>}
    {open ? <RwMedalSheet a={list.find(x => x.key === open)} d={d} onClose={() => setOpen(null)}/> : null}
  </>;
}

/* ── Moments: a celebration, once ────────────────────────────────────────────────────────────────────────── */

function RwMoments({ d }) {
  const [gone, setGone] = React.useState([]);
  const list = (d.celebrate || []).filter(c => !gone.includes(c.key));
  if (!list.length) return null;
  const c = list[0];
  const done = () => { setGone(g => g.concat(c.key)); const api = rwApi(); if (api) Promise.resolve().then(() => api.seen(c.key, c.value)).catch(() => {}); };
  return <RwMoment c={c} d={d} onDone={done}/>;
}

function RwMoment({ c, d, onDone }) {
  const btn = React.useRef(null);
  React.useEffect(() => {
    const back = document.activeElement;
    btn.current && btn.current.focus();
    const key = e => { if (e.key === "Escape") { e.stopPropagation(); onDone(); } };
    document.addEventListener("keydown", key, true);
    return () => { document.removeEventListener("keydown", key, true); try { back && back.focus && back.focus(); } catch (_) {} };
  }, [c.key]);
  const art = c.key === "rank" ? <RwRankEmblem no={d.rank.no} size={132}/>
    : c.key === "league" ? <RwTierEmblem tier={d.leagueTier.tier} size={120}/>
    : <span className="rw-moment-flame" aria-hidden="true"><i className="ph-fill ph-flame"/></span>;
  return <div className="rw-moment" role="dialog" aria-modal="true" aria-labelledby="rw-moment-t">
    <div className="rw-moment-in">
      <div className="rw-confetti" aria-hidden="true">{Array.from({ length: 14 }, (_, i) => <i key={i}/>)}</div>
      <div className="rw-moment-art">{art}</div>
      <h2 id="rw-moment-t" className="rw-moment-t">{c.title}</h2>
      <p className="rw-moment-b">{c.body}</p>
      <button type="button" ref={btn} className="ui-btn is-primary rw-moment-go" onClick={onDone}>Continue</button>
    </div>
  </div>;
}
