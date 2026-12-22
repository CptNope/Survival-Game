// Deterministic work counters. Keep the game paused and drive only camera
// pose and rendering. Timing results come from pace5-stress.cjs instead.
const {chromium}=require('playwright'),fs=require('node:fs'),assert=require('node:assert/strict');
(async()=>{
    const browser=await chromium.launch({executablePath:process.env.CHROMIUM,
        args:['--enable-gpu','--use-angle=d3d11','--force-high-performance-gpu']});
    try{
        const results=[];
        for(const port of process.argv.slice(2)){
            const page=await browser.newPage({viewport:{width:1600,height:900}});
            page.setDefaultTimeout(90000);
            const errors=[];
            page.on('pageerror',e=>errors.push(e.message));
            await page.addInitScript(()=>{
                let seed=174;
                Math.random=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296);
            });
            await page.goto('http://127.0.0.1:'+port+'/');
            await page.waitForFunction(()=>window.game?.animalSystem && navigator.serviceWorker.controller &&
                document.getElementById('loadingScreen').style.display==='none');
            const cdp=await page.context().newCDPSession(page);
            await cdp.send('Emulation.setCPUThrottlingRate',{rate:4});
            const result=await page.evaluate(async()=>{
                const {engine,scene,viewSystem:v,terrainSystem:t,playerSystem:p}=game;
                engine.stopRenderLoop();
                game.quality.setChoice('high');
                p.camera.position.set(0,4,0);
                t.checkChunkUpdates();
                while(t.processChunkQueue(4)){}
                const ground=[t.nearGround,t.farGround],grass=[...t.grassGroups.values()];
                const yaw=Math.atan2(-57,41);
                function pose(i){
                    const mode=['first','third','overhead'][Math.floor(i/60)%3];
                    if(v.mode!==mode)v.setMode(mode,false);
                    p.camera.rotation.set(.25+Math.sin(i*.17)*.48,yaw+2*Math.PI*(i%60)/60,0);
                    v.update(1/60);
                    scene.render(false);
                }
                pose(0);await scene.whenReadyAsync();pose(0);
                const indices=ground.map(g=>g.mesh.geometry.getIndexBuffer());
                const update=engine.updateDynamicIndexBuffer;
                let indexCalls=0,indexBytes=0,grassBytes=0,grassCalls=0;
                engine.updateDynamicIndexBuffer=function(buffer,src,...rest){
                    if(indices.includes(buffer)){indexCalls++;indexBytes+=src.byteLength}
                    return update.call(this,buffer,src,...rest);
                };
                for(const g of grass){
                    const buffer=g.mesh._thinInstanceDataStorage.matrixBuffer;
                    const upload=buffer.updateDirectly;
                    buffer.updateDirectly=function(array,offset,count,...rest){
                        grassCalls++;
                        grassBytes+=count===undefined?array.byteLength:count*16*4;
                        return upload.call(this,array,offset,count,...rest);
                    };
                }
                const frames=[];
                for(let i=0;i<180;i++){
                    pose(i);
                    frames.push([v.mode,...ground.map(g=>g.mesh.isVisible?g.previous:0),
                        grass.reduce((n,g)=>n+(g.mesh.isVisible?g.mesh.thinInstanceCount:0),0),
                        t.propGroups.reduce((n,g)=>n+g.members.length,0)]);
                }
                return {indexCalls,indexBytes,grassCalls,grassBytes,frames};
            });
            assert.deepEqual(errors,[]);
            results.push(result);
            const {frames,...stats}=result;
            console.log(stats);
            await page.context().close();
        }
        const [a,b]=results;
        assert.ok(a.indexBytes>0 && b.indexBytes===0 && b.grassBytes>0 && b.grassBytes<a.grassBytes);
        assert.equal(a.frames.filter((f,i)=>f.some((value,j)=>b.frames[i][j]!==value)).length,0);
        fs.writeFileSync('checks/pace5-uploads.json',JSON.stringify({pace4:a,pace5:b}));
    }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
