import { legends } from './legends.js';
import { frontier } from './frontier.js';
import { depths } from './depths.js';
import { caverns } from './caverns.js';
// Hostile creatures and dungeon props. Each animal uses one painted mesh.
import { paintedModel, createWoodlandModel, V, palette, seededRandom } from './wilderness.js';
import { branch, ellipsoid, box, shape, part, joinStatic as finish } from './pois.js';
import { points, faces } from './guardian.js';
import { relics, lidAngles } from './relics.js';

function glow(mesh, r, g, b) {
    mesh.material.emissiveColor = new BABYLON.Color3(r, g, b);
    return mesh;
}

// Slimelets use the same skin, weights and timing with smaller rest geometry.
const slimelet={...depths.slime,
    p:depths.slime.p.map(x=>x*.55),
    joints:depths.slime.joints.map(v=>v.map(x=>x*.55))};
const creatureSkins={...caverns,...depths,...frontier,...legends,slimelet};
export const hasCreatureRig=kind=>Object.hasOwn(creatureSkins,kind);

// These are visual phases only. Movement, hits and cooldowns belong to CreatureAI.
export function animateCavern(animal,dt,speed,windup=0,recovery=0,dash=null) {
    const {kind,mesh}=animal, asset=animal.first ? legends.first : creatureSkins[kind];
    const wraith=kind==='wraith', slime=kind==='slime'||kind==='slimelet';
    const bat=kind==='bat', toad=kind==='toad'||kind==='miremother';
    const canine=animal.first || kind==='icewolf' || kind==='rime' || kind==='first';
    const attack=windup>0 || recovery>0;
    const flight=bat ? ((animal.clock || 0)*22/(2*Math.PI))%1 : 0;
    if (!bat && !wraith && speed>0 && dash===null && !attack) {
        const distance=asset.stride ?? (kind==='spider' ? .99 : kind==='mimic' ? 1.48 : slime ? 1.23 : 1.18);
        animal.stride=((animal.stride || 0)+dt*speed/distance)%1;
    }
    const glide=((animal.clock || 0)*.62)%1;
    let clip=0,frame=(bat ? flight : wraith ? glide : animal.stride || 0)*32;
    if (dash!==null) {
        clip=2;
        frame=32*dash;
    } else if (attack) {
        clip=1;
        frame=windup>0 ? 21*windup : 32-11*recovery;
    } else if (!bat && !wraith && !speed) {
        clip=1;
        frame=0;
    }
    frame=Math.min(32,Math.max(0,frame));
    const i=Math.min(31,Math.floor(frame)), t=frame-i;
    let left=asset.clips[clip][i],right=asset.clips[clip][i+1],weight=t;
    // Blend from the last displayed pose on a state change. The first
    // strike sample and a stationary stance both use the same rest pose.
    const state=clip===1 && !attack ? -1 : clip;
    const pose=animal.visualPose ??= {state,time:0,from:new Float32Array(left.length),now:new Float32Array(left.length)};
    if (state!==pose.state) {
        pose.from.set(pose.now);
        pose.state=state;
        pose.time=bat ? .04 : .075;
    }
    pose.time=Math.max(0,pose.time-dt);
    let fade=pose.time/(bat ? .04 : .075);
    const mix=k=>{
        const target=left[k]+weight*(right[k]-left[k]);
        return pose.now[k]=target+fade*(pose.from[k]-target);
    };
    const bones=mesh.skeleton.bones, origin=asset.joints[0];
    const size=kind==='slimelet' ? .55 : 1;
    const v=BABYLON.TmpVectors.Vector3[0];
    bones[0].setPosition(v.set(origin[0]+size*mix(0),origin[1]+size*mix(1),origin[2]+size*mix(2)));
    if (slime || toad) {
        const at=3+bones.length*4;
        bones[toad ? 2 : 0].setScale(v.set(mix(at),mix(at+1),mix(at+2)));
    }
    if (canine) {
        const at=3+bones.length*4;
        for(let j=1;j<=4;j++){
            const [x,y,z]=asset.joints[j];
            bones[j].setPosition(v.set(x-origin[0],y-origin[1]+mix(at+j-1),z-origin[2]));
        }
    }
    const q=BABYLON.TmpVectors.Quaternion[0];
    for(let n=0;n<bones.length;n++) {
        // Keep wing phase continuous when the bat dips to attack.
        if (bat && n===2) {
            fade=0;
            const j=Math.floor(flight*32);
            left=asset.clips[0][j];right=asset.clips[0][j+1];weight=flight*32-j;
        }
        const k=3+4*n;
        q.set(mix(k),mix(k+1),mix(k+2),mix(k+3)).normalize();
        bones[n].setRotationQuaternion(q);
    }
}

