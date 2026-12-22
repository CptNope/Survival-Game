const {chromium}=require('playwright'),fs=require('fs'),assert=require('node:assert/strict');
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM,args:['--enable-gpu','--use-angle=d3d11','--force-high-performance-gpu']});
 try{
 for(const [i,port] of process.argv.slice(2).entries()){
    if(!i)continue;
    const page=await browser.newPage({viewport:{width:1600,height:900}});
    const errors=[];
    page.on('pageerror',e=>{console.error(e);errors.push(e.message)});
    await page.goto('http://127.0.0.1:'+port+'/');
    await page.waitForFunction(()=>window.game?.animalSystem && navigator.serviceWorker.controller && document.getElementById('loadingScreen').style.display==='none');
    await page.click('#resume');
    await page.waitForFunction(()=>!game.paused);
    await page.evaluate(()=>game.quality.setChoice('high'));
    await page.waitForTimeout(700);
    const result=await page.evaluate(async()=>{
        const {createPoiModel,createCacheModel,setRune}=await import('./js/models/pois.js');
        const {applyJoystick}=await import('./js/components/touch.js');
        game.engine.stopRenderLoop();
        const t=game.terrainSystem,p=game.playerSystem,c=p.camera,view=game.viewSystem,scene=game.scene;
        const check=(cond,reason)=>{if(!cond)throw Error(reason)};
        const points=[];
        const count=scene.meshes.length;
        for(const kind of ['tower','waystone','trader','den','shrine','wreck','cairn','marsh','meadow','tundra','desert','cache']){
            const region=['marsh','meadow','tundra','desert'].includes(kind);
            const m=kind==='cache'?createCacheModel(scene):createPoiModel(scene,{kind:region?'haven':kind,region:region?kind:'meadow',boon:'fury',id:kind,x:0,z:0});
            check(!m.isPickable && m.subMeshes.length===1 && m.getTotalIndices()>1000,kind);
            if(['marsh','tower','waystone'].includes(kind))check(m.metadata.hull?.checkCollisions && m.metadata.hull.parent===m && !m.metadata.hull.isVisible,kind);
            if(kind==='waystone'){
                setRune(m,true);check(m.metadata.rune.parent===m && m.metadata.rune.material.emissiveColor.g>.9,'rune');
                setRune(m,false);check(m.metadata.rune.material.emissiveColor.g<.3,'reset');
            }
            points.push([kind,m.getTotalIndices()/3]);
            m.dispose(false,true);
        }
        check(count===scene.meshes.length,'orphan');
        const start=(x,z)=>{
            p.resetMovement();p.isGrounded=true;p.isSwimming=false;p.jumpVelocity=0;p.keys.sprint=false;
            c.position.set(x,t.getPerlinHeight(x,z)+2,z);c.rotation.set(.43,Math.PI/2,0);p.moveSpeed=6;
        };
        const original=game.engine.getDeltaTime;
        const cases=[];
        for(const hz of [30,60,120]){
            const dt=1/hz;
            game.engine.getDeltaTime=()=>dt*1000;
            for(const mode of ['first','third','overhead']){
                start(0,0); view.setMode(mode,false);p.updateKeyState(87,true);
                let heightError=0;
                for(let frame=0;frame<3*hz;frame++){
                    if(frame===hz)c.rotation.x=-.59;
                    if(frame===hz*2)c.rotation.x=.83;
                    p.update();view.update(dt);
                    heightError=Math.max(heightError,Math.abs(c.position.y-t.getPerlinHeight(c.position.x,c.position.z)-2));
                }
                cases.push([hz,mode,c.position.x,heightError]);
                check(Math.abs(c.position.x-17.712)<.02 && heightError<.00001,JSON.stringify(cases));
            }
        }
        start(0,0);p.keys.sprint=true;p.moveSpeed=9.5;
        game.engine.getDeltaTime=()=>1000/30;
        for(let k=0;k<30;k++){applyJoystick(c,{x:0,y:-1},9.5,1/30);p.update()}
        check(Math.abs(c.position.x-9.044)<.001,'stick sprint '+c.position.x);
        const dt=1/60;game.engine.getDeltaTime=()=>1000/60;
        const run=(n,step=()=>{})=>{for(let j=0;j<n;j++){step(j);p.update();view.update(dt)}};
        start(0,0);
        run(60,()=>applyJoystick(c,{x:0,y:-1},6,dt));
        const stick=c.position.x;
        check(Math.abs(stick-5.712)<.04,'stick '+stick+' inertia '+c.inertia);
        start(0,0);p.updateKeyState(87,true);p.updateKeyState(68,true);
        run(60,i=>{if(!(i%20))view.cycle()});
        const diagonal=Math.hypot(c.position.x,c.position.z);
        check(Math.abs(diagonal-5.712)<.035,'diagonal '+diagonal);
        p.updateKeyState(87,false);p.updateKeyState(68,false);
        run(20);
        const stopped=c.position.clone();run(15);check(BABYLON.Vector3.Distance(c.position,stopped)<.001,'drift');
        start(0,0);p.jump();run(8);check(c.position.y>4.25,'jump');run(120);check(p.isGrounded&&c.position.y===4,'land');
        check(p.dodge(),'dodge');run(30);const dodge=Math.hypot(c.position.x,c.position.z);check(Math.abs(dodge-3.4)<.001,'roll '+dodge);
        start(0,0);p.keys.sprint=true;p.updateKeyState(87,true);run(60);const sprint=c.position.x;check(sprint>8.88&&sprint<9.1,'sprint '+sprint);
        start(0,0);p.updateKeyState(87,true);run(25);game.setPaused(true);game.setPaused(false);const x=c.position.x;run(12);check(Math.abs(x-c.position.x)<.001,'pause drift');
        start(0,0);
        game.engine.getDeltaTime=original;
        for(let i=0;i<100;i++)t.processChunkQueue();
        const a=t.chunkMap.get('0,0'),b=t.chunkMap.get('1,0');
        for(const attr of ['position','normal','color']){
            const first=a.mesh.getVerticesData(attr),second=b.mesh.getVerticesData(attr),stride=attr==='color'?4:3;
            for(let r=0;r<=40;r++)for(let j=0;j<stride;j++){
                if(attr==='position'&&j===0)continue;
                check(Math.abs(first[(41*r+40)*stride+j]-second[41*r*stride+j])<.00001,'edge '+attr);
            }
        }
        return {cases,stick,diagonal,dodge,sprint,points};
    });
    console.log(JSON.stringify(result));assert.deepEqual(errors,[]);
    fs.writeFileSync('checks/highlands.json',JSON.stringify(result,null,2));
    await page.close();
 }
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
