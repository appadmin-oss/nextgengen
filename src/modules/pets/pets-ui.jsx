/* ============================================================================
   Pets — the UI (redesign handoff §6.6, boards pets-onboarding-v1 and pets-rig-v1).

   CompanionPet   the drawn, in-betweened player (pet-motion.jsx, NGGPetMotion) on a canvas with a text label;
                  react(kind) on real wins. Only the active animal's art loads; reduced motion holds the pose;
                  on Save-Data or a low-memory phone the in-between atlas is skipped (eased cross-fades instead).
   PetCard        the stage, name and mood, three meters each with what fills it, growth, care tasks.
   PetOnboarding  choose → name it → meet it (board 27).
   PetUpgrades    equipped / unlocked / locked, and the seasonal outfits a member can take off (board 28).

   The meters and mood are also TEXT: the canvas is decoration plus a label, never the only way to know.
   Data: pet.get / pet.adopt / pet.rename / pet.equip (api/member/pet.php, domain/pets.php).
   ========================================================================== */

const PET_STAGE_NO = { hatchling: 1, young: 2, grown: 3, elder: 4 };
const PET_MOOD_SAY = { thriving: "Thriving", content: "Content", peckish: "Peckish", sleepy: "Sleepy" };
let PET_DATA = null;
function petData() {
  if (!PET_DATA) PET_DATA = Promise.all(["moves", "tweens", "cxy", "anchors"].map(k => fetch("/assets/pets/data/" + k + ".json").then(r => r.json())))
    .then(([moves, tweens, cxy, anchors]) => ({ moves, tweens, cxy, anchors }))
    .catch(e => { PET_DATA = null; throw e; });
  return PET_DATA;
}
function petLight() {
  const c = navigator.connection || {};
  return !!c.saveData || (navigator.deviceMemory && navigator.deviceMemory < 2);
}

/** The pet itself. `reactTo` changes → one reaction; `mood: sleepy` → it sleeps. */
function CompanionPet({ pet, size, reactTo, small, onGreet }) {
  const ref = React.useRef(null), pm = React.useRef(null);
  const label = pet ? ((pet.name || "Your " + pet.speciesName) + " the " + pet.speciesName + ", " + (PET_MOOD_SAY[pet.mood] || pet.mood).toLowerCase()) : "";
  React.useEffect(() => {
    if (!pet || !ref.current || !window.NGGPetMotion) return;
    let alive = true;
    petData().then(data => {
      if (!alive || !ref.current) return;
      pm.current = NGGPetMotion.create(ref.current, { species: pet.species, base: "/assets/pets/", data, atlasUrl: petLight() ? () => "" : undefined });
      if (pet.season) pm.current.setOutfit(pet.season.key);
      if (pet.sleepy) pm.current.play("sleepy");
      if (pet.greetToday && pet.season && onGreet) { pm.current.greet(pet.season.key); onGreet(pet.season); }
    }).catch(() => {});
    return () => { alive = false; if (pm.current) { pm.current.destroy(); pm.current = null; } };
  }, [pet && pet.species]);
  React.useEffect(() => { if (pm.current && pet) { if (pet.sleepy) pm.current.play("sleepy"); else pm.current.play("idle"); } }, [pet && pet.mood]);
  React.useEffect(() => { if (pm.current && reactTo && reactTo.kind) pm.current.react(reactTo.kind); }, [reactTo && reactTo.n]);
  if (!pet) return null;
  const px = size || 160;
  return <canvas ref={ref} className={"pet-canvas" + (small ? " is-small" : "")} width={px * 2} height={Math.round(px * 2 * 360 / 380)}
    style={{ width: px + "px", height: Math.round(px * 360 / 380) + "px" }} role="img" aria-label={label}/>;
}

/** Five segments from a 0–100 meter: what the board draws as "4/5". */
function petSeg(v) { return Math.max(0, Math.min(5, Math.round((v || 0) / 20))); }

