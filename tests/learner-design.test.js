/* Use the production bundles, real PHP session, course placement and private media store. */
const assert = require('node:assert/strict');
const { audit } = require('../tools/net-audit');
const visits = [390,1280].map(width => ({who:'child',as:'NGG-NA-K1',path:'/studio/design',width,ready:()=>!!document.querySelector('.dsn-room input[type=file]')}));
(async()=>{
  const results=await audit({visits,exercise:async(page,v)=>{
    const button=(name)=>page.getByRole('button',{name,exact:true});
    await button('Create poster').click();await page.locator('.canvas-container').waitFor();
    await page.getByLabel('File name').fill('Exhibition at '+v.width);
    await button('Text').click();
    if(v.width===390)await button('Properties').click();
    await page.locator('.dsn-inspector textarea').fill('Bring a friend');
    if(v.width===390)await button('Close properties').click();
    await page.waitForFunction(()=>document.querySelector('.dsn-room [role=status]')?.textContent==='Saved');
    for(const type of ['PNG','SVG','PDF']){
      const dl=page.waitForEvent('download');await button('Export '+type).click();const download=await dl;
      assert.equal(await download.failure(),null);
      assert.equal(download.suggestedFilename(),'Exhibition at '+v.width+'.'+type.toLowerCase());
    }
    await page.reload();await button('Exhibition at '+v.width).click();await page.locator('.canvas-container').waitFor();
    const dl=page.waitForEvent('download');await button('Download file').click();const saved=JSON.parse(require('fs').readFileSync(await (await dl).path()));
    assert.equal(saved.kind,'design');assert(saved.data.layers.some(l=>l.text==='Bring a friend'));
    assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  }});
  for(const r of results){assert(r.drew);assert.deepEqual(r.errs,[]);assert.deepEqual(r.failed,[]);}
  console.log('Learner design: real course access, poster edit, save, reload and PNG/SVG/PDF at 390 and 1280 px passed.');
})().catch(e=>{console.error(e);process.exitCode=1;});
