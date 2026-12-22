import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {relics,lidAngles} from '../wilds/js/models/relics.js';
import {createShrineModel,createChestModel,poseChest,createBrazierModel} from '../wilds/js/models/creatures.js';
const B=globalThis.BABYLON=createRequire(import.meta.url)('../wilds/vendor/babylon.js');
const kinds=['chest','hoard','lid','crown','shrine','rune','brazier'];
test('Closed, consistently wound and painted dungeon props',()=>{
    assert.deepEqual(Object.keys(relics).sort(),[...kinds].sort());
    for(const [name,{p,f,c}] of Object.entries(relics)){
        assert.equal(f.length,c.length);
        assert.ok(c.every(v=>v>=0&&v<=255));
        assert.ok(f.every(v=>v>=0&&3*v+2<p.length));
        assert.ok(f.length<=3*(name==='shrine'?4500:2100));
        assert.ok(p.every(Number.isFinite));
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


function makeScene(t){
    const engine=new B.NullEngine();
    t.after(()=>engine.dispose());
    return new B.Scene(engine);
}
for(const boss of [false,true])test((boss?'Hoard':'Chest')+' retains the rear pivot, arc, single draw and saved pose',t=>{
    const s=makeScene(t),mesh=createChestModel(s,boss),other=createChestModel(s,boss),opened=createChestModel(s,boss,true);
    const at=mesh.metadata.hinge.first,rest=mesh.getVerticesData('position').slice();
    assert.equal(mesh.subMeshes.length,1);
    assert.equal(lidAngles.length,40);
    assert.equal(Math.abs(lidAngles[0]),0);
    assert.ok(Math.abs(lidAngles.at(-1)-105*Math.PI/180)<1e-6);
    assert.ok(Math.max(...lidAngles)<110*Math.PI/180);
    const bounds=mesh.getBoundingInfo().boundingBox;
    for(let i=0;i<=130;i++){
        poseChest(mesh,i/130);
        const v=mesh.getVerticesData('position'),n=mesh.getVerticesData('normal');
        assert.deepEqual(v.subarray(0,at),rest.subarray(0,at));
        for(let j=at;j<v.length;j+=3){
            if(!bounds.intersectsPoint(B.Vector3.FromArray(v,j)))assert.fail('Outside bounds at '+i);
            assert.equal(v[j],rest[j]);
            assert.ok(Math.abs(Math.hypot(v[j+1]-.62,v[j+2]+.4)-Math.hypot(rest[j+1]-.62,rest[j+2]+.4))<1e-6);
            assert.ok(Math.abs(Math.hypot(n[j],n[j+1],n[j+2])-1)<1e-5);
        }
    }
    assert.deepEqual(mesh.getVerticesData('position'),opened.getVerticesData('position'));
    assert.deepEqual(other.getVerticesData('position'),rest);
    poseChest(mesh,0);
    assert.deepEqual(mesh.getVerticesData('position'),rest);
});
test('Shrine and brazier materials, transforms and disposal',t=>{
    const s=makeScene(t),stone=createShrineModel(s),r=stone.metadata.rune,b=createBrazierModel(s);
    assert.equal(r.parent,stone);
    assert.deepEqual(r.position.asArray(),[0,.84,.65]);
    assert.deepEqual(r.material.emissiveColor.asArray(),[.35,.95,.85]);
    assert.equal(r.isPickable,false);
    assert.deepEqual(b.material.emissiveColor.asArray(),[.22,.09,.02]);
    assert.equal(b.subMeshes.length,1);
    stone.dispose(false,true);
    assert.ok(r.isDisposed());
    b.dispose(false,true);
    assert.equal(s.meshes.length,0);
});