function PetMeter({ k, label, v, fill }) {
  const n = petSeg(v);
  return (
    <div className="pet-meter">
      <div className="pet-meter-h"><b>{label}</b><span>{n}/5</span></div>
      <div className="pet-seg" role="img" aria-label={label + ": " + n + " of 5"}>{[0, 1, 2, 3, 4].map(i => <span key={i} className={i < n ? "is-on" : ""}/>)}</div>
      <p className="pet-fill">{fill}</p>
    </div>);
}

function PetCard({ pet, reactTo, onRename }) {
  const stageNo = PET_STAGE_NO[pet.stage] || 1;
  const care = [
    { k: "fed", t: "Feed", d: "Finish a lesson", done: pet.meters.fed >= 100, go: () => lrnGo("/learn") },
    { k: "happy", t: "Play", d: "Do your courage dare", done: pet.meters.happy >= 100, go: () => window.location.assign("/dashboard") },
    { k: "rested", t: "Rest", d: "Check in: how are you?", done: pet.meters.rested >= 100, go: () => window.location.assign("/dashboard") },
  ];
  return (
    <section className="pet-card" aria-label={"Your pet" + (pet.name ? ", " + pet.name : "")}>
      <div className="pet-stage">
        <CompanionPet pet={pet} size={200} reactTo={reactTo}/>
        {pet.season && <p className="pet-greet" lang={pet.season.lang}>{pet.season.text}</p>}
      </div>
      <div className="pet-id">
        <div><h2 className="pet-name">{pet.name || "Your " + pet.speciesName}</h2>
          <p className="pet-sub">Stage {stageNo} · {pet.stageName}{pet.nameStatus === "pending" ? " · name waiting for staff to approve" : pet.nameStatus === "rejected" ? " · choose another name" : ""}</p></div>
        <span className={"pet-mood is-" + pet.mood}>{PET_MOOD_SAY[pet.mood] || pet.mood}</span>
      </div>
      {pet.sleepy && <p className="pet-note">{(pet.name || "Your pet")} is sleepy. Do any one thing below and it wakes up — nothing is lost.</p>}
      <div className="pet-meters">
        <PetMeter k="fed" label="Fed" v={pet.meters.fed} fill="Finish a lesson"/>
        <PetMeter k="happy" label="Happy" v={pet.meters.happy} fill="A mission or courage dare"/>
        <PetMeter k="rested" label="Rested" v={pet.meters.rested} fill="The daily check-in"/>
      </div>
      {pet.next && <div className="pet-grow"><p><b>Growing to Stage {stageNo + 1}</b> · {pet.next.name}</p><p className="pet-fill">{pet.next.needs} · {pet.saturdays} Saturday{pet.saturdays === 1 ? "" : "s"} so far</p></div>}
      <ul className="pet-care">{care.map(c => <li key={c.k}><span><b>{c.t}</b><small>{c.d}</small></span>
        {c.done ? <span className="pet-done"><i className="ph-fill ph-check-circle" aria-hidden="true"/> Done</span>
          : <button type="button" className="lp-btn is-ghost" onClick={c.go}>Go</button>}</li>)}</ul>
      <p className="pet-fill">About two minutes a day. Sundays off.{pet.canRename && onRename ? <> <button type="button" className="lp-link" onClick={onRename}>Rename</button></> : null}</p>
    </section>);
}

