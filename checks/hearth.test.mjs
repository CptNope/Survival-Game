import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {hearth} from '../wilds/js/models/hearth.js';
import {BuildingSystem,BUILDINGS} from '../wilds/js/components/building.js';
const B=globalThis.BABYLON=createRequire(import.meta.url)('../wilds/vendor/babylon.js');
const kinds=['fire','watchfire','cookpot','shelter'];
function setup(t) {
    const engine=new B.NullEngine(),scene=new B.Scene(engine);
    const game={scene,inventorySystem:{inventory:{wood:300,iron:30,fiber:150,planks:120,stone:80},harvestableObjects:[]},
        playerSystem:{camera:{position:new B.Vector3(0,2,0),rotation:{y:0}}},
        terrainSystem:{getPerlinHeight:()=>1,isWaterArea:()=>false}};
    t.after(()=>engine.dispose());
    return new BuildingSystem(game);
}
test('Closed, consistently wound and painted camp meshes',()=>{
    assert.deepEqual(Object.keys(hearth).sort(),[...kinds,'hide'].sort());
    for(const [name,{p,f,c,height}] of Object.entries(hearth)){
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
    assert.equal(m.getTotalIndices(),hearth[kind].f.length);
    assert.equal(m.subMeshes.length,1);
    assert.ok(!m.isPickable);
    assert.equal(m.rotation.y,Math.PI/4);
    const children=m.getChildMeshes();
    assert.equal(children.length,kind==='shelter'?1:0);
    if(children.length){
        const hull=children[0];
        assert.ok(!hull.isVisible&&hull.checkCollisions&&!hull.isPickable);
        assert.equal(hull.getTotalIndices(),8*36);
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
    assert.equal(b.meshes.get(2).getTotalIndices(),hearth[kind].f.length);
    assert.deepEqual(b.structures,saved);
    b.restore([]);
    assert.equal(g.scene.meshes.length,0);
});
test('Original cooking, sleeping, defence and warmth ranges',t=>{
    const b=setup(t), at=x=>({x,z:0});
    for(const type of kinds){
        b.restore([{type,id:1,x:0,y:1,z:0,rotation:0}]);
        assert.equal(b.nearPot(at(6)),type==='cookpot');
        assert.equal(b.nearFire(at(6)),['fire','cookpot'].includes(type));
        assert.equal(b.nearBed(at(6)),type==='shelter');
        assert.ok(!b.nearBed(at(6.1))&&!b.nearFire(at(6.1))&&!b.nearPot(at(6.1)));
        assert.equal(b.wary(9,0),type==='watchfire'?.7:1);
        assert.equal(b.wary(9.1,0),1);
        const reach=type==='shelter'?8:5;
        assert.ok(b.isProtected(at(reach))&&!b.isProtected(at(reach+.01)));
    }
});