export function createCreatureModel(scene, kind, seed = 1) {
    if (hasCreatureRig(kind)) {
        const model=paintedModel(scene,kind,seed,creatureSkins[kind]);
        if (kind==='icewolf' || kind==='rime' || kind==='first') model.legs=model.mesh.skeleton.bones.slice(1,5);
        if (kind==='rime') model.mesh.scaling.setAll(1.9);
        if (kind==='tyrant') model.mesh.scaling.setAll(2.3);
        if (kind==='miremother') model.mesh.scaling.setAll(2.4);
        if (kind==='warden') glow(model.mesh,.1,.05,.02);
        if (kind==='wraith') glow(model.mesh,.065,.05,.13);
        if (kind==='slime' || kind==='slimelet') glow(model.mesh,.025,.077,.038);
        return model;
    }
    if (kind === 'bear' || kind === 'boar') return createWoodlandModel(scene,kind,seed);
    throw new Error('Unknown creature: ' + kind);
}

// --- Props ------------------------------------------------------------
// Flatten the painted facets once per spawned prop. The animated lid is the
// final range of the same draw, with private, updatable position and normal data.
function relicMesh(scene, name, ...parts) {
    const mesh = new BABYLON.Mesh(name, scene);
    const data = new BABYLON.VertexData();
    const n = parts.reduce((count, part) => count + part.f.length, 0);
    data.positions = new Float32Array(3*n);
    data.normals = new Float32Array(3*n);
    data.colors = new Float32Array(4*n);
    data.indices = new Uint16Array(n);
    let start = 0;
    for (const {p,f,c} of parts) {
        for (let i=0; i<f.length; i++) {
            const j=start+i, vertex=f[i]*3, shade=i-i%3;
            data.indices[j]=j;
            for (let k=0; k<3; k++) {
                data.positions[j*3+k]=p[vertex+k]/10000;
                data.colors[j*4+k]=c[shade+k]/255;
            }
            data.colors[j*4+3]=1;
        }
        start+=f.length;
    }
    BABYLON.VertexData.ComputeNormals(data.positions, data.indices, data.normals);
    mesh.setVerticesData('position', data.positions, parts.length>1);
    mesh.setVerticesData('normal', data.normals, parts.length>1);
    mesh.setVerticesData('color', data.colors);
    mesh.setIndices(data.indices);
    const mat = mesh.material = new BABYLON.StandardMaterial(name+'-mat', scene);
    mat.diffuseColor = BABYLON.Color3.White();
    mat.specularColor = BABYLON.Color3.Black();
    mesh.metadata = {model:name};
    return mesh;
}

export function createChestModel(scene, boss = false, open = false) {
    const body = boss ? relics.hoard : relics.chest;
    const mesh = relicMesh(scene, boss ? 'boss-chest' : 'chest', body, boss ? relics.crown : relics.lid);
    const first = body.f.length*3;
    const buffers = ['position','normal'].map(kind => {
        const data = mesh.getVerticesData(kind);
        return {kind, data, rest:data.slice(first)};
    });
    mesh.metadata.hinge = {first, buffers, progress:0};
    // Bound the whole arc once. Recomputing geometry extents per frame can
    // reset an unmoved chest's world bounds to the origin during culling.
    mesh.setBoundingInfo(new BABYLON.BoundingInfo(V(-.62,0,-1.02), V(.62,1.55,.48)));
    if (open) poseChest(mesh, 1);
    return mesh;
}

