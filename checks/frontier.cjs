// Test the live third-floor boss and both existing regional variants in a disposable browser profile.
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
        const {STARTER_DUNGEON}=await import('./js/dungeon.js');
        const d=game.dungeonSystem;
        d.enter(STARTER_DUNGEON);
        d.buildFloor(3);
        const boss=d.boss;
        if(boss.kind!=='warden'||boss.mesh.skeleton.bones.length!==15) throw Error('Boss rig missing');
        window.trial={boss,slams:0};
        const orig=game.audio.play.bind(game.audio);
        game.audio.play=(name,...args)=>{
            if(name==='slam')trial.slams++;
            return orig(name,...args);
        };
        const p=boss.mesh.position,hero=game.playerSystem.camera;
        hero.position.set(p.x,d.floorY+2,p.z+1.4);
        boss.health=boss.maxHealth*.45;
    });
    await page.waitForFunction(()=>trial.slams>0,null,{timeout:10000});
    const result=await page.evaluate(()=>{
        const {boss}=trial;
        const d=game.dungeonSystem,system=game.animalSystem;
        const info={enraged:boss.enraged,slams:trial.slams,poses:!!boss.visualPose};
        d.leave(false);
        info.disposed=boss.mesh.isDisposed();
        const player=game.playerSystem.camera.position;
        const forms=['scorpion','tyrant','toad','miremother'].map((kind,i)=>
            system.spawnAnimal(player.x+3+i,player.y-2,player.z,kind));
        window.trial.forms=forms;
        info.sizes=forms.map(a=>a.mesh.scaling.x);
        return info;
    });
    await page.waitForFunction(()=>trial.forms.every(a=>a.visualPose && a.clock>.4),null,{timeout:10000});
    assert.ok(result.enraged && result.poses && result.disposed);
    assert.deepEqual(result.sizes,[1,2.3,1,2.4]);
    assert.deepEqual(errors,[]);
    console.log(result);
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
