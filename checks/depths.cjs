// Exercise an existing second-floor encounter using only a temporary profile.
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
    await page.evaluate(async()=>{
        const {STARTER_DUNGEON,dungeonEpoch,floorSeed,generateFloor}=await import('./js/dungeon.js');
        const d=game.dungeonSystem;
        d.enter(STARTER_DUNGEON);
        for(let day=1;day<=500;day++){
            const layout=generateFloor(floorSeed(d.site.id,dungeonEpoch(day),2),2);
            if(layout.chests.some(c=>c.mimic)){
                game.dayCount=day;
                break;
            }
        }
        d.buildFloor(2);
        const chest=d.chests.find(c=>c.mimic);
        if(!chest||!d.openChest(chest)||!chest.mesh.isDisposed()||d.openChest(chest))throw Error('Mimic reveal');
        const system=game.animalSystem;
        const i=system.animals.findIndex(a=>a.dungeon&&a.kind==='slime');
        if(i<0)throw Error('No dungeon slime');
        system.finish(system.animals[i],i);
    });
    await page.waitForFunction(()=>game.animalSystem.animals.some(a=>a.kind==='mimic'&&a.clock>.55));
    const result=await page.evaluate(()=>{
        const actors=game.animalSystem.animals.filter(a=>a.dungeon);
        const kinds=['wraith','slime','slimelet','mimic'];
        const summary={};
        for (const k of kinds){
            const group=actors.filter(a=>a.kind===k);
            summary[k]=group.length;
            if(!group.every(a=>a.visualPose&&a.mesh.skeleton&&a.mesh.skeleton.getTransformMatrices(a.mesh).every(Number.isFinite)))
                throw Error(k+' pose invalid');
        }
        game.dungeonSystem.leave(false);
        summary.remaining=game.animalSystem.animals.filter(a=>a.dungeon).length;
        return summary;
    });
    console.log(result);
    assert.equal(result.mimic,1);
    assert.equal(result.slimelet,2);
    assert.ok(result.wraith>0&&result.slime>0);
    assert.equal(result.remaining,0);
    assert.deepEqual(errors,[]);
 } finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