export function poseChest(mesh, progress) {
    const hinge = mesh.metadata.hinge;
    const t = Math.max(0, Math.min(1, progress));
    if (t === hinge.progress) return;
    hinge.progress = t;
    const frame = t*(lidAngles.length-1), i = Math.min(Math.floor(frame),lidAngles.length-2);
    const angle = lidAngles[i] + (frame-i)*(lidAngles[i+1]-lidAngles[i]);
    const c = Math.cos(angle), s = Math.sin(angle);
    for (const {kind, data, rest} of hinge.buffers) {
        const py = kind === 'position' ? .62 : 0, pz = kind === 'position' ? -.4 : 0;
        for (let i = 0; i < rest.length; i += 3) {
            const y = rest[i+1]-py, z = rest[i+2]-pz;
            data[hinge.first+i+1] = py + c*y + s*z;
            data[hinge.first+i+2] = pz - s*y + c*z;
        }
        mesh.updateVerticesData(kind, data, false);
    }
}

// Bake the local Hunyuan3D sculpture into the same vertex-coloured draw as
// its stonework. The game does not need a glTF loader or a texture request.
let guardianPiece;
function guardian() {
    // Only the rubble and paint on the stonework vary between entrances.
    // Keep the guardian's local normals and fixed colour sequence intact.
    if (!guardianPiece) {
        const geometry=shape('barrow-guardian',()=>({
            positions:points.map(n=>n*1.85/10000),indices:faces
        }));
        const piece=part(geometry,V(0,0,0),V(1,1,1),[.44,.51,.52],seededRandom(42));
        for(let i=0;i<geometry.positions.length;i+=3) {
            geometry.positions[i+1]+=3.88;
            geometry.positions[i+2]+=.16;
        }
        piece.baked=true;
        guardianPiece=piece;
    }
    return guardianPiece;
}

// The way down: a weathered stone doorway set into a mound on the surface.
export function createEntranceModel(scene, seed = 1) {
    const random = seededRandom(seed);
    const stone = palette.stone, dark = [.2, .22, .23];
    const pieces = [
        ellipsoid(scene, 'mound', V(0, .6, -3.9), V(3.8, 2.5, 3.3), palette.moss, random),
        box(scene, 'post-left', V(-1.35, 1.5, 0), V(.8, 3, 1), stone, random),
        box(scene, 'post-right', V(1.35, 1.5, 0), V(.8, 3, 1), stone, random),
        box(scene, 'lintel', V(0, 3.25, 0), V(4, .6, 1.2), dark, random, .03),
        box(scene, 'capstone', V(0, 3.75, 0), V(2.2, .4, 1.4), stone, random),
        guardian(),
        box(scene, 'doorway', V(0, 1.45, -.2), V(1.95, 2.9, .5), [.015, .015, .02], random),
        box(scene, 'back-wall', V(0, 1.6, -.75), V(3.6, 3.2, .6), dark, random),
        box(scene, 'step-1', V(0, .12, 1.0), V(2.6, .24, .9), dark, random),
        box(scene, 'step-2', V(0, .08, 1.8), V(3, .16, .9), stone, random)
    ];
    for (let n = 0; n < 5; n++) {
        pieces.push(ellipsoid(scene, 'rubble', V(-2.6 + n * 1.3 + random() * .4, .2, 1.4 + random() * 1.4),
            V(.3 + random() * .25, .2 + random() * .15, .3 + random() * .2), n % 2 ? stone : palette.moss, random));
    }
    return finish(scene, pieces, 'dungeon-entrance');
}

export function createBrazierModel(scene) {
    return glow(relicMesh(scene, 'brazier', relics.brazier), .22, .09, .02);
}

// A spike trap: a plate set into the floor, and the spikes that come up
// through it. The spikes are a child mesh so they can be raised and lowered.
export function createTrapModel(scene) {
    const random = seededRandom(131);
    const plate = finish(scene, [
        box(scene, 'trap-plate', V(0, .03, 0), V(2.2, .06, 2.2), [.16, .16, .18], random),
        box(scene, 'trap-rim', V(0, .05, 0), V(2.5, .04, .16), [.3, .28, .26], random),
        box(scene, 'trap-rim', V(0, .05, 0), V(.16, .04, 2.5), [.3, .28, .26], random)
    ], 'spike-trap');
    const points = [];
    for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++)
        points.push(branch(scene, V(-.78 + i * .52, 0, -.78 + j * .52), V(-.78 + i * .52, 1.05, -.78 + j * .52), .2, [.62, .64, .68], random, .01));
    const spikes = finish(scene, points, 'trap-spikes');
    spikes.parent = plate;
    spikes.isPickable = false;
    plate.metadata = {spikes};
    return plate;
}

