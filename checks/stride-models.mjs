import {createRequire} from 'node:module';
import assert from 'node:assert/strict';
const B=globalThis.BABYLON=createRequire(import.meta.url)('../wilds/vendor/babylon.js');
const engine=new B.NullEngine(), scene=new B.Scene(engine);
const versions=await Promise.all([import('../../glide/wilds/js/models/creatures.js'),import('../wilds/js/models/creatures.js')]);
const peak={};
function compare(a,b){
    for(const attr of ['position','normal','color','indices']) {
        const get=m=>attr==='indices'?m.getIndices():m.getVerticesData(attr);
        const x=get(a),y=get(b);
        assert.equal(x.length,y.length);
        let diff=0;
        for(let k=0;k<x.length;k++)diff=Math.max(diff,Math.abs(x[k]-y[k]));
        peak[attr]=Math.max(peak[attr]||0,diff);
    }
    a.dispose(false,true); b.dispose(false,true);
}
for(const seed of [1,314,-75,800,62330,888811,0])compare(...versions.map(v=>v.createEntranceModel(scene,seed)));
console.log(peak);
const [a,b]=versions.map(v=>v.createTrapModel(scene,42));
compare(a.metadata.spikes,b.metadata.spikes);
compare(a,b);
console.log(peak);
assert.ok(Object.values(peak).every(n=>n<.0001));
// Compare the merged and cached landmark variants against Glide, including
// their invisible collision hulls. Only index storage width should change.
const worlds=await Promise.all([import('../../glide/wilds/js/components/exploration.js'),import('../wilds/js/components/exploration.js')]);
const systems=worlds.map(({ExplorationSystem})=>{
    const e=new ExplorationSystem({scene});
    e.attachWorld({chunkMap:new Map(),chunkSize:32,getPerlinHeight:()=>0});
    return e;
});
const layouts=new Set();
for(const [x,z] of [[1,0],[1,-2],[-2,1],[-4,1],[-5,4],[-5,1],[1,0],[1,-2]]){
    const [a,b]=systems.map(e=>{const chunk={};e.populateChunk(x,z,chunk);return chunk.landmarks[0]});
    if(!a&&!b)continue;
    assert.equal(a.name,b.name);
    layouts.add(b.getTotalVertices());
    assert.ok(b.getIndices() instanceof Uint16Array);
    compare(a.getChildMeshes()[0],b.getChildMeshes()[0]);
    compare(a,b);
}
console.log('Landmark vertex counts',...layouts,peak);
assert.equal(layouts.size,4);
assert.equal(peak.indices,0);
assert.ok(Object.values(peak).every(n=>n<.0001));
scene.dispose();engine.dispose();
