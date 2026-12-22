import { meadow } from './meadow.js';
import { grove } from './grove.js';
import { toolModel } from './tools.js';
import { woodland } from './woodland.js';
import { fauna } from './fauna.js';
// Procedural, locally generated assets. Static pieces are merged into one draw call.
// Vertex colors supply variation without textures or a material per branch/stone.
const V = (x, y, z) => new BABYLON.Vector3(x, y, z);
const palette = {
    bark: [0.25, 0.16, 0.105], barkLight: [0.37, 0.25, 0.16],
    pine: [0.12, 0.29, 0.23], pineLight: [0.24, 0.41, 0.29],
    leaf: [0.35, 0.45, 0.23], stone: [0.39, 0.43, 0.43],
    moss: [0.29, 0.37, 0.22], fur: [0.52, 0.32, 0.18],
    cream: [0.78, 0.68, 0.48], dark: [0.10, 0.09, 0.075]
};

export function seededRandom(seed) {
    return () => {
        seed |= 0; seed = seed + 0x6D2B79F5 | 0;
        let t = Math.imul(seed ^ seed >>> 15, 1 | seed);
        t ^= t + Math.imul(t ^ t >>> 7, 61 | t);
        return ((t ^ t >>> 14) >>> 0) / 4294967296;
    };
}

function colorMesh(mesh, color, random) {
    mesh.removeVerticesData(BABYLON.VertexBuffer.UVKind);
    mesh.convertToFlatShadedMesh();
    const colors = [];
    for (let i = 0; i < mesh.getTotalVertices(); i += 3) {
        const shade = 0.88 + random() * 0.22;
        for (let j = 0; j < 3; j++) colors.push(...color.map(c => c * shade), 1);
    }
    mesh.setVerticesData(BABYLON.VertexBuffer.ColorKind, colors);
    mesh.tone = color;
    return mesh;
}

function ellipsoid(scene, name, position, scale, color, random) {
    const mesh = BABYLON.MeshBuilder.CreateIcoSphere(name, {radius: 1, subdivisions: 1, flat: true}, scene);
    mesh.position.copyFrom(position);
    mesh.scaling.copyFrom(scale);
    return colorMesh(mesh, color, random);
}

function branch(scene, start, end, width, color, random, top = width * 0.55) {
    const delta = end.subtract(start);
    const mesh = BABYLON.MeshBuilder.CreateCylinder('branch', {
        height: delta.length(), diameterBottom: width, diameterTop: top, tessellation: 7
    }, scene);
    mesh.position.copyFrom(start.add(end).scale(0.5));
    mesh.rotationQuaternion = BABYLON.Quaternion.FromUnitVectorsToRef(BABYLON.Axis.Y, delta.normalize(), new BABYLON.Quaternion());
    return colorMesh(mesh, color, random);
}

function finish(scene, pieces, name) {
    const mesh = BABYLON.Mesh.MergeMeshes(pieces, true, true);
    mesh.name = name;
    // Bake merged geometry around the world origin so placing the model uses its feet.
    mesh.bakeCurrentTransformIntoVertices();
    mesh.position.setAll(0);
    const material = new BABYLON.StandardMaterial(`${name}-mat`, scene);
    material.diffuseColor = BABYLON.Color3.White();
    material.specularColor = BABYLON.Color3.Black();
    mesh.material = material;
    mesh.metadata = { model: name };
    return mesh;
}

