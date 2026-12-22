// The test owns its browser profile and its loopback port. No user saves.
const {chromium}=require('playwright');
const {createServer}=require('node:http');
const {readFile}=require('node:fs/promises');
const path=require('node:path');
const assert=require('node:assert/strict');
let root=path.resolve('../flow/wilds');
const types={'.js':'text/javascript','.html':'text/html','.css':'text/css','.mp3':'audio/mpeg','.png':'image/png','.json':'application/json'};
const server=createServer(async(req,res)=>{
    const pathname=new URL(req.url,'http://localhost').pathname;
    const file=path.resolve(root,'.'+(pathname==='/'?'/index.html':pathname));
    if(!file.startsWith(root+path.sep)){res.writeHead(403);return res.end();}
    try{
        const bytes=await readFile(file);
        res.writeHead(200,{'Content-Type':types[path.extname(file)]||'application/octet-stream','Cache-Control':'no-cache'});
        res.end(bytes);
    }catch{res.writeHead(404);res.end();}
});
(async()=>{
    await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
    const browser=await chromium.launch({executablePath:process.env.CHROMIUM,args:['--enable-gpu','--use-angle=d3d11','--force-high-performance-gpu']});
    try{
        const page=await browser.newPage();
        page.setDefaultTimeout(90000);const errors=[];
        page.on('pageerror',e=>errors.push(e.message));
        const ready=()=>page.waitForFunction(()=>window.game?.saveSystem && navigator.serviceWorker.controller && document.getElementById('loadingScreen').style.display==='none');
        await page.goto('http://127.0.0.1:'+server.address().port+'/');
        await ready();
        const before=await page.evaluate(async()=>{
            Object.assign(game.inventorySystem.inventory,{tools:1,ironTools:1,spear:1,torch:1,bow:1,arrows:8,fishingRod:1});
            game.inventorySystem.inventory.wood=73;
            game.inventorySystem.inventory.stone=14;
            game.progression.check(); // Award the existing first-tool objective before capturing.
            game.playerSystem.camera.position.x=6;
            game.playerSystem.camera.position.z=8;
            for(const kind of ['tree','rock','ore','berry','fiber','herb']){
                const node=game.inventorySystem.harvestableObjects.find(o=>o.type===kind);
                if(!node)throw Error('No '+kind+' in test world');
                game.terrainSystem.harvestedIds.add(node.resourceId);
                game.terrainSystem.harvestedOn.set(node.resourceId,game.dayCount);
            }
            game.buildSystem.restore(['fire','shelter','cookpot','watchfire','floor','wall','roof','chest','garden','spikes','palisade'].map((type,i)=>({type,id:10+i,x:8*i,z:4,y:0,rotation:i*Math.PI/4,wear:i>8?3:0})));
            game.inventorySystem.inventory.herbs=9;
            if(!game.gardens.plant(game.buildSystem.structures[8],'herbs'))throw Error('plant');
            if(game.storage.store(17,'wood',7)!==7)throw Error('store');
            const dungeon=game.dungeonSystem;
            const {STARTER_DUNGEON:site}=await import('./js/dungeon.js');
            dungeon.runFor(site).opened.push('1:0','shrine:1');
            // Settle any camp objectives before comparing old and restored XP.
            for(let i=0;i<5;i++)game.progression.check();
            if (!game.saveSystem.save()) throw new Error('Unable to create fixture');
            return JSON.parse(localStorage.getItem('the-wilds-save-v1'));
        });
        root=path.resolve('wilds');
        await page.evaluate(async()=>{const reg=await navigator.serviceWorker.ready;await reg.update();});
        await page.waitForFunction(async()=> (await caches.keys()).length===1 && await caches.has('survival-game-v55-pace'));
        await page.reload();
        await ready();
        const after=await page.evaluate(()=>game.saveSystem.capture());
        assert.ok(Array.isArray(before.structures) && before.structures.length===11);
        assert.deepEqual(after.structures,before.structures);
        assert.deepEqual(after.storage,before.storage);
        assert.deepEqual(after.gardens,before.gardens);
        assert.deepEqual(after.dungeons.runs,before.dungeons.runs);
        assert.deepEqual(after.inventory,before.inventory);
        assert.deepEqual(after.harvestedIds,before.harvestedIds);
        assert.deepEqual(after.harvestedDays,before.harvestedDays);
        assert.ok(await page.evaluate(()=>game.inventorySystem.harvestableObjects.every(o=>!game.terrainSystem.harvestedIds.has(o.resourceId))));
        assert.equal(after.position.x,before.position.x);
        assert.equal(after.position.z,before.position.z);
        assert.equal(after.dayCount,before.dayCount);
        assert.deepEqual(after.combat,before.combat);
        assert.deepEqual(errors,[]);
        console.log('Flow save, service worker upgrade, depletion, inventory, location, combat and day passed');
    } finally {await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1}).finally(()=>server.close());
