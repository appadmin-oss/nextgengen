/* One document and one save queue per open file. The base revision travels with the offline copy. */
const studioDB = (() => {
  let pending;
  function open() {
    if (!pending) pending = new Promise((resolve, reject) => {
      const req = indexedDB.open("ngg-studio-files", 1);
      req.onupgradeneeded = () => req.result.createObjectStore("files", { keyPath: "key" }).createIndex("owner", "owner");
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => { pending = null; reject(req.error); };
    });
    return pending;
  }
  async function run(mode, fn) {
    const db = await open();
    return new Promise((resolve,reject) => {
      const tx = db.transaction("files", mode), req = fn(tx.objectStore("files"));
      tx.oncomplete = () => resolve(req.result);
      tx.onabort = tx.onerror = () => reject(tx.error || new Error("Device storage failed"));
    });
  }
  return {
    list: owner => run("readonly", store => store.index("owner").getAll(owner)),
    put: record => run("readwrite", store => store.put(record))
  };
})();
function studioDownload(blob, name) {
  const url = URL.createObjectURL(blob), link = document.createElement("a");
  link.href = url; link.download = name; link.click(); setTimeout(() => URL.revokeObjectURL(url), 10000);
}
function StudioShell({ spec }) {
  const auth = useAuth();
  if (auth.loading) return <main className="dsn-room"><p role="status">Checking your course…</p></main>;
  if (!auth.isSignedIn) return <main className="dsn-room"><h1>{spec.title}</h1><button onClick={() => auth.openSignIn()}>Sign in to open your files</button></main>;
  return <StudioFiles key={auth.member.memberId + spec.kind} member={auth.member.memberId} spec={spec}/>;
}
function StudioFiles({member,spec}) {
  const assignmentId=new URLSearchParams(location.search).get("assignment");
  const [assignment,setAssignment]=React.useState(null);
  const owner = JSON.stringify([member,spec.kind]);
  const [entries,setEntries] = React.useState(null), [issue,setIssue] = React.useState(""), [attempt,retry] = React.useReducer(n=>n+1,0);
  const [opened,setOpened] = React.useState(null), [busy,setBusy] = React.useState(false);
  React.useEffect(()=>{
    let active = true;
    setIssue(""); setEntries(null);
    (async()=>{
      const local = await studioDB.list(owner);
      if(assignmentId){
        const r=await NGGApi.member.assignments(), a=r.assignments.find(a=>a.assignmentId===assignmentId&&a.studio?.kind===spec.kind);
        if(!a)throw Error("This assignment is unavailable for your course.");
        if(active)setAssignment(a);
      }
      let remote;
      try { remote=(await NGGApi.member.studioFiles(spec.kind)).files; }
      catch(e) {
        if (e.code === "course_required") throw Error("This studio is for members enrolled in this course.");
        if (navigator.onLine || !local.length) throw Error("Your files could not be loaded. Check your connection and retry.");
        remote=[];
      }
      const files=new Map(remote.map(x=>[x.id,x]));
      for(const record of local) files.set(record.id,{...files.get(record.id),...record,title:record.doc.title});
      if(active) setEntries([...files.values()]);
    })().catch(e=>{if(active)setIssue(e.message);});
    return ()=>{active=false;};
  },[attempt,owner,spec.kind,assignmentId]);
  function newFile(doc) {
    if(!doc&&assignment?.studio.starter){doc=assignment.studio.starter;if(!spec.valid(doc.data)){setIssue("The starter file cannot be opened. Ask your instructor to check it.");return;}}
    const id=crypto.randomUUID();
    setOpened({key:owner+id,owner,id,base:"",dirty:true,doc:doc||{kind:spec.kind,version:1,title:spec.defaultTitle,data:spec.starter()}});
  }
  async function startExam(){
    setBusy(true);setIssue("");
    try{
      const exam=await NGGApi.member.studioAttempt({action:"start",assignmentId});
      if(exam.submittedAt){setIssue("This exam has already been handed in.");return;}
      const prior=entries.find(e=>e.examId===assignmentId);
      const id=prior?.id||crypto.randomUUID();
      const doc=prior?.doc||exam.doc||assignment.studio.starter||{kind:spec.kind,version:1,title:assignment.title,data:spec.starter()};
      if(!spec.valid(doc.data))throw Error("The exam starter file could not be opened.");
      setOpened({key:owner+id,owner,id,base:"",dirty:true,doc,examId:assignmentId,exam:{...exam,offset:exam.serverNow*1000-Date.now()}});
    }catch(e){setIssue(e.message);}finally{setBusy(false);}
  }
  async function loadFile(entry) {
    setBusy(true);setIssue("");
    try {
      if(entry.dirty || (!navigator.onLine && entry.doc)) setOpened(entry);
      else {
        const r=await NGGApi.member.studioFiles(spec.kind,entry.id);
        if(!spec.valid(r.doc.data)) throw Error("This file has an unsupported format.");
        const record={owner,key:owner+entry.id,id:entry.id,base:r.revision,dirty:false,doc:r.doc};
        await studioDB.put(record);setOpened(record);
      }
    } catch(e){setIssue(e.message||"Could not open that file.");} finally{setBusy(false);}
  }
  async function importFile(file) {
    if(!file)return;
    try {
      if(file.size>2*1024*1024)throw Error("Choose a studio file under 2 MB.");
      const doc=JSON.parse(await file.text());
      if(doc.kind!==spec.kind || doc.version!==1 || typeof doc.title!=="string" || !doc.title.trim() || doc.title.length>120 || !spec.valid(doc.data)) throw Error("Choose a version 1 "+spec.kind+" studio file.");
      newFile(doc);
    } catch(e){setIssue(e.message);}
  }
  if(opened) return <StudioWork key={opened.id} initial={opened} spec={spec} assignment={assignment} onBack={()=>{setOpened(null);retry();}}/>;
  return <main className="dsn-room"><header><a href="/dashboard/learning">My learning</a><h1>{spec.title}</h1></header>
    {issue&&<p role="alert">{issue} <button onClick={retry}>Retry</button></p>}
    {entries===null ? !issue&&<p role="status">Loading your files…</p> : <section>{assignment&&<><h2>{assignment.title}</h2><p>{assignment.instructions}</p>{assignment.submission?.feedback&&<p><strong>Instructor feedback</strong> {assignment.submission.feedback}</p>}</>}<h2>My files</h2>
      {entries.length===0&&<p>{spec.invitation}</p>}
      {assignment?.studio.minutes>0?<><p>{assignment.studio.minutes} minutes. The clock starts when you open the exam. At time, the last checkpoint received by the centre is handed in.</p><button className="dsn-live" disabled={busy} onClick={startExam}>Start or resume timed exam</button></>:<><div className="dsn-actions"><button className="dsn-live" onClick={()=>newFile()}>{assignment?.studio.starter?"Start from assignment file":"Create "+spec.noun}</button><label>Import file <input type="file" accept=".json" onChange={e=>{importFile(e.target.files[0]);e.target.value="";}}/></label></div>
      <ul>{entries.filter(e=>!e.examId).map(e=><li key={e.id}><button disabled={busy} onClick={()=>loadFile(e)}>{e.title}</button></li>)}</ul></>}
    </section>}</main>;
}
function StudioWork({initial,spec,onBack,assignment}) {
  const [handIn,setHandIn]=React.useState(false),[receipt,setReceipt]=React.useState("");
  async function prepareStudio(doc=record.current.doc){
    const previews=await spec.previews(doc.data);
    const out={};for(const [ext,blob] of Object.entries(previews))out[ext]=await studioBlobText(blob);
    return {doc,previews:out};
  }
  const exam=initial.exam, disabled=exam?(assignment.studio.disabled||[]):[];
  const [seconds,setSeconds]=React.useState(()=>exam?Math.max(0,Math.ceil((exam.deadline*1000-Date.now()-exam.offset)/1000)):0);
  const [examMsg,setExamMsg]=React.useState("");
  const seq=React.useRef(exam?.sequence||0),lastCheck=React.useRef(),examBusy=React.useRef(false);
  const [doc,setDoc]=React.useState(initial.doc), [status,setStatus]=React.useState(initial.dirty?"Saving…":"Saved");
  const [fault,setFault]=React.useState(""), [panel,setPanel]=React.useState(false);
  const record=React.useRef(initial), timer=React.useRef(), chain=React.useRef(Promise.resolve()), live=React.useRef(true);
  const panelButton=React.useRef(),panelClose=React.useRef(),drawer=React.useRef();
  function report(s){if(live.current)setStatus(s);}
  function persist(r) {
    chain.current=chain.current.catch(()=>{}).then(()=>studioDB.put(r));
    return chain.current;
  }
  const syncing=React.useRef(null);
  async function sync() {
    if(syncing.current) return syncing.current;
    const task=(async()=>{
      while(record.current.dirty) {
        const sent=record.current;
        try {
          await persist(sent);
          if(!navigator.onLine){report("Offline: saved on this device");break;}
          if(exam){report("Saved on this device");break;}
          const r=await NGGApi.member.studioSave(spec.kind,sent.id,sent.base,sent.doc);
          const latest=record.current;
          record.current={...latest,base:r.revision,dirty:latest.doc!==sent.doc};
          await persist(record.current);
          if(!record.current.dirty){report("Saved");if(live.current)setFault("");}
        } catch(e){
          if(e.code==="revision_conflict"){
            // Preserve this tab's edit independently. Never overwrite the other device's revision.
            const old=record.current, id=crypto.randomUUID(), copy={...old.doc,title:old.doc.title.slice(0,104)+" (recovered)"};
            const fork={...old,id,key:old.owner+id,base:"",dirty:true,doc:copy};
            await persist(fork);record.current=fork;if(live.current)setDoc(copy);
            try {
              const remote=await NGGApi.member.studioFiles(spec.kind,old.id);
              await persist({...old,dirty:false,doc:remote.doc,base:remote.revision});
            } catch(_) {}
            if(live.current)setFault("Another device saved first. Your edits are in a recovered copy.");
            continue;
          }
          report("Save needs attention"); if(live.current)setFault(e.code||e.message||"Could not save. Retry or download a copy.");break;
        }
      }
    })().finally(()=>{syncing.current=null;});
    syncing.current=task;return task;
  }
  function change(next) {
    record.current={...record.current,doc:next,dirty:true};setDoc(next);report("Saving…");
    persist(record.current).then(()=>{if(!navigator.onLine)report("Offline: saved on this device");},()=>report("Device save failed. Download a copy."));
    clearTimeout(timer.current);timer.current=setTimeout(sync,1400);
  }
  React.useEffect(()=>{
    live.current=true;
    if(record.current.dirty) sync();
    const flush=()=>{if(document.visibilityState==="hidden")sync();};
    window.addEventListener("online",sync);document.addEventListener("visibilitychange",flush);
    return ()=>{live.current=false;clearTimeout(timer.current);window.removeEventListener("online",sync);document.removeEventListener("visibilitychange",flush);sync();};
  },[]);
  React.useEffect(()=>{
    if(!exam||receipt)return;
    let mounted=true, stopping=false;
    const aid=assignment.assignmentId;
    const left=()=>Math.max(0,Math.ceil((exam.deadline*1000-Date.now()-exam.offset)/1000));
    async function check(){
      if(stopping||examBusy.current)return;
      examBusy.current=true;
      try{
        const copy=record.current.doc;
        if(left()===0){
          if(mounted){setHandIn(false);setExamMsg("Time is up. Sending your on-time checkpoint…");}
          const r=await NGGApi.member.studioAttempt({action:"finish",assignmentId:aid});
          stopping=true;if(mounted){setReceipt(r.alreadySubmitted?"Already handed in.":"Time is up. Your saved exam was handed in.");setExamMsg("");}
        }else if(lastCheck.current!==copy){
          const studio=await prepareStudio(copy);
          const r=await NGGApi.member.studioAttempt({action:"checkpoint",assignmentId:aid,sequence:seq.current,studio});
          seq.current=r.sequence;lastCheck.current=copy;if(mounted)setExamMsg("Exam checkpoint saved at the centre.");
        }
      }catch(e){
        if(e.code==="exam_late_no_checkpoint")stopping=true;
        if(mounted)setExamMsg(e.code==="exam_late_no_checkpoint"?"Time is up. The centre received no on-time checkpoint. Your work is on this device.":e.code==="checkpoint_conflict"?"A newer checkpoint exists. Reopen the exam on one device.":"Your latest edit is on this device. Reconnecting to the centre…");
      }finally{examBusy.current=false;}
    }
    check();const save=setInterval(check,10000);
    const tick=setInterval(()=>{const s=left();setSeconds(s);if(s===0&&!stopping)check();},1000);
    window.addEventListener("online",check);
    return ()=>{mounted=false;stopping=true;clearInterval(save);clearInterval(tick);window.removeEventListener("online",check);};
  },[exam,receipt]);
  function closePanel(){setPanel(false);panelButton.current?.focus();}
  React.useEffect(()=>{if(panel)panelClose.current?.focus();},[panel]);
  const Editor=spec.editor;
  return <main className="dsn-room"><header className="dsn-actions"><button onClick={async()=>{try{await persist(record.current);onBack();}catch(_){setFault("Device save failed. Download a copy first.");}}}>My files</button><h1>{spec.title}</h1>
    <label>File name <input maxLength={120} value={doc.title} disabled={!!exam&&(seconds===0||!!receipt)} onChange={e=>change({...doc,title:e.target.value})} onBlur={()=>{if(!record.current.doc.title.trim())change({...record.current.doc,title:spec.defaultTitle});}}/></label>
    <span role="status">{status}</span>{!disabled.includes("export")&&<button onClick={()=>studioDownload(new Blob([JSON.stringify(doc)],{type:"application/json"}),doc.title+".json")}>Download file</button>}
    <button className="dsn-props-toggle" ref={panelButton} aria-expanded={panel} onClick={()=>setPanel(!panel)}>Properties</button></header>
    {exam&&<><strong role="timer" aria-label="Time remaining">{nggClockMmss(seconds)}</strong><p role="status">{examMsg}</p></>}
    {assignment?.canSubmit&&(!exam||seconds>0)&&!receipt&&<button className="dsn-live" onClick={()=>setHandIn(true)}>Review hand-in</button>}
    {receipt&&<p role="status">{receipt}</p>}
    {handIn&&<NggBundleGate need={["study"]} render={()=><AsdHandIn a={assignment} filesMax={5} prepareStudio={prepareStudio} onClose={()=>setHandIn(false)} onDone={msg=>{setHandIn(false);setReceipt(msg);}}/>}/>}
    {fault&&<p role="alert">{fault} <button onClick={sync}>Retry save</button></p>}
    <div className="dsn-workgrid" onPaste={e=>{if(disabled.includes("paste"))e.preventDefault();}} onKeyDown={e=>{if(e.key==="Escape"&&panel)closePanel();}}>
      <aside className={"dsn-inspector"+(panel?" is-open":"")} aria-label="Properties" ref={drawer}><button ref={panelClose} className="dsn-props-toggle" onClick={closePanel}>Close properties</button><div ref={node=>{if(node)node.dataset.studioInspector="";}}/></aside>
      <Editor disabledTools={disabled} readOnly={!!exam&&(seconds===0||!!receipt)} data={doc.data} title={doc.title} change={data=>change({...record.current.doc,data})} inspector={drawer}/>
    </div></main>;
}
function StudioProperties({inspector,children}) {
  const [host,setHost]=React.useState(null);
  React.useLayoutEffect(()=>{setHost(inspector.current?.querySelector("[data-studio-inspector]"));},[inspector]);
  return host?ReactDOM.createPortal(children,host):null;
}

