import {test} from 'node:test';
import assert from 'node:assert/strict';
import {TerrainSystem} from '../wilds/js/components/terrain.js';
import {ExplorationSystem} from '../wilds/js/components/exploration.js';
import {seasonLook} from '../wilds/js/seasons.js';
import {GroundBatch} from '../wilds/js/components/ground-batches.js';

test('turns keep one submesh and submit the exact visible index prefix',()=>{
    const uploads=[],buffer={},sub={indexCount:9};
    const mesh={geometry:{getIndexBuffer:()=>buffer},subMeshes:[sub]};
    const g=Object.assign(Object.create(GroundBatch.prototype),{
        mesh,indices:new Uint16Array(9),
        slots:[1,2,4].map((bit,i)=>({bit,faces:Uint16Array.of(i*3,i*3+1,i*3+2)})),
        engine:{updateDynamicIndexBuffer(b,indices){assert.equal(b,buffer);uploads.push([...indices]);}}
    });
    for(const mask of [1,1,3,0,4,7,5,5,1]){
        g.visible=mask;
        const out=[];
        assert.equal(g.finish(out,0),mask?1:0);
        assert.equal(mesh.subMeshes[0],sub);
        if(mask){
            assert.equal(out[0],mesh);
            const expected=g.slots.filter(s=>mask&s.bit).flatMap(s=>[...s.faces]);
            assert.equal(sub.indexCount,expected.length);
            assert.deepEqual(uploads.at(-1),expected);
        }
    }
    assert.equal(uploads.length,6);
});

test('terrain samples match Flow at seams, regional boundaries and lake edges',async()=>{
    const {TerrainSystem:Flow}=await import('../../flow/wilds/js/components/terrain.js');
    const game={seasons:{look:seasonLook(1)}};
    game.explorationSystem=new ExplorationSystem(game);
    const make=C=>Object.assign(Object.create(C.prototype),{game,spawnPosition:{x:0,z:0},spawnHeight:2,spawnAreaRadius:10,waterHeight:1,chunkSize:32});
    const a=make(Flow),b=make(TerrainSystem);
    function sample(t,x,z){
        const data={colors:new Float32Array(41*41*4),heights:new Float32Array(41*41)};
        for(let i=0;i<6;i++)t.sampleStrip(x,z,data,i);
        return data;
    }
    for(const day of [1,10,20,27]){
        game.seasons.look=seasonLook(day);
        for(const [x,z] of [[0,0],[-2,1],[5,0],[0,-5],[7,-3],[10,0],[-10,-19],[-15,12]]){
            const old=sample(a,x,z),next=sample(b,x,z);
            assert.deepEqual(next.heights,old.heights);
            assert.deepEqual(next.colors,old.colors);
        }
    }
});
