import {test} from 'node:test';
import assert from 'node:assert/strict';
import {TerrainSystem} from '../wilds/js/components/terrain.js';
import {trailDistance,STARTER_SITES,ExplorationSystem} from '../wilds/js/components/exploration.js';
import {PlayerSystem} from '../wilds/js/components/player.js';
import {clampRig} from '../wilds/js/view.js';
import {highlands} from '../wilds/js/models/highlands.js';
import {seasonLook} from '../wilds/js/seasons.js';

test('all three starter paths reach their original landmarks',()=>{
    for(const {x,z} of STARTER_SITES)for(let i=0;i<=50;i++){
        assert.ok(trailDistance(x*i/50,z*i/50)<1e-6);
    }
    assert.equal(trailDistance(-48,1200),0);
    assert.equal(trailDistance(-240,-48),0);
});

test('camera recovers the last open point to within 1 cm',()=>{
    for(let i=1;i<96;i++){
        const end=i/10;
        const r=clampRig({position:{x:10,y:1,z:0}},{x:0,y:1,z:0},x=>x<end);
        assert.ok(r.x<end && end-r.x<.01);
    }
});

test('a strafe, turn and brake cover the same ground at different frame rates',()=>{
    const route=hz=>{
        const c={rotation:{x:1.13,y:0},cameraDirection:{x:0,y:0,z:0},x:0,z:0,
            update(){this.x+=this.cameraDirection.x;this.z+=this.cameraDirection.z;this.cameraDirection.x=this.cameraDirection.z=0}};
        const p=Object.assign(Object.create(PlayerSystem.prototype),{camera:c,moveSpeed:6,game:{}});
        p.resetMovement();
        for(let i=0;i<3*hz;i++){
            p.axes[87]=i<2*hz;p.axes[68]=i<hz;
            if(i===hz)c.rotation.y=1.2;
            p.advance(1/hz);
        }
        return [c.x,c.z];
    };
    const [x,z]=route(30);
    for (const hz of [45,60,120,144]){
        const [a,b]=route(hz);
        assert.ok(Math.hypot(x-a,z-b)<1e-6);
    }
});

test('chunk centre does not oscillate at zero or along a boundary',()=>{
    const c={position:{x:0,z:0}};
    const moves=[];
    const t=Object.assign(Object.create(TerrainSystem.prototype),{chunkSize:32,currentChunkX:0,currentChunkZ:0,
        game:{playerSystem:{camera:c}},updateChunks(){moves.push(this.currentChunkX)}});
    for (const x of [-.1,.1,-.1,15,16.8,15,18,17,15,13,0]){
        c.position.x=x;t.checkChunkUpdates();
    }
    assert.deepEqual(moves,[1,0]);
});

test('colours and heights meet across strips, seasons and lake edges',()=>{
    const game={seasons:{look:seasonLook(1)}};
    game.explorationSystem=new ExplorationSystem(game);
    const terrain=Object.assign(Object.create(TerrainSystem.prototype),{game,spawnPosition:{x:0,z:0},spawnHeight:2,spawnAreaRadius:10,waterHeight:1,chunkSize:32});
    const patch=(x,z)=>{
        const s={colors:new Float32Array(41*41*4),heights:new Float32Array(41*41)};
        for(let n=0;n<6;n++)terrain.sampleStrip(x,z,s,n);
        return s;
    };
    for(const [x,z] of [[0,0],[-2,1],[4,0],[12,-5],[-10,-19]])for(const day of [1,10,20,27]){
        game.seasons.look=seasonLook(day);
        const a=patch(x,z),b=patch(x+1,z);
        for(let i=0;i<=40;i++){
            const k=41*i;
            assert.equal(a.heights[k+40],b.heights[k]);
            assert.deepEqual(a.colors.slice(4*(k+40),4*(k+41)),b.colors.slice(k*4,k*4+4));
        }
    }
});

test('every baked landmark and point detail fits its single indexed mesh',()=>{
    assert.equal(Object.keys(highlands).length,16);
    for(const {p,f,c} of Object.values(highlands)){
        assert.equal(f.length,c.length);
        assert.ok(f.length%3===0&&f.length<65536);
        assert.ok(f.every(index=>Number.isInteger(index)&&index>=0&&index*3<p.length));
        assert.ok(p.every(Number.isFinite));
    }
});
