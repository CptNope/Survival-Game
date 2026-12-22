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
        const cache=await caches.open('survival-game-v48-timber');
        for(const name of ['camp','hearth','timber'])if(!await cache.match('./js/models/'+name+'.js'))throw Error('Missing offline '+name);
        const b=game.buildSystem, c=game.playerSystem.camera, inv=game.inventorySystem.inventory;
        Object.assign(inv,{wood:90,stone:90,fiber:40,planks:20,iron:10,rawMeat:6,mushrooms:6,herbs:6});
        c.position.set(0,gHeight()+1.8,-2);
        function gHeight(){return game.terrainSystem.getPerlinHeight(0,-2)}
        c.rotation.y=0;
        for(const type of ['floor','wall','roof']){
            if(!b.beginPlacement(type))throw Error('preview '+type);
            b.rotatePlacement(1);
            b.updatePlacement();
            if(Math.abs(b.placing.ghost.rotation.y-Math.PI/4)>.001)throw Error('rotation');
            b.rotatePlacement(-1);
            b.updatePlacement();
            if(!b.confirmPlacement())throw Error(type+' '+b.placing.blocked);
            if(!b.placing?.blocked||b.confirmPlacement())throw Error('duplicate allowed');
            b.cancelPlacement();
        }
        const s=b.structures[1];
        if(b.structures.some(o=>o.x!==s.x||o.z!==s.z)||!b.nearBed(s)||!b.isProtected(s))throw Error('stacking or roof bonuses');
        const probe=new BABYLON.Mesh('wall collision probe',game.scene);
        probe.ellipsoid=new BABYLON.Vector3(.23,.35,.23);
        probe.position.set(s.x,s.y+1.4,s.z-2.5);
        probe.computeWorldMatrix(true);
        probe.moveWithCollisions(new BABYLON.Vector3(0,0,4.5));
        const stop=s.z-probe.position.z;
        if(stop<.4||stop>.52)throw Error('wall collision '+stop);
        probe.dispose();
        if(!game.saveSystem.save())throw Error('save');
        game.playerSystem.isFlying=true;
        c.position.set(s.x+3.3,s.y+2.6,s.z-6.55);
        c.setTarget(new BABYLON.Vector3(s.x,s.y+1.57,s.z));
    });
    await page.waitForTimeout(600);
    await page.screenshot({path:'checks/timber-fit.jpg',quality:92});
    await page.context().setOffline(true);
    await page.reload();
    await page.waitForFunction(()=>window.game?.buildSystem?.meshes.size===3);
    assert.deepEqual(await page.evaluate(()=>game.buildSystem.structures.map(o=>o.type)),['floor','wall','roof']);
    // Compare adjoining modules on the same parcel after reloading the save.
    await page.click('#resume');
    await page.waitForFunction(()=>!game.paused);
    for(const mode of ['floor','wall','roof']){
        await page.evaluate(mode=>{
            const b=game.buildSystem,p=game.playerSystem,c=p.camera;
            p.isFlying=true;
            const y=game.terrainSystem.getPerlinHeight(0,0);
            const kinds=mode==='floor'?['floor']:mode==='wall'?['floor','wall']:['floor','wall','roof'];
            const records=[-4,0,4].flatMap((x,i)=>kinds.map((type,j)=>({
                id:i*4+j+1,type,x,z:0,y,rotation:type==='wall'?0:(i===1?Math.PI/2:0)
            })));
            b.restore(records);
            if(b.meshes.size!==records.length)throw Error('Missing fitted pieces');
            c.position.set(2,y+(mode==='floor'?6:mode==='wall'?3:8),-8);
            c.setTarget(new BABYLON.Vector3(0,y+(mode==='floor'?.14:mode==='wall'?1.4:2.3),0));
        },mode);
        await page.waitForTimeout(400);
        await page.screenshot({path:'checks/timber-row-'+mode+'.jpg',quality:90});
    }
    assert.deepEqual(errors,[]);
    console.log('Offline reload, stacking, collision, roof protection and placement passed');
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
