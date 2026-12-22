const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const fs=require('fs');
const [base,refined]=process.argv.slice(2).map(Number);
async function measure(page,label,travel=false){
 const result=await page.evaluate(async(travel)=>{
   const scene=game.scene;
   await scene.whenReadyAsync();
   const samples=[];
   const calls=[];
   const meter=new BABYLON.SceneInstrumentation(scene);
   const terrain=game.terrainSystem;
   const camera=game.playerSystem.camera;
   const original=terrain.processChunkQueue;
   const streaming=[];
   terrain.processChunkQueue=function(...args){
      const start=performance.now();
      const worked=original.apply(this,args);
      if(worked) streaming.push(performance.now()-start);
      return worked;
   };
   const map=document.getElementById('minimap').getContext('2d');
   const clear=map.clearRect;
   let redraws=0,writes=0;
   map.clearRect=function(...args){redraws++;return clear.apply(this,args)};
   const mutation=new MutationObserver(batch=>writes+=batch.length);
   for(const id of ['weather-status','dungeon-next','location-next','location-progress','minimap','boss-bar','exploration-card']) {
      mutation.observe(document.getElementById(id),{attributes:true,childList:true});
   }
   if(travel)game.playerSystem.isFlying=true;
   let prev;
   await new Promise(resolve=>{
     let n=0;
     const observer=scene.onAfterRenderObservable.add(()=>{
       const now=performance.now();
       if(travel && n>=59)camera.position.set((n-58)*1.2,14,(n-58)*.6);
       if(n>=60){samples.push(now-prev);calls.push(meter.drawCallsCounter.current);}
       prev=now;
       if(++n===360){scene.onAfterRenderObservable.remove(observer);resolve();}
     });
   });
   meter.dispose();
   terrain.processChunkQueue=original;
   map.clearRect=clear;
   mutation.disconnect();
   if(travel)game.playerSystem.isFlying=false;
   const mean=a=>a.reduce((x,y)=>x+y,0)/a.length;
   const median=a=>a.slice().sort((a,b)=>a-b)[Math.floor(a.length/2)];
   return {frames:samples.length,fps:+(1000/mean(samples)).toFixed(2),medianMs:+median(samples).toFixed(2),writes,redraws,
     streamFrames:streaming.length,streamMs:+streaming.reduce((a,b)=>a+b,0).toFixed(1),over25:samples.filter(x=>x>25).length,
     medianDraws:median(calls),sceneMeshes:scene.meshes.length,braziers:game.dungeonSystem.braziers.length,
     p95Ms:+samples.slice().sort((a,b)=>a-b)[284].toFixed(2),width:game.engine.getRenderWidth(),height:game.engine.getRenderHeight(),
     level:game.quality.level,renderer:game.engine.getGlInfo().renderer};
 },travel);
 console.log(label,JSON.stringify(result));
 return result;
}
async function exercise(browser,port) {
 const newBuild=port===refined;
 const page=await browser.newPage({viewport:{width:1920,height:1080}});
 const issues=[];
 page.on('pageerror',e=>{issues.push(String(e));console.log(e.message)});
 page.on('console',m=>{if(m.type()==='error')issues.push(m.text().slice(0,180))});
 page.on('response',r=>{if(r.status()>=400)issues.push(r.url())});
 await page.addInitScript(()=>{let state=72839;Math.random=()=>((state=Math.imul(state,1664525)+1013904223>>>0)/4294967296)});
 const url='http://127.0.0.1:'+port+'/?stats';
 await page.goto(url,{timeout:90000});
 await page.waitForFunction(()=>window.game?.animalSystem&&document.getElementById('loadingScreen').style.display==='none'&&navigator.serviceWorker.controller,null,{timeout:90000});
 await page.evaluate(()=>game.quality.setChoice('high'));
 await page.click('#resume');
 await page.waitForFunction(()=>!game.paused);
 const surface=await measure(page,port+' surface');
 const travel=await measure(page,port+' travel',true);
 if(newBuild) console.log('meter',await page.locator('#frame-rate').textContent());
 await page.evaluate(async()=>{const {STARTER_DUNGEON}=await import('./js/dungeon.js');game.dungeonSystem.enter(STARTER_DUNGEON);});
 await page.waitForFunction(()=>game.dungeonSystem.active);
 const dungeon=await measure(page,port+' Old Barrow');
 if(newBuild){
   await page.waitForFunction(()=>game.audio.samples.size===14);
   const mapCheck=await page.evaluate(()=>{
     const d=game.dungeonSystem, ui=game.uiSystem, cam=game.playerSystem.camera;
     const canvas=document.getElementById('minimap');
     const draw=()=>{ui.drawMinimap();return canvas.toDataURL()};
     const original=draw();
     cam.rotation.y+=1.2;
     const rotated=draw();
     cam.rotation.y-=1.2;
     const restored=draw();
     const marker={kind:'wolf',dungeon:true,mesh:{position:cam.position.clone()}};
     game.animalSystem.animals.push(marker);
     marker.mesh.position.x+=1;
     const threat=draw();
     game.animalSystem.animals.pop();
     return [original!==rotated,original===restored,threat!==restored,draw()===original];
   });
   console.log('minimap',mapCheck);
   assert.deepEqual(mapCheck,[true,true,true,true]);
   await page.screenshot({path:'checks/old-barrow.png'});
   console.log('sound pack',await page.evaluate(()=>[...game.audio.samples.keys()]));
   const result=await page.evaluate(()=>{
     const d=game.dungeonSystem;
     const c=d.chests.find(c=>!c.mimic);
     window.chestTest=c;
     const m=c.mesh;
     const ok=d.openChest(c),again=d.openChest(c);
     return {ok,again,same:m===c.mesh,x:m.position.x,bounds:m.getBoundingInfo().boundingBox.centerWorld.x};
   });
   console.log('chest',result);
   assert.ok(result.ok&&!result.again&&result.same&&Math.abs(result.bounds-result.x)<1);
   await page.waitForFunction(()=>chestTest.mesh.metadata.hinge.progress===1);
   const reopened=await page.evaluate(()=>{
     const d=game.dungeonSystem;
     d.buildFloor(1);
     const saved=d.chests.find(c=>c.key===chestTest.key);
     return saved.opened && saved.mesh.metadata.hinge.progress===1;
   });
   assert.ok(reopened);
   await page.context().setOffline(true);
   await page.reload({timeout:90000});
   await page.waitForFunction(()=>window.game?.animalSystem&&document.getElementById('loadingScreen').style.display==='none',null,{timeout:90000});
   await page.click('#resume');
   await page.evaluate(async()=>{const {STARTER_DUNGEON}=await import('./js/dungeon.js');game.dungeonSystem.enter(STARTER_DUNGEON);});
   await page.waitForFunction(()=>game.audio.samples.size===14);
   console.log('Offline descent and audio OK');
 }
 // Synthetic stress scene with twelve visible moving animals and shadows.
 await page.context().setOffline(false);
 await page.goto('http://127.0.0.1:'+port+'/models.html#wolf');
 await page.waitForFunction(()=>window.BABYLON?.Engine.LastCreatedScene?.isReady());
 const herd=await page.evaluate(async()=>{
    const B=BABYLON,scene=B.Engine.LastCreatedScene,engine=scene.getEngine();
    const {animateWolf}=await import('./js/models/wilderness.js');
    const {createCreatureModel,animateCavern,hasCreatureRig}=await import('./js/models/creatures.js');
    engine.stopRenderLoop();
    scene.getMeshByName('wolf').setEnabled(false);
    const animals=[];
    const shadows=scene.lights.find(l=>l.getShadowGenerator())?.getShadowGenerator();
    for(let i=0;i<12;i++){
        const kind=['icewolf','rime','tyrant','miremother'][i%4];
        const animal=createCreatureModel(scene,kind,i);
        animal.kind=kind;
        animal.gait=animal.stride=i*.11;
        animal.mesh.position.set((i%4-1.5)*4,0,(Math.floor(i/4)-1)*3.6);
        animal.mesh.rotation.y=2.13;
        shadows?.addShadowCaster(animal.mesh,true);
        animals.push(animal);
    }
    const camera=scene.activeCamera;
    camera.setTarget(new B.Vector3(0,1,0));camera.radius=15;camera.alpha=-Math.PI/2;camera.beta=1.15;
    const meter=new B.SceneInstrumentation(scene);
    await scene.whenReadyAsync();
    let prev;
    const samples=[],draws=[];
    await new Promise(resolve=>{
      let frame=0;
      engine.runRenderLoop(()=>{
        for(const a of animals){
            const speed=1.9+Math.sin(frame/50);
            a.clock=frame/60;
            
            if(hasCreatureRig(a.kind))animateCavern(a,1/60,speed/a.mesh.scaling.x);
            else animateWolf(a,1/60,speed/a.mesh.scaling.x);
        }
        scene.render();
        const now=performance.now();
        if(frame>=60){samples.push(now-prev);draws.push(meter.drawCallsCounter.current)}
        prev=now;
        if(++frame===360){engine.stopRenderLoop();resolve()}
      });
    });
    const visible=animals.filter(a=>scene.getActiveMeshes().contains(a.mesh)).length;
    return {fps:+(300000/samples.reduce((a,b)=>a+b,0)).toFixed(2),p95:+samples.sort((a,b)=>a-b)[284].toFixed(2),medianDraws:draws.sort((a,b)=>a-b)[150],visible};
 });
 console.log('Herd',herd);
 assert.equal(herd.visible,12);
 assert.deepEqual(issues,[]);
 await page.context().close();
 return {surface,travel,dungeon,herd};
}
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM,headless:true,args:['--enable-gpu','--use-angle=d3d11','--force-high-performance-gpu','--autoplay-policy=no-user-gesture-required']});
 try{
   const runs=[];
   for(const port of [base,refined,refined,base]) {
      runs.push({build:port===refined?'legends':'frontier',...await exercise(browser,port)});
      fs.writeFileSync('checks/legends.json',JSON.stringify(runs,null,2));
   }
 } finally {await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
