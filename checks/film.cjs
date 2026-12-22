const {chromium}=require('playwright'),fs=require('fs'),assert=require('node:assert/strict');
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM,args:['--enable-gpu','--use-angle=d3d11','--force-high-performance-gpu']});
 try{

 const pages=[], errors=[];
 const chapters=[
    ['THE GREENWOOD',0,0,0,8,16,0],
    ['EMBER CAMP',43,13,1,7.6,4.6,0],
    ['OLD WATCH POST',-57,41,1.65,10.3,6,0],
    ['TRADING POST',0,0,1.15,8.8,4.4,Math.PI,'trader'],
    ['LOOKOUT',0,0,4.6,15.4,10.3,2.23,'tower'],
    ['WAYSTONE',0,0,1.55,7.6,5.2,Math.PI,'waystone']
 ];
 for(const port of process.argv.slice(2)){
    const page=await browser.newPage({viewport:{width:640,height:720}});
    pages.push(page);
    page.on('pageerror',e=>{console.error(e);errors.push(e.message)});
    await page.goto('http://127.0.0.1:'+port+'/');
    await page.waitForFunction(()=>window.game?.animalSystem && navigator.serviceWorker.controller && document.getElementById('loadingScreen').style.display==='none');
    await page.click('#resume');
    await page.evaluate(()=>game.quality.setChoice('high'));
    await page.waitForTimeout(750);
    await page.evaluate(async chapters=>{
        const {createPoiModel,setRune}=await import('./js/models/pois.js');
        const {scene,engine,terrainSystem:terrain}=game,B=BABYLON,V=B.Vector3;
        engine.stopRenderLoop();
        game.paused=true;
        for(let k=0;k<100;k++)terrain.processChunkQueue();
        game.viewSystem.setMode('first',false);
        const camera=scene.activeCamera=new B.FreeCamera('comparison',new V(0,8,-4),scene);
        camera.minZ=.1;camera.fov=.91;
        engine.setSize(640,720,true);
        let last=-1,model=null;
        window.capture=async n=>{
            const index=Math.floor(n/100),t=(n%100)/99;
            const [,x,z,h,r,y,start,kind]=chapters[index], angle=start+(t-.5)*.94;
            const ground=terrain.getPerlinHeight(x,z);
            if(index!==last){
                model?.dispose(false,true);model=null;
                if(kind){
                    model=createPoiModel(scene,{id:'sample',kind,x,z,region:'meadow'});
                    model.position.set(x,ground-.08,z);
                    game.registerModelShadow?.(model);
                    if(kind==='waystone')setRune(model,true);
                }
            }
            camera.position.set(x+Math.sin(angle)*r,ground+y,z-Math.cos(angle)*r);
            camera.setTarget(new V(x,ground+h,z));
            if(last!==index){
                scene.render(false);
                await scene.whenReadyAsync();last=index;
            }
            scene.render(false);
            return engine.getRenderingCanvas().toDataURL('image/jpeg',.96);
        };
    },chapters);
 }
 const board=await browser.newPage();
 await board.evaluate(()=>{
    const c=document.createElement('canvas');c.width=1280;c.height=720;
    const ctx=c.getContext('2d');
    window.compose=async({images,title})=>{
        for(const [i,url] of images.entries()){
            const img=new Image();img.src=url;await img.decode();
            ctx.drawImage(img,i*640,0,640,720);
        }
        const g=ctx.createLinearGradient(0,0,0,720);
        for(const [y,c] of [[0,'#101f23fb'],[.22,'#0b181d00'],[.73,'#0b181d00'],[1,'#0c1a20ff']])g.addColorStop(y,c);
        ctx.fillStyle=g;ctx.fillRect(0,0,1280,720);
        ctx.textAlign='center';ctx.fillStyle='#f7f3db';ctx.font='600 18px Segoe UI';ctx.letterSpacing='4px';
        ctx.fillText('THE WILDS     /     '+title,640,53);
        ctx.fillStyle='#eef4df';ctx.font='600 22px Segoe UI';ctx.letterSpacing='2px';
        ctx.fillText('PREVIOUS',320,668);ctx.fillStyle='#ffcf96';ctx.fillText('REFINED',960,668);
        ctx.fillStyle='#d6e4c950';ctx.fillRect(640,85,1,540);
        return c.toDataURL('image/jpeg',.94).split(',')[1];
    };
 });
 fs.mkdirSync('checks/reel',{recursive:true});
 for(const n of process.env.PREVIEW?[50,150,250,350,450,550]:Array.from({length:600},(_,i)=>i)){
    const images=await Promise.all(pages.map(page=>page.evaluate(n=>capture(n),n)));
    const jpeg=await board.evaluate(obj=>compose(obj),{images,title:chapters[Math.floor(n/100)][0]});
    fs.writeFileSync('checks/reel/'+n+'.jpg',Buffer.from(jpeg,'base64'));
    if(n%100===0)console.log('Frame',n);
 }
 assert.deepEqual(errors,[]);
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
