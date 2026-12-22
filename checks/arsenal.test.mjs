import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {arsenal} from '../wilds/js/models/arsenal.js';
import {toolModel,poseTool,poseFloat,poseDraw,poseFlame} from '../wilds/js/models/tools.js';
import {createLootModel} from '../wilds/js/models/wilderness.js';
import {ArcherySystem} from '../wilds/js/components/archery.js';
import {FishingSystem} from '../wilds/js/components/homestead.js';
import {FISHING} from '../wilds/js/homestead.js';
import {BOW} from '../wilds/js/archery.js';
const B=globalThis.BABYLON=createRequire(import.meta.url)('../wilds/vendor/babylon.js');
function setup(t){
    const engine=new B.NullEngine();
    t.after(()=>engine.dispose());
    const scene=new B.Scene(engine);
    const camera=new B.FreeCamera('eye',new B.Vector3(0,2,0),scene);
    return {scene,engine,playerSystem:{camera},inventorySystem:{inventory:{bow:1,arrows:2,fishingRod:1}},
        combatSystem:{level:1},animalSystem:{animals:[]},terrainSystem:{isWaterArea:(x,z)=>z>3,waterHeight:0,getPerlinHeight:()=>-2}};
}
for(const [kind,a] of Object.entries(arsenal))test(kind+' geometry, curves and cleanup',t=>{
    const {scene}=setup(t), mesh=toolModel(scene,kind);
    assert.equal(mesh.subMeshes.length,1);
    assert.equal(a.f.length,a.c.length);
    const faces=new Set();
    for (let i=0;i<a.f.length;i+=3) faces.add(a.f.slice(i,i+3).sort().join(','));
    assert.equal(faces.size,a.f.length/3);
    assert.ok(a.f.every(i=>i>=0 && 3*i<a.p.length));
    assert.ok(a.p.every(Number.isFinite));
    assert.ok(mesh.getVerticesData('normal').every(Number.isFinite));
    for(const clip of a.clips||[]){
        assert.equal(clip.length,33);
        assert.ok(clip.flat().every(Number.isFinite));
        assert.ok(clip.some(row=>row.some((value,i)=>Math.abs(value-clip[0][i])>.015)));
        if(kind!=='bow')assert.deepEqual(clip[0],clip.at(-1));
    }
    if(a.target)assert.equal(a.target.length,a.p.length);
    for(let i=0;i<=96;i++){
        if(kind==='torch')poseFlame(mesh,i/96);
        if(kind==='float')poseFloat(mesh,0,i/96,i>48);
        if(['stone','iron','spear'].includes(kind))poseTool(mesh,{stone:'tools',iron:'ironTools',spear:'spear'}[kind],i/96,false,.38,kind==='spear'?.34:.62);
        assert.ok(mesh.computeWorldMatrix(true).m.every(Number.isFinite));
    }
    mesh.dispose(false,true);
    assert.equal(scene.meshes.length,0);
    assert.equal(scene.morphTargetManagers.length,0);
});
test('nock follows bowstring, draw cancellation and projectile rules',t=>{
    const game=setup(t),sys=new ArcherySystem(game);
    assert.ok(sys.beginDraw());
    const a=arsenal.bow;
    for(let i=0;i<=64;i++){
        const pull=i/64;
        poseDraw(sys.bow,sys.nocked,pull,true,.45);
        const w=sys.bow.morphTargetManager.getTarget(0).influence;
        assert.ok(Math.abs(w-pull)<.00001);
        for(const off of [6,18]){
            const center=B.Vector3.Zero();
            for(let j=0;j<6;j++){
                const k=a.p.length-3*(off-j);
                const v=B.Vector3.FromArray(a.p,k).scale(1-w).add(B.Vector3.FromArray(a.target,k).scale(w));
                center.addInPlace(v.scale(1/60000));
            }
            assert.ok(B.Vector3.Distance(center,sys.nocked.position.add(new B.Vector3(0,0,-.55)))<.0002);
        }
    }
    assert.ok(sys.cancel());
    assert.equal(game.inventorySystem.inventory.arrows,2);
    assert.ok(sys.beginDraw());
    sys.drawStart-=1000;
    sys.release();
    assert.equal(game.inventorySystem.inventory.arrows,1);
    assert.equal(sys.arrows[0].speed,BOW.speed);
    assert.equal(sys.arrows[0].left,BOW.range);
    assert.equal(sys.arrows[0].damage,sys.damage(1));
    sys.update(.03);
    assert.ok(Math.abs(sys.arrows[0].mesh.position.z-(.5+.03*BOW.speed))<.0001);
    sys.dispose();
});
test('dropped axes leave held geometry untouched',t=>{
    const {scene}=setup(t);
    for(const [kind,item] of [['stone','tools'],['iron','ironTools']]){
        const a=toolModel(scene,kind), p=Array.from(a.getVerticesData('position'));
        const loot=createLootModel(scene,item);
        assert.ok(loot.computeWorldMatrix(true) && loot.getBoundingInfo().boundingBox.extendSizeWorld.y<.095);
        assert.deepEqual(Array.from(toolModel(scene,kind).getVerticesData('position')),p);
    }
});
test('float keeps wait, bite and timeout rules',t=>{
    const g=setup(t), sys=new FishingSystem(g);
    assert.ok(sys.act());
    assert.ok(sys.timer>=FISHING.minWait&&sys.timer<=FISHING.maxWait);
    sys.update(sys.timer);
    assert.equal(sys.timer,FISHING.window);
    sys.update(.02);
    assert.ok(sys.float.position.y<-.05);
    sys.update(FISHING.window);
    assert.equal(sys.state,'idle');
    assert.equal(sys.float.isEnabled(),false);
})