// Each source is built once. Runtime placement and instance scale are owned by ModelPool.
export function prepareFieldData(seed,kind) {
    const {p,f,c,height}=grove[kind] ?? meadow[kind];
    const random=seededRandom(seed);
    const h=random(), pine=kind==='pine'||kind==='snowpine', stone=kind==='ore'||kind==='rock';
    const tall=pine ? (1.65+.87*(6.2+2.6*h))/height : .921+h*.158;
    const sx=.90+.2*random(), sz=.90+.2*random();
    const lean=(random()-.5)*(stone ? .07 : .116);
    const twist=(random()-.5)*(stone ? .22 : .68);
    const tint=.94+random()*.12;
    const verts=new Float32Array(p.length);
    for(let i=0;i<p.length;i+=3) {
        const y=p[i+1]/10000, u=Math.max(0,y/height);
        const a=u*twist, cos=Math.cos(a),sin=Math.sin(a);
        const x=p[i]*sx/10000,z=p[i+2]*sz/10000;
        verts[i]=x*cos-z*sin+lean*y*u;
        verts[i+1]=y*tall;
        verts[i+2]=z*cos+x*sin;
    }
    const data=new BABYLON.VertexData();
    const n=f.length, colors=new Float32Array(n*4);
    data.positions=new Float32Array(n*3);
    data.normals=new Float32Array(n*3);
    data.indices=new Uint16Array(n);
    for(let i=0;i<n;i++) {
        const v=3*f[i],rgb=i-i%3;
        data.indices[i]=i;
        for(let k=0;k<3;k++){
            data.positions[i*3+k]=verts[v+k];
            colors[i*4+k]=Math.min(1,c[rgb+k]*tint/255);
        }
        colors[i*4+3]=1;
    }
    BABYLON.VertexData.ComputeNormals(data.positions,data.indices,data.normals);
    return {data,colors};
}

function fieldModel(scene,seed,kind,name,prepared) {
    const {leaves}=grove[kind] ?? meadow[kind];
    const {data,colors}=prepared ?? prepareFieldData(seed,kind);
    const mesh=new BABYLON.Mesh(name,scene);
    data.applyToMesh(mesh);
    mesh.setVerticesData(BABYLON.VertexBuffer.ColorKind,colors,leaves.length>0);
    mesh.material=new BABYLON.StandardMaterial(name+'-mat',scene);
    mesh.material.specularColor=BABYLON.Color3.Black();
    mesh.metadata={model:name};
    if(leaves.length){
        mesh.metadata.foliage=leaves.map(([start,count,index,base])=>({start:start*3,count:count*3,index,base}));
        mesh.metadata.builtColors=colors.slice();
    }
    mesh.checkCollisions=kind==='cactus'||(kind!=='berry' && Object.hasOwn(grove,kind));
    return mesh;
}

// The leaf groups in the bake follow the existing clump and snow-tier indices.
// Always start with the original paint so repeated changes never accumulate.
export function tintFoliage(mesh,kind,colourFor) {
    const parts=mesh.metadata?.foliage;
    if(!parts?.length)return false;
    const buffer=BABYLON.VertexBuffer.ColorKind;
    const colors=mesh.getVerticesData(buffer), built=mesh.metadata.builtColors;
    for(const {start,count,index,base} of parts){
        const target=colourFor(kind,index,base);
        for(let i=4*start;i<4*(start+count);i+=4){
            if(target===base || target.every((value,k)=>value===base[k])){
                for(let k=0;k<3;k++)colors[i+k]=built[i+k];
            }else{
                const shade=built[i+1]/base[1];
                for(let k=0;k<3;k++)colors[i+k]=Math.min(1,target[k]*shade);
            }
        }
    }
    mesh.updateVerticesData(buffer,colors);
    return true;
}

export function createTreeModel(scene,seed=1,kind='pine',prepared){
    return fieldModel(scene,seed,kind,kind+'-tree',prepared);
}

export function createRockModel(scene,seed=1){
    return fieldModel(scene,seed,'rock','mossy-boulders');
}

export function createOreModel(scene,seed=1){
    return fieldModel(scene,seed,'ore','iron-deposit');
}

// This section of wilderness.js constructs the shared painted skins.
function quadruped(scene, kind, seed, coat, lighter) {
    return paintedModel(scene,kind,seed,fauna[kind] ?? woodland[kind],coat,lighter);
}

