// Exercise the installed game and observe actual harvest and regrowth events.
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM,args:['--enable-gpu','--use-angle=d3d11']});
 try{
    const page=await browser.newPage({viewport:{width:1440,height:900}});
    const errors=[];
    page.on('pageerror',e=>errors.push(String(e)));
    page.on('response',r=>{if(r.status()>=400)errors.push(r.url())});
    await page.goto('http://127.0.0.1:'+process.argv[3]+'/');
    await page.waitForFunction(()=>window.game?.animalSystem&&navigator.serviceWorker.controller&&document.getElementById('loadingScreen').style.display==='none');
    await page.click('#resume');
    await page.waitForFunction(()=>!game.paused);
    await page.evaluate(()=>game.quality.setChoice('high'));
    const sight=async(kind,dist,y,aim,shot)=>{
      await page.evaluate(({kind,dist,y,aim})=>{
        const g=game,p=g.playerSystem,c=p.camera,t=g.terrainSystem;
        const choices=g.inventorySystem.harvestableObjects.filter(o=>o.type===kind&&!o.mesh.isDisposed());
        const nearest=choices.sort((a,b)=>a.mesh.position.length()-b.mesh.position.length())[0];
        if(!nearest)throw Error('Missing '+kind);
        const at=nearest.mesh.position.clone();
        p.isFlying=true;
        c.position.copyFrom(at).addInPlaceFromFloats(kind==='berry'?dist:0,y,kind==='berry'?0:-dist);
        c.setTarget(at.addInPlaceFromFloats(0,aim,0));
      },{kind,dist,y,aim});
      await page.waitForTimeout(480);
      await page.screenshot({path:'checks/'+shot+'.jpg',quality:91});
    };
    await sight('tree',10,2.1,3.5,'grove-day');
    await sight('berry',2.6,1.55,.55,'grove-berry');
    const results=await page.evaluate(async()=>{
       const g=game,t=g.terrainSystem,inv=g.inventorySystem;
       const out=[];
       inv.inventory.tools=2;
       const c=g.playerSystem.camera;
       for(const kind of ['berry','tree','rock','ore']){
           const o=inv.harvestableObjects.filter(o=>o.type===kind&&!o.mesh.isDisposed()).sort((a,b)=>a.mesh.position.length()-b.mesh.position.length())[0];
           const mesh=o.mesh,source=mesh.sourceMesh,at=mesh.position.clone();
           // Approach from a clear side. A real scene ray must reach this exact instance.
           let picked=false;
           for(let i=0;i<8&&!picked;i++){
               const a=i*Math.PI/4;
               c.position.copyFrom(at).addInPlaceFromFloats(2.4*Math.cos(a),1.95,2.4*Math.sin(a));
               c.setTarget(at.clone().addInPlaceFromFloats(0,kind==='tree'?1.12:.57,0));
               c.getViewMatrix(true);
               picked=g.pickTarget()?.pickedMesh===mesh;
           }
           if(!picked)throw Error(kind+' not reachable with camera');
           if(kind==='berry')await new Promise(resolve=>setTimeout(resolve,125));
           for(let n=0;n<10&&inv.harvestableObjects.includes(o);n++){
               inv.nextSwingAt=0;
               if(!inv.tryHarvest())throw Error(kind+' refused harvest');
           }
           if(!t.harvestedIds.has(o.resourceId))throw Error('not harvested');
           await new Promise(resolve=>setTimeout(resolve,950));
           if(!mesh.isDisposed()||source.isDisposed())throw Error(kind+' pooled disposal');
           t.regrow(g.dayCount+30);
           const copy=inv.harvestableObjects.find(item=>item.resourceId===o.resourceId);
           if(!copy||!copy.mesh.position.equals(at)||copy.mesh.sourceMesh!==source)throw Error(kind+' changed on regrowth');
           out.push([kind,o.resourceId,o.hits,copy.mesh.isPickable]);
       }
       c.position.set(6,4,8);
       const cache=await caches.open('survival-game-v45-grove');
       if(!await cache.match('./js/models/grove.js'))throw Error('Missing offline model');
       return out;
    });
    console.log(results);
    for(const day of [5,8,11,2]){
       await page.evaluate(day=>{game.dayCount=day;game.seasons.refresh(true)},day);
       await sight('tree',10,2.1,3.5,'grove-'+day);
    }
    assert.deepEqual(errors,[]);
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
