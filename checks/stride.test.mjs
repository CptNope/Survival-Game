import {UISystem} from '../wilds/js/components/ui.js';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {boundGroundPicks} from '../wilds/js/solids.js';
import {seededRandom} from '../wilds/js/models/wilderness.js';
import {PlayerSystem} from '../wilds/js/components/player.js';
import {ViewSystem} from '../wilds/js/components/view.js';

const B=globalThis.BABYLON=createRequire(import.meta.url)('../wilds/vendor/babylon.js');
test('short ground rays retain face IDs and hits on slopes, seams and edges',()=>{
    const engine=new B.NullEngine(),scene=new B.Scene(engine);
    const mesh=B.MeshBuilder.CreateGround('patch',{width:32,height:32,subdivisions:40,updatable:true},scene);
    mesh.material=new B.StandardMaterial('m',scene);
    const positions=mesh.getVerticesData('position');
    for(let i=0;i<positions.length;i+=3)positions[i+1]=3*Math.sin(positions[i]*.45)*Math.cos(positions[i+2]*.53);
    mesh.updateVerticesData('position',positions,true);
    const sub=mesh.subMeshes[0], orig=sub.intersects.bind(sub);
    boundGroundPicks(mesh,32,40);
    const v=B.Vector3,random=seededRandom(33);
    const points=Array.from({length:positions.length/3},(_,i)=>v.FromArray(positions,i*3));
    const indices=mesh.getIndices();
    let hits=0;
    for(let i=0;i<1800;i++){
        const origin=i<100?new v((i%41)*.8-16,6,16-(i%37)*.8):new v(random()*42-21,random()*10-2,random()*42-21);
        const dir=i<100?new v(0,-1,0):new v(random()-.5,-random(),random()-.5).normalize();
        const ray=new B.Ray(origin,dir,[15,5,4.1,8,32,60][i%6]);
        const args=[ray,points,indices,i%4===0];
        const a=orig(...args),b=sub.intersects(...args);
        if(a)hits++;
        assert.equal(a?.faceId,b?.faceId);
        assert.equal(a?.distance,b?.distance);
    }
    assert.ok(hits>350);
    engine.dispose();
});

test('switching mid turn preserves the final heading across refresh rates',()=>{
    for(const hz of [30,60,90,120,144]){
        const camera={position:B.Vector3.Zero(),rotation:B.Vector3.Zero()};
        const p=Object.assign(Object.create(PlayerSystem.prototype),{camera});
        const view=Object.assign(Object.create(ViewSystem.prototype),{body:camera,mode:'first',scene:{},camera:{},
            avatar:{root:{setEnabled(){}}},marker:{setEnabled(){}},refreshHeld(){},place(){}});
        view.game=p.game={playerSystem:p,viewSystem:view};
        p.resetLook();
        for(let n=0;n<hz*4;n++){
            camera.rotation.y+=1.25/hz;
            p.settleLook(1/hz);
            if(n%5===0)view.setMode(['third','overhead','first'][n/5%3],false);
        }
        for(let n=0;n<hz;n++)p.settleLook(1/hz);
        assert.ok(Math.abs(camera.rotation.y-5)<1e-6);
    }
});

test('third-person hints share a query while honoring each interaction range',()=>{
    const eye=B.Vector3.Zero();
    for(const reach of [3,5,7]){
        for(const z of [2,4.5,6.5,9]){
            let count=0;
            const seen=[];
            const v=Object.assign(Object.create(ViewSystem.prototype),{
                body:{position:eye,rotation:eye},mode:'third',zoom:{third:5},coneHit:()=>null,
                thirdRay(range){
                    count++;
                    return {hit:z<=range+4,distance:5+z,pickedPoint:new B.Vector3(0,0,z)};
                }
            });
            const record=x=>{seen.push(Boolean(x?.hit))};
            const game={viewSystem:v,buildSystem:{},inventorySystem:{inventory:{},findTarget:record},
                combatSystem:{targeted:record,reach:()=>reach}};
            UISystem.prototype.targetHint.call({game},{isFlying:true});
            assert.equal(count,1);
            assert.deepEqual(seen,[v.pick(5).hit,v.pick(reach).hit]);
        }
    }
});