// Build the immutable triangle and skin buffers once per source asset.
// The rig and seeded coat are always private to the individual animal.
const skins=new WeakMap();
function skinBuffers(asset) {
    if(skins.has(asset)) return skins.get(asset);
    const {p,f,skin}=asset, n=f.length;
    const buffers={positions:new Float32Array(n*3),normals:new Float32Array(n*3),
        indices:new Uint16Array(n),matricesIndices:new Float32Array(n*4),matricesWeights:new Float32Array(n*4)};
    for(let i=0;i<n;i++) {
        const src=3*f[i];
        buffers.indices[i]=i;
        for(let k=0;k<3;k++) buffers.positions[i*3+k]=p[src+k]/10000;
        buffers.matricesIndices[4*i]=skin[src];
        buffers.matricesIndices[4*i+1]=skin[src+1];
        buffers.matricesWeights[4*i]=1-skin[src+2]/255;
        buffers.matricesWeights[4*i+1]=skin[src+2]/255;
    }
    BABYLON.VertexData.ComputeNormals(buffers.positions,buffers.indices,buffers.normals);
    skins.set(asset,buffers);
    return buffers;
}

export function warmWoodland() {
    skinBuffers(woodland.boar);
    skinBuffers(woodland.bear);
}

export function animalRig(scene,kind,asset=fauna[kind] ?? woodland[kind]) {
    const {joints}=asset;
    const rig = new BABYLON.Skeleton(kind, kind, scene);
    // Small, frequently updated herd poses fit in vertex uniforms on
    // desktop WebGL. Avoid redefining a floating-point texture every step.
    if(kind==='deer' || kind==='rabbit'){
        const engine=scene.getEngine?.();
        if(engine?.webGLVersion===2 && engine.getCaps().maxVertexUniformVectors>=128+4*(joints.length+1))
            rig.useTextureToStoreBoneMatrices=false;
    }
    const bones = [];
    for (let i=0; i<joints.length; i++) {
        const parent = asset.parents?.[i] ?? (i>4 && i<=12 ? i-4 : i>=15 ? 13 : 0);
        const [x,y,z] = joints[i], origin = joints[parent] ?? [0,0,0];
        bones.push(new BABYLON.Bone(kind+'-'+i, rig, bones[parent] ?? null,
            BABYLON.Matrix.Translation(x-origin[0], y-origin[1], z-origin[2])));
    }
    return rig;
}

export function paintedModel(scene,kind,seed,asset,coat,lighter) {
    const rig=animalRig(scene,kind,asset), bones=rig.bones;
    const mesh=new BABYLON.Mesh(kind,scene);
    const {c,f}=asset,n=f.length;
    const data=Object.assign(new BABYLON.VertexData(),skinBuffers(asset));
    data.colors=new Float32Array(n*4);
    const variation = .94 + seededRandom(seed)()*.12;
    // Keep the distinct coats of the companion, alpha and ice wolves.
    for(let i=0; i<n; i+=3) {
        const tone=(c[i]+c[i+1]+c[i+2])/765;
        const blend=Math.max(0,Math.min(1,(tone-.18)/.52));
        for(let j=0;j<3;j++) {
            const out=i+j;
            for(let channel=0;channel<3;channel++) {
                let value=c[i+channel]/255;
                if (coat && i>=asset.eyeStart) {
                    if(coat[0]>.6 && c[i]===241) value=[.35,.75,.95][channel];
                } else if (coat && tone>.12) {
                    const base=coat[channel]*(1-blend)+lighter[channel]*blend;
                    value=base*Math.min(1.12,.48+tone);
                }
                data.colors[out*4+channel]=Math.min(1,value*variation);
            }
            data.colors[out*4+3]=1;
        }
    }
    data.applyToMesh(mesh);
    const material=new BABYLON.StandardMaterial(kind+'-mat',scene);
    material.specularColor=BABYLON.Color3.Black();
    mesh.material=material;
    mesh.skeleton=rig;
    mesh.numBoneInfluencers=2;
    mesh.onDisposeObservable.add(()=>rig.dispose());
    mesh.metadata={model:kind};
    return {mesh,legs:asset.parents ? [] : bones.slice(1,5)};
}

export function createWolfModel(scene,seed=1,coat=null,lighter=null) {
    return quadruped(scene,'wolf',seed,coat,lighter ?? coat);
}
export function createDeerModel(scene,seed=1) {
    return quadruped(scene,'deer',seed);
}

