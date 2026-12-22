const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const fs=require('fs');
const [base,refined]=process.argv.slice(2).map(Number);
async function measure(page,label,travel=false){
 const result=await page.evaluate(async(travel)=>{
   const scene=game.scene;
   // The game is already rendering. Measure after sixty warmup frames.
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
   await new Promise((resolve,reject)=>{
     const timer=setTimeout(()=>reject(Error(JSON.stringify({frames:n,paused:game.paused,dead:game.playerSystem.isDead}))),20000);
     let n=0;
     const observer=scene.onAfterRenderObservable.add(()=>{
       const now=performance.now();
       if(travel && n>=59)camera.position.set((n-58)*1.2,14,(n-58)*.6);
       if(n>=60){samples.push(now-prev);calls.push(meter.drawCallsCounter.current);}
       prev=now;
       if(++n===360){clearTimeout(timer);scene.onAfterRenderObservable.remove(observer);resolve();}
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
 await page.evaluate(async()=>{const {STARTER_DUNGEON}=await import('./js/dungeon.js');game.dungeonSystem.enter(STARTER_DUNGEON);});
 await page.waitForFunction(()=>game.dungeonSystem.active);
 const dungeon=await measure(page,port+' Old Barrow');
 const showcase=await page.evaluate(()=>{
   const d=game.dungeonSystem,cam=game.playerSystem.camera;
   const c=d.chests[0];cam.position.set(c.x,d.floorY+1.8,c.z-2.1);
   cam.setTarget(new BABYLON.Vector3(c.x,d.floorY+.52,c.z));
   return d.openChest(c);
 });
 assert.ok(showcase);
 console.log("opened chest",port);
 const opened=await measure(page,port+' opened');
 assert.deepEqual(issues,[]);
 await page.context().close();
 return {dungeon,opened};
}

(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM,headless:true,args:['--enable-gpu','--use-angle=d3d11','--force-high-performance-gpu','--autoplay-policy=no-user-gesture-required']});
 try{
   const runs=[];
   for(const port of [base,refined,refined,base]) {
      runs.push({build:port===refined?'relics':'stockade',...await exercise(browser,port)});
      fs.writeFileSync('checks/relics.json',JSON.stringify(runs,null,2));
   }
 } finally {await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
