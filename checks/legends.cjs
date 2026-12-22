// Exercise the actual lairs and midnight raid in an isolated browser.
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

    const result=await page.evaluate(async()=>{
        const {LEGEND_LIST}=await import('./js/legends.js');
        const g=game,l=g.legends,hero=g.playerSystem.camera.position,sys=g.animalSystem;
        const home=hero.clone();
        const legends=[];
        for(const def of LEGEND_LIST) {
            const spot=l.lair(def.region);
            hero.set(spot.x,g.terrainSystem.getPerlinHeight(spot.x,spot.z)+2,spot.z+2);
            l.update(1);
            const a=l.active.animal;
            const before=sys.animals.length;
            a.health=a.maxHealth*.49;
            l.update(1);
            const adds=sys.animals.slice(before);
            for(let i=0;i<8;i++)for(const actor of [a,...adds])sys.ai.update(actor,1/60);
            const entry=[a.kind,a.mesh.scaling.x,a.mesh.skeleton.bones.length,adds.map(x=>x.kind),
                [a,...adds].every(x=>x.visualPose && x.visualPose.now.every(Number.isFinite))];
            l.retire();
            legends.push([...entry,a.mesh.isDisposed()]);
        }
        hero.copyFrom(home);
        l.restore(LEGEND_LIST.map(x=>x.id));
        const raid=g.raids.strike();
        const first=raid.first;
        first.mesh.position.copyFrom(hero);
        first.mesh.position.z+=1.9;
        sys.update();
        window.raidFirst=first;
        return {legends,first:[first.kind,first.mesh.metadata.model,first.health,first.mesh.scaling.x,
            first.attackCooldown,!!first.visualPose,raid.animals.slice(1).every(x=>x.mesh.metadata.model==='wolf')]};
    });
    console.log(JSON.stringify(result));
    assert.deepEqual(result.legends,[
        ['rime',1.9,15,['icewolf','icewolf'],true,true],
        ['tyrant',2.3,28,['scorpion','scorpion'],true,true],
        ['miremother',2.4,13,['toad','toad'],true,true]]);
    assert.deepEqual(result.first,['wolf','first',900,1.8,2.25,true,true]);
    await page.waitForFunction(()=>raidFirst.bitePose===0 && raidFirst.visualPose.now.every(Number.isFinite));
    assert.deepEqual(errors,[]);
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
