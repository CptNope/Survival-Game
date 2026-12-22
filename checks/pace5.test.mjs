import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {GroundBatch,tileRanges,GrassBatch,PropBatch} from '../wilds/js/components/ground-batches.js';
const B=globalThis.BABYLON=createRequire(import.meta.url)('../wilds/vendor/babylon.js');

test('grass uploads only changed matrices with variable tile lengths and after restore',()=>{
    const gpu=new Float32Array(512),writes=[];
    const mesh={thinInstancePartialBufferUpdate(kind,n,offset){
        writes.push([offset,n]);
        gpu.set(batch.buffer.subarray(offset*16,(offset+n)*16),offset*16);
    }};
    const batch=Object.assign(Object.create(GrassBatch.prototype),{
        buffer:new Float32Array(512),tiles:[],used:0,dirtyFrom:0,mesh
    });
    const [a,b,c]=[2,4,3].map(n=>({grassMatrices:new Float32Array(16*n).fill(n)}));
    function frame(...tiles){
        for(const tile of tiles)batch.include(tile);
        assert.equal(batch.finish([],0),+!!tiles.length);
        if(!tiles.length)return;
        const expected=tiles.flatMap(t=>Array.from(t.grassMatrices));
        assert.equal(mesh.thinInstanceCount,expected.length/16);
        assert.deepEqual(Array.from(gpu.slice(0,expected.length)),expected);
    }
    frame(a,b,c);frame(a,b,c);frame(a,b);frame(a,c);frame();frame(c,b);
    gpu.fill(0);batch.dirtyFrom=0;frame(c,b);
    assert.deepEqual(writes,[[0,9],[2,3],[0,7],[0,7]]);
});

test('prop tail removal only changes the visible count',()=>{
    let uploads=0;
    const mesh={thinInstanceBufferUpdated(){uploads++}};
    const batch=Object.assign(Object.create(PropBatch.prototype),{
        buffer:new Float32Array(64),members:[],used:0,mesh
    });
    const [a,b]=[1,2].map(i=>({getWorldMatrix:()=>B.Matrix.Translation(i,0,0)}));
    batch.include(a);batch.include(b);batch.finish([],0);
    batch.include(a);batch.finish([],0);
    assert.equal(mesh.thinInstanceCount,1);
    assert.equal(uploads,1);
    batch.include(a);batch.include(b);batch.finish([],0);
    assert.equal(mesh.thinInstanceCount,2);
    assert.equal(uploads,2);
});

test('multi-draw enumerates every visible tile once in slot order',()=>{
    const counts=new Int32Array(25),offsets=new Int32Array(25);
    for(let i=0;i<5000;i++){
        const mask=i===0?0:i===1?0x1ffffff:Math.imul(i,9788999)&0x1ffffff;
        const n=tileRanges(mask,9600,counts,offsets);
        const expected=[],actual=[];
        for(let k=0;k<25;k++)if(mask&(1<<k))expected.push(k);
        for(let j=0;j<n;j++){
            for(let k=0;k<counts[j];k+=9600)actual.push(offsets[j]/19200+k/9600);
        }
        assert.deepEqual(actual,expected);
    }
});
test('the terrain buffer recovers its complete slot order after a fallback draw',()=>{
    const gpu=new Uint16Array([0,1,2,3,4,5,6,7,8]),uploads=[];
    const scene={},sub={},mesh={getScene:()=>scene,material:{fillMode:0},subMeshes:[sub],
        geometry:{getIndexBuffer(){return gpu}}};
    const slots=[1,2,4].map((bit,i)=>({bit,faces:gpu.slice(i*3,i*3+3)}));
    const batch=Object.assign(Object.create(GroundBatch.prototype),{
        mesh,slots,indices:gpu.slice(),multi:{},faces:3,
        offsets:new Int32Array(3),counts:new Int32Array(3),
        engine:{updateDynamicIndexBuffer(target,indices){
            assert.equal(target,gpu);
            uploads.push(indices.length);target.set(indices);
        }}
    });
    for(const [mask,fallback] of [[5,false],[6,false],[4,true],[0,false],[4,false],[5,false],[2,false]]){
        scene.forceWireframe=fallback;
        batch.visible=mask;
        assert.equal(batch.finish([],0),+!!mask);
        if(!mask)continue;
        assert.equal(batch.useRanges,!fallback);
        const expected=slots.filter(s=>s.bit&mask).flatMap(s=>Array.from(s.faces));
        assert.equal(sub.indexCount,expected.length);
        const seen=[];
        if(fallback)seen.push(...gpu.slice(0,sub.indexCount));
        else for(let i=0;i<batch.ranges;i++){
            const start=batch.offsets[i]/2;
            seen.push(...gpu.slice(start,start+batch.counts[i]));
        }
        assert.deepEqual(seen,expected);
    }
    assert.deepEqual(uploads,[3,9]);
});
