// Inspect the actual Babylon skin matrices on every key and subframe.
import {legends} from '../wilds/js/models/legends.js';
import {animateCavern,createCreatureModel} from '../wilds/js/models/creatures.js';
import {createRequire} from 'node:module';
import {test} from 'node:test';
import assert from 'node:assert/strict';
const B=globalThis.BABYLON=createRequire(import.meta.url)('../wilds/vendor/babylon.js');
for(const [kind,data] of Object.entries(legends)){
 test(kind+' contact, rig integrity and motion',t=>{
    const engine=new B.NullEngine();
    t.after(()=>engine.dispose());
    const scene=new B.Scene(engine);
    const a={kind,...createCreatureModel(scene,kind)};
    const {p,f,skin,names}=data;
    const rig=a.mesh.skeleton;
    assert.equal(rig.bones.length,names.length);
    assert.equal(a.mesh.subMeshes.length,1);
    assert.equal(skin.length,p.length);
    assert.equal(data.c.length,f.length);
    assert.ok(f.every(id=>id>=0&&id*3<p.length));
    const rest=new Float32Array(p.length);
    const now=new Float32Array(p.length);
    for(let i=0;i<p.length;i++)rest[i]=p[i]/10000;
    const length=(v,i,j)=>Math.hypot(v[i]-v[j],v[i+1]-v[j+1],v[i+2]-v[j+2]);
    for(const [clip,rows] of data.clips.entries()){
        assert.ok(rows[0].every((v,i)=>v===rows.at(-1)[i]));
        assert.equal(rows.length,33);
        let worst, min=1e3,max=-1e3,stretch=0,detail,impact;
        for(let frame=0;frame<128;frame++){
            const u=frame/4;
            a.stride=(u/32+1-(clip===0?.1/data.stride:0))%1;
            animateCavern(a,.1,clip===0?1:0,clip===1&&u<=21?u/21:0,
                clip===1&&u>21?(32-u)/11:0,clip===2?u/32:null);
            rig.prepare(true);
            const m=rig.getTransformMatrices(a.mesh);
            assert.ok(m.every(Number.isFinite));
            let floor=Infinity;
            for(let i=0;i<p.length;i+=3){
                const first=skin[i],second=skin[i+1],w=skin[i+2]/255;
                const transform=off=>rest[i]*m[off]+rest[i+1]*m[off+4]+rest[i+2]*m[off+8]+m[off+12];
                for(let k=0;k<3;k++)now[i+k]=transform(first*16+k)*(1-w)+transform(second*16+k)*w;
                if (now[i+1]<Math.min(min,floor))worst=[i/3,u];
                floor=Math.min(floor,now[i+1]);
            }

            min=Math.min(floor,min);
            max=Math.max(floor,max);
            if(frame%4===0)for(let k=0;k<f.length;k++){
                const i=f[k]*3,j=f[k%3===2?k-2:k+1]*3;
                const extra=length(now,i,j)-length(rest,i,j);
                if(extra>stretch){stretch=extra;detail=[i/3,j/3,frame/4]}
            }
        }
        console.log(kind,clip,min,max,stretch,detail);
        assert.ok(min>-.003,kind+' below ground at '+worst+' by '+min);
        assert.ok(stretch<(.21),kind+' stretched edge '+detail);
        if(kind!=='miremother' && clip!==2) assert.ok(max<.003);
        if(kind==='miremother'&&clip===0) assert.ok(max>.16 && max<.27);
        if(kind==='tyrant'&&clip===2) assert.ok(max>.1 && max<.24);
    }
    a.mesh.dispose(false,true);
    assert.equal(scene.skeletons.length,0);
 });
}
