import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {timber} from '../wilds/js/models/timber.js';
import {BuildingSystem,BUILDINGS} from '../wilds/js/components/building.js';
const B=globalThis.BABYLON=createRequire(import.meta.url)('../wilds/vendor/babylon.js');
const kinds=['wall','floor','roof'];
function setup(t) {
    const engine=new B.NullEngine(),scene=new B.Scene(engine);
    const game={scene,inventorySystem:{inventory:{wood:300,iron:30,fiber:150,planks:120,stone:80},harvestableObjects:[]},
        playerSystem:{camera:{position:new B.Vector3(0,2,0),rotation:{y:0}}},
        terrainSystem:{getPerlinHeight:()=>1,isWaterArea:()=>false}};
    t.after(()=>engine.dispose());
    return new BuildingSystem(game);
}
test('Closed, consistently wound and painted modular meshes',()=>{
    assert.deepEqual(Object.keys(timber).sort(),[...kinds].sort());
    for(const [name,{p,f,c,height}] of Object.entries(timber)){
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
    // Modular building keeps a preview loaded until explicitly cancelled.
    assert.equal(b.placing.ghost,ghost);
    assert.ok(b.placing.blocked);
    b.cancelPlacement();
    assert.ok(ghost.isDisposed());
    for(const [k,v] of Object.entries(original))assert.equal(inv[k],v-(BUILDINGS[kind].cost[k]??0));
    assert.ok(b.beginPlacement(kind)&&b.placing.blocked);
    assert.ok(!b.confirmPlacement());
    b.cancelPlacement();
    const m=b.meshes.get(1);
    assert.equal(m.getTotalIndices(),timber[kind].f.length);
    assert.equal(m.subMeshes.length,1);
    assert.ok(!m.isPickable);
    assert.equal(m.rotation.y,Math.PI/4);
    const children=m.getChildMeshes();
    assert.equal(children.length,kind==='wall'?1:0);
    if(children.length){
        const hull=children[0];
        assert.ok(!hull.isVisible&&hull.checkCollisions&&!hull.isPickable);
        assert.equal(hull.getTotalIndices(),7*36);
        assert.deepEqual(hull.computeWorldMatrix(true).asArray(),m.computeWorldMatrix(true).asArray());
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
    assert.equal(b.meshes.get(2).getTotalIndices(),timber[kind].f.length);
    assert.deepEqual(b.structures,saved);
    b.restore([]);
    assert.equal(g.scene.meshes.length,0);
});
test('Grid alignment, shared cells and shelter effects',t=>{
    const b=setup(t);
    for(const type of ['floor','wall','roof']){
        const at=b.target(type);
        assert.equal(at.z,8);
        assert.ok(b.place(type));
        assert.ok(!b.place(type));
    }
    const near=x=>({x,z:8});
    assert.ok(b.nearBed(near(3))&&b.isProtected(near(3)));
    assert.ok(!b.nearBed(near(3.01))&&!b.isProtected(near(3.01)));
    b.game.playerSystem.camera.position.x=4;
    for(const type of kinds)assert.ok(b.place(type));
    for(let id=1;id<=3;id++){
        const a=b.meshes.get(id),c=b.meshes.get(id+3);
        a.computeWorldMatrix(true);
        c.computeWorldMatrix(true);
        const end=a.getBoundingInfo().boundingBox.maximumWorld.x;
        const start=c.getBoundingInfo().boundingBox.minimumWorld.x;
        assert.ok(Math.abs(end-start-(id===3?.5:0))<.001);
        assert.ok(!a.isPickable&&!a.checkCollisions);
    }
    const wall=b.meshes.get(2), hull=wall.getChildMeshes()[0];
    assert.equal(hull.getTotalIndices(),252);
    assert.ok(hull.checkCollisions);
    assert.ok(!b.meshes.get(1).getChildMeshes().length&&!b.meshes.get(3).getChildMeshes().length);
});
