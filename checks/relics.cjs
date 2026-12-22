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
        const cache=await caches.open('survival-game-v50-relics');
        if(!await cache.match('./js/models/relics.js'))throw Error('Missing model cache');
        const {STARTER_DUNGEON,dungeonEpoch,floorSeed,generateFloor}=await import('./js/dungeon.js');
        const d=game.dungeonSystem;
        for(let day=1;day<=500;day++){
            if(generateFloor(floorSeed(STARTER_DUNGEON.id,dungeonEpoch(day),1),1).shrine){
                game.dayCount=day;
                break;
            }
        }
        if(!d.enter(STARTER_DUNGEON))throw Error('Enter');
        const batch=d.props.find(o=>o.name==='brazier');
        if(!batch||batch.thinInstanceCount!==d.braziers.length||batch.subMeshes.length!==1||!batch.isWorldMatrixFrozen)throw Error('Brazier batch');
        const c=d.chests[0],r=d.shrine.mesh.metadata.rune;
        if(!r.isEnabled()||!d.openChest(c)||d.openChest(c))throw Error('Chest');
        window.fixture={c,r,y:r.rotation.y,mesh:c.mesh};
    });
    await page.waitForFunction(()=>fixture.c.mesh.metadata.hinge.progress===1);
    await page.evaluate(()=>{
        const d=game.dungeonSystem,{c,r,y,mesh}=fixture;
        if(c.mesh!==mesh||y===r.rotation.y)throw Error('Hinge or rune');
        if(!d.useShrine()||r.isEnabled()||d.useShrine())throw Error('Shrine');
        d.buildFloor(1);
        if(!mesh.isDisposed()||!r.isDisposed())throw Error('Old props');
        if(!d.chests[0].opened||d.chests[0].mesh.metadata.hinge.progress!==1||d.shrine.mesh.metadata.rune.isEnabled())throw Error('Revisit');
        if(!game.saveSystem.save())throw Error('Save');
    });
    await page.context().setOffline(true);
    await page.reload();
    await page.waitForFunction(()=>window.game?.animalSystem&&document.getElementById('loadingScreen').style.display==='none');
    await page.click('#resume');
    await page.evaluate(async()=>{
        const {STARTER_DUNGEON,dungeonEpoch,floorSeed,generateFloor}=await import('./js/dungeon.js');
        const d=game.dungeonSystem;
        d.enter(STARTER_DUNGEON);
        if(d.chests[0].mesh.metadata.hinge.progress!==1||!d.shrine.used||d.shrine.mesh.metadata.rune.isEnabled())throw Error('Offline restore');
        d.buildFloor(3);
        const boss=d.chests.find(c=>c.boss);
        game.playerSystem.camera.position.set(boss.x,d.floorY+1.8,boss.z);
        if(!d.boss||d.interaction()?.act!==null||boss.opened)throw Error('Warden seal');
        d.boss=null;
        if(!d.openChest(boss)||d.openChest(boss))throw Error('Hoard');
        for(let day=1;day<=500;day++){
            if(generateFloor(floorSeed(d.site.id,dungeonEpoch(day),2),2).chests.some(c=>c.mimic)){
                game.dayCount=day;
                break;
            }
        }
        d.buildFloor(2);
        const m=d.chests.find(c=>c.mimic);
        if(!m||!d.openChest(m)||!m.mesh.isDisposed()||d.openChest(m))throw Error('Mimic reveal');
        d.buildFloor(2);
        if(d.chests.some(c=>c.key===m.key))throw Error('Mimic returned');
        d.leave(false);
    });
    assert.deepEqual(errors,[]);
    console.log('Old Barrow, batched braziers, chest, rune use, offline restore, hoard seal and mimic passed');
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
