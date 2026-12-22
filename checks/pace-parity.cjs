const {chromium}=require('playwright'),fs=require('fs'),assert=require('node:assert/strict');
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM,args:['--enable-gpu','--use-angle=d3d11','--force-high-performance-gpu']});
 try{
 for(const [i,port] of process.argv.slice(2).entries()){
    if(!i)continue;
    const page=await browser.newPage({viewport:{width:960,height:540}});
    page.setDefaultTimeout(90000);const errors=[];
    page.on('console',m=>{if(m.type()==='error' && !m.text().includes('404'))errors.push(m.text().slice(0,150))});
    page.on('pageerror',e=>errors.push(e.message));
    await page.goto('http://127.0.0.1:'+port+'/');
    await page.waitForFunction(()=>window.game?.animalSystem && navigator.serviceWorker.controller && document.getElementById('loadingScreen').style.display==='none');
    const results=await page.evaluate(async()=>{
        const {engine,scene,terrainSystem:t,viewSystem:v,playerSystem:p,shadowGenerator:sg}=game;
        engine.stopRenderLoop();
        game.quality.setChoice('high');
        const map=sg.getShadowMap(), shadow=map.getCustomRenderList, candidates=scene.getActiveMeshCandidates;
        const outputs=[];
        const reference=()=>{
            const data=scene.meshes.filter(m=>!m.renderBatch && m.homeChunk?.inView!==false);
            return {data,length:data.length};
        };
        async function render(batched){
            scene.getActiveMeshCandidates=batched?candidates:reference;
            map.getCustomRenderList=batched?shadow:null;
            scene.render(false);
            await scene.whenReadyAsync();
            scene.render(false);
            return engine.readPixels(0,0,engine.getRenderWidth(),engine.getRenderHeight());
        }
        for(const [x,z,yaw,day] of [[0,0,-.91,1],[52,34,2.3,9],[314,2,4.3,15],[-130,121,-1.2,22],[1,0,-.67,1]]){
            p.camera.position.set(x,Math.max(t.waterHeight,t.getPerlinHeight(x,z))+2,z);
            t.checkChunkUpdates();
            while(t.processChunkQueue(4)){}
            game.dayCount=day;
            game.seasons.refresh(true);
            game.skySystem.update(0);
            while(t.processChunkQueue(4)){}
            for(const mode of ['first','third','overhead']){
                v.setMode(mode,false);
                p.camera.rotation.set(mode==='overhead'?0:.25,yaw,0);
                v.update(1/60);
                const a=await render(true), b=await render(false);
                let diff=0,max=0,large=0;
                for(let j=0;j<a.length;j+=4){
                    const d=Math.max(Math.abs(a[j]-b[j]),Math.abs(a[j+1]-b[j+1]),Math.abs(a[j+2]-b[j+2]));
                    if(d>6)large++;
                    diff+=d;max=Math.max(max,d);
                }
                outputs.push({x,z,mode,day,major:large/(a.length/4),mean:diff/(a.length/4),max});
            }
        }
        // A frozen instance moves through three paths during a harvest.
        scene.getActiveMeshCandidates=candidates;
        map.getCustomRenderList=shadow;
        v.setMode('first',false);
        const tree=game.inventorySystem.harvestableObjects.find(o=>o.type==='tree'&&o.mesh.isWorldMatrixFrozen);
        const m=tree.mesh,source=m.sourceMesh;
        p.camera.position.copyFrom(m.position);
        p.camera.position.y+=2;
        p.camera.position.z-=6;
        p.camera.rotation.set(0,0,0);
        const check=(expected,label)=>{
            scene.render(false);
            const grouped=source.propGroup.members.includes(m);
            const ordinary=scene.getActiveMeshes().data.slice(0,scene.getActiveMeshes().length).includes(m);
            if(grouped!==(expected==='static') || ordinary!==(expected==='moving'))throw Error(label+' '+grouped+' '+ordinary);
        };
        check('static','before');
        m.unfreezeWorldMatrix();m.rotation.x=.07;
        check('moving','during hit');
        m.rotation.x=0;m.freezeWorldMatrix();
        check('static','after');
        m.unfreezeWorldMatrix();m.rotation.x=.8;
        check('moving','fall');
        m.dispose(false,true);
        check('gone','after removal');
        // The lifetime of each grass group follows its last loaded tile.
        if(t.chunkMap.size!==25||t.horizon.size!==25)throw Error('tile count');
        const groups=[...t.grassGroups.values()];
        if(groups.reduce((n,g)=>n+g.members,0)!==[...t.chunkMap.values()].filter(c=>c.groundCover?.grassMatrices).length)throw Error('retained grass');
        if(t.nearGround.free.length||t.farGround.free.length)throw Error('terrain slots');
        return outputs;
    });
    console.log(results.map(x=>[x.mode,x.x,x.major.toFixed(5),x.mean.toFixed(4),x.max]));
    console.log(errors.slice(0,4));
    assert.deepEqual(errors,[]);
    fs.writeFileSync('checks/pace-parity.json',JSON.stringify(results,null,2));
    assert.ok(results.every(x=>x.major<.001));
    await page.close();
 }
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
