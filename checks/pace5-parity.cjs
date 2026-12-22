const {chromium}=require('playwright'),fs=require('fs'),assert=require('node:assert/strict');
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM,args:['--enable-gpu','--use-angle=d3d11','--force-high-performance-gpu']});
 try{
 const ports=process.argv.slice(2), order=process.env.ABBA?[0,1,1,0]:process.env.REVERSE?[1,0]:[0,1];
 for(const [j,i] of order.entries()){
    const port=ports[i];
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
                const a=await render(true);
                const tiles=[t.nearGround,t.farGround], extensions=tiles.map(g=>g.multi);
                if(!tiles.every(g=>g.useRanges))throw Error('multi-draw not exercised');
                for(const g of tiles)g.multi=null;
                const packed=await render(true);
                let altered=0,severe=0,peak=0;
                for(let i=0;i<a.length;i++){
                    const delta=Math.abs(a[i]-packed[i]);
                    if(delta)altered++;
                    if(delta>6)severe++;
                    peak=Math.max(peak,delta);
                }
                const glError=engine._gl.getError();
                if(peak>1 || glError)throw Error('Terrain range discrepancy '+[x,z,mode,peak,glError]);
                tiles.forEach((g,i)=>g.multi=extensions[i]);
                const b=await render(false);
                let diff=0,max=0,large=0;
                for(let j=0;j<a.length;j+=4){
                    const d=Math.max(Math.abs(a[j]-b[j]),Math.abs(a[j+1]-b[j+1]),Math.abs(a[j+2]-b[j+2]));
                    if(d>6)large++;
                    diff+=d;max=Math.max(max,d);
                }
                outputs.push({x,z,mode,day,altered,severe,peak,glError,major:large/(a.length/4),mean:diff/(a.length/4),max});
            }
        }
        // Compare the uniform poses to the original texture poses close up.
        // Alternate point lights and shadows to exercise material invalidation.
        v.setMode('first',false);
        p.camera.position.set(0,4,0);p.camera.rotation.set(.22,0,0);
        const makePair=texture=>['deer','rabbit'].map((kind,i)=>{
            const {mesh}=game.animalSystem.herd.spawn(kind,3);
            if(texture)mesh.skeleton.useTextureToStoreBoneMatrices=true;
            mesh.position.set(i===0?-.7:.6,2,i===0?4.4:2.9);
            mesh.rotation.y=Math.PI/2;
            mesh.skeleton.bones[1].setRotation(new BABYLON.Vector3(.24,0,0));
            game.registerModelShadow(mesh);
            return mesh;
        });
        // Each draw path gets its own mesh and shader bindings. In game,
        // the bone storage choice is made once before the first render.
        const herd=makePair(false), originals=makePair(true);
        const initial=herd.map(m=>m.skeleton.useTextureToStoreBoneMatrices);
        const setPoseSource=texture=>{
            herd.forEach(m=>m.setEnabled(!texture));
            originals.forEach(m=>m.setEnabled(texture));
        };
        for(const [torch,fire,shadows] of [[true,false,true],[false,true,false],[false,false,true]]){
            game.effects.torchLight.setEnabled(torch);
            game.effects.fireLight.setEnabled(fire);
            game.sunLight.shadowEnabled=shadows;
            setPoseSource(false);
            const a=await render(true);
            setPoseSource(true);
            const b=await render(false);
            let max=0,large=0,sum=0;
            for(let i=0;i<a.length;i+=4){
                const d=Math.max(Math.abs(a[i]-b[i]),Math.abs(a[i+1]-b[i+1]),Math.abs(a[i+2]-b[i+2]));
                max=Math.max(max,d);sum+=d;if(d>6)large++;
            }
            outputs.push({mode:'herd',x:0,torch,fire,shadows,initial,major:large*4/a.length,mean:sum*4/a.length,max});
        }
        for(const m of [...herd,...originals])m.dispose();
        // Check actual WebGL submission counts in addition to image parity.
        // Hook only the test page, and always restore the bundled prototype.
        scene.getActiveMeshCandidates=candidates;
        map.getCustomRenderList=shadow;
        const pass=t.fieldPass,proto=BABYLON.Mesh.prototype,draw=proto._renderWithThinInstances;
        if(!pass.enabled)throw Error('WebGL field pass did not activate');
        const draws=[], stats=[];
        try {
            proto._renderWithThinInstances=function(...args){
                if(this.renderBatch)draws.push(this);
                return draw.apply(this,args);
            };
            for(const quality of ['low','medium','high']){
                game.quality.setChoice(quality);
                for(const mode of ['first','third','overhead']){
                    v.setMode(mode,false);
                    for(const angle of [-1.1,0,1.8,3.9]){
                        p.camera.rotation.set(.27,angle,0);
                        v.update(1/60);
                        scene.render(false);
                        await scene.whenReadyAsync();
                        draws.length=0;
                        scene.render(false);
                        const expected=t.propGroups.filter(g=>g.members.length>0).map(g=>g.mesh);
                        const submitted=draws.filter(m=>expected.includes(m));
                        if(expected.length!==pass.meshes.length ||
                            submitted.length!==expected.length || new Set(submitted).size!==expected.length)
                            throw Error('Field submission mismatch '+[mode,quality,angle,expected.length,submitted.length]);
                        stats.push(expected.length);
                    }
                }
            }
        } finally { proto._renderWithThinInstances=draw }
        if(Math.max(...stats)<3)throw Error('No grouped variants tested');
        console.log('Field pass frames '+stats.length+'; max variants '+Math.max(...stats));
        // A frozen instance moves through three paths during a harvest.
        scene.getActiveMeshCandidates=candidates;
        map.getCustomRenderList=shadow;
        v.setMode('first',false);
        const tree=game.inventorySystem.harvestableObjects.find(o=>o.type==='tree'&&o.mesh.isWorldMatrixFrozen&&map.renderList.includes(o.mesh));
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
    console.log(results.map(x=>[x.mode,x.x,x.altered,x.severe,x.peak,x.glError,x.major.toFixed(5),x.mean.toFixed(4),x.max]));
    console.log(errors.slice(0,4));
    assert.deepEqual(errors,[]);
    fs.writeFileSync('checks/pace5-parity.json',JSON.stringify(results,null,2));
    assert.ok(results.every(x=>x.major<.001));
    await page.context().close();
 }
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
