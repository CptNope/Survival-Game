import {test} from 'node:test';
import assert from 'node:assert/strict';
import {lookRemainder,motionSeconds} from '../wilds/js/movement.js';
import {followZoom} from '../wilds/js/view.js';
import {TerrainSystem} from '../wilds/js/components/terrain.js';

test('animation timestamps reject callback jitter without rounding to a fixed refresh rate',()=>{
    for(const hz of [30,60,90,120,144]){
        let previous=0,total=0;
        for(let i=1;i<=hz*2;i++){
            const stamp=i*1000/hz;
            const seconds=motionSeconds(stamp,previous,1000/hz+(i%2?3:-3));
            assert.ok(Math.abs(seconds-1/hz)<1e-12);
            total+=seconds;previous=stamp;
        }
        assert.ok(Math.abs(total-2)<1e-10);
    }
    assert.equal(motionSeconds(null,null,16),.016);
    assert.equal(motionSeconds(750,0,750),.05);
    assert.equal(motionSeconds(0,0,NaN),0);
    assert.equal(motionSeconds(200,200,8),.008);
});

test('look smoothing preserves cumulative turn and cannot wind up after a flick',()=>{
    for(const hz of [30,60,120,144]){
        let yaw=0,tail=0;
        for(let i=0;i<2*hz;i++) {
            const delta=i<hz?1/hz:0;
            const next=lookRemainder(tail,delta,1/hz);
            const change=delta+tail-next;
            assert.ok(change>=0 && next<=.024);
            yaw+=change;tail=next;
        }
        assert.ok(Math.abs(yaw-1)<1e-10);
        assert.equal(tail,0);
    }
    assert.equal(lookRemainder(0,2,1/30),0);
});

test('zoom follows a smooth monotone curve without overshoot',()=>{
    for(const hz of [30,60,120]){
        let x=5,speed=0;
        for(let i=0;i<hz;i++){
            const [y,v]=followZoom(x,speed,9,1/hz);
            assert.ok(y>=x && y<=9);
            x=y;speed=v;
            if (i===hz/10-1)assert.ok(Math.abs(x-(9-4*3.4*Math.exp(-2.4)))<1e-9);
        }
        assert.equal(x,9);
        assert.equal(speed,0);
    }
});

test('a season repaint publishes one complete buffer or cancels on unload',()=>{
    const terrain=Object.create(TerrainSystem.prototype);
    terrain.surfaceColor=()=>[.5,.25,.75];
    let disposed=false,updates=0;
    const colors=new Float32Array(1681*4),positions=new Float32Array(1681*3);
    globalThis.BABYLON={VertexBuffer:{PositionKind:'p',ColorKind:'c'}};
    const chunk={mesh:{position:{x:0,z:0},isDisposed:()=>disposed,
        getVerticesData:k=>k==='p'?positions:colors,updateVerticesData:(k,v)=>{updates++;colors.set(v)}}};
    const interrupted=terrain.repaint(chunk);
    assert.equal(interrupted.next().done,false);
    assert.equal(colors[0],0);
    disposed=true;
    assert.equal(interrupted.next().done,true);
    assert.equal(updates,0);
    disposed=false;
    assert.ok(terrain.recolorChunk(chunk));
    assert.equal(colors[0],.5);
    assert.equal(colors[1681*4-2],.75);
    assert.equal(updates,1);
});
