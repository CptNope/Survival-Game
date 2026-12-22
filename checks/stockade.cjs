// Use a temporary local profile and the live game systems.
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM,args:['--enable-gpu','--use-angle=d3d11']});
 try{
    const page=await browser.newPage({viewport:{width:1440,height:900}});
    const errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    page.on('response',r=>{if(r.status()>=400)errors.push(r.url())});
    await page.goto('http://127.0.0.1:'+process.argv[3]+'/');
    await page.waitForFunction(()=>window.game?.animalSystem && navigator.serviceWorker.controller && document.getElementById('loadingScreen').style.display==='none');
    await page.click('#resume');
    await page.waitForFunction(()=>!game.paused);
    await page.evaluate(async()=>{
        game.quality.setChoice('high');
        const cache=await caches.open('survival-game-v49-stockade');
        for(const name of ['camp','hearth','timber','stockade'])if(!await cache.match('./js/models/'+name+'.js'))throw Error('Missing offline '+name);
        const b=game.buildSystem, c=game.playerSystem.camera, inv=game.inventorySystem.inventory;
        Object.assign(inv,{wood:90,stone:90,fiber:40,planks:20,iron:10,rawMeat:6,mushrooms:6,herbs:6});
        c.position.set(0,gHeight()+1.8,-2);
        function gHeight(){return game.terrainSystem.getPerlinHeight(0,-2)}
        c.rotation.y=0;
        for(const type of ['chest','garden','spikes','palisade']){
            if(!b.beginPlacement(type))throw Error('preview '+type);
            b.rotatePlacement(1);
            b.updatePlacement();
            if(Math.abs(b.placing.ghost.rotation.y-Math.PI/4)>.001)throw Error('rotation');
            b.rotatePlacement(-1);
            b.updatePlacement();
            if(!b.confirmPlacement())throw Error(type+' '+b.placing.blocked);
            if(b.placing||b.structures.length!==1)throw Error('placement');
            b.remove(b.structures[0]);
        }
        b.restore(['chest','garden','spikes','palisade'].map((type,i)=>({
            type,id:30+i,x:i%2?4:-4,z:i<2?-4:4,y:0,rotation:Math.PI,wear:i>=2?4:0
        })));
        if(game.storage.store(30,'wood',5)!==5||!game.gardens.plant(b.structures[1],'herbs'))throw Error('inventory');
        const s=b.structures[3];
        const probe=new BABYLON.Mesh('palisade collision probe',game.scene);
        probe.ellipsoid=new BABYLON.Vector3(.23,.35,.23);
        probe.position.set(s.x,s.y+1.4,s.z-2.5);
        probe.computeWorldMatrix(true);
        probe.moveWithCollisions(new BABYLON.Vector3(0,0,4.5));
        const stop=s.z-probe.position.z;
        if(stop<.54||stop>.61)throw Error('palisade rail collision '+stop);
        probe.dispose();
        if(!game.saveSystem.save())throw Error('save');
    });
    await page.context().setOffline(true);
    await page.reload();
    await page.waitForFunction(()=>window.game?.buildSystem?.meshes.size===4);
    assert.deepEqual(await page.evaluate(()=>game.buildSystem.structures.map(o=>o.type)),['chest','garden','spikes','palisade']);
    await page.click('#resume');
    await page.waitForFunction(()=>!game.paused);
    await page.evaluate(()=>{
        if(game.storage.take(30,'wood',5)!==5||game.gardens.beds.get(31)?.crop!=='herbs')throw Error('Lost contents');
        if(game.buildSystem.structures.slice(2).some(s=>s.wear!==4))throw Error('Lost wear');
    });
    for(const [i,type] of ['chest','garden','spikes','palisade'].entries()){
        await page.evaluate(i=>{
            const s=game.buildSystem.structures[i],p=game.playerSystem,c=p.camera;
            p.isFlying=true;
            c.position.set(s.x+[.92,1.2,1.3,1.6][i],s.y+[1.55,2.3,1.87,2.04][i],s.z-[2.28,2.73,2.4,4.56][i]);
            c.setTarget(new BABYLON.Vector3(s.x,s.y+[.45,.15,.41,1.42][i],s.z));
        },i);
        await page.waitForTimeout(550);
        await page.screenshot({path:'checks/stockade-'+type+'.jpg',quality:92});
    }
    assert.deepEqual(errors,[]);
    console.log('Offline reload, storage, planting, wear, player collision and placement passed');
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
