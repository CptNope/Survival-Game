const {chromium}=require('playwright'),fs=require('fs'),assert=require('node:assert/strict');
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM,args:['--enable-gpu','--use-angle=d3d11','--force-high-performance-gpu']});
 try{
 for(const [i,port] of process.argv.slice(2).entries()){
    if(process.env.BASELINE&&i)continue;
    const page=await browser.newPage({viewport:{width:1600,height:900}});
    const errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    await page.goto('http://127.0.0.1:'+port+'/');
    await page.waitForFunction(()=>window.game?.animalSystem && navigator.serviceWorker.controller && document.getElementById('loadingScreen').style.display==='none');
    await page.click('#resume');
    await page.waitForFunction(()=>!game.paused);
    await page.evaluate(()=>game.quality.setChoice('high'));
    await page.waitForTimeout(700);
    await page.evaluate(()=>{game.playerSystem.camera.rotation.set(.23,Math.atan2(-57,41),0);game.viewSystem.setMode('first',false)});
    await page.keyboard.down('Shift');await page.keyboard.down('w');
    const data=await page.evaluate(async()=>{
        const p=game.playerSystem, c=p.camera, t=game.terrainSystem, scene=game.scene;
        c.rotation.set(.23,Math.atan2(-57,41),0);
        const start=c.position.clone(),times=[],streaming=[],moves=[];
        let last=c.position.clone(),builds=0,ms=0;
        const parts={},steps=t.chunkSteps.bind(t);
        t.chunkSteps=(x,z)=>steps(x,z).map((fn,i)=>()=>{const start=performance.now();fn();(parts[i]??=[]).push(+(performance.now()-start).toFixed(2))});
        const process=t.processChunkQueue.bind(t);
        t.processChunkQueue=function(){
            const begin=performance.now();
            const worked=process();
            if(worked){streaming.push(performance.now()-begin);builds++}
            return worked;
        };
        game.viewSystem.setMode('first',false);
        await new Promise(resolve=>{
            const obs=scene.onAfterRenderObservable.add(()=>{
                const dt=game.engine.getDeltaTime();ms+=dt;
                if(times.length===120)game.viewSystem.setMode('third',false);
                if(times.length===240)game.viewSystem.setMode('overhead',false);
                times.push(dt);
                if(times.length>24)moves.push(Math.hypot(last.x-c.position.x,last.z-c.position.z)/dt*1000);
                last.copyFrom(c.position);
                if(ms>6300){scene.onAfterRenderObservable.remove(obs);resolve()}
            });
        });

        const pct=(a,t)=>a.sort((a,b)=>a-b)[Math.floor(a.length*t)];
        return {parts,frames:times.length,p95:pct(times,.95),p99:pct(times,.99),worst:Math.max(...times),distance:Math.hypot(c.position.x-start.x,c.position.z-start.z),speedMedian:pct(moves,.5),speedP5:pct(moves,.05),chunks:t.chunkMap.size,builds,queueWorst:Math.max(...streaming),queueP95:pct(streaming,.95)};
    });
    await page.keyboard.up('w');await page.keyboard.up('Shift');
    console.log(i,data);assert.ok(data.distance>45);assert.deepEqual(errors,[]);
    fs.writeFileSync('checks/'+(i?'highlands':'relics')+'-stream.json',JSON.stringify(data,null,2));
    await page.close();
 }
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
