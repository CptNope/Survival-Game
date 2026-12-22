const {chromium}=require('playwright'),fs=require('fs'),assert=require('node:assert/strict');
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM,args:['--enable-gpu','--use-angle=d3d11','--force-high-performance-gpu']});
 try{
 for(const [i,port] of process.argv.slice(2).entries()){
    if(!i)continue;
    const page=await browser.newPage({viewport:{width:1600,height:900}});
    page.setDefaultTimeout(90000);const errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    await page.goto('http://127.0.0.1:'+port+'/');
    await page.waitForFunction(()=>window.game?.animalSystem && navigator.serviceWorker.controller && document.getElementById('loadingScreen').style.display==='none');
    await page.click('#resume');
    await page.waitForFunction(()=>!game.paused);
    await page.evaluate(()=>game.quality.setChoice('high'));
    await page.waitForTimeout(700);

    await page.evaluate(()=>{
        game.viewSystem.setMode('first',false);
        const p=game.playerSystem;
        p.camera.position.set(0,4,-5);
        p.camera.rotation.set(.46,.12,0);
        p.resetLook();
    });
    await page.keyboard.down('w');
    for(const mode of ['third','overhead','first']){
        await page.keyboard.press('v');
        await page.waitForFunction(mode=>game.viewSystem.mode===mode,mode);
        await page.waitForTimeout(190);
        if(mode!=='first'){
            const before=await page.evaluate(()=>game.viewSystem.distance);
            await page.mouse.wheel(0,100);
            await page.waitForTimeout(330);
            const after=await page.evaluate(()=>game.viewSystem.distance);
            assert.ok(after>before && after<=before+(mode==='third'?.701:2.001));
        }
    }
    await page.keyboard.up('w');
    await page.waitForTimeout(300);
    const pitch=await page.evaluate(()=>game.playerSystem.camera.rotation.x);
    assert.ok(Math.abs(pitch-.46)<.001,'restored pitch '+pitch);
    const result=await page.evaluate(async()=>{
        const {applyTouchLook}=await import('./js/components/touch.js');
        const {scene,engine,playerSystem:p,viewSystem:view,terrainSystem:t}=game,c=p.camera;
        engine.stopRenderLoop();
        const assert=(ok,reason)=>{if(!ok)throw Error(reason)};
        const dt=1/60;
        const tick=()=>{p.update(dt);view.update(dt)};
        const turns=[];
        for(const mode of ['first','third','overhead']){
            view.setMode(mode,false);
            for(const input of ['mouse','touch','stick']){
                p.resetMovement();
                const start=c.rotation.y;
                const velocities=[];
                for(let k=0;k<80;k++){
                    const y=c.rotation.y;
                    if(k<60){
                        if(input==='mouse')c.cameraRotation.y+=k%2?.016:.004;
                        if(input==='touch')applyTouchLook(c,k%2?16:4,0,.001);
                        if(input==='stick')c.rotation.y+=k%2?.016:.004;
                    }
                    tick();
                    if(k>5 && k<60)velocities.push(c.rotation.y-y);
                }
                const turn=c.rotation.y-start,spread=Math.max(...velocities)-Math.min(...velocities);
                assert(Math.abs(turn-.6)<.0001,mode+' '+input+' turn '+turn);
                assert(spread<.009,'turn spread '+spread);
                turns.push({mode,input,turn,spread});
            }
        }
        view.setMode('third',false);
        c.position.set(0,4,0);c.rotation.set(0,0,0);p.resetMovement();
        const clear=view.clear.bind(view),distance=view.distance;
        view.clear=(x,y,z)=>z>-1.28;
        tick();assert(view.camera.position.z>=-1.28 && view.cramped,'collision');
        view.clear=clear;
        let last=view.arm;
        for(let i=0;i<90;i++){
            tick();
            assert(view.arm>=last && view.arm-last<.15,'arm pop');
            last=view.arm;
        }
        assert(!view.cramped && view.arm>.999,'release');
        c.position.set(63,t.getPerlinHeight(63,0)+2,0);
        tick();assert(Math.abs(view.eyeY-c.position.y)<1e-6,'teleport');
        const {Herd}=await import('./js/models/herd.js');
        const herd=new Herd(scene);
        for(const kind of ['deer','wolf','rabbit']){
            const a=herd.spawn(kind,3),b=herd.spawn(kind,3);
            assert(a.mesh.geometry===b.mesh.geometry && a.mesh.skeleton!==b.mesh.skeleton,'independent rigs');
            const old=b.mesh.skeleton.bones[1].getPosition().clone();
            a.mesh.skeleton.bones[1].setPosition(new BABYLON.Vector3(9,9,9));
            a.mesh.dispose(false,true);
            assert(old.equals(b.mesh.skeleton.bones[1].getPosition()) && !b.mesh.geometry.isDisposed(),'shared geometry');
            b.mesh.dispose(false,true);
        }
        herd.dispose();
        const {STARTER_DUNGEON,cellOf,isOpen}=await import('./js/dungeon.js');
        const dungeon=game.dungeonSystem;
        const routes=[];
        for(const env of ['water','dungeon']){
            if(env==='water'){
                c.position.set(314,t.waterHeight,0);
                p.isFlying=false;
            }else assert(dungeon.enter(STARTER_DUNGEON),'dungeon entry');
            p.resetMovement();c.rotation.set(.12,0,0);p.resetLook();
            p.updateKeyState(87,true);p.keys.sprint=true;
            let count=0,total=0,peakYaw=0,peakStep=0,clips=0,swims=0;
            for(let n=0;n<2400;n++){
                const step=1/[144,120,60,90,60,30,120,60][n%8], last=c.position.clone();
                if(n%20===0){view.setMode(['first','third','overhead'][n/20%3],false);count++}
                if(n%7===0)view.zoomBy(n%42<21?1:-1);
                const y=step*(1.72+.5*Math.sin(n*.1));
                c.cameraRotation.y+=y;total+=y;
                p.updateKeyState(65,n%120<20);
                p.updateKeyState(68,n%120>=100);
                p.update(step);
                if(dungeon.active)dungeon.update(step);
                view.update(step);
                peakYaw=Math.max(peakYaw,Math.abs(c.rotation.y+p.yawTail-total));
                peakStep=Math.max(peakStep,Math.hypot(c.position.x-last.x,c.position.z-last.z));
                const a=scene.activeCamera.position;
                assert(Number.isFinite(a.x+a.y+a.z+scene.activeCamera.rotation.y),'camera');
                if(dungeon.active){
                    const cell=cellOf(dungeon.layout,c.position.x,c.position.z);
                    assert(isOpen(dungeon.layout,cell.x,cell.y),'walked into wall');
                    if(view.mode==='third'&&!view.clear(a.x,a.y,a.z))clips++;
                }else if(p.isSwimming)swims++;
            }
            routes.push({env,count,total,peakYaw,peakStep,clips,swims});
            assert(peakYaw<.0001&&peakStep<.6&&!clips&&(swims>=2200||dungeon.active),JSON.stringify(routes));
        }
        return {turns,release:last,routes};
    });
    assert.deepEqual(errors,[]);
    fs.writeFileSync('checks/pace-camera.json',JSON.stringify({pitch,...result},null,2));
    console.log('V cycling, zoom wheel, restore, 9 turn traces, obstruction, teleport and independent rigs passed');
    await page.close();
 }
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
