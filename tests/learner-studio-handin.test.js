const assert=require('node:assert/strict');
const {audit}=require('../tools/net-audit');
const desk='/control/learning/assignments';
const staff=()=>({who:'staff',as:'NGG-NA-ADM',admin:true,path:desk,width:1280,ready:()=>!!document.querySelector('.asd')});
const learner=()=>({who:'child',as:'NGG-NA-K1',path:'/studio/design',width:390,ready:()=>!!document.querySelector('.dsn-room input[type=file]')});
(async()=>{
  const visits=[staff(),learner(),staff(),learner()];let i=0,id;
  const results=await audit({visits,exercise:async p=>{
    const btn=name=>p.getByRole('button',{name,exact:true});
    if(i===0){
      id=await p.evaluate(async()=>{
        const r=await NGGApi.admin.assignments.desk().save({title:'Centre exhibition',instructions:'Create a poster. Show where to meet.',track:'Graphic Design',status:'published',points:6,
          steps:['Names the meeting place'],studio:{kind:'design',starter:{kind:'design',version:1,title:'Exhibition starter',data:{w:794,h:1123,paper:'#ffffff',layers:[]}}}},false);
        return r.assignmentId;
      });
      assert(id);visits[1].path+='?assignment='+id;visits[3].path+='?assignment='+id;
    }else if(i===1){
      await btn('Start from assignment file').click();await p.locator('.canvas-container').waitFor();
      await btn('Text').click();await btn('Properties').click();
      await p.locator('.dsn-inspector textarea').fill('Meet at the library');await btn('Close properties').click();
      await btn('Review hand-in').click();await p.getByLabel('Names the meeting place').check();
      await btn('Hand in').click();await p.getByText('Handed in. Your instructor will mark it this week.').waitFor();
    }else if(i===2){
      await btn('Centre exhibition').click();await p.getByRole('button',{name:/Tolu Child/}).click();
      await p.locator('.asd .dsn-room canvas').waitFor();
      const source=p.locator('.asd a').filter({hasText:/\.json/}).first();
      const doc=await p.evaluate(async url=>(await fetch(url)).json(),await source.getAttribute('href'));
      assert(doc.data.layers.some(l=>l.text==='Meet at the library'));
      await p.getByLabel(/Feedback to/).fill('The meeting place is clear. Add the day.');
      await btn('Return for changes').click();await p.locator('.asd-chip.is-returned').waitFor();
    }else{
      const a=await p.evaluate(async id=>(await NGGApi.member.assignments()).assignments.find(a=>a.assignmentId===id),id);
      await p.getByText(/The meeting place is clear/).waitFor();
      assert.equal(a.state,'returned');assert.match(a.submission.feedback,/Add the day/);
    }
    i++;
  }});
  for(const r of results){assert(r.drew);assert.deepEqual(r.errs,[]);assert.deepEqual(r.failed,[]);}
  console.log('Design assignment: publish starter, student hand-in, scoped source and PNG, same-renderer marking and returned feedback passed.');
})().catch(e=>{console.error(e);process.exitCode=1;});
