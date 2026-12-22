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
    const results=[];
    for(const mode of ['first','third','overhead']){
        await page.evaluate(mode=>{
            const p=game.playerSystem,c=p.camera;
            c.position.set(0,4,-7);
            c.rotation.set(.86,0,0);
            game.viewSystem.setMode(mode,false);
            p.isGrounded=true;
        },mode);
        await page.waitForTimeout(220);
        await page.keyboard.down('w');
        const m=await page.evaluate(async()=>{
            const p=game.playerSystem,c=p.camera,t=game.terrainSystem,sg=game.scene;
            let last=c.position.z,step=[],errors=[],ms=[],ticks=0;
            await new Promise(resolve=>{
                const o=sg.onAfterRenderObservable.add(()=>{
                    const dt=game.engine.getDeltaTime(),z=c.position.z;
                    if(++ticks>10){
                        step.push((z-last)*1000/dt);
                        errors.push(Math.abs(c.position.y-2-t.getPerlinHeight(c.position.x,z)));
                        ms.push(dt);
                    }
                    last=z;
                    if(ticks===106){sg.onAfterRenderObservable.remove(o);resolve()}
                });
            });
            const mean=a=>a.reduce((a,b)=>a+b,0)/a.length;
            return {view:game.viewSystem.mode,speed:mean(step),speedDeviation:Math.sqrt(mean(step.map(x=>(x-mean(step))**2))),maxHeightError:Math.max(...errors),p95:ms.sort((a,b)=>a-b)[91]};
        });
        await page.keyboard.up('w');
        results.push(m);
        console.log(i,m);
        await page.screenshot({path:'checks/'+(i?'after':'before')+'-'+mode+'.jpg',quality:89});
    }
    assert.deepEqual(errors,[]);
    fs.writeFileSync('checks/'+(i?'highlands':'relics')+'-walk.json',JSON.stringify(results,null,2));
    await page.close();
 }
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
