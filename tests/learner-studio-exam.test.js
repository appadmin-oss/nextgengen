const assert=require('node:assert/strict');
const {audit}=require('../tools/net-audit');
(async()=>{
  const startPage={who:'child',as:'NGG-NA-K1',path:'/studio/design?assignment=ASG-STUDIO-EXAM',width:390,ready:()=>!!document.querySelector('.dsn-room button.dsn-live')};
  const setup=`db_insert('assignments',['assignmentId'=>'ASG-STUDIO-EXAM','title'=>'Timed exhibition','instructions'=>'Make a title and a shape.','track'=>'Graphic Design','centre'=>'Egbeda','points'=>6,'proof'=>'file','steps'=>'[]','status'=>'published','createdAt'=>now_iso(),'updatedAt'=>now_iso(),'studioJson'=>json_encode(['kind'=>'design','minutes'=>1,'disabled'=>['export','photo','paste']])]);`;
  const results=await audit({setup,visits:[startPage],exercise:async p=>{
    await p.getByRole('button',{name:'Start or resume timed exam'}).click();
    await p.locator('.canvas-container').waitFor();assert.equal(await p.getByRole('button',{name:'Export PNG'}).count(),0);
    assert.equal(await p.getByRole('button',{name:'Download file'}).count(),0);assert.equal(await p.getByLabel('Photo',{exact:true}).count(),0);
    const tick=p.waitForResponse(r=>r.url().includes('/studio-attempt.php')&&r.request().postDataJSON().action==='checkpoint'&&r.status()===200);
    await p.getByRole('button',{name:'Text',exact:true}).click();await tick;
    const one=await p.evaluate(()=>NGGApi.member.studioAttempt({assignmentId:'ASG-STUDIO-EXAM',action:'start'}));
    assert.equal(one.deadline-one.startedAt,60);
    await p.context().setOffline(true);
    await p.getByRole('button',{name:'Rectangle',exact:true}).click();
    await p.waitForFunction(()=>document.querySelector('[role=timer]').textContent==='0:00',null,{timeout:75000});
    await p.context().setOffline(false);
    await p.getByText(/Your saved exam was handed in/).waitFor({timeout:20000});
    const r=await p.evaluate(async()=>({attempt:await NGGApi.member.studioAttempt({action:'start',assignmentId:'ASG-STUDIO-EXAM'}),a:(await NGGApi.member.assignments()).assignments.find(a=>a.assignmentId==='ASG-STUDIO-EXAM')}));
    assert(r.attempt.submittedAt>=r.attempt.deadline);assert.equal(r.a.state,'submitted');assert.equal(r.a.submission.files.length,1);   // the file only: at time-up the server hands in the last checkpoint, and checkpoints carry no picture (marking draws the file)
    const committed=await p.evaluate(async u=>(await fetch(u)).json(),r.a.submission.files[0].url);
    assert.deepEqual(committed,one.doc);
  }});
  assert(results[0].drew);assert.deepEqual(results[0].errs,[]);console.log('Timed design: one server minute, restricted tools, offline expiry, reconnect and frozen checkpoint passed.');
})().catch(e=>{console.error(e);process.exitCode=1;});