// A shrine: a standing stone with a lit rune that dims once it has been used.
export function createShrineModel(scene) {
    const stone = relicMesh(scene, 'shrine', relics.shrine);
    const rune = relicMesh(scene, 'shrine-rune', relics.rune);
    const material = rune.material;
    material.emissiveColor = new BABYLON.Color3(.35, .95, .85);
    material.diffuseColor = BABYLON.Color3.Black();
    material.disableLighting = true;
    rune.position.set(0, .84, .65); rune.parent = stone; rune.isPickable = false;
    stone.metadata = {rune};
    return stone;
}

// A marker for the stairs: a ring on the floor under a soft column of light.
export function createStairsModel(scene, kind = 'down') {
    const colour = kind === 'down' ? new BABYLON.Color3(1, .62, .22) : new BABYLON.Color3(.5, .82, 1);
    const root = new BABYLON.Mesh('stairs-' + kind, scene);
    const material = new BABYLON.StandardMaterial('stairs-mat-' + kind, scene);
    material.emissiveColor = colour;
    material.diffuseColor = BABYLON.Color3.Black();
    material.specularColor = BABYLON.Color3.Black();
    material.disableLighting = true;
    const ring = BABYLON.MeshBuilder.CreateTorus('stairs-ring', {diameter: 2.2, thickness: .16, tessellation: 20}, scene);
    ring.position.y = .08; ring.material = material; ring.parent = root;
    const pit = BABYLON.MeshBuilder.CreateDisc('stairs-pit', {radius: 1.02, tessellation: 20}, scene);
    pit.rotation.x = Math.PI / 2; pit.position.y = .04; pit.parent = root;
    const pitMaterial = new BABYLON.StandardMaterial('stairs-pit-mat', scene);
    pitMaterial.diffuseColor = BABYLON.Color3.Black(); pitMaterial.specularColor = BABYLON.Color3.Black();
    pitMaterial.emissiveColor = colour.scale(kind === 'down' ? .06 : .3);
    pit.material = pitMaterial;
    const beamMaterial = material.clone('stairs-beam-mat');
    beamMaterial.alpha = .16;
    beamMaterial.backFaceCulling = false;
    const beam = BABYLON.MeshBuilder.CreateCylinder('stairs-beam', {height: 4, diameterTop: 1.5, diameterBottom: 1.9, tessellation: 14}, scene);
    beam.position.y = 2; beam.material = beamMaterial; beam.parent = root;
    for (const mesh of [root, ring, pit, beam]) { mesh.isPickable = false; mesh.checkCollisions = false; }
    return root;
}

// A piece of gear lying on the ground: a gem lit in its rarity colour.
export function createGearDropModel(scene, hex) {
    const colour = BABYLON.Color3.FromHexString(hex);
    const root = new BABYLON.Mesh('gear-drop', scene);
    const material = new BABYLON.StandardMaterial('gear-drop-mat', scene);
    material.emissiveColor = colour.scale(.85);
    material.diffuseColor = colour;
    material.specularColor = new BABYLON.Color3(.4, .4, .4);
    const gem = BABYLON.MeshBuilder.CreatePolyhedron('gear-gem', {type: 1, size: .24}, scene);
    gem.position.y = .6; gem.material = material; gem.parent = root;
    const beamMaterial = new BABYLON.StandardMaterial('gear-beam-mat', scene);
    beamMaterial.emissiveColor = colour; beamMaterial.diffuseColor = BABYLON.Color3.Black();
    beamMaterial.specularColor = BABYLON.Color3.Black(); beamMaterial.disableLighting = true;
    beamMaterial.alpha = .2; beamMaterial.backFaceCulling = false;
    const beam = BABYLON.MeshBuilder.CreateCylinder('gear-beam', {height: 2.6, diameter: .14, tessellation: 8}, scene);
    beam.position.y = 1.5; beam.material = beamMaterial; beam.parent = root;
    for (const mesh of [root, gem, beam]) { mesh.isPickable = false; mesh.checkCollisions = false; }
    root.metadata = {gem};
    return root;
}
