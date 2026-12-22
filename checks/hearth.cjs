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
        const cache=await caches.open('survival-game-v47-hearth');
        for(const name of ['camp','hearth'])if(!await cache.match('./js/models/'+name+'.js'))throw Error('Missing offline '+name);
        const b=game.buildSystem, c=game.playerSystem.camera, inv=game.inventorySystem.inventory;
        Object.assign(inv,{wood:90,stone:90,fiber:40,planks:20,iron:10,rawMeat:6,mushrooms:6,herbs:6});
        for(const type of ['fire','shelter','cookpot','watchfire']){
            c.position.x=0;c.position.z=0;c.rotation.y=0;
            if(!b.beginPlacement(type))throw Error('preview '+type);
            b.rotatePlacement();
            b.updatePlacement();
            if(!b.confirmPlacement())throw Error(type+' '+b.placing.blocked);
            if(b.placing)throw Error('Preview remained');
            b.remove(b.structures[0]);
        }
        const layout=[['shelter',0,6],['fire',0,-2],['cookpot',-6,0],['watchfire',6,1]];
        b.restore(layout.map(([type,x,z],i)=>({id:i+1,type,x,z,y:0,rotation:Math.PI})));
        game.playerSystem.isFlying=true;
        const probe=new BABYLON.Mesh('walk test',game.scene);
        probe.ellipsoid=new BABYLON.Vector3(.22,.33,.22);
        const s=b.structures[0];
        probe.position.set(s.x,s.y+1.28,s.z-2.7);
        probe.computeWorldMatrix(true);
        probe.moveWithCollisions(new BABYLON.Vector3(0,0,2.9));
        if(probe.position.z<s.z)throw Error('front blocked');
        probe.computeWorldMatrix(true);
        probe.moveWithCollisions(new BABYLON.Vector3(0,0,3));
        if(probe.position.z>s.z+1.6 || probe.position.z<s.z+.7)throw Error('shelter back collision '+probe.position.z);
        probe.dispose();
    });
    for(const type of ['fire','cookpot','shelter','watchfire']){
        await page.evaluate(type=>{
            const g=game,b=g.buildSystem,c=g.playerSystem.camera,inv=g.inventorySystem;
            const {x,y,z}=b.structures.find(o=>o.type===type);
            const target=new BABYLON.Vector3(x,y,z);
            const d={fire:2.83,cookpot:3.56,watchfire:4.3,shelter:6.5}[type];
            const h={fire:.38,cookpot:.97,watchfire:1.34,shelter:1.45}[type];
            c.position.set(x+.29*d,y+2.12,z-d);
            c.setTarget(target.addInPlaceFromFloats(0,h,0));
            if(type==='fire'&&(!inv.craft('cookMeat')||inv.canCraft('cookHunterStew')))throw Error('campfire recipes');
            if(type==='cookpot'&&!inv.craft('cookHunterStew'))throw Error('pot recipe');
            if(type==='shelter'&&!b.nearBed({x,z}))throw Error('shelter rest');
            if(type==='watchfire'&&b.wary(x,z)!==.7)throw Error('watchfire defence');
        },type);
        await page.waitForTimeout(760);
        await page.screenshot({path:'checks/hearth-'+type+'.jpg',quality:91});
        console.log('Verified',type);
    }
    await page.evaluate(()=>{
        const g=game,b=g.buildSystem,fire=b.structures[1];
        if(Math.abs(g.effects.fires.get(fire.id).emitter.y-fire.y-.4)>.001)throw Error('flame emitter');
        if(!g.effects.fireLight.isEnabled())throw Error('fire light');
        if(!g.saveSystem.save())throw Error('save');
    });
    await page.context().setOffline(true);
    await page.reload();
    await page.waitForFunction(()=>window.game?.buildSystem?.meshes.size===4);
    assert.deepEqual(await page.evaluate(()=>game.buildSystem.structures.map(o=>o.type)),['shelter','fire','cookpot','watchfire']);
    assert.deepEqual(errors,[]);
    console.log('Offline reload, flame, collision, crafting and placement passed');
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
