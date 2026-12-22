// Exercise equipped tools on desktop and portrait screens in a fresh browser.
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM,args:['--enable-gpu','--use-angle=d3d11']});
 try{
    const page=await browser.newPage();
    const errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    await page.goto('http://127.0.0.1:'+process.argv[3]+'/');
    await page.waitForFunction(()=>window.game?.animalSystem&&document.getElementById('loadingScreen').style.display==='none');
    await page.click('#resume');


    await page.evaluate(()=>{
        const g=game;
        g.playerSystem.isFlying=true;
        Object.assign(g.inventorySystem.inventory,{tools:2,ironTools:0,bow:1,arrows:8,spear:1,torch:1});
        g.effects.refreshHeld('tool');
        g.effects.setTorch(true);
    });
    page.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,180))});
    const snap=async name=>{
        await page.evaluate(()=>new Promise(ok=>setTimeout(ok,340)));
        await page.screenshot({path:'checks/'+name+'.jpg',quality:90});
    };
    await snap('hatchet');
    await page.evaluate(()=>{game.inventorySystem.inventory.ironTools=1;game.effects.refreshHeld('tool')});
    await snap('iron');
    await page.evaluate(()=>game.effects.refreshHeld('spear'));
    await snap('spear');
    assert.ok(await page.evaluate(()=>game.archery.beginDraw()));
    await page.evaluate(()=>game.archery.drawStart-=1000);
    await snap('draw');
    await page.evaluate(()=>{game.playerSystem.isFlying=false;game.viewSystem.setMode('third',false)});
    await snap('third');
    const test=await page.evaluate(()=>{
        const g=game, arch=g.archery, v=g.viewSystem, V=BABYLON.Vector3;
        const gaps=[];
        for(const view of ['third','overhead','first']){
            v.setMode(view,false);
            for(let i=0;i<=16;i++){
                arch.drawStart=performance.now()-50*i;
                arch.poseBow();
                if(view==='first') continue;
                v.animate(1/60);
                const palm=v.avatar.rightHand;
                palm.computeWorldMatrix(true);
                const nock=V.TransformCoordinates(new V(0,0,-.55),arch.nocked.computeWorldMatrix(true));
                gaps.push(V.Distance(nock,palm.getAbsolutePosition()));
            }
            if(arch.bow.parent!==(view==='first'?g.playerSystem.camera:v.avatar.leftHand)) throw Error('Wrong grip');
        }
        arch.release();
        return {maxGap:Math.max(...gaps),arrows:g.inventorySystem.inventory.arrows,
            restored:g.effects.held.isEnabled(),flying:arch.arrows.length};
    });
    console.log(test);
    await page.setViewportSize({width:390,height:844});
    await page.evaluate(()=>{game.engine.resize();game.effects.refreshHeld('tool')});
    await snap('portrait');
    await page.evaluate(()=>game.archery.beginDraw());
    await snap('narrowbow');
    assert.ok(test.maxGap<.003);
    assert.equal(test.arrows,7);
    assert.ok(test.restored && test.flying===1);
    assert.deepEqual(errors,[]);
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
