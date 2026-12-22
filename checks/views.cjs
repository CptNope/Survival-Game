const {chromium}=require('playwright');
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM,args:['--enable-gpu','--use-angle=d3d11','--force-high-performance-gpu']});
 try{
 const page=await browser.newPage({viewport:{width:1024,height:720}});
 page.on('pageerror',e=>console.error(e.message));
 page.on('console',m=>{if(m.type()==='error')console.error(m.text().slice(0,260))});
 await page.goto('http://127.0.0.1:'+process.argv[3]+'/models.html#wolf');
 await page.waitForFunction(()=>window.BABYLON?.Engine.LastCreatedScene?.isReady());
 await page.evaluate(()=>BABYLON.Engine.LastCreatedScene.getEngine().stopRenderLoop());
 for(const kind of ['wolf','deer']){
  await page.click('button[data-view='+kind+']');
  for(const [label,phase] of [['side',.12],['front',.42],['mid',.78],['back',.62]]){
    await page.evaluate(async({kind,label,phase})=>{
        const s=BABYLON.Engine.LastCreatedScene,m=s.getMeshByName(kind),cam=s.activeCamera;
        const lib=await import('./js/models/wilderness.js');
        const animal={mesh:m,legs:m.skeleton.bones.slice(1,5),stride:phase};
        const speed=label==='mid'?1:3;
        (kind==='wolf'?lib.animateWolf:lib.animateDeer)(animal,0,speed);
        m.rotation.y=({side:Math.PI/2,front:Math.PI,mid:2.45,back:.32})[label];
        cam.alpha=-Math.PI/2;cam.beta=1.46;
        cam.radius=kind==='deer'?7.4:5.55;
        s.render();await s.whenReadyAsync();s.render();
    },{kind,label,phase});
    await page.screenshot({path:'checks/'+kind+'-'+label+'.png'});
  }
 }
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
