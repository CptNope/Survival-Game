// Run from hearth/ with the previous build in ../meadow/.
import {createRequire} from 'node:module';
import {createHash} from 'node:crypto';
import {writeFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {performance} from 'node:perf_hooks';
const B = globalThis.BABYLON = createRequire(import.meta.url)('../wilds/vendor/babylon.js');
const reference = '../../meadow/wilds/js/';
const current = '../wilds/js/';
const route = Array.from({length:128}, (_,i) => i<16 ? [i%4-2,(i>>2)-2] : [i%29-14, (i*11)%47-23]);
async function world(path) {
    const [{TerrainSystem},{ExplorationSystem},{PoiSystem},{seasonLook}] = await Promise.all(
        ['components/terrain.js','components/exploration.js','components/pois.js','seasons.js'].map(name=>import(path+name)));
    const engine = new B.NullEngine(),scene = new B.Scene(engine);
    const game={scene,inventorySystem:{harvestableObjects:[]},registerModelShadow(){},seasons:{look:seasonLook(1)}};
    game.pois = new PoiSystem(game);
    game.explorationSystem = new ExplorationSystem(game);
    class Terrain extends TerrainSystem {
        setupSharedMaterials() {
            this.terrainMaterial=this.grassMaterial=this.waterMaterial=new B.StandardMaterial('test',scene);
        }
        generateInitialChunks() { this.createFlatSpawnArea(); }
    }
    const terrain=game.terrainSystem=new Terrain(game);
    game.explorationSystem.attachWorld(terrain);
    return {game,terrain,engine,seasonLook};
}
function exercise({game,terrain,seasonLook},verify) {
    const h=createHash('sha256');
    const hash=data=>h.update(JSON.stringify(data));
    const timing=[0,0,0,0,0],chunks=[];
    for (const [x,z] of route) {
        const key=x+','+z;
        game.seasons.look=seasonLook(1+Math.abs(x+z)%24);
        terrain.coverScale=[1,.75,.45][Math.abs(z)%3];
        const begin=performance.now();
        const steps=terrain.chunkSteps(x,z);
        let before=begin;
        for (let i=0;i<steps.length;i++) {
            steps[i]();
            const after=performance.now();
            timing[i]+=after-before;
            before=after;
        }
        chunks.push(before-begin);
        const c=terrain.chunkMap.get(key);
        if (verify) {
            hash(c.objects.map(o=>[o.resourceId,o.type,o.mesh.sourceMesh.name,o.mesh.position.asArray(),o.mesh.scaling.asArray(),o.mesh.rotation.y]));
            for (const m of [c.mesh,...c.landmarks.map(m=>m.getChildMeshes().find(child=>child.checkCollisions)??m),...c.water]) {
                hash((m.parent??m).position.asArray());
                hash(m.checkCollisions);
                for (const kind of ['position','normal','color']) hash(Array.from(m.getVerticesData(kind)??[]));
                hash(Array.from(m.getIndices()));
            }
            hash(c.groundCover.position.asArray());
            hash(Array.from(c.groundCover._thinInstanceDataStorage.matrixData??[]));
            hash(c.groundCover.isEnabled());
        }
        game.seasons.look=seasonLook(17);
        const start=performance.now();
        terrain.recolorChunk(c);
        timing[4]+=performance.now()-start;
        // Compare the shader inputs after WebGL's float32 conversion.
        if (verify) hash(Array.from(Float32Array.from(c.mesh.getVerticesData('color'))));
        terrain.unloadChunk(key);
    }
    assert.equal(game.inventorySystem.harvestableObjects.length,0);
    assert.equal(terrain.chunkMap.size,0);
    return {hash:h.digest('hex'),timing:timing.map(t=>+t.toFixed(2)),chunks};
}
const a=await world(reference),b=await world(current);
try {
    const original=exercise(a,true),refined=exercise(b,true);
    console.log('Terrain hashes',original.hash,refined.hash);
    assert.equal(refined.hash,original.hash);
    const result={chunksPerRun:route.length,sha256:original.hash,phases:['ground','resources','grass','landmarks','recolour'],runs:[]};
    for(const w of [a,b,b,a,b,a,a,b]) {
        const {timing,chunks}=exercise(w,false);
        chunks.sort((x,y)=>x-y);
        const sample={build:w===a?'original':'refined',timing,medianMs:+chunks[64].toFixed(3),p95Ms:+chunks[121].toFixed(3)};
        console.log(JSON.stringify(sample));
        result.runs.push(sample);
    }
    writeFileSync('checks/hearth-terrain.json',JSON.stringify(result,null,2));
} finally {a.engine.dispose();b.engine.dispose();}
