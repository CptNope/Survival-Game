const {chromium}=require('playwright'),fs=require('fs'),assert=require('node:assert/strict');
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM,args:['--enable-gpu','--use-angle=d3d11','--force-high-performance-gpu']});
 try{
 const ports=process.argv.slice(2), order=process.env.ABBA?[0,1,1,0]:process.env.REVERSE?[1,0]:[0,1];
 for(const [j,i] of order.entries()){
    const port=ports[i];
    if(process.env.BASELINE&&i||process.env.NEXT&&!i)continue;
    const page=await browser.newPage({viewport:{width:1600,height:900}});
    page.setDefaultTimeout(90000);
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
    if(Number(process.env.THROTTLE)>1){
        const cdp=await page.context().newCDPSession(page);
        await cdp.send('Emulation.setCPUThrottlingRate',{rate:Number(process.env.THROTTLE)});
    }
    await page.waitForTimeout(700);
    assert.equal(Number(process.env.THROTTLE),4);
    assert.equal(await page.evaluate(()=>game.quality.choice),'high');

    const data=await page.evaluate(async({profile,duration})=>{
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
        if(profile==='light'){
            for(const [o,k] of [[t,'processChunkQueue'],[game.uiSystem,'update'],[game.viewSystem,'place'],
                [t,'unloadChunk'],[t,'populateChunk'],[t,'shapeGround'],[t,'buildGround'],[t,'createGroundCover'],
                [scene,'_evaluateActiveMeshes'],[game.shadowGenerator.getShadowMap(),'render']])watch(o,k,k);
            scene.onBeforeRenderObservable.add(()=>frame.sim=round(performance.now()-begin));
            let startDraw;
            scene.onBeforeDrawPhaseObservable.add(()=>startDraw=performance.now());
            scene.onAfterDrawPhaseObservable.add(()=>frame.main=round(performance.now()-startDraw));
        }else if(profile){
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
        watch(game.dungeonSystem,'scanEntrances','doors');
        watch(game.saveSystem,'save','save');
        watch(game,'updateSettings','settings');
        }
        const initial=scene.meshes.length, yaw=Math.atan2(-57,41);
        let nextZoom=200, jump=1400, roll=3500, nextSwitch=900;
        let switches=0,zooms=0,jumps=0,dodges=0;
        const chunks=new Set();
        let expected=yaw, initialDraws=engine._drawCalls.current;
        const startMode=()=>{
            const ms=prevStamp-start;
            if(!trace.length){
                c.position.set(0,4,0);c.rotation.set(.23,yaw,0);
                p.resetLook();view.setMode('first',false);
            }
            if(ms>=nextSwitch){
                frame.switchAt=++switches;
                view.cycle();
                nextSwitch+=ms>24000?420:900;
            }
            if(ms>=nextZoom){
                if(!view.firstPerson){
                    view.zoomBy(Math.cos(ms*.006)>0?1:-1);
                    frame.zoom=++zooms;
                }
                nextZoom+=160;
            }
            const previous=trace.at(-1)?.ms||0;
            // Sweep and reverse while starting, stopping and strafing.
            frame.ms=round(ms);
            const dx=(Math.sin(ms*.0037)-Math.sin(previous*.0037))*.46;
            const dy=(Math.sin(ms*.005)-Math.sin(previous*.005))*.52;
            c.cameraRotation.y+=dx;
            c.cameraRotation.x+=dy;
            frame.turn=dx;expected+=dx;
            p.updateKeyState(65,ms%5100<400);p.updateKeyState(68,ms%5100>4450);
            p.updateKeyState(87,ms%7300<6950);
            if(ms<12000) {
                if(ms>=jump && p.isGrounded){p.jump();jump+=2800;jumps++}
                if(ms>=roll){if(p.dodge())dodges++;roll+=4200}
            } else {
                // Sustain streaming for the rest of the route using existing flight.
                p.isFlying=true;p.isGrounded=false;
                p.keys.jump=c.position.y<10;
                p.keys.descend=c.position.y>16;
            }
            chunks.add(t.currentChunkX+','+t.currentChunkZ);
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
                frame.x=round(c.position.x);frame.z=round(c.position.z);frame.yaw=c.rotation.y;
                frame.yawErr=Math.abs(c.rotation.y+p.yawTail-expected);
                frame.queue=t.pendingChunks.length;frame.stage=t.building?.length||0;frame.animals=game.animalSystem.animals.length;frame.rig=round(view.distance||0);
                const cam=scene.activeCamera;
                if(!Number.isFinite(cam.position.x+cam.position.y+cam.position.z+cam.rotation.x+cam.rotation.y))frame.bad=true;
                if(prevStamp-start>=duration){
                    engine.onBeginFrameObservable.remove(onStart);
                    engine.onEndFrameObservable.remove(onEnd);
                    p.updateKeyState(87,false);p.keys.sprint=false;resolve();
                }
            });
        });
        return {initial,meshes:scene.meshes.length,trace,switches,zooms,jumps,dodges,chunks:[...chunks]};
    },{profile:process.env.PROFILE,duration:Number(process.env.DURATION)||90000});
    assert.deepEqual(errors,[]);
    const rows=data.trace, pct=(a,f)=>a.slice().sort((x,y)=>x-y)[Math.floor(f*a.length)];
    const metrics={};
    for(const key of ['cpu','yawErr','dt','present','processChunkQueue','render','draws','err','height','poi','landmark','animalSystem','spawn','viewSystem','switch','seasons','uiSystem','picking','visible','shadows','main','doors','save','cameraPass','ambience','sim']){
        const a=rows.map(r=>r[key]).filter(Number.isFinite);if(!a.length)continue;
        metrics[key]=[a.length,...[.5,.95,.99,1].map(q=>pct(a,q*.99999))];
    }
    if(!process.env.DURATION)assert.ok(data.switches>=175 && data.zooms>320 && data.chunks.length>=15);
    assert.ok(!rows.some(r=>r.bad||r.err>.5||r.step>1.5));
    metrics.switchCPU=rows.filter(r=>r.switchAt).map(r=>r.cpu);
    metrics.exceed=rows.filter(r=>r.cpu>1000/60).length;
    console.log(data.switches,data.zooms,data.chunks.length,data.dodges,data.jumps);
    metrics.misses=rows.filter(r=>r.present>24).length;
    console.log(i,{...metrics,switchCPU:Math.max(...metrics.switchCPU)});
    const worst=rows.slice().sort((a,b)=>b.cpu-a.cpu).slice(0,6);
    console.log('first',rows[0].cpu,'peak',worst[0].i,'errors',errors.length);
    fs.writeFileSync('checks/'+(i?'pace5':'pace4')+'-vs5-'+(process.env.RUN||'')+(process.env.ABBA?1+Math.floor(j/2):'')+'.json',JSON.stringify({...data,metrics,profile:!!process.env.PROFILE,throttle:Number(process.env.THROTTLE)||1}));
    await page.context().close();
 }
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