function PetUpgrades({ pet, onEquip }) {
  const stages = [["Hatchling", "First Saturday", null], ["Coral beads", "After 4 Saturdays", "beads"], ["Ankara head tie", "End of first term", "headtie"], ["Gold pin", "Finish Anchor 12", "pin"]];
  const earned = 1 + (pet.items || []).filter(i => i.unlocked).length;
  return (
    <section className="pet-card" aria-labelledby="pet-up-h">
      <div className="pet-id"><h2 className="pet-name" id="pet-up-h">Upgrades</h2><span className="pet-sub">{earned} of 4 earned</span></div>
      <p className="pet-fill">Earned with real progress, never bought. Wear what you’ve unlocked.</p>
      <ul className="pet-ups">{stages.map(([t, when, key]) => {
        const it = key ? (pet.items || []).find(i => i.key === key) : { unlocked: true, on: true };
        const st = !key ? "Equipped" : it && it.on ? "Equipped" : it && it.unlocked ? "Unlocked" : "Locked";
        return <li key={t} className={"pet-up is-" + st.toLowerCase()}><span><b>{t}</b><small>{when}</small></span>
          {key && it && it.unlocked ? <button type="button" className="lp-seg-b" aria-pressed={!!it.on} onClick={() => onEquip(key, !it.on)}>{it.on ? "Take off" : "Wear"}</button> : <span className="pet-chip">{st}</span>}</li>;
      })}</ul>
      {pet.season && <div className="pet-season"><p><b>Seasonal outfit on today</b> — it came for the {pet.season.key === "childrens" ? "Children’s Day" : pet.season.key === "eid" ? "Eid / Sallah" : pet.season.key === "independence" ? "Independence Day" : "Christmas"} week.</p>
        <button type="button" className="lp-btn is-ghost" onClick={() => onEquip(pet.season.key, false)}>Take it off</button></div>}
    </section>);
}

/** Choose → name → meet. Step 2 of the dashboard's onboarding in the design; also reachable from Learn. */
function PetOnboarding({ choices, onDone, onClose }) {
  const [step, setStep] = React.useState(0);
  const [sp, setSp] = React.useState("pangolin");
  const [name, setName] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  const [err, setErr] = React.useState("");
  const [pet, setPet] = React.useState(null);
  const head = React.useRef(null);
  React.useEffect(() => { if (head.current) head.current.focus(); }, [step]);
  const ch = (choices || []).find(c => c.species === sp) || { name: sp };
  const adopt = () => {
    setBusy(true); setErr("");
    NGGApi.member.pet.adopt(sp, name).then(r => { setPet(r.pet); setStep(2); })
      .catch(e => setErr(e.code === "name_required" ? "Give it a name first." : e.code === "already_adopted" ? "You already have a pet." : humanizeError(e.code, "Couldn’t save that — try again.")))
      .finally(() => setBusy(false));
  };
  return (
    <section className="pet-onb" aria-labelledby="pet-onb-h">
      {onClose && <button type="button" className="lp-icon is-sm pet-x" aria-label="Close" onClick={onClose}><i className="ph ph-x" aria-hidden="true"/></button>}
      {step === 0 && <>
        <p className="lp-step-n">Step 1 of 3</p>
        <h2 className="lp-h" id="pet-onb-h" ref={head} tabIndex={-1}>Choose your pet</h2>
        <p className="pet-fill">It grows when you show up. Look after it and it looks after your streak.</p>
        <div className="pet-choices" role="radiogroup" aria-label="Choose your pet">
          {(choices || []).map(c => <label key={c.species} className={"pet-choice" + (sp === c.species ? " is-on" : "")}>
            <input type="radio" className="lp-sr" name="pet-species" checked={sp === c.species} onChange={() => setSp(c.species)}/>
            <img src={"/assets/pets/base/" + c.species + ".png"} alt="" width="96" height="96" loading="lazy"/>
            <b>{c.name.charAt(0).toUpperCase() + c.name.slice(1)}</b><small>{c.say}</small></label>)}
        </div>
        <div className="lp-act"><button type="button" className="lp-btn is-big" onClick={() => setStep(1)}>Choose the {ch.name}</button></div>
      </>}
      {step === 1 && <>
        <p className="lp-step-n">Step 2 of 3</p>
        <h2 className="lp-h" id="pet-onb-h" ref={head} tabIndex={-1}>What will you call it?</h2>
        <p className="pet-fill">Any name you like. You can change it once a term.</p>
        <label className="lp-q-p" htmlFor="pet-name">Pet’s name</label>
        <input id="pet-name" className="lp-input" maxLength={16} value={name} onChange={e => setName(e.target.value)} autoComplete="off" aria-describedby="pet-name-n"/>
        <p className="pet-fill" id="pet-name-n"><span aria-hidden="true">{name.length} / 16 · </span>Names are checked by staff before others can see them.</p>
        {err && <p className="lp-note" role="alert">{err}</p>}
        <div className="lp-act lp-row"><button type="button" className="lp-btn is-ghost" onClick={() => setStep(0)}>Back</button>
          <button type="button" className="lp-btn" onClick={adopt} disabled={busy || !name.trim()}>{busy ? "Saving…" : "Meet " + (name.trim() || "your pet")}</button></div>
      </>}
      {step === 2 && pet && <>
        <p className="lp-step-n">Step 3 of 3</p>
        <h2 className="lp-h" id="pet-onb-h" ref={head} tabIndex={-1}>Meet {pet.name}</h2>
        <div className="pet-stage"><CompanionPet pet={pet} size={200} reactTo={{ kind: "stage", n: 1 }}/></div>
        <ul className="pet-rules">
          <li><b>Feed</b> = finish a lesson</li><li><b>Play</b> = a mission or courage dare</li><li><b>Rest</b> = the daily check-in</li><li><b>Grow</b> = Saturdays attended, not taps</li>
        </ul>
        <p className="pet-fill">It never dies, gets sick or runs away. Miss three days and it gets sleepy, not sad — one action wakes it.</p>
        <div className="lp-act"><button type="button" className="lp-btn is-big" onClick={() => onDone(pet)}>Let’s go</button></div>
      </>}
    </section>);
}

