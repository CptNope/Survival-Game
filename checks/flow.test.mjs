import {test} from 'node:test';
import assert from 'node:assert/strict';
import {seededRandom} from '../wilds/js/models/wilderness.js';
import {TerrainSystem} from '../wilds/js/components/terrain.js';
import {PlayerSystem} from '../wilds/js/components/player.js';
import {clearOf,EYE} from '../wilds/js/solids.js';
import {GroundBatch, PropBatch} from '../wilds/js/components/ground-batches.js';

test('resource collision broad phase keeps ordered contacts across adjacent chunks',()=>{
    const random=seededRandom(2026);
    const t=Object.assign(Object.create(TerrainSystem.prototype),{chunkSize:32,chunkMap:new Map()});
    const all=[];
    for(let x=-2;x<=2;x++)for(let z=-2;z<=2;z++){
        const objects=[];
        for(let i=0;i<14;i++){
            const item={type:['ore','rock','tree','fiber','cactus'][i%5],mesh:{
                position:{x:32*x+(i<2?(i===0?16:-16):32*random()-16),y:0,z:32*z+(i<2?0:32*random()-16)},
                scaling:{x:.88+.28*random()},isPickable:i!==4}};
            all.push(item);
            objects.push(item);
        }
        t.chunkMap.set(x+','+z,{x,z,objects});
    }
    const p=Object.assign(Object.create(PlayerSystem.prototype),{camera:{},game:{terrainSystem:t,inventorySystem:{harvestableObjects:all}}});
    let moved=0,skipped=0;
    for(let i=0;i<4000;i++){
        const a=i<all.length?{...all[i].mesh.position,y:2}:{x:200*random()-100,y:i%4?2:5,z:200*random()-100};
        const b=p.camera.position={...a};
        if(!t.hasNearbyResource(b))skipped++;
        const hit=clearOf(a,a.y-EYE,all);
        assert.equal(p.clearSolids(),hit);
        assert.deepEqual(a,b);
        if(hit)moved++;
    }
    assert.ok(moved>200 && skipped>1000);
});

test('visibility changes submit original triangles and reuse stable index lists',()=>{
    const changes=[],batch=Object.assign(Object.create(GroundBatch.prototype),{
        mesh:{updateIndices(v){changes.push([...v])}},
        slots:Array.from({length:25},(_,i)=>({bit:1<<i,faces:new Uint16Array([i*3,i*3+1,i*3+2])})),
        indices:new Uint16Array(75)
    });
    const list=[];
    for(const mask of [1,1,0,(1<<24)|1,1<<24,0,1<<24]){
        batch.visible=mask;
        assert.equal(batch.finish(list,0),Number(!!mask));
        assert.equal(batch.mesh.isVisible,!!mask);
    }
    assert.deepEqual(changes,[[0,1,2],[0,1,2,72,73,74],[72,73,74]]);
});

test('static prop uploads only change with membership, including removal and return',()=>{
    let calls=0;
    const mesh={thinInstanceBufferUpdated(){calls++},thinInstanceSetBuffer(){}};
    const group=Object.assign(Object.create(PropBatch.prototype),{mesh,members:[],used:0,buffer:new Float32Array(32)});
    const props=Array.from({length:40},(_,i)=>({getWorldMatrix(){return {copyToArray(array,index){array[index]=i;}}}}));
    const list=[];
    for(const set of [props,props,props.slice(1),[],props.slice(1)]){
        for(const p of set)group.include(p);
        const n=group.finish(list,0);
        assert.equal(n,Number(!!set.length));
        if(n){
            assert.equal(mesh.thinInstanceCount,set.length);
            for(let j=0;j<set.length;j++)assert.equal(group.buffer[j*16],props.indexOf(set[j]));
        }
    }
    assert.equal(calls,3);
});