const studioSpecs=new Map();
async function studioBlobText(blob) {
  return new Promise((resolve,reject)=>{const r=new FileReader();r.onload=()=>resolve(String(r.result).split(",")[1]);r.onerror=()=>reject(r.error);r.readAsDataURL(blob);});
}
function StudioReadOnly({kind,url}) {
  const [doc,setDoc]=React.useState(null),[error,setError]=React.useState(""),[retry,again]=React.useReducer(n=>n+1,0);
  const spec=studioSpecs.get(kind);
  React.useEffect(()=>{
    let live=true;setError("");setDoc(null);
    fetch(url,{credentials:"same-origin"}).then(r=>{if(!r.ok)throw Error("This submission could not be opened.");return r.json();}).then(d=>{
      if(d.kind!==kind||d.version!==1||!spec.valid(d.data))throw Error("The file format is unavailable.");
      if(live)setDoc(d);
    }).catch(e=>{if(live)setError(e.message);});return ()=>{live=false;};
  },[kind,url,retry,spec]);
  if(error)return <p role="alert">{error} <button onClick={again}>Retry</button></p>;
  if(!doc)return <p role="status">Opening handed-in work…</p>;
  const Editor=spec.editor;
  return <div className="dsn-room"><h3>{doc.title}</h3><Editor readOnly data={doc.data} title={doc.title}/></div>;
}
