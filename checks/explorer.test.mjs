import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {avatarPose,gait} from '../wilds/js/avatar.js';
import {stride} from '../wilds/js/models/stride.js';
import {explorer} from '../wilds/js/models/explorer.js';
import {createAvatarModel} from '../wilds/js/models/avatar.js';
import {ViewSystem} from '../wilds/js/components/view.js';
import {createBowModel,createArrowModel} from '../wilds/js/models/wilderness.js';
import {poseDraw} from '../wilds/js/models/tools.js';
const B=globalThis.BABYLON=createRequire(import.meta.url)('../wilds/vendor/babylon.js');

test('Explorer takes, seams and distance sampling',()=>{
    assert.equal(Object.keys(stride).length,12);
    for(const [name,rows] of Object.entries(stride)){
        assert.equal(rows.length,33);
        assert.ok(rows.every(row=>row.length===21&&row.every(Number.isFinite)));
        if(!['Jump','Draw'].includes(name))assert.deepEqual(rows[0],rows.at(-1),name);
    }
    for(const v of [-6,6,9.5]){
        const run=fps=>Array.from({length:fps}).reduce(s=>gait(s,v,0,1/fps),{forward:v});
        assert.ok(Math.abs(run(30).phase-run(144).phase)<1e-9);
        assert.equal(run(60).backwards,v<0);
    }
});

test('The grounded boot compensates for travel at the existing movement speeds',()=>{
    for(const [name,speed,stance] of [['Walk',6,11],['Sprint',9.5,7]]){
        const seconds=2*Math.PI/gait({forward:speed},speed,0,1).phase;
        for(const offset of [0,16]){
            const z=[];
            for(let i=0;i<=stance;i++){
                const frame=stride[name][offset+i];
                const joint=offset?18:12;
                const hip=frame[joint],knee=frame[joint+1],ankle=frame[joint+2];
                assert.ok(Math.abs(hip+knee+ankle)<.00001);
                z.push(speed*seconds*i/32-1.08*(.42*Math.sin(hip)+.39*Math.sin(hip+knee)));
            }
            assert.ok(Math.max(...z)-Math.min(...z)<.002,name+' stance drift');
        }
    }
});

test('Skinned explorer under the actual view driver',t=>{
    const engine=new B.NullEngine();
    t.after(()=>engine.dispose());
    const scene=new B.Scene(engine), avatar=createAvatarModel(scene);
    const driver=Object.assign(Object.create(ViewSystem.prototype),{avatar,game:{playerSystem:{isGrounded:true}}});
    const [mesh]=avatar.parts, rig=mesh.skeleton;
    assert.equal(avatar.parts.length,1);
    assert.equal(mesh.subMeshes.length,1);
    assert.equal(rig.bones.length,14);
    assert.equal(mesh.isPickable,false);
    const bow=createBowModel(scene), nocked=createArrowModel(scene);
    bow.parent=avatar.leftHand;
    bow.scaling.setAll(.62);
    bow.position.y=.15;
    nocked.parent=bow;
    const {p,f,skin}=explorer, rest=p.map(x=>x/10000), now=new Float64Array(p.length);
    const length=(a,i,j)=>Math.hypot(a[i]-a[j],a[i+1]-a[j+1],a[i+2]-a[j+2]);
    const edges=f.map((a,k)=>[3*a,3*f[k%3===2?k-2:k+1]]).filter(([i,j])=>i<j);
    const sizes=edges.map(([i,j])=>length(rest,i,j));
    for(const [key,action] of Object.entries({
        idle:u=>({time:u/.276}),walk:()=>({stride:1,speed:6}),sprint:()=>({stride:1,speed:9.5}),
        jump:u=>({grounded:false,jumpProgress:u}),dodge:u=>({dodging:true,dodgeProgress:u}),
        swim:u=>({swimming:true,time:u/.63662}),fly:u=>({flying:true,time:u/.49}),
        chop:u=>({attack:u,held:'tools',torch:true}),sweep:u=>({attack:u,held:'tools',heavy:true}),
        thrust:u=>({attack:u,held:'spear'}),punch:u=>({attack:u}),draw:u=>({draw:u})
    })){
        let min=Infinity,max=-Infinity,stretch=0,worst;
        for(let frame=0;frame<=64;frame++){
            const u=frame/64;
            driver.applyPose(avatarPose({phase:2*Math.PI*u,...action(u)}),1);
            if(key==='draw'){
                poseDraw(bow,nocked,u,false,1);
                driver.alignDraw({nocked});
                const target=B.Vector3.TransformCoordinates(new B.Vector3(0,0,-.55),nocked.getWorldMatrix());
                avatar.rightHand.computeWorldMatrix(true);
                assert.ok(B.Vector3.Distance(target,avatar.rightHand.getAbsolutePosition())<.003);
            }
            rig.prepare(true);
            const m=rig.getTransformMatrices(mesh);
            assert.ok(m.every(Number.isFinite));
            let floor=Infinity;
            for(let i=0;i<p.length;i+=3){
                const w=skin[i+2]/255;
                const transform=o=>rest[i]*m[o]+rest[i+1]*m[o+4]+rest[i+2]*m[o+8]+m[o+12];
                for(let k=0;k<3;k++)now[i+k]=transform(skin[i]*16+k)*(1-w)+transform(skin[i+1]*16+k)*w;
                floor=Math.min(floor,now[i+1]);
            }
            min=Math.min(min,floor);
            max=Math.max(max,floor);
            for(let k=0;k<edges.length;k++){
                const [i,j]=edges[k],extra=length(now,i,j)-sizes[k];
                if(extra>stretch){stretch=extra;worst=[frame,i/3,j/3];}
            }
        }
        assert.ok(stretch<.1,key+' excessive edge stretch at frame / vertices '+worst);
        if(key==='walk'||key==='sprint'){
            assert.ok(min>-.015&&max<(key==='walk'?.075:.16),key+' soles '+[min,max]);
        }
        if(['idle','chop','sweep','punch','thrust','draw'].includes(key)){
            assert.ok(min>-.002&&max<.002,key+' floor contact');
        }
        t.diagnostic(key+' soles and largest edge extension (m) '+[min,max,stretch].map(x=>x.toFixed(4)));
    }
});