/** /learn/pet — their pet, or choosing one. */
function LearnPet() {
  const [d, setD] = React.useState(null);
  const [err, setErr] = React.useState("");
  const [renaming, setRenaming] = React.useState(false);
  const [nm, setNm] = React.useState("");
  const load = () => { setErr(""); NGGApi.member.pet.get(true).then(setD).catch(e => setErr(e.code || "failed")); };
  React.useEffect(load, []);
  if (err) return <ErrorState title="Couldn't load your pet" code={err} onRetry={load}/>;
  if (!d) return <div className="lrn-wait" role="status" aria-label="Loading your pet"/>;
  if (!d.pet) return <div className="lp"><PetOnboarding choices={d.choices} onDone={() => load()}/></div>;
  const equip = (item, on) => NGGApi.member.pet.equip(item, on).then(r => setD({ ok: true, pet: r.pet })).catch(e => toast.error(humanizeError(e.code, "Couldn’t change that.")));
  const rename = () => NGGApi.member.pet.rename(nm).then(r => { setD({ ok: true, pet: r.pet }); setRenaming(false); toast.info("Renamed. Staff will check the new name before others see it."); })
    .catch(e => toast.error(e.code === "once_a_term" ? "You can rename your pet once a term." : humanizeError(e.code, "Couldn’t rename.")));
  return (
    <div className="lp pet-page">
      <PetCard pet={d.pet} onRename={() => { setNm(d.pet.name); setRenaming(true); }}/>
      {renaming && <section className="pet-card"><label className="lp-q-p" htmlFor="pet-rn">New name</label>
        <input id="pet-rn" className="lp-input" maxLength={16} value={nm} onChange={e => setNm(e.target.value)}/>
        <div className="lp-act lp-row"><button type="button" className="lp-btn is-ghost" onClick={() => setRenaming(false)}>Cancel</button>
          <button type="button" className="lp-btn" onClick={rename} disabled={!nm.trim()}>Save the name</button></div></section>}
      <PetUpgrades pet={d.pet} onEquip={equip}/>
    </div>);
}

/** The dashboard's pet slot (member portal v10, 9–13): their pet, small, or nothing before they have one. */
let PET_MINE = null;
function PetMini({ size }) {
  const [pet, setPet] = React.useState(null);
  React.useEffect(() => {
    if (!PET_MINE) PET_MINE = NGGApi.member.pet.get().then(r => r.pet || null).catch(() => { PET_MINE = null; return null; });
    let alive = true; PET_MINE.then(p => { if (alive) setPet(p); });
    return () => { alive = false; };
  }, []);
  if (!pet) return null;
  return <a className="lp-pet" href="/learn/pet" aria-label={"Your pet, " + (pet.name || pet.speciesName)}><CompanionPet pet={pet} size={size} small/></a>;
}
