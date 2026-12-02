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
  const owner = JSON.stringify([member,spec.kind]);
  const [entries,setEntries] = React.useState(null), [issue,setIssue] = React.useState(""), [attempt,retry] = React.useReducer(n=>n+1,0);
  const [opened,setOpened] = React.useState(null), [busy,setBusy] = React.useState(false);
  React.useEffect(()=>{
    let active = true;
    setIssue(""); setEntries(null);
    (async()=>{
      const local = await studioDB.list(owner);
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
  },[attempt,owner,spec.kind]);
  function newFile(doc) {
    const id=crypto.randomUUID();
    setOpened({key:owner+id,owner,id,base:"",dirty:true,doc:doc||{kind:spec.kind,version:1,title:spec.defaultTitle,data:spec.starter()}});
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
  if(opened) return <StudioWork key={opened.id} initial={opened} spec={spec} onBack={()=>{setOpened(null);retry();}}/>;
  return <main className="dsn-room"><header><a href="/dashboard/learning">My learning</a><h1>{spec.title}</h1></header>
    {issue&&<p role="alert">{issue} <button onClick={retry}>Retry</button></p>}
    {entries===null ? !issue&&<p role="status">Loading your files…</p> : <section><h2>My files</h2>
      {entries.length===0&&<p>{spec.invitation}</p>}
      <div className="dsn-actions"><button className="dsn-live" onClick={()=>newFile()}>Create {spec.noun}</button><label>Import file <input type="file" accept=".json" onChange={e=>{importFile(e.target.files[0]);e.target.value="";}}/></label></div>
      <ul>{entries.map(e=><li key={e.id}><button disabled={busy} onClick={()=>loadFile(e)}>{e.title}</button></li>)}</ul>
    </section>}</main>;
}
function StudioWork({initial,spec,onBack}) {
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
  function closePanel(){setPanel(false);panelButton.current?.focus();}
  React.useEffect(()=>{if(panel)panelClose.current?.focus();},[panel]);
  const Editor=spec.editor;
  return <main className="dsn-room"><header className="dsn-actions"><button onClick={async()=>{try{await persist(record.current);onBack();}catch(_){setFault("Device save failed. Download a copy first.");}}}>My files</button><h1>{spec.title}</h1>
    <label>File name <input maxLength={120} value={doc.title} onChange={e=>change({...doc,title:e.target.value})} onBlur={()=>{if(!record.current.doc.title.trim())change({...record.current.doc,title:spec.defaultTitle});}}/></label>
    <span role="status">{status}</span><button onClick={()=>studioDownload(new Blob([JSON.stringify(doc)],{type:"application/json"}),doc.title+".json")}>Download file</button>
    <button className="dsn-props-toggle" ref={panelButton} aria-expanded={panel} onClick={()=>setPanel(!panel)}>Properties</button></header>
    {fault&&<p role="alert">{fault} <button onClick={sync}>Retry save</button></p>}
    <div className="dsn-workgrid" onKeyDown={e=>{if(e.key==="Escape"&&panel)closePanel();}}>
      <aside className={"dsn-inspector"+(panel?" is-open":"")} aria-label="Properties" ref={drawer}><button ref={panelClose} className="dsn-props-toggle" onClick={closePanel}>Close properties</button><div ref={node=>{if(node)node.dataset.studioInspector="";}}/></aside>
      <Editor data={doc.data} title={doc.title} change={data=>change({...record.current.doc,data})} inspector={drawer}/>
    </div></main>;
}
function StudioProperties({inspector,children}) {
  const [host,setHost]=React.useState(null);
  React.useLayoutEffect(()=>{setHost(inspector.current?.querySelector("[data-studio-inspector]"));},[inspector]);
  return host?ReactDOM.createPortal(children,host):null;
}
