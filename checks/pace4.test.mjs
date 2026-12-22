import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {FieldPass} from '../wilds/js/components/ground-batches.js';
import {InventorySystem} from '../wilds/js/components/inventory.js';
import {ViewSystem} from '../wilds/js/components/view.js';
const B=globalThis.BABYLON=createRequire(import.meta.url)('../wilds/vendor/babylon.js');

test('switching the first visible variant never drops or repeats geometry',t=>{
    const engine={webGLVersion:2};
    const scene={getEngine:()=>engine};
    const draw=t.mock.method(B.Mesh.prototype,'_renderWithThinInstances',function(sub){
        assert.equal(sub,this.subMeshes[0]);
    });
    const create=id=>({id,getScene:()=>scene,subMeshes:[{id}],_renderWithThinInstances:draw});
    const a=create('pine'),b=create('oak'),c=create('rock');
    const pass=new FieldPass(scene),shadow=new FieldPass(scene);
    const run=(group,visible)=>{
        const dst=['earlier'],groups=visible.map(m=>({finish(list,n){list[n]=m;return n+1}}));
        const count=group.finish(groups,dst,1);
        assert.equal(dst[0],'earlier');
        const packed=group.enabled&&!scene.forceWireframe&&!scene.needsPreviousWorldMatrices;
        assert.equal(count,1+(packed&&visible.length?1:visible.length));
        draw.mock.resetCalls();
        for(let i=1;i<count;i++){
            const mesh=dst[i];
            mesh._renderWithThinInstances(mesh.subMeshes[0],0,null,engine);
        }
        assert.deepEqual(draw.mock.calls.map(c=>c.this.id),visible.map(m=>m.id));
    };
    run(pass,[a,b,c]);run(shadow,[create('oak-shadow'),create('pine-shadow')]);
    run(pass,[b,c]);run(pass,[]);run(pass,[c]);run(pass,[c,a,b]);
    scene.forceWireframe=true;run(pass,[a,b,c]);scene.forceWireframe=false;
    scene.needsPreviousWorldMatrices=true;run(pass,[b,c]);scene.needsPreviousWorldMatrices=false;
    run(pass,[a,c]);pass.enabled=false;run(pass,[a,c]);
});

test('aiming subset preserves target order through travel, harvest, replacement and regrowth',()=>{
    const eye=B.Vector3.Zero();
    const node=(id,x,z)=>({mesh:{position:new B.Vector3(x,0,z),id},type:'fiber'});
    const nodes=Array.from({length:400},(_,i)=>node(i,Math.sin(i*.72)*50,Math.cos(i*.28)*50));
    const inv=Object.assign(Object.create(InventorySystem.prototype),{harvestableObjects:nodes});
    const reference={harvestableObjects:nodes};
    const view=inventory=>Object.assign(Object.create(ViewSystem.prototype),{
        body:{position:eye,rotation:B.Vector3.Zero()},game:{inventorySystem:inventory}
    });
    const a=view(inv),b=view(reference);
    for(let i=0;i<600;i++){
        const range=2+i%6;
        eye.set(49*Math.sin(i*.03),2,10*Math.cos(i*.01));
        if(i===20)nodes.splice(3,1);
        if(i===21)nodes.push(node(400,eye.x,eye.z));
        if(i===120){nodes.splice(6,1);nodes.push(node(401,eye.x,eye.z))}
        if(i===320)reference.harvestableObjects=inv.harvestableObjects=nodes.slice(25);
        const targets=v=>v.candidates(range).map(o=>o.mesh.id);
        assert.deepEqual(targets(a),targets(b));
        assert.equal(a.coneHit(range)?.pickedMesh,b.coneHit(range)?.pickedMesh);
    }
    assert.ok(inv.aimArea.items.length<inv.harvestableObjects.length);
});

test('assist keeps thin plant selection as the eye crosses a cache boundary',()=>{
    const eye=B.Vector3.Zero();
    const ray=new B.Ray(eye,new B.Vector3(0,0,1),5);
    const game={playerSystem:{camera:{getForwardRay:()=>ray}}};
    const a=new InventorySystem(game),b=new InventorySystem(game);
    a.harvestableObjects=b.harvestableObjects=Array.from({length:150},(_,i)=>({
        type:i%3?'herb':'rock',mesh:{position:new B.Vector3(.8*i,.33,3.5)}
    }));
    b.nearbyForAim=()=>b.harvestableObjects;
    for(let i=0;i<500;i++){
        eye.x=i*.205;
        assert.equal(a.assistTarget(),b.assistTarget());
    }
});
