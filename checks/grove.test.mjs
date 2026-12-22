import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {grove} from '../wilds/js/models/grove.js';
import {ModelPool,VARIANTS} from '../wilds/js/models/pool.js';
import {seasonLook} from '../wilds/js/seasons.js';
import {InventorySystem} from '../wilds/js/components/inventory.js';
import {hitsNeeded,RESOURCES} from '../wilds/js/resources.js';
import {TerrainSystem} from '../wilds/js/components/terrain.js';
const B=globalThis.BABYLON=createRequire(import.meta.url)('../wilds/vendor/babylon.js');
const trees=['oak','pine','deadwood','snowpine','bogtree'];
const kinds=[...trees,'berry','rock','ore'];
function setup(t){
    const engine=new B.NullEngine(),scene=new B.Scene(engine),pool=new ModelPool(scene);
    t.after(()=>{pool.dispose();engine.dispose()});
    return {scene,pool};
}
test('The eight originals have nondegenerate, outward-facing geometry and contiguous colour groups',()=>{
    assert.deepEqual(Object.keys(grove).sort(),kinds.slice().sort());
    for(const [name,{p,f,c,leaves,height}] of Object.entries(grove)){
        assert.equal(f.length,c.length);
        assert.ok(c.every(v=>v>=0&&v<=255));
        assert.ok(f.every(v=>v>=0&&3*v+2<p.length));
        assert.ok(f.length<=3*1200);
        assert.ok(height>0);
        const verts=f.map(i=>B.Vector3.FromArray(p,3*i).scale(.0001));
        let signed=0,edges=new Map();
        for(let i=0;i<f.length;i+=3){
            const [a,b,c]=verts.slice(i,i+3);
            const normal=B.Vector3.Cross(c.subtract(a),b.subtract(a));
            assert.ok(normal.length()>1e-8,name+' degenerate face '+i/3);
            signed+=B.Vector3.Dot(a,normal);
            for(let j=0;j<3;j++){
                const u=f[i+j],v=f[i+(j+1)%3],key=Math.min(u,v)*65536+Math.max(u,v);
                edges.set(key,(edges.get(key)||0)+Math.sign(v-u));
            }
        }
        assert.equal(edges.size,f.length/2,name+' self-touching edges');
        assert.ok(signed>0,name+' winding');
        assert.equal([...edges.values()].filter(x=>x!==0).length,0,name+' unpaired edges');
        assert.equal(leaves.length,name==='pine'||name==='snowpine'?5:name==='oak'||name==='bogtree'?8:0);
        for(const [i,[start,count,id,base]] of leaves.entries()){
            assert.ok(start>0&&count>0&&base[1]>0);
            assert.equal(id,i);
            if(i)assert.equal(start,leaves[i-1][0]+leaves[i-1][1]);
        }
    }
});
for(const kind of kinds)test(kind+' pooled variants, seasonal paint and harvesting',t=>{
    const {pool,scene}=setup(t);
    const game={scene,paused:false,playerSystem:{isDead:false},uiSystem:{showNotification(){},updateInventoryUI(){}},dayCount:1};
    const inventory=game.inventorySystem=new InventorySystem(game);
    const terrain=game.terrainSystem=Object.assign(Object.create(TerrainSystem.prototype),
        {game,pool,harvestedIds:new Set(),harvestedOn:new Map(),chunkMap:new Map()});
    inventory.inventory.tools=1;
    for(let i=0;i<VARIANTS[kind];i++){
        const src=pool.source(kind,i);
        assert.equal(src.subMeshes.length,1);
        assert.equal(src.metadata.collides,kind!=='berry');
        assert.ok(!src.isVisible&&!src.isPickable&&!src.checkCollisions);
        const {minimum,maximum}=src.getBoundingInfo().boundingBox;
        assert.ok(minimum.y<=0&&minimum.y>-.36,kind+' base');
        assert.ok(maximum.y>(trees.includes(kind)?5:.8)&&maximum.y<(trees.includes(kind)?10:2),kind+' height');
        const a=pool.spawn(kind,i),b=pool.spawn(kind,i);
        a.computeWorldMatrix(true);
        assert.equal(b.sourceMesh,a.sourceMesh);
        assert.ok(a.isPickable&&!a.checkCollisions);
        const ray=new B.Ray(new B.Vector3(0,(trees.includes(kind)?1.1:.55)*a.scaling.y,-4),B.Vector3.Forward(),8);
        assert.ok(scene.pickWithRay(ray,m=>m===a)?.hit,kind+' central ray '+i);
        const type=trees.includes(kind)?'tree':kind;
        const resourceId='0,0:'+type+':'+i;
        const obj={mesh:a,resourceId,type};
        inventory.harvestableObjects.push(obj);
        game.pickTarget=()=>({hit:true,pickedMesh:a,pickedPoint:a.position});
        const before={...inventory.inventory};
        const hits=hitsNeeded(type,before);
        assert.ok(Number.isFinite(hits));
        for(let n=0;n<hits;n++){
            inventory.nextSwingAt=0;
            assert.ok(inventory.tryHarvest());
            assert.equal(a.isDisposed(),n===hits-1);
        }
        for(const [item,yielded] of Object.entries(RESOURCES[type].yields))assert.equal(inventory.inventory[item],before[item]+yielded);
        assert.ok(terrain.harvestedIds.has(resourceId));
        assert.equal(terrain.harvestedOn.get(resourceId),1);
        assert.equal(terrain.expireRegrown(30)[0],resourceId);
        assert.ok(!b.isDisposed()&&b.material===src.material);
        b.dispose(false,true);
    }
    const src=pool.source(kind,0);
    const paint=day=>{pool.retint(seasonLook(day).foliage);return src.getVerticesData('color').slice()};
    const spring=paint(2),summer=paint(5),autumn=paint(8),winter=paint(11);
    assert.deepEqual(paint(2),spring);
    const start=src.metadata.foliage?.[0].start??src.getTotalVertices();
    for(const c of [summer,autumn,winter])assert.deepEqual(c.slice(0,start*4),spring.slice(0,start*4));
    if(['pine','oak','bogtree'].includes(kind))assert.notDeepEqual(winter,summer);
    if(['oak','bogtree'].includes(kind))assert.notDeepEqual(autumn,spring);
    if(kind==='snowpine')assert.deepEqual(winter,summer);
    assert.equal(scene.meshes.length,VARIANTS[kind]);
});