// A cycle advances by the distance covered. The game clock used for AI
// remains separate from these visual samples.
function locomotion(animal,asset,dt,speed,release=0) {
    // Keep the running clip's airborne interval out of the boar's normal walk.
    const mix=asset===woodland.boar ? Math.max(0,Math.min(1,(speed-2.2)/4))
        : Math.min(1,Math.max(0,(speed-1.1)/1.5));
    const strength=Math.min(1,speed/.8);
    const metres=asset.cycle[0]+mix*(asset.cycle[1]-asset.cycle[0]);
    animal.stride=(animal.stride || 0)+dt*speed/(metres*Math.max(.15,strength));
    const frame=(animal.stride%1)*32, idx=Math.floor(frame), f=frame-idx;
    applyPose(animal,asset,idx,f,mix,strength,release);
}

function applyPose(animal,asset,idx,f,mix,strength,release=0) {
    const bones=animal.mesh.skeleton.bones;
    const a=asset.walk[idx], b=asset.walk[idx+1], c=asset.trot[idx], d=asset.trot[idx+1];
    const cycle=i=>((a[i]+f*(b[i]-a[i]))*(1-mix)+(c[i]+f*(d[i]-c[i]))*mix)*strength;
    const n=Math.min(31,Math.floor(release));
    const sample=release ? i=>asset.brace[n][i]+(release-n)*(asset.brace[n+1][i]-asset.brace[n][i]) : cycle;
    const v=BABYLON.TmpVectors.Vector3[0];
    const bob=sample(0);
    const rabbit=asset===woodland.rabbit;
    // The rabbit's world height is already driven by the game's hop arc.
    bones[0].setPosition(v.set(0,rabbit ? 0 : bob,0));
    if (rabbit) {
        bones[15].setRotation(v.set(sample(21),0,0));
        bones[16].setRotation(v.set(sample(22),0,0));
    }
    bones[13].setRotation(v.set(sample(1),sample(2),0));
    bones[14].setRotation(v.set(sample(3),sample(4),0));
    for(let i=0;i<4;i++) {
        const at=5+4*i, rest=asset.joints[1+i], knee=asset.joints[5+i], foot=asset.joints[9+i];
        const upper=sample(at+1), lower=sample(at+2), angle=upper+lower;
        const drop=(rest[1]-knee[1])*Math.cos(upper)+(knee[2]-rest[2])*Math.sin(upper)
            +(knee[1]-foot[1])*Math.cos(angle)+(foot[2]-knee[2])*Math.sin(angle);
        bones[1+i].setPosition(v.set(rest[0],foot[1]+drop+sample(at)-bob,rest[2]));
        bones[1+i].setRotation(v.set(upper,0,0));
        bones[5+i].setRotation(v.set(lower,0,0));
        bones[9+i].setRotation(v.set(sample(at+3),0,0));
    }
}

export function animateDeer(animal,dt,speed,moving=speed) {
    animal.gait=(animal.gait||0)+dt*speed*3.8;
    locomotion(animal,fauna.deer,dt,moving);
}
export function animateWolf(animal,dt,speed) {
    locomotion(animal,fauna.wolf,dt,speed);
}


export function createWoodlandModel(scene, kind, seed) {
    return quadruped(scene,kind,seed);
}

export function animateWoodland(animal,dt,speed,windup=0,recovery=0) {
    // The existing attack timer reaches contact at Blender frame 121.
    const pose=windup>0 ? windup*24 : recovery>0 ? 32-recovery*8 : 0;
    locomotion(animal,woodland[animal.kind],dt,speed,pose);
}

export function createRabbitModel(scene, seed = 1) {
    return quadruped(scene,'rabbit',seed);
}

export function animateRabbit(animal, dt, speed, ground = 0, moving = speed) {
    animal.gait = (animal.gait || 0) + dt * speed * 4.2;
    const phase = (animal.gait / (2 * Math.PI)) % 1;
    const flight = Math.min(1, phase / .78);
    const strength = Math.min(1, moving / 1.4);
    const arc = 4 * flight * (1 - flight) * strength;
    animal.mesh.position.y = ground + arc * (moving > 2 ? .32 : .15);
    const frame=phase*32, idx=Math.floor(frame);
    applyPose(animal,woodland.rabbit,idx,frame-idx,moving>2 ? 1 : 0,strength);
}

