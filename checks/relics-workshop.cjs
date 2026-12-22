// Replay both existing workshop views using a clean profile.
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM,args:['--enable-gpu','--use-angle=d3d11']});
 try{
    const page=await browser.newPage({viewport:{width:1280,height:720}});
    const errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    page.on('response',r=>{if(r.status()>=400)errors.push(r.url())});
    await page.goto('http://127.0.0.1:'+process.argv[3]+'/models.html#shrine');
    await page.waitForFunction(()=>window.BABYLON?.Engine.LastCreatedScene?.getMeshByName('shrine-rune')?.rotation.y>.5);
    await page.screenshot({path:'checks/workshop-shrine.jpg',quality:93});
    for(let j=0;j<2;j++){
        await page.click('[data-view=chest]');
        await page.waitForFunction(()=>BABYLON.Engine.LastCreatedScene.getMeshByName('boss-chest').metadata.hinge.progress<1);
        await page.waitForFunction(()=>BABYLON.Engine.LastCreatedScene.getMeshByName('boss-chest').metadata.hinge.progress===1);
    }
    await page.screenshot({path:'checks/workshop-chest.jpg',quality:93});
    assert.deepEqual(errors,[]);
    console.log('Workshop rune and repeated hoard lid playback passed');
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
