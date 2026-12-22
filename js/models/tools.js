// Single painted surfaces from the Blender project. The only flexible
// parts are the flame and the bow with its string. Each copy owns its pose.
import { arsenal } from './arsenal.js';

const geometry=new Map();
function flat(asset,points) {
    const n=asset.f.length, data=new BABYLON.VertexData();
    data.indices=new Uint16Array(n);
    data.positions=new Float32Array(n*3);
    data.normals=new Float32Array(n*3);
    data.colors=new Float32Array(n*4);
    for (let i=0;i<n;i++) {
        data.indices[i]=i;
        const color=i-i%3, vertex=3*asset.f[i];
        for(let c=0;c<3;c++) {
            data.positions[i*3+c]=points[vertex+c]/10000;
            data.colors[i*4+c]=asset.c[color+c]/255;
        }
        data.colors[i*4+3]=1;
    }
    BABYLON.VertexData.ComputeNormals(data.positions,data.indices,data.normals);
    return data;
}

export function toolModel(scene,kind,name=kind) {
    const a=arsenal[kind];
    if (!geometry.has(kind)) geometry.set(kind,{
        rest:flat(a,a.p), target:a.target && flat(a,a.target)
    });
    const {rest,target}=geometry.get(kind);
    const mesh=new BABYLON.Mesh(name,scene);
    rest.applyToMesh(mesh);
    mesh.metadata={model:name};
    const mat=mesh.material=new BABYLON.StandardMaterial(name+'-mat',scene);
    mat.specularColor=kind==='iron' ? new BABYLON.Color3(.14,.16,.19) : BABYLON.Color3.Black();
    if(target) {
        const manager=new BABYLON.MorphTargetManager(scene);
        manager.useTextureToStoreTargets=false;
        manager.optimizeInfluencers=false;
        const morph=new BABYLON.MorphTarget(kind==='bow'?'Full draw':'Flame',0,scene);
        morph.setPositions(target.positions);
        morph.setNormals(target.normals);
        manager.addTarget(morph);
        mesh.morphTargetManager=manager;
        mesh.onDisposeObservable.add(()=>manager.dispose());
    }
    return mesh;
}

// Curves are sampled in normalized action time so the existing timers
// remain authoritative. Rigid actions settle at their initial transform.
function sample(kind,u,take=0) {
    const rows=arsenal[kind].clips[take];
    const t=Math.max(0,Math.min(1,u))*32;
    const i=Math.min(31,Math.floor(t)), k=t-i;
    return j=>rows[i][j]+k*(rows[i+1][j]-rows[i][j]);
}

export function poseTool(mesh,kind,time,heavy,side,scale) {
    const spear=kind==='spear', iron=kind==='ironTools';
    const k=spear?'spear':iron?'iron':'stone';
    const s=sample(k,time,heavy && !spear ? 1 : 0);
    mesh.scaling.setAll(scale*(.45+.55*side));
    if(spear) {
        mesh.position.set((.303+s(0))*side,-.233+s(1),.69+s(2));
        mesh.rotation.set(-.103+s(3),-.196+s(4),-.17+s(5));
    } else {
        mesh.position.set((.295+.038*side+s(0))*side,-.172-.034*side+s(1),.699+s(2));
        mesh.rotation.set(.198+s(3),-.45+s(4),-.095+s(5));
    }
}

export function poseDraw(bow,arrow,amount,first,side) {
    const s=sample('bow',amount);
    const pull=s(6);
    bow.morphTargetManager.getTarget(0).influence=pull;
    if(first) {
        bow.scaling.setAll(.323*(.5+.5*side));
        bow.position.set((-.306+s(0))*side,-.069+s(1),1.035+s(2));
        bow.rotation.set(s(3),.123+s(4),.31+s(5));
    } else {
        bow.scaling.setAll(.55);
        bow.position.set(0,0,0);
        bow.rotation.set(0,0,0);
    }
    // The nock lies .55 behind the arrow origin. Match the centre of
    // the split string at every draw weight, including partial draws.
    arrow.position.set(.067,.046,.55-.31-.58*pull);
}

export function poseFlame(mesh,seconds) {
    mesh.morphTargetManager.getTarget(0).influence=sample('torch',seconds%1)(6);
}

export function poseFloat(mesh,water,seconds,bite) {
    const s=sample('float',(seconds*(bite?26:2.2)/(2*Math.PI))%1,bite?1:0);
    mesh.position.y=water+s(1);
    mesh.rotation.set(s(3),0,s(5));
}
