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
      await page.evaluate(async({kind,dist,y,aim})=>{
        const g=game,p=g.playerSystem,c=p.camera,t=g.terrainSystem;
        const {regionAt}=await import('./js/regions.js');
        const region={mushroom:'marsh',cactus:'desert'}[kind];
        find:for(let r=1;region&&r<=24;r++){
            for(let x=-r;x<=r;x++)for(let z=-r;z<=r;z++){
                if(Math.max(Math.abs(x),Math.abs(z))!==r||regionAt(x*t.chunkSize,z*t.chunkSize)!==region)continue;
                t.generateChunk(x,z);
                if(g.inventorySystem.harvestableObjects.some(o=>o.type===kind&&!o.mesh.isDisposed()))break find;
            }
        }
        const choices=g.inventorySystem.harvestableObjects.filter(o=>o.type===kind&&!o.mesh.isDisposed());
        const nearest=choices.sort((a,b)=>a.mesh.position.length()-b.mesh.position.length())[0];
        if(!nearest)throw Error('Missing '+kind);
        const at=nearest.mesh.position.clone();
        p.isFlying=true;
        c.position.copyFrom(at).addInPlaceFromFloats(0,y,kind==='herb'?dist:-dist);
        c.setTarget(at.addInPlaceFromFloats(0,aim,0));
      },{kind,dist,y,aim});
      await page.waitForTimeout(480);
      await page.screenshot({path:'checks/'+shot+'.jpg',quality:91});
    };
    for(const kind of ['fiber','herb','mushroom','cactus']){
    await sight(kind,kind==='cactus'?3.4:1.92,1.45,kind==='cactus'?1.21:kind==='mushroom'?.32:kind==='herb'?.94:.55,'meadow-'+kind);
    const results=await page.evaluate(async kind=>{
       const g=game,t=g.terrainSystem,inv=g.inventorySystem;
       const out=[];
       inv.inventory.tools=2;
       const c=g.playerSystem.camera;
       {
           const o=inv.harvestableObjects.filter(o=>o.type===kind&&!o.mesh.isDisposed()).sort((a,b)=>a.mesh.position.subtract(c.position).length()-b.mesh.position.subtract(c.position).length())[0];
           const mesh=o.mesh,source=mesh.sourceMesh,at=mesh.position.clone();
           // Approach from a clear side. A real scene ray must reach this exact instance.
           let picked=false;
           for(let i=0;i<56&&!picked;i++){
               const a=i*Math.PI/4;
               c.position.copyFrom(at).addInPlaceFromFloats(2.4*Math.cos(a),1.95,2.4*Math.sin(a));
               c.setTarget(at.clone().addInPlaceFromFloats(0,[kind==='cactus'?1.12:.33,.47,.23,.68,.82,.92,1.02][Math.floor(i/8)],0));
               c.getViewMatrix(true);
               picked=g.pickTarget()?.pickedMesh===mesh;
           }
           // The herb at spawn overlaps a boulder. Aim for exposed petals.
           if(!picked && kind==='herb'){
               const v=source.getVerticesData('position'),color=source.getVerticesData('color');
               for(let k=0;k<v.length&&!picked;k+=9){
                   if(color[k/3*4+2]<.54 || v[k+1]<.6)continue;
                   const target=BABYLON.Vector3.TransformCoordinates(BABYLON.Vector3.FromArray(v,k),mesh.getWorldMatrix());
                   for(let i=0;i<8&&!picked;i++){
                       const a=i*Math.PI/4;
                       c.position.copyFrom(at).addInPlaceFromFloats(2.5*Math.cos(a),2.05,2.5*Math.sin(a));
                       c.setTarget(target);
                       c.getViewMatrix(true);
                       picked=g.pickTarget()?.pickedMesh===mesh;
                   }
               }
           }
           if(!picked)throw Error(kind+' not reachable with camera');
           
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
       const cache=await caches.open('survival-game-v46-meadow');
       if(!await cache.match('./js/models/meadow.js'))throw Error('Missing offline model');
       return out;
    },kind);
    console.log(results);
    }
    assert.deepEqual(errors,[]);
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
