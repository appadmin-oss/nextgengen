const artPresets = {"A4 portrait":[794,1123],"Square post":[1080,1080],"Story":[1080,1920],"Poster":[1123,1587],"Slide":[1280,720]};
function artLayer(type, extra={}) {
  return {id:crypto.randomUUID(),type,name:type==="text"?"Heading":type==="image"?"Photo":"Shape",x:48,y:80,w:260,h:120,fill:"#243967",stroke:"#243967",outline:0,radius:0,opacity:1,angle:0,visible:true,locked:false,
    text:"Your headline",font:"Inter",size:56,...extra};
}
function artStarter() {
  return {w:794,h:1123,paper:"#f7ebce",layers:[
    artLayer("rect",{name:"Cobalt panel",x:55,y:58,w:684,h:540,fill:"#23449b"}),
    artLayer("ellipse",{name:"Sun",x:261,y:106,w:310,h:310,fill:"#ffc451"}),
    artLayer("rect",{name:"Horizon",x:55,y:382,w:684,h:216,fill:"#df6246"}),
    artLayer("text",{name:"Event title",text:"OPEN STUDIO",x:55,y:663,w:684,color:"#192744",fill:"#192744",size:78}),
    artLayer("text",{name:"Invitation",text:"Saturday · 10 am\nAba Arts Club",x:55,y:819,w:650,fill:"#192744",size:42})]};
}
function artValid(data) {
  return data && [data.w,data.h].every(n=>Number.isFinite(n)&&n>=80&&n<=2400) && /^#[0-9a-f]{6}$/i.test(data.paper) &&
    Array.isArray(data.layers)&&data.layers.length<=100 && new Set(data.layers.map(l=>l?.id)).size===data.layers.length &&
    data.layers.every(l=>l && typeof l.id==="string" && ["rect","ellipse","text","image"].includes(l.type) &&
      [l.x,l.y,l.w,l.h,l.size,l.angle,l.opacity,l.radius,l.outline].every(Number.isFinite) && l.w>0 && l.h>0 &&
      typeof l.name==="string" && typeof l.text==="string" && typeof l.font==="string" &&
      /^#[0-9a-f]{6}$/i.test(l.fill) && /^#[0-9a-f]{6}$/i.test(l.stroke) &&
      (l.type!=="image"||/^data:image\/(?:png|jpeg|webp);base64,/.test(l.src)));
}
/* Canvas, exports and read-only work all use this renderer. Only editor canvases attach transformation handlers. */
async function artDraw(canvas,f,data,signal) {
  const next=await Promise.all(data.layers.map(async l=>{
    const opts={left:l.x,top:l.y,originX:"left",originY:"top",angle:l.angle,fill:l.fill,stroke:l.stroke,
      strokeWidth:l.outline,opacity:l.opacity,visible:l.visible,selectable:!l.locked,evented:!l.locked,objectCaching:false};
    let obj;
    if(l.type==="text") obj=new f.Textbox(l.text,{...opts,width:l.w,fontSize:l.size,fontFamily:l.font,splitByGrapheme:false});
    else if(l.type==="ellipse") obj=new f.Ellipse({...opts,rx:l.w/2,ry:l.h/2});
    else if(l.type==="image"){
      obj=await f.FabricImage.fromURL(l.src,{signal});
      const crop=Math.min(.45,Math.max(0,Number(l.crop)||0)), iw=obj.width, ih=obj.height;
      obj.set({...opts,cropX:iw*crop,cropY:ih*crop,width:iw*(1-2*crop),height:ih*(1-2*crop),scaleX:l.w/(iw*(1-2*crop)),scaleY:l.h/(ih*(1-2*crop))});
    } else obj=new f.Rect({...opts,width:l.w,height:l.h,rx:l.radius,ry:l.radius});
    obj.studioId=l.id;return obj;
  }));
  if(signal?.aborted)return;
  canvas.clear();canvas.backgroundColor=data.paper;canvas.add(...next);canvas.requestRenderAll();
}
async function artExport(data,format) {
  const f=await loadVendor("fabric"),canvas=new f.StaticCanvas(document.createElement("canvas"),{width:data.w,height:data.h,enableRetinaScaling:false});
  try{
    await artDraw(canvas,f,data);canvas.renderAll();
    if(format==="SVG")return new Blob([canvas.toSVG()],{type:"image/svg+xml"});
    if(format==="PDF"){
      const lib=await loadVendor("jspdf");
      const pdf=new lib.jsPDF({unit:"px",hotfixes:["px_scaling"],orientation:data.w>data.h?"landscape":"portrait",format:[data.w,data.h]});
      pdf.addImage(canvas.toDataURL({format:"png"}),"PNG",0,0,data.w,data.h);
      return pdf.output("blob");
    }
    return await canvas.toBlob({format:"png"});
  }finally{await canvas.dispose();}
}
function StudioDesignEdit({data,change,title,inspector,readOnly=false,disabledTools=[]}) {
  const el=React.useRef(),host=React.useRef(),fc=React.useRef(),clipboard=React.useRef(),undo=React.useRef([]),redo=React.useRef([]);
  const latest=React.useRef();latest.current={data,change};
  const [selected,select]=React.useState([]),[ready,setReady]=React.useState(0),[error,setError]=React.useState(""),[snap,setSnap]=React.useState(true),[zoom,setZoom]=React.useState(1);
  const [retry,reload]=React.useReducer(n=>n+1,0),[size,setSize]=React.useState(0);
  const layer=data.layers.find(l=>l.id===selected[0]);
  function edit(next){if(readOnly)return;undo.current.push(latest.current.data);if(undo.current.length>(document.documentElement.classList.contains("lite")?8:32))undo.current.shift();redo.current=[];change(next);}
  function patch(props){edit({...data,layers:data.layers.map(l=>selected.includes(l.id)&&(!l.locked||Object.hasOwn(props,"locked"))?{...l,...props}:l)});}
  function history(back){const from=back?undo:redo,to=back?redo:undo;if(!from.current.length)return;to.current.push(data);change(from.current.pop());}
  function insert(layers){if(data.layers.length+layers.length>100){setError("One artboard holds up to 100 layers.");return;}edit({...data,layers:data.layers.concat(layers)});select(layers.map(l=>l.id));}
  function copy(){clipboard.current=data.layers.filter(l=>selected.includes(l.id));}
  function paste(){if(disabledTools.includes("paste"))return;if(clipboard.current?.length)insert(clipboard.current.map(l=>({...l,id:crypto.randomUUID(),x:l.x+10,y:l.y+10,name:l.name+" copy",locked:false})));}
  function nudge(x,y){edit({...data,layers:data.layers.map(l=>selected.includes(l.id)&&!l.locked?{...l,x:l.x+x,y:l.y+y}:l)});}
  function reorder(direction){const list=data.layers.slice(), i=list.findIndex(l=>l.id===layer?.id);if(i<0||i+direction<0||i+direction>=list.length)return;[list[i],list[i+direction]]=[list[i+direction],list[i]];edit({...data,layers:list});}
  function distribute(axis){
    const width=axis==="x"?"w":"h", items=data.layers.filter(l=>selected.includes(l.id)&&!l.locked).sort((a,b)=>a[axis]-b[axis]);
    if(items.length<3)return;
    const end=items.at(-1), gap=(end[axis]+end[width]-items[0][axis]-items.reduce((s,l)=>s+l[width],0))/(items.length-1);
    let pos=items[0][axis];const offsets=new Map(items.map(l=>{const p=pos;pos+=l[width]+gap;return [l.id,p];}));
    edit({...data,layers:data.layers.map(l=>offsets.has(l.id)?{...l,[axis]:offsets.get(l.id)}:l)});
  }
  async function imageFile(file) {
    if(!file)return;
    try{
      if(!["image/jpeg","image/png","image/webp"].includes(file.type))throw Error("Use a JPEG, PNG or WebP photo.");
      const bitmap=await createImageBitmap(file);
      const scale=Math.min(1,1000/Math.max(bitmap.width,bitmap.height)), c=document.createElement("canvas");
      c.width=Math.round(bitmap.width*scale);c.height=Math.round(bitmap.height*scale);c.getContext("2d").drawImage(bitmap,0,0,c.width,c.height);bitmap.close();
      const w=Math.min(data.w/2,c.width);insert([artLayer("image",{name:file.name,src:c.toDataURL("image/webp",.78),w,h:w*c.height/c.width})]);
    }catch(e){setError(e.message);}
  }
  const handlers=React.useRef();handlers.current={select,snap,edit,selected};
  React.useEffect(()=>{
    let dead=false,c;setError("");
    loadVendor("fabric").then(f=>{
      if(dead)return;f.config.configure({devicePixelRatio:Math.min(window.devicePixelRatio||1,2)});
      c=readOnly?new f.StaticCanvas(el.current):new f.Canvas(el.current,{preserveObjectStacking:true,selection:false});
      fc.current=c;
      const pick=e=>{const id=e.target?.studioId;if(id)handlers.current.select([id]);};
      c.on("mouse:down",pick);
      c.on("object:modified",e=>{
        const o=e.target,current=latest.current.data,l=current.layers.find(l=>l.id===o.studioId);if(!l)return;
        const round=n=>handlers.current.snap?Math.round(n/8)*8:Math.round(n);
        const guide=(n,mid)=>Math.abs(n-mid)<=5?mid:round(n);
        const width=Math.max(1,o.getScaledWidth()-l.outline),height=Math.max(1,o.getScaledHeight()-l.outline);
        const changed={...l,x:guide(o.left,(current.w-width)/2),y:guide(o.top,(current.h-height)/2),angle:o.angle,w:width,h:height};
        if(l.type==="text")changed.size=Math.max(6,l.size*o.scaleY);
        handlers.current.edit({...current,layers:current.layers.map(x=>x.id===l.id?changed:x)});
      });
      setReady(n=>n+1);
    }).catch(e=>{if(!dead)setError(e.message);});
    const ro=new ResizeObserver(entries=>setSize(entries[0].contentRect.width));ro.observe(host.current);
    return ()=>{dead=true;ro.disconnect();fc.current=null;c?.dispose();};
  },[retry,readOnly]);
  React.useEffect(()=>{
    const c=fc.current;if(!c||!size)return;
    const k=Math.min(size/data.w,680/data.h)*zoom;c.setDimensions({width:Math.round(data.w*k),height:Math.round(data.h*k)});c.setZoom(k);
    const abort=new AbortController();
    artDraw(c,window.fabric,data,abort.signal).then(()=>{if(abort.signal.aborted)return;const o=c.getObjects().find(o=>o.studioId===handlers.current.selected[0]);if(o&&c.setActiveObject)c.setActiveObject(o);c.requestRenderAll();}).catch(e=>{if(!abort.signal.aborted)setError(e.message);});
    return ()=>abort.abort();
  },[data,size,ready,zoom]);
  React.useEffect(()=>{const c=fc.current;if(!c?.setActiveObject)return;const o=c.getObjects().find(o=>o.studioId===selected[0]);if(o)c.setActiveObject(o);else c.discardActiveObject();c.requestRenderAll();},[selected]);
  React.useEffect(()=>{
    if(readOnly)return;
    function key(e){
      if(e.target.closest("input,textarea,select,[contenteditable=true]")||e.altKey)return;
      const cmd=e.ctrlKey||e.metaKey, k=e.key.toLowerCase();
      if(cmd&&k==="z")history(!e.shiftKey);else if(cmd&&k==="y")history(false);else if(cmd&&k==="c")copy();else if(cmd&&k==="v")paste();else if(cmd&&k==="d"){copy();paste();}
      else if(!cmd&&selected.length&&k.startsWith("arrow")){const n=e.shiftKey?10:1;nudge(k==="arrowleft"?-n:k==="arrowright"?n:0,k==="arrowup"?-n:k==="arrowdown"?n:0);}
      else if(!cmd&&["t","r","o"].includes(k))insert([artLayer({t:"text",r:"rect",o:"ellipse"}[k])]);else return;
      e.preventDefault();
    }window.addEventListener("keydown",key);return ()=>window.removeEventListener("keydown",key);
  });
  return <section aria-label="Artboard">
    {error&&<p role="alert">{error} <button onClick={reload}>Retry</button></p>}
    {!ready&&<p role="status">Loading the drawing tools…</p>}
    {!readOnly&&<div className="dsn-actions">{[["Text","text"],["Rectangle","rect"],["Ellipse","ellipse"]].map(([name,t])=><button key={t} onClick={()=>insert([artLayer(t)])}>{name}</button>)}
      {!disabledTools.includes("photo")&&<label>Photo<input type="file" accept="image/png,image/jpeg,image/webp" onChange={e=>{imageFile(e.target.files[0]);e.target.value="";}}/></label>}
      <button disabled={!undo.current.length} onClick={()=>history(true)}>Undo</button><button disabled={!redo.current.length} onClick={()=>history(false)}>Redo</button>
      <button onClick={()=>setZoom(1)}>Fit</button><button onClick={()=>setZoom(z=>Math.min(2,z+.25))}>Zoom in</button>
      {!disabledTools.includes("export")&&["PNG","SVG","PDF"].map(format=><button key={format} onClick={async()=>{try{studioDownload(await artExport(data,format),title+"."+format.toLowerCase());}catch(e){setError(e.message);}}}>Export {format}</button>)}</div>}
    <div className="dsn-artboard" ref={host}><canvas ref={el} aria-label={title}/></div>
    {!readOnly&&<><p>Use T for text, R for rectangle and O for ellipse. Arrow keys move a layer. Hold Shift for 10 pixels. Ctrl or Command with C, V, D or Z copies, pastes, duplicates or undoes.</p>
    <StudioProperties inspector={inspector}><h2>Artboard</h2><label>Preset<select value={Object.keys(artPresets).find(k=>artPresets[k][0]===data.w&&artPresets[k][1]===data.h)||""} onChange={e=>{const [w,h]=artPresets[e.target.value];edit({...data,w,h});}}>{Object.keys(artPresets).map(k=><option key={k}>{k}</option>)}</select></label>
    <button aria-pressed={snap} onClick={()=>setSnap(!snap)}>Snap to grid and centre guides</button><h2>Layers</h2>
    <p>Choose layers to align or distribute them.</p>{data.layers.slice().reverse().map(l=><label key={l.id}><span><input type="checkbox" checked={selected.includes(l.id)} onChange={e=>select(e.target.checked?[l.id,...selected]:selected.filter(id=>id!==l.id))}/> {l.name}</span></label>)}
    {layer&&<><p aria-live="polite">{selected.length} selected · {layer.name}</p>
      <label>Layer name<input value={layer.name} onChange={e=>patch({name:e.target.value})}/></label>
      <div className="dsn-actions"><button aria-pressed={layer.locked} onClick={()=>patch({locked:!layer.locked})}>Lock</button><button aria-pressed={!layer.visible} onClick={()=>patch({visible:!layer.visible})}>Hide</button>
        <button onClick={()=>reorder(1)}>Bring forward</button><button onClick={()=>reorder(-1)}>Send backward</button>
        <button onClick={()=>{copy();paste();}}>Duplicate</button><button onClick={()=>{edit({...data,layers:data.layers.filter(l=>!selected.includes(l.id)||l.locked)});select([]);}}>Delete</button></div>
      {layer.type==="text"&&<><label>Text<textarea aria-label="Layer text" value={layer.text} onChange={e=>patch({text:e.target.value})}/></label><label>Font<select value={layer.font} onChange={e=>patch({font:e.target.value})}>{["Inter","Epilogue","Source Sans 3","Georgia"].map(s=><option key={s}>{s}</option>)}</select></label></>}
      {[["Left","x"],["Top","y"],["Width","w"],["Height","h"],["Rotation","angle"],["Stroke width","outline"],["Corner radius","radius"],...(layer.type==="text"?[["Type size","size"]]:[])].map(([label,k])=><label key={k}>{label}<input type="number" value={Math.round(layer[k])} onChange={e=>{if(e.target.value!=="")patch({[k]:["w","h","size"].includes(k)?Math.max(1,+e.target.value):+e.target.value});}}/></label>)}
      <label>Opacity<input type="range" min="0" max="1" step=".05" value={layer.opacity} onChange={e=>patch({opacity:+e.target.value})}/></label>
      {layer.type==="image"&&<label>Crop from each edge<input type="range" min="0" max=".45" step=".01" value={layer.crop||0} onChange={e=>patch({crop:+e.target.value})}/></label>}
      {["fill","stroke"].map(k=><label key={k}>{k==="fill"?"Fill":"Stroke"} colour<input type="color" value={layer[k]} onChange={e=>patch({[k]:e.target.value})}/><input aria-label={k+" hex"} key={layer.id+layer[k]} defaultValue={layer[k]} pattern="#[0-9a-fA-F]{6}" onBlur={e=>{if(e.target.checkValidity())patch({[k]:e.target.value});else e.target.reportValidity();}}/></label>)}
      <div className="dsn-actions">{["Left","Centre","Right","Top","Middle","Bottom"].map((a,i)=><button key={a} onClick={()=>edit({...data,layers:data.layers.map(l=>!selected.includes(l.id)||l.locked?l:{...l,...(i<3?{x:[0,(data.w-l.w)/2,data.w-l.w][i]}:{y:[0,(data.h-l.h)/2,data.h-l.h][i-3]})})})}>{a}</button>)}
      <button disabled={selected.length<3} onClick={()=>distribute("x")}>Space horizontally</button><button disabled={selected.length<3} onClick={()=>distribute("y")}>Space vertically</button></div>
    </>}</StudioProperties></>}
  </section>;
}
const studioDesignSpec={kind:"design",title:"Design Studio",noun:"poster",invitation:"Open a poster you can change, layer by layer.",defaultTitle:"Open Studio poster",starter:artStarter,valid:artValid,editor:StudioDesignEdit};
function LearnerDesignStudio(){return <StudioShell spec={studioDesignSpec}/>;}
studioDesignSpec.previews=async data=>({png:await artExport(data,"PNG")});
studioSpecs.set("design",studioDesignSpec);
