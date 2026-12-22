const {chromium}=require('playwright'),fs=require('fs'),assert=require('node:assert/strict');
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM,args:['--enable-gpu','--use-angle=d3d11','--force-high-performance-gpu']});
 try{
 for(const [i,port] of process.argv.slice(2).entries()){
    if(process.env.BASELINE&&i||process.env.NEXT&&!i)continue;
    const page=await browser.newPage({viewport:{width:1600,height:900}});
    const errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    await page.addInitScript(()=>{
        let s=174;
        Math.random=()=>((s=Math.imul(1664525,s)+1013904223>>>0)/4294967296);
    });
    await page.goto('http://127.0.0.1:'+port+'/');
    await page.waitForFunction(()=>window.game?.animalSystem && navigator.serviceWorker.controller && document.getElementById('loadingScreen').style.display==='none');
    await page.click('#resume');
    await page.waitForFunction(()=>!game.paused);
    await page.evaluate(()=>game.quality.setChoice('high'));
    await page.waitForTimeout(700);

    const data=await page.evaluate(async()=>{
        const {engine,scene,viewSystem:view,terrainSystem:t,playerSystem:p}=game,c=p.camera;
        const trace=[],round=x=>Math.round(x*100)/100;
        let frame={},last=c.position.clone(),start,prevStamp,begin;
        function watch(obj,key,tag){
            const fn=obj[key];
            obj[key]=function(...args){
                const a=performance.now(),r=fn.apply(this,args);
                const cost=round(performance.now()-a);
                if(cost>=.1)frame[tag]=(frame[tag]||0)+cost;
                return r;
            };
        }
        for(const key of ['animalSystem','uiSystem','playerSystem','viewSystem','seasons','legends','pois','weatherSystem','buildSystem','dungeonSystem','inventorySystem','effects','saveSystem'])watch(game[key],'update',key);
        for(const key of ['processChunkQueue','unloadChunk','extendHorizon','buildGround','populateChunk','createGroundCover','recolorChunk'])watch(t,key,key);
        watch(game.animalSystem,'spawnAnimal','spawn');
        watch(game.pois,'place','poi');
        watch(view,'setMode','switch');
        watch(scene,'render','render');
        watch(game.explorationSystem,'populateChunk','landmark');
        for(const key of ['gear','buffs','regions','raids','fishing','gardens','companion','archery','survivalSystem','explorationSystem']) if(game[key]?.update) watch(game[key],'update',key);
        for(const [obj,key,tag] of [
            [scene,'_evaluateActiveMeshes','visible'],[scene._renderingManager,'render','draw'],[game.shadowGenerator.getShadowMap(),'render','shadows'],
            [p,'watchSolids','solids'],[p,'clearSolids','trunks'],[c,'update','camera'],[scene,'pickWithRay','picking'],
            [game,'updateAmbience','ambience'],[game,'updateDayNightCycle','sky'],[scene,'updateTransformMatrix','matrix'],
            [game.buildSystem,'updatePlacement','placement'],[game.uiSystem,'targetHint','hint'],[game,'pickTarget','aim'],
            [scene,'_renderForCamera','cameraPass'],[scene,'_animate','motion']]) if(obj?.[key]) watch(obj,key,tag);
        scene.onBeforeRenderObservable.add(()=>{frame.sim=round(performance.now()-begin)});
        scene.onBeforeCameraRenderObservable.add(()=>{frame.pre=round(performance.now()-begin)});
        let drawStart;
        scene.onBeforeDrawPhaseObservable.add(()=>{drawStart=performance.now()});
        scene.onAfterDrawPhaseObservable.add(()=>{frame.main=round(performance.now()-drawStart)});
        const yaw=Math.atan2(-57,41);
        const route=['first','third','overhead','first','third','overhead'];
        let old=-1;
        const initial=scene.meshes.length,initialDraws=engine._drawCalls.current;
        const startMode=()=>{
            const idx=Math.min(route.length-1,Math.floor((document.timeline.currentTime-start)/2100));
            if(idx===old)return;
            if(idx===0||idx===3){
                c.position.set(0,4,0);c.rotation.set(.23,yaw,0);p.resetLook();
            }
            frame.switchAt=idx;
            view.setMode(route[idx],false);
            if(idx===3)c.rotation.x=.23;
            old=idx;
        };
        await new Promise(resolve=>{
            const onStart=engine.onBeginFrameObservable.add(()=>{
                begin=performance.now();const stamp=document.timeline.currentTime;
                if(!start){start=stamp;prevStamp=stamp;p.updateKeyState(87,true);p.keys.sprint=true}
                frame={i:trace.length,dt:round(engine.getDeltaTime()),present:round(stamp-prevStamp)};
                prevStamp=stamp;
                startMode();
                frame.mode=view.mode;
            });
            const onEnd=engine.onEndFrameObservable.add(()=>{
                if(begin===undefined)return;
                frame.cpu=round(performance.now()-begin);
                frame.step=+Math.hypot(c.position.x-last.x,c.position.z-last.z).toFixed(6);
                frame.err=round(1000*BABYLON.Vector3.Distance(scene.activeCamera.globalPosition,scene.activeCamera.position));
                frame.height=round(1000*(c.position.y-2-t.getPerlinHeight(c.position.x,c.position.z)));
                frame.draws=engine._drawCalls?.current-(trace.at(-1)?.total??initialDraws);
                frame.total=engine._drawCalls?.current;
                last.copyFrom(c.position);
                trace.push(frame);
                if(prevStamp-start>=12600){
                    engine.onBeginFrameObservable.remove(onStart);
                    engine.onEndFrameObservable.remove(onEnd);
                    p.updateKeyState(87,false);p.keys.sprint=false;resolve();
                }
            });
        });
        return {initial,meshes:scene.meshes.length,trace};
    });
    assert.deepEqual(errors,[]);
    const rows=data.trace, pct=(a,f)=>a.slice().sort((x,y)=>x-y)[Math.floor(f*a.length)];
    const metrics={};
    for(const key of ['cpu','dt','present','processChunkQueue','render','draws','err','height','poi','landmark','animalSystem','spawn','viewSystem','switch','seasons','uiSystem','picking','visible','shadows','main','cameraPass','ambience','sim']){
        const a=rows.map(r=>r[key]).filter(Number.isFinite);if(!a.length)continue;
        metrics[key]=[a.length,...[.5,.95,.99,1].map(q=>pct(a,q*.99999))];
    }
    const transitions=rows.filter(r=>r.switchAt!==undefined).map(r=>r.i);
    const smooth=rows.filter(r=>!transitions.some(i=>r.i>=i&&r.i<i+25));
    const mm=smooth.map(r=>Math.abs(1000*r.step-r.present*9.5));
    metrics.motionErrorMm=[pct(mm,.5),pct(mm,.95),pct(mm,.99)];
    metrics.misses=rows.filter(r=>r.present>24).length;
    console.log(i,metrics);
    const worst=rows.slice().sort((a,b)=>b.cpu-a.cpu).slice(0,6);
    console.log(JSON.stringify(worst.slice(0,3)));
    fs.writeFileSync('checks/'+(i?'stride':'glide')+'-route'+(process.env.RUN||'')+'.json',JSON.stringify({...data,metrics}));
    await page.close();
 }
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
