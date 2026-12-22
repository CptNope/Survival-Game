import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {stockade} from '../wilds/js/models/stockade.js';
import {BuildingSystem,BUILDINGS} from '../wilds/js/components/building.js';
const B=globalThis.BABYLON=createRequire(import.meta.url)('../wilds/vendor/babylon.js');
const kinds=['chest','garden','spikes','palisade'];
function setup(t) {
    const engine=new B.NullEngine(),scene=new B.Scene(engine);
    const game={scene,inventorySystem:{inventory:{wood:300,iron:30,fiber:150,planks:120,stone:80},harvestableObjects:[]},
        playerSystem:{camera:{position:new B.Vector3(0,2,0),rotation:{y:0}}},
        terrainSystem:{getPerlinHeight:()=>1,isWaterArea:()=>false}};
    t.after(()=>engine.dispose());
    return new BuildingSystem(game);
}
test('Closed, consistently wound and painted camp meshes',()=>{
    assert.deepEqual(Object.keys(stockade).sort(),[...kinds].sort());
    for(const [name,{p,f,c,height}] of Object.entries(stockade)){
        assert.equal(f.length,c.length);
        assert.ok(c.every(v=>v>=0&&v<=255));
        assert.ok(f.every(v=>v>=0&&3*v+2<p.length));
        assert.ok(f.length<=3*3400);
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

    }
});

for(const kind of kinds)test(kind+' preview, rotation, costs, streaming, reuse and disposal',t=>{
    const b=setup(t),g=b.game,inv=g.inventorySystem.inventory,original={...inv};
    assert.ok(b.beginPlacement(kind));
    const ghost=b.placing.ghost;
    assert.equal(ghost.material.alpha,.55);
    assert.ok(!ghost.checkCollisions&&!ghost.isPickable);
    for(let i=1;i<=8;i++){
        b.rotatePlacement();
        b.updatePlacement();
        assert.equal(ghost.rotation.y,(i%8)*Math.PI/4);
    }
    b.rotatePlacement();
    assert.ok(b.confirmPlacement());
    assert.ok(ghost.isDisposed());
    for(const [k,v] of Object.entries(original))assert.equal(inv[k],v-(BUILDINGS[kind].cost[k]??0));
    assert.ok(b.beginPlacement(kind)&&b.placing.blocked);
    assert.ok(!b.confirmPlacement());
    b.cancelPlacement();
    const m=b.meshes.get(1);
    assert.equal(m.getTotalIndices(),stockade[kind].f.length);
    assert.equal(m.subMeshes.length,1);
    assert.ok(!m.isPickable);
    assert.equal(m.rotation.y,Math.PI/4);
    const children=m.getChildMeshes();
    assert.equal(children.length,kind==='palisade'?1:0);
    if(children.length){
        const hull=children[0];
        assert.ok(!hull.isVisible&&hull.checkCollisions&&!hull.isPickable);
        assert.equal(hull.getTotalIndices(),1044);
        assert.ok(hull.computeWorldMatrix(true).asArray().every((x,i)=>x===m.computeWorldMatrix(true).asArray()[i]));
    }
    g.playerSystem.camera.position.x=12;
    assert.ok(b.place(kind));
    const other=b.meshes.get(2);
    assert.equal(other.geometry,m.geometry);
    b.remove(b.structures[0]);
    assert.ok(children.every(c=>c.isDisposed()));
    assert.ok(!other.geometry.isDisposed());
    const saved=structuredClone(b.structures);
    g.playerSystem.camera.position.x=201;
    b.update();
    assert.equal(g.scene.meshes.length,0);
    g.playerSystem.camera.position.x=0;
    b.restore(saved);
    assert.equal(b.meshes.get(2).getTotalIndices(),stockade[kind].f.length);
    assert.deepEqual(b.structures,saved);
    b.restore([]);
    assert.equal(g.scene.meshes.length,0);
});

import {GardenSystem} from '../wilds/js/components/homestead.js';
import {StorageSystem} from '../wilds/js/components/storage.js';

test('Stockpile, plant, grow and harvest on a rotated bed',t=>{
    const b=setup(t),g=b.game;
    Object.assign(g,{buildSystem:b,dayCount:3,dayTime:0,dayLength:1200});
    b.restore(kinds.map((type,i)=>({type,id:i+1,x:i*10,y:1,z:0,rotation:Math.PI/4})));
    const [box,bed]=b.structures;
    const store=new StorageSystem(g),garden=new GardenSystem(g),inv=g.inventorySystem.inventory;
    assert.equal(store.chestNear({x:3,z:0}),box);
    assert.ok(!store.chestNear({x:3.01,z:0}));
    assert.equal(store.store(box.id,'wood','all'),300);
    assert.equal(store.store(box.id,'iron',1),0);
    store.restore(store.capture());
    assert.equal(store.take(box.id,'wood',13),13);
    assert.equal(inv.wood,13);
    inv.herbs=2;
    assert.ok(garden.plant(bed,'herbs'));
    assert.equal(inv.herbs,0);
    garden.restore(garden.capture());
    for(let i=0;i<3;i++){
        g.dayTime=i*.75*g.dayLength;
        garden.refresh(bed);
        const {mesh,stage}=garden.meshes.get(bed.id);
        assert.equal(stage,i);
        assert.equal(mesh.rotation.y,bed.rotation);
        if(i<2)assert.ok(!garden.harvest(bed));
    }
    assert.ok(garden.harvest(bed));
    assert.equal(inv.herbs,6);
    assert.equal(garden.meshes.size,0);
});

test('Trap reach, cooldown, wear and palisade crossings still use the original rules',t=>{
    const b=setup(t),g=b.game;
    b.restore([{type:'spikes',id:1,x:0,y:1,z:0,rotation:0,wear:8},
               {type:'palisade',id:2,x:4,y:1,z:0,rotation:0,wear:140}]);
    const [trap,wall]=b.structures;
    const wolf={kind:'wolf',health:50,mesh:{position:new B.Vector3(1.41,1,0)}};
    g.animalSystem={animals:[wolf]};
    b.defend(.1);
    assert.equal(wolf.health,50);
    wolf.mesh.position.x=1.4;
    b.defend(.1);
    b.defend(.6);
    assert.equal(wolf.health,36);
    assert.equal(trap.wear,9);
    assert.equal(wolf.staggerTimer,.5);
    b.defend(.5);
    assert.equal(wolf.health,22);
    assert.ok(!b.meshes.has(1));
    assert.equal(b.barrier(4,-1,4,1),wall);
    assert.ok(!b.barrier(7,-1,7,1));
    b.batter(wall,1);
    assert.equal(wall.wear,145);
    b.batter(wall,1);
    assert.equal(b.structures.length,0);
    assert.equal(g.scene.meshes.length,0);
});
