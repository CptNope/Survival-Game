import {createRequire} from 'node:module';
import {writeFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {seasonLook} from '../wilds/js/seasons.js';
import {ExplorationSystem} from '../wilds/js/components/exploration.js';
const B=globalThis.BABYLON=createRequire(import.meta.url)('../wilds/vendor/babylon.js');
const engine=new B.NullEngine(),scene=new B.Scene(engine);
const game={seasons:{look:seasonLook(1)}};
game.explorationSystem=new ExplorationSystem(game);
const versions={};
for(const [name,path] of [['flow','../../flow/wilds/js/components/'],['pace','../wilds/js/components/']]){
    const {TerrainSystem}=await import(path+'terrain.js');
    const {GroundBatch}=await import(path+'ground-batches.js');
    const terrain=Object.assign(Object.create(TerrainSystem.prototype),{game,spawnPosition:{x:0,z:0},spawnHeight:2,spawnAreaRadius:10,waterHeight:1,chunkSize:32});
    const tile=B.MeshBuilder.CreateGround(name,{width:32,height:32,subdivisions:40},scene);
    tile.material=new B.StandardMaterial(name,scene);
    const batch=new GroundBatch(tile,25);
    let recreated=0;
    const output=[];
    for(let i=0;i<240;i++){
        const mask=(1<<(1+Math.floor((1+Math.sin(i*.23))*9)))-1;
        const sub=batch.mesh.subMeshes[0];
        batch.visible=mask;
        batch.finish(output,0);
        if(sub!==batch.mesh.subMeshes[0])recreated++;
        assert.equal(batch.mesh.subMeshes[0].indexCount,mask.toString(2).length*40*40*6);
    }
    versions[name]={terrain,recreated,ms:[]};
}
assert.equal(versions.pace.recreated,0);
assert.ok(versions.flow.recreated>100);
function measure(t,x,z){
    const data={colors:new Float32Array(41*41*4),heights:new Float32Array(41*41)};
    const a=performance.now();
    for(let n=0;n<6;n++)t.sampleStrip(x,z,data,n);
    return performance.now()-a;
}
for(let i=0;i<240;i++){
    const x=(i%9)-4,z=(Math.floor(i/9)%7)-3;
    for(const k of i%2?['flow','pace']:['pace','flow']){
        const test=versions[k],ms=measure(test.terrain,x,z);
        if(i>=40)test.ms.push(ms);
    }
}
for(const v of Object.values(versions)){
    delete v.terrain;
    const times=v.ms.slice().sort((a,b)=>a-b);
    console.log('recreated',v.recreated,'median',times[99],'P95',times[189]);
}
writeFileSync('checks/pace-terrain.json',JSON.stringify(versions));
engine.dispose();