export function createLootModel(scene, itemType = 'wood') {
    if (['fiber', 'herbs', 'berries', 'ironOre'].includes(itemType)) {
        const mesh = itemType === 'ironOre' ? createOreModel(scene, 73) : createPlantModel(scene, 73, {fiber: 'fiber', herbs: 'herb', berries: 'berry'}[itemType]);
        mesh.scaling.setAll(.4); mesh.checkCollisions = false;
        return mesh;
    }
    if (itemType === 'rawMeat' || itemType === 'cookedMeat') {
        const random=seededRandom(73);
        return finish(scene,[ellipsoid(scene,'meat',V(0,.18,0),
            V(.42,.21,.28),itemType==='rawMeat'?[.55,.19,.21]:[.45,.28,.14],random)], itemType+'-pickup');
    }
    if (itemType === 'iron') {
        const random = seededRandom(73);
        return finish(scene, [ellipsoid(scene, 'ingot', V(0,.12,0), V(.35,.14,.20), [.60,.67,.70],random)], 'iron-ingot');
    }
    if (itemType === 'spear' || itemType === 'torch') {
        const mesh = itemType === 'spear' ? createSpearModel(scene) : createTorchModel(scene);
        mesh.scaling.setAll(itemType === 'spear' ? .45 : .8);
        mesh.position.y = .25;
        return mesh;
    }
    if (itemType === 'waterskin') {
        const random = seededRandom(73);
        return finish(scene, [
            ellipsoid(scene, 'waterskin', V(0, .2, 0), V(.24, .2, .32), [.47, .33, .2], random),
            branch(scene, V(0, .3, .26), V(0, .42, .36), .09, palette.cream, random, .07)
        ], 'waterskin-pickup');
    }
    if (itemType === 'ironTools' || itemType === 'tools') {
        const mesh=createAxeModel(scene,itemType==='ironTools');
        mesh.name=itemType==='ironTools'?'iron-tool':'tools-pickup';
        mesh.scaling.setAll(.7);
        // Leave shared vertex data in grip space. The pickup spins around Y.
        mesh.rotation.set(0,Math.PI/2,Math.PI/2);
        return mesh;
    }
    const random = seededRandom(73), pieces = [];
    if (itemType === 'wood') {
        for (let i = 0; i < 3; i++) pieces.push(branch(scene, V((i - 1) * .16, .14 + (i === 1 ? .12 : 0), -.3), V((i - 1) * .16, .14 + (i === 1 ? .12 : 0), .3), .17, palette.barkLight, random, .17));
        pieces.push(branch(scene, V(-.23, .22, 0), V(.23, .22, 0), .06, palette.cream, random, .06));
    } else if (itemType === 'planks') {
        for (let i = 0; i < 3; i++) {
            const board = BABYLON.MeshBuilder.CreateBox('board', {width: .46, height: .07, depth: .75}, scene);
            board.position.set((i % 2) * .06, .06 + i * .08, 0);
            pieces.push(colorMesh(board, palette.barkLight, random));
        }
    } else {
        for (let i = 0; i < 3; i++) pieces.push(ellipsoid(scene, 'stone-chip', V((i - 1) * .17, .12, 0), V(.17, .15, .21), palette.stone, random));
    }
    return finish(scene, pieces, `${itemType}-pickup`);
}

export function createPlantModel(scene, seed = 1, kind = 'fiber', prepared) {
    return fieldModel(scene, seed, kind, kind + '-plant',prepared);
}

// The first person, avatar and pickup views share the same painted tools.
export function createBowModel(scene) { return toolModel(scene,'bow'); }
export function createArrowModel(scene) { return toolModel(scene,'arrow'); }
export function createSpearModel(scene) { return toolModel(scene,'spear'); }
export function createTorchModel(scene) { return toolModel(scene,'torch'); }
export function createAxeModel(scene, iron=false) {
    return iron ? toolModel(scene,'iron','iron-axe') : toolModel(scene,'stone','stone-axe');
}

// Building blocks shared with the creature and dungeon prop models.
export { V, palette, ellipsoid, branch, finish, colorMesh };
