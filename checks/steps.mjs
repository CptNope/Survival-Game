import {createRequire} from 'node:module';
import {fauna} from '../wilds/js/models/fauna.js';
import {Herd} from '../wilds/js/models/herd.js';
import {animateDeer,animateWolf} from '../wilds/js/models/wilderness.js';
const B=globalThis.BABYLON=createRequire(import.meta.url)('../wilds/vendor/babylon.js');
const engine=new B.NullEngine();
const scene=new B.Scene(engine),herd=new Herd(scene);
for(const [kind,animate] of [['wolf',animateWolf],['deer',animateDeer]]){
 const animal=herd.spawn(kind,1), rig=animal.mesh.skeleton;
 const {p,f,skin}=fauna[kind];
 const pose=new Float32Array(p.length);
 for(const speed of [.12,.9,1.84,3]){
    let worst=0,peak=0,stretch=0,edge;
    for(let frame=0;frame<128;frame++) {
        animal.stride=frame/128;
        animate(animal,0,speed);
        rig.prepare(true);
        const mat=rig.getTransformMatrices(animal.mesh);
        const floor=[Infinity,Infinity,Infinity,Infinity];
        for(let v=0;v<p.length;v+=3) {
            const [x,y,z]=[p[v]/1e4,p[v+1]/1e4,p[v+2]/1e4];
            const a=skin[v],b=skin[v+1],t=skin[v+2]/255;
            for(let d=0;d<3;d++){
                const m=16*a+d,n=16*b+d;
                pose[v+d]=(1-t)*(x*mat[m]+y*mat[m+4]+z*mat[m+8]+mat[m+12])+t*(x*mat[n]+y*mat[n+4]+z*mat[n+8]+mat[n+12]);
            }
            if(a>=9&&a<=12)floor[a-9]=Math.min(floor[a-9],pose[v+1]);
        }
        worst=Math.max(worst,Math.abs(Math.min(...floor)));
        peak=Math.max(peak,...floor);
        for(let i=0;i<f.length;i++){
            const u=3*f[i],v=3*f[i%3===2?i-2:i+1];
            const dist=q=>Math.hypot(q[u]-q[v],q[u+1]-q[v+1],q[u+2]-q[v+2]);
            const delta=dist(pose)-dist(p)/1e4;
            if(delta>stretch){stretch=delta;edge=[p.slice(u,u+3),p.slice(v,v+3),skin.slice(u,u+3),skin.slice(v,v+3)]}
        }
    }
    console.log(kind,speed,'contact error',worst.toFixed(4),'lift',peak.toFixed(3),'max stretch',stretch.toFixed(3),JSON.stringify(edge));
 }
}
engine.dispose();
