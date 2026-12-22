import {GroundBatch, GrassBatch, PropBatch, FieldPass, fieldMaterial} from './ground-batches.js';
import { boundGroundPicks } from '../solids.js';
// Terrain generation and management system
import { landmarksNear } from './exploration.js';
import { seededRandom } from '../models/wilderness.js';
import { meadow } from '../models/meadow.js';
import { REGROW_DAYS } from '../resources.js';
import { regrown } from '../seasons.js';
import { ModelPool, modelVariant, VARIANTS } from '../models/pool.js';
import { REGIONS, HOME_RADIUS, regionAt, regionWeights, groundColor, treeFor, plantFor } from '../regions.js';

// Bake one set of blade positions and normals for every ground-cover chunk.
// The four palette groups follow the region and season independently.
let tuft;
function grassTuft() {
    if (tuft) return tuft;
    const {p, f, leaves} = meadow.grass;
    const positions = Float32Array.from(p, value => value / 10000);
    const indices = Uint16Array.from(f);
    const normals = new Float32Array(p.length);
    BABYLON.VertexData.ComputeNormals(positions, indices, normals);
    const groups = new Uint8Array(p.length / 3);
    const light = new Float32Array(groups.length);
    for (const [start, count, slot] of leaves) {
        for (let i = 3 * start; i < 3 * (start + count); i++) {
            const v = indices[i];
            groups[v] = slot;
            light[v] = .67 + Math.max(0, positions[3*v+1]) * .87;
        }
    }
    tuft = {positions, indices, normals, groups, light};
    return tuft;
}

const smooth = t => { t = Math.max(0, Math.min(1, t)); return t * t * (3 - 2 * t); };
const mix = (a, b, t) => a + (b - a) * t;
// Lakes cover the area where this field exceeds LAKE_EDGE; the band just
// below it is beach that slopes down to the waterline.
export const LAKE_EDGE = 0.7;
export const SHORE_START = 0.58;
export const LAKE_DEPTH = 3.4;

// A placed prop stays where it is put. Working its position out once, now,
// means a ray can find it before its first frame and the engine need not ask
// every frame whether it has moved.
// Milliseconds a frame may spend loading country before the rest waits.
export const CHUNK_BUDGET = 1;
const GROUND_STEPS = 6, SUBDIVISIONS = 40;
const FINAL_STEPS = 6; // Normals, upload, plan, objects, grass and landmarks.
const MORE = Symbol('continue this stage next frame');
const clock = () => (typeof performance !== 'undefined' ? performance.now() : Date.now());

// The two immutable ground grids only contain non-degenerate triangles.
// Accumulate unit face normals in index order, rounding to float32 after
// each addition just like the engine. No facet or depth-sort data is needed.
function gridNormals(p,indices) {
    const normals=new Float32Array(p.length);
    for(let i=0;i<indices.length;i+=3){
        const a=3*indices[i], b=3*indices[i+1], c=3*indices[i+2];
        const ux=p[a]-p[b], uy=p[a+1]-p[b+1], uz=p[a+2]-p[b+2];
        const vx=p[c]-p[b], vy=p[c+1]-p[b+1], vz=p[c+2]-p[b+2];
        const x=uy*vz-uz*vy, y=uz*vx-ux*vz, z=ux*vy-uy*vx;
        const length=Math.sqrt(x*x+y*y+z*z);
        const nx=x/length, ny=y/length, nz=z/length;
        normals[a]+=nx;normals[a+1]+=ny;normals[a+2]+=nz;
        normals[b]+=nx;normals[b+1]+=ny;normals[b+2]+=nz;
        normals[c]+=nx;normals[c+1]+=ny;normals[c+2]+=nz;
    }
    for(let i=0;i<normals.length;i+=3){
        const x=normals[i], y=normals[i+1], z=normals[i+2];
        const length=Math.sqrt(x*x+y*y+z*z);
        normals[i]=x/length;normals[i+1]=y/length;normals[i+2]=z/length;
    }
    return normals;
}

export function settle(mesh) {
    mesh.computeWorldMatrix(true);
    mesh.freezeWorldMatrix?.();
    return mesh;
}

// Is any of a chunk's country inside the view? `planes` are the camera's six.
// The box is drawn generously: a canopy overhangs its chunk's edge, hills
// rise and lake beds fall, and wrongly saying "no" would make trees vanish
// at the edge of the screen, where wrongly saying "yes" costs nothing.
export const CHUNK_BOX = Object.freeze({margin: 6, low: -12, high: 40});
export function chunkInView(chunkX, chunkZ, size, planes) {
    const half = size / 2 + CHUNK_BOX.margin;
    const west = chunkX * size - half, east = chunkX * size + half, south = chunkZ * size - half, north = chunkZ * size + half;
    // A box is out of view only if it lies wholly behind one of the planes:
    // test the corner furthest along each plane's inward normal.
    for (const plane of planes) {
        const n = plane.normal;
        if (n.x * (n.x >= 0 ? east : west) + n.y * (n.y >= 0 ? CHUNK_BOX.high : CHUNK_BOX.low) + n.z * (n.z >= 0 ? north : south) + plane.d < 0) return false;
    }
    return true;
}

// Tighten the default sphere-only culling for field batches to Babylon's
// standard sphere + oriented box test. Both enclose the entire geometry.
// Test both in one pass. A plane through or behind the box centre must
// have at least one corner inside. Only inspect corners on the other side.
export function fieldInView(mesh, planes) {
    const {boundingSphere:sphere,boundingBox:box}=mesh.getBoundingInfo();
    const {x,y,z}=sphere.centerWorld, limit=-sphere.radiusWorld;
    for(let j=0;j<6;j++){
        const plane=planes[j], n=plane.normal;
        const d=x*n.x+y*n.y+z*n.z+plane.d;
        if(d<=limit)return false;
        if(d>=0)continue;
        const corners=box.vectorsWorld;
        let i=0;
        for(;i<8;i++)if(plane.dotCoordinate(corners[i])>=0)break;
        if(i===8)return false;
    }
    return true;
}

export class TerrainSystem {
    constructor(game) {
        this.game = game;
        this.scene = game.scene;

        // Terrain generation properties
        this.chunkSize = 32;
        this.chunkHeight = 5; // Reduced height for flatter terrain
        this.renderDistance = 2;
        this.terrainScale = 0.015; // Reduced scale for smoother, flatter terrain
        this.chunkMap = new Map();
        this.horizon = new Map();
        this.pendingChunks = [];
        this.pendingChunkKeys = new Set();
        this.currentChunkX = 0;
        this.currentChunkZ = 0;
        this.coverScale = game.quality?.preset.cover ?? 1;
        this.grassGroups=new Map();
        this.propGroups=[];
        this.fieldPass=new FieldPass(this.scene);
        this.watchView();
        this.warmModels();
        if(game.quality?.preset.cover===1)this.pool.prepareFrontier();

        // Player spawn parameters
        this.spawnPosition = { x: 0, y: 0, z: 0 };
        this.spawnAreaRadius = 10; // Clear area radius around spawn point

        // Water parameters
        this.waterHeight = 1.0; // Height of water surface
        this.waterMeshes = []; // Store water meshes for updates
        this.harvestedIds = new Set(); // Resource depletion persists when revisiting a chunk.
        this.harvestedOn = new Map(); // Day each node was gathered, so it can grow back.
        this.setupSharedMaterials();

        // Initialize noise generator
        // Perlin/Simplex noise is a procedural texture generation algorithm used to create natural-looking patterns
        // It's commonly used in game development for terrain generation, clouds, and other organic features
        // World height and vegetation derive from stable world coordinates.

        // Initialize terrain
        this.generateInitialChunks();
    }

    setupSharedMaterials() {
        // One texture/material for the whole world rather than dozens of
        // identical downloads, GPU textures and shader compilations.
        this.terrainMaterial = new BABYLON.StandardMaterial('terrain-grass', this.scene);
        // A shared seamless, mipmapped tile. The large washes read overhead,
        // smaller chips and split brush strokes at walking height.
        const size = 512, scatter = seededRandom(4172026);
        const grass = new BABYLON.DynamicTexture('local-grass', size, this.scene, true, BABYLON.Texture.TRILINEAR_SAMPLINGMODE);
        const ctx = grass.getContext();
        ctx.fillStyle = '#deded8';
        ctx.fillRect(0,0,size,size);
        function patch(x,y,w,h,a,color) {
            const r = w+h;
            ctx.fillStyle = color;
            for (let u=x-r<0 ? 0 : -size; u<=size; u+=size) {
                if (x+u-r>size || x+u+r<0) continue;
                for (let v=-size; v<=size; v+=size) {
                    if (y+v-h-w>size || y+v+r<0) continue;
                    ctx.setTransform(Math.cos(a),Math.sin(a),-Math.sin(a),Math.cos(a),x+u,y+v);
                    ctx.beginPath();
                    ctx.moveTo(-w,0); ctx.lineTo(-w*.42,-h); ctx.lineTo(w*.6,-h*.55);
                    ctx.lineTo(w,h*.32); ctx.lineTo(-w*.35,h); ctx.fill();
                }
            }
        }
        for (const [count,scale,alpha] of [[240,38,.18],[1400,9,.26],[4800,2.5,.55]]) {
            ctx.globalAlpha = alpha;
            for (let i=0;i<count;i++) {
                const w=scale*(.35+scatter());
                patch(scatter()*size,scatter()*size,w,w*(.23+.48*scatter()),scatter()*3.14,scatter()<.42?'#888879':'#fffef1');
            }
        }
        ctx.globalAlpha = .82;
        for (let i=0;i<290;i++) {
            const x=scatter()*size,y=scatter()*size,w=1.4+scatter()*3;
            patch(x,y+1,w,w*.6,.2,'#85827d');
            patch(x,y,w*.9,w*.48,.2,'#fffbed');
            patch(x+w*1.7,y+2,w*.42,w*.28,-.4,'#aaa99d');
        }
        ctx.resetTransform();
        grass.wrapU = grass.wrapV = BABYLON.Texture.WRAP_ADDRESSMODE;
        grass.anisotropicFilteringLevel = 4;
        grass.uScale = grass.vScale = 3;
        grass.update();
        this.terrainMaterial.diffuseTexture = grass;
        this.terrainMaterial.specularColor = BABYLON.Color3.Black();

        this.waterMaterial = new BABYLON.StandardMaterial('world-water', this.scene);
        this.waterMaterial.diffuseColor = BABYLON.Color3.White();
        this.waterMaterial.alpha = .72;
        this.waterMaterial.specularColor = new BABYLON.Color3(.32, .36, .36);
        this.waterMaterial.specularPower = 48;
        this.waterMaterial.backFaceCulling = false;

        this.grassMaterial = new BABYLON.StandardMaterial('groundcover', this.scene);
        this.grassMaterial.diffuseColor = BABYLON.Color3.White();
        this.grassMaterial.specularColor = BABYLON.Color3.Black();
        this.grassMaterial.backFaceCulling = false;
    }

    generateInitialChunks() {
        // Create a flat spawn area first
        this.createFlatSpawnArea();

        // Build the nearby 3x3 synchronously so the player has ground immediately.
        // The outer ring is queued to avoid blocking the first playable frame.
        this.generateChunk(0, 0);
        for (let x = -1; x <= 1; x++) for (let z = -1; z <= 1; z++) {
            if (x !== 0 || z !== 0) this.generateChunk(x, z);
        }
        for (let x = -this.renderDistance; x <= this.renderDistance; x++) {
            for (let z = -this.renderDistance; z <= this.renderDistance; z++) {
                if (Math.max(Math.abs(x), Math.abs(z)) > 1) this.queueChunk(x, z);
            }
        }
    }

    queueChunk(x, z) {
        const key = `${x},${z}`;
        if (this.chunkMap.has(key) || this.pendingChunkKeys.has(key)) return;
        this.pendingChunkKeys.add(key);
        this.pendingChunks.push({x, z, key});
    }

    // Every frame the engine asks of every mesh whether it is in view, and
    // most of the country kept loaded is behind the player or off to one
    // side. Each chunk is asked once instead, and the trees, rocks, plants,
    // ground and grass of chunks out of view are not asked at all. Anything
    // that is not part of a chunk (animals, the player, places, the sky) is
    // asked as before, so nothing new can go missing by being forgotten here.
    watchView() {
        const scene = this.scene, all = scene.getActiveMeshCandidates.bind(scene), list = {data: [], length: 0};
        scene.getActiveMeshCandidates = () => {
            const planes = scene.frustumPlanes;
            if (!planes) return all();   // No camera yet.
            for (const chunk of this.chunkMap.values()) chunk.inView = chunkInView(chunk.x, chunk.z, this.chunkSize, planes);
            const meshes = scene.meshes, data = list.data;
            let count = 0;
            for (let i = 0; i < meshes.length; i++) {
                const mesh = meshes[i], home = mesh.homeChunk;
                if (mesh.renderBatch || home?.inView===false || (!mesh.isVisible && mesh.metadata?.pooled))continue;
                if (mesh.groundSlot || mesh.grassGroup) {
                    if(mesh.isVisible && mesh.isEnabled() && fieldInView(mesh,planes)){
                        if(mesh.groundSlot){
                            const batch=home ? this.nearGround : this.farGround;
                            batch.visible|=mesh.groundSlot.bit;
                        }else mesh.grassGroup.include(mesh);
                    }
                    continue;
                }
                if(home && mesh.isAnInstance && mesh.isWorldMatrixFrozen){
                    if(!mesh.isVisible || !mesh.isEnabled() || !fieldInView(mesh,planes))continue;
                    const source=mesh.sourceMesh;
                    (source.propGroup ?? this.propBatch(source)).include(mesh);
                    continue;
                }
                data[count++] = mesh;
            }
            count=this.fieldPass.finish(this.propGroups,data,count);
            if(this.nearGround)count=this.nearGround.finish(data,count);
            if(this.farGround)count=this.farGround.finish(data,count);
            for(const group of this.grassGroups.values())count=group.finish(data,count);
            data.length = count;
            list.length = count;
            return list;
        };
    }

    // Continue the hills beneath distant points of interest, using a fixed
    // grid four times wider than an active chunk. Only the near world owns
    // gameplay, picking, water and resources. Paint each tile over idle frames.
    extendHorizon() {
        if (!this.horizon || this.game.dungeonSystem?.active) return false;
        const size=128, cx=Math.round(this.currentChunkX/4), cz=Math.round(this.currentChunkZ/4);
        const season=this.game.seasons?.look.key;
        if (cx!==this.horizonX || cz!==this.horizonZ || season!==this.horizonSeason) {
            this.horizonX=cx; this.horizonZ=cz; this.horizonSeason=season;
            this.farWork=null;
            this.farQueue=[];
            for (const [key,tile] of this.horizon) {
                if (Math.max(Math.abs(tile.x-cx),Math.abs(tile.z-cz))>2) {
                    tile.mesh.dispose(false,false);
                    this.horizon.delete(key);
                }
            }
            for(let dx=-2;dx<=2;dx++) for(let dz=-2;dz<=2;dz++) {
                const x=cx+dx,z=cz+dz,key=x+','+z;
                if (!this.horizon.has(key) || this.horizon.get(key).season!==season)
                    this.farQueue.push({x,z,key,dist:dx*dx+dz*dz});
            }
            this.farQueue.sort((a,b)=>b.dist-a.dist);
        }
        if (!this.farWork && !this.farQueue.length) return false;
        if (!this.farWork) {
            const {x,z,key}=this.farQueue.pop(), old=this.horizon.get(key);
            const grid=this.groundGrid(size,32);
            this.farWork={x,z,key,old,grid,next:0,
                positions:grid.positions.slice(), paint:new Float32Array(33*33*4)};
        }
        const task=this.farWork, {x,z,key,old,grid,positions:p,paint}=task;
        // Keep partially painted tiles off the GPU and leave the old seasonal
        // colours visible until the entire replacement is ready.
        const stop=clock()+CHUNK_BUDGET;
        let end=Math.min(task.next+363,p.length/3);
        for(let j=task.next;j<end;j++) {
            if(j>task.next && (j-task.next)%66===0 && clock()>=stop){end=j;break}
            const i=j*3,k=j*4;
            const a=x*size+p[i], b=z*size+p[i+2], lake=this.waterNoise(a,b), h=this.getPerlinHeight(a,b,lake);
            const low=a*a+b*b<26*26 ? .95 : lake>.55 ? .68 : .27;
            p[i+1]=h-low;
            const c=h<this.waterHeight ? [.14,.40,.51] : this.terrainColor(a,b,h,lake);
            paint[k]=c[0];paint[k+1]=c[1];paint[k+2]=c[2];paint[k+3]=1;
        }
        task.next=end;
        if(end<p.length/3) return true;
        const mesh=old?.mesh ?? new BABYLON.Mesh('distant-hills',this.scene);
        if (!old) {
            const n=gridNormals(p,grid.indices);
            this.uploadGrid(mesh,grid,p,n);
            mesh.position.set(x*size,0,z*size);
            mesh.material=this.terrainMaterial;
            mesh.isPickable=false;
            mesh.freezeWorldMatrix();
        }
        mesh.setVerticesData(BABYLON.VertexBuffer.ColorKind,paint);
        if(!old && this.grassGroups) {
            this.farGround ??= new GroundBatch(mesh,25);
            this.farGround.add(mesh);
        }else this.farGround?.paint(mesh);
        this.horizon.set(key,{mesh,x,z,season});
        this.farWork=null;
        return true;
    }

    // Both resolutions have fixed topology. Keep the immutable arrays on
    // the CPU and upload only the final shaped surface for each new chunk.
    groundGrid(size,divisions) {
        this.grids ??= new Map();
        const key=size+'/'+divisions;
        if(!this.grids.has(key)) {
            const raw=BABYLON.VertexData.CreateGround({width:size,height:size,subdivisions:divisions});
            this.grids.set(key,{positions:Float32Array.from(raw.positions),
                indices:Uint16Array.from(raw.indices),uvs:Float32Array.from(raw.uvs)});
        }
        return this.grids.get(key);
    }

    uploadGrid(mesh,grid,positions,normals) {
        const data=new BABYLON.VertexData();
        data.positions=positions;
        data.normals=normals;
        data.indices=grid.indices;
        data.uvs=grid.uvs;
        data.applyToMesh(mesh);
    }

    // Called every frame. Country is let go of and built a piece at a time:
    // a whole chunk is too much for one frame on a phone, and crossing a
    // border used to throw five away and start five more in the same instant.
    // `budget` is the milliseconds this frame may spend; whatever the budget,
    // one piece of work is always done, so a slow device still gets there.
    processChunkQueue(budget = CHUNK_BUDGET) {
        if (!this.building && !this.pendingChunks.length && !this.unloading?.length) {
            const worked=this.extendHorizon();
            if (worked && !this.farWork) this.game?.claimHeavy?.();
            return worked;
        }
        const started = clock();
        let worked = false;
        if (this.unloading?.length) {
            const key = this.unloading.shift(), chunk = this.chunkMap.get(key);
            // Only if it is still out of range, and not half built.
            if (chunk?.pending) this.unloading.push(key);
            else if (chunk && this.beyond(chunk.x, chunk.z)) worked = this.unloadChunk(key, chunk);
        }
        while (!worked || clock() - started < budget) {
            if (!this.building) {
                const next = this.nextQueued();
                if (!next) break;
                this.building = this.chunkSteps(next.x, next.z, true);
            }
            // Do not combine a mesh upload, prop creation or landmarks with
            // other work. Only the small sampling strips share a time slice.
            if(worked && this.building.length<=FINAL_STEPS) break;
            if(this.building[0]()!==MORE)this.building.shift();
            worked = true;
            // One whole chunk a frame at most, however fast the device.
            if (!this.building.length) { this.building = null; break; }
            if(this.building.length<=FINAL_STEPS) break;
        }
        if (worked) this.game?.claimHeavy?.();
        return worked;
    }

    // The next queued chunk still worth building.
    nextQueued() {
        while (this.pendingChunks.length) {
            const next = this.pendingChunks.shift();
            this.pendingChunkKeys.delete(next.key);
            if (!this.beyond(next.x, next.z) && !this.chunkMap.has(next.key)) return next;
        }
        return null;
    }

    // Is this chunk further off than the country kept loaded?
    beyond(x, z) {
        return Math.max(Math.abs(x - this.currentChunkX), Math.abs(z - this.currentChunkZ)) > this.renderDistance;
    }

    // Create a flat area for player spawning
    createFlatSpawnArea() {
        // Set spawn position at origin (0,0,0) or another desired location
        this.spawnPosition = { x: 0, z: 0 };

        // Calculate the terrain height at spawn position for consistency
        const baseHeight = 2; // Consistent flat height for spawn area
        this.spawnPosition.y = baseHeight;

        // Store the spawn height for later use
        this.spawnHeight = baseHeight;

    }

    // Generate a terrain chunk at the specified coordinates, all at once.
    generateChunk(chunkX, chunkZ) {
        if (this.chunkMap.has(`${chunkX},${chunkZ}`)) return;
        for (const step of this.chunkSteps(chunkX, chunkZ)) step();
    }

    // The same work as a list of steps, so it can be spread over frames: the
    // ground, what grows on it, the grass, and anything to find there. The
    // chunk joins the map when its surface is ready and stays pending until the
    // last, and is safe to unload or repaint at any point between.
    chunkSteps(chunkX, chunkZ, streaming=false) {
        let plan,cover;
        const strips=streaming ? GROUND_STEPS*2 : GROUND_STEPS;
        const key = `${chunkX},${chunkZ}`;
        const chunk = {x: chunkX, z: chunkZ, mesh: null, objects: [], water: [], groundCover: null, pending: true};
        // The CPU samples the same vertex order as CreateGround, in strips.
        // Only publish a complete surface. The distant terrain covers the gap.
        const sample = {heights:new Float32Array((SUBDIVISIONS+1)**2), colors:new Float32Array(4*(SUBDIVISIONS+1)**2)};
        return [
            ...Array.from({length:strips},(_,step)=>()=>this.sampleStrip(chunkX,chunkZ,sample,step,strips)),
            () => this.shapeGround(chunkX,chunkZ,sample),
            () => {
                chunk.mesh = this.buildGround(chunkX,chunkZ,sample);
                chunk.mesh.homeChunk = chunk;
                if(this.grassGroups){
                    this.nearGround ??= new GroundBatch(chunk.mesh,25);
                    this.nearGround.add(chunk.mesh);
                }
                this.chunkMap.set(key,chunk);
                if (sample.season!==this.game.seasons?.look.key) this.recolorChunk(chunk);
                if (this.unloading && this.beyond(chunkX,chunkZ) && !this.unloading.includes(key)) this.unloading.push(key);
            },
            () => { plan=this.planChunk(chunkX,chunkZ); },
            () => {
                // Build a missing regional source on its own frame. Keep
                // the inventory and the chunk empty until all are ready.
                if(streaming && this.prepareNextModel(plan))return MORE;
                const before = this.game.inventorySystem.harvestableObjects.length;
                const waterBefore = this.waterMeshes.length;
                this.populateChunk(chunkX, chunkZ, null, plan);
                chunk.objects = this.game.inventorySystem.harvestableObjects.slice(before);
                chunk.water = this.waterMeshes.slice(waterBefore);
                for (const obj of chunk.objects) obj.mesh.homeChunk = chunk;
            },
            () => {
                if(streaming && !cover){
                    cover=this.sampleCover(chunkX,chunkZ,96);
                    return MORE;
                }
                chunk.groundCover=this.createGroundCover(chunkX,chunkZ,cover);
                if(chunk.groundCover)chunk.groundCover.homeChunk=chunk;
            },
            () => {
                if (this.game.explorationSystem?.terrain) this.game.explorationSystem.populateChunk(chunkX, chunkZ, chunk);
                delete chunk.pending;
            }
        ];
    }

    sampleStrip(chunkX,chunkZ,sample,step,strips=GROUND_STEPS) {
        const size=this.chunkSize, cx=chunkX*size, cz=chunkZ*size;
        if (step===0) {
            const reach=size*.71+7;
            sample.sites=landmarksNear(cx,cz,reach).concat(this.game.pois?.placesNear?.(cx,cz,reach) ?? []);
            sample.season=this.game.seasons?.look.key;
        }
        const {heights,colors,sites}=sample, stride=SUBDIVISIONS+1;
        const first=Math.floor(step*stride/strips), last=Math.floor((step+1)*stride/strips);
        for (let row=first;row<last;row++) {
            const z=cz+Math.fround(size/2-size*row/SUBDIVISIONS);
            for (let col=0;col<stride;col++) {
                const x=cx+Math.fround(size*col/SUBDIVISIONS-size/2), k=row*stride+col;
                const lake=this.waterNoise(x,z);
                heights[k]=this.getPerlinHeight(x,z,lake);
                const rgb=this.surfaceColor(x,z,heights[k],sites,lake);
                colors[4*k]=rgb[0]; colors[4*k+1]=rgb[1]; colors[4*k+2]=rgb[2]; colors[4*k+3]=1;
            }
        }
    }

    buildGround(chunkX,chunkZ,sample) {
        const mesh=new BABYLON.Mesh(`terrain_${chunkX}_${chunkZ}`,this.scene);
        mesh.position.set(chunkX*this.chunkSize,0,chunkZ*this.chunkSize);
        mesh.nearbySites=sample.sites;
        this.uploadGrid(mesh,sample.grid,sample.positions,sample.normals);
        mesh.setVerticesData(BABYLON.VertexBuffer.ColorKind,sample.colors,true);
        this.applyTerrainMaterial(mesh);
        boundGroundPicks(mesh,this.chunkSize,SUBDIVISIONS);
        mesh.checkCollisions=false;
        mesh.receiveShadows=true;
        mesh.freezeWorldMatrix();
        return mesh;
    }

    shapeGround(chunkX,chunkZ,sample) {
        const grid=sample.grid=this.groundGrid(this.chunkSize,SUBDIVISIONS);
        const positions=sample.positions=grid.positions.slice();
        for(let k=0;k<sample.heights.length;k++) positions[k*3+1]=sample.heights[k];
        const normals=sample.normals=gridNormals(positions,grid.indices);
        // Both copies of each boundary normal must agree even before the
        // neighbouring chunk has been built.
        const edge=this.chunkSize/2;
        for (let i=0;i<positions.length;i+=3) {
            if (Math.abs(positions[i])!==edge && Math.abs(positions[i+2])!==edge) continue;
            const x=positions[i]+chunkX*this.chunkSize, z=positions[i+2]+chunkZ*this.chunkSize;
            const a=this.getPerlinHeight(x-.5,z)-this.getPerlinHeight(x+.5,z);
            const b=this.getPerlinHeight(x,z-.5)-this.getPerlinHeight(x,z+.5);
            const len=Math.sqrt(a*a+b*b+1);
            normals[i]=a/len; normals[i+1]=1/len; normals[i+2]=b/len;
        }
    }

    // A trodden trail stays bare earth; everything else takes the land's colour.
    vertexColor(x, z, height) {
        const onTrail = (this.game.explorationSystem?.isTrail(x, z) || false) && !this.isWaterArea(x, z);
        return onTrail ? [.47, .37, .25] : this.terrainColor(x, z, height);
    }

    // Sample the same world-space fields for every patch and seasonal repaint.
    surfaceColor(x, z, height, sites=[], lake=this.waterNoise(x,z)) {
        const distance = this.game.explorationSystem?.trailDistance?.(x,z);
        if (distance == null) return this.vertexColor(x,z,height);
        const land = this.terrainColor(x,z,height,lake);
        const wide = Math.sin(.41*x+.22*z+1.5*Math.sin(z*.63))*Math.cos(.38*z-.19*x);
        const fine = Math.sin(1.6*x-.64*z)*Math.cos(1.4*z+.53*x);
        const verge = distance + wide*.25 + fine*.16;
        let wear=0,shade=0;
        for (const site of sites) {
            if (site.kind==='wreck') continue;
            const dx=x-site.x, dz=z-site.z, d2=dx*dx+dz*dz;
            if (d2>36) continue;
            const d=Math.sqrt(d2), r=site.kind==='cairn' ? 1.5 : 3.2;
            wear=Math.max(wear,.69*smooth((r+1.9+.6*wide+.32*fine-d)/2.7));
            shade=Math.max(shade,.28*smooth((r+.68-d)/2.41));
        }
        const path = Math.max(wear,smooth((2.03-verge)/1.35)) * (1-smooth((lake-.64)/.06));
        const warmth = .10*wide + .052*fine;
        const sun = 1.05 + warmth - .14*path - shade;
        const tread = .085*wide+.065*fine+.09*smooth(1.4-verge)-shade*.58;
        return [mix(land[0]*(sun+warmth),.53+tread,path),
                mix(land[1]*sun,.39+tread*.83,path),
                mix(land[2]*(sun-warmth),.25+tread*.51,path)];
    }

    // Repaint a loaded chunk for the season: its ground and its grass. The
    // heights are read back from the mesh, so nothing is regenerated.
    recolorChunk(chunk) {
        const work=this.repaint(chunk);
        while (!work.next().done) { /* saved-game restore completes synchronously */ }
        return Boolean(chunk?.mesh && !chunk.mesh.isDisposed());
    }

    *repaint(chunk) {
        const mesh = chunk?.mesh;
        if (!mesh || mesh.isDisposed()) return false;
        const positions = mesh.getVerticesData(BABYLON.VertexBuffer.PositionKind);
        const colors = mesh.getVerticesData(BABYLON.VertexBuffer.ColorKind).slice();
        for (let i = 0; i < positions.length; i += 3) {
            if (i && i % (3*320)===0) {
                yield;
                if (mesh.isDisposed()) return false;
            }
            const rgb = this.surfaceColor(positions[i] + mesh.position.x, positions[i + 2] + mesh.position.z, positions[i + 1], mesh.nearbySites);
            const at = i / 3 * 4;
            colors[at] = rgb[0]; colors[at+1] = rgb[1]; colors[at+2] = rgb[2];
        }
        mesh.updateVerticesData(BABYLON.VertexBuffer.ColorKind, colors);
        this.nearGround?.paint(mesh);
        const cover = chunk.groundCover;
        if (cover && !cover.isDisposed()) {
            const channel = BABYLON.VertexBuffer.ColorKind;
            cover.updateVerticesData(channel, this.coverColors(chunk.x, chunk.z, cover.getVerticesData(channel)));
            this.groupGrass(cover);
        }
        return true;
    }

    // Use the one shared material: disposing a chunk must not dispose this.
    applyTerrainMaterial(mesh) { mesh.material = this.terrainMaterial; }

    // Get height at a specific world position using Perlin noise
    // Perlin noise is a procedural generation algorithm that creates natural-looking random patterns
    // It's widely used in game development for terrain generation, as it creates smooth, continuous variations
    getPerlinHeight(x, z, lake=this.waterNoise(x,z)) {
        const dx = x - this.spawnPosition.x, dz = z - this.spawnPosition.z;
        const distance = Math.hypot(dx, dz);
        // Rolling hills with small-scale variation, deterministic on every visit.
        let hills = 2.1 + Math.sin(x * .022) * 1.35
            + Math.cos(z * .018) * 1.05
            + Math.sin((x + z) * .012) * .7
            + Math.sin((x - z) * .054) * .23
            // Broad highlands and fine ripples break up the regular swell.
            + Math.sin(x * .0071 + 1.3) * Math.cos(z * .0063 - .4) * 2.3
            + Math.sin(x * .09) * Math.cos(z * .085) * .16;
        // Only lakes hold water: dry land never dips under the water table.
        hills = Math.max(hills, this.waterHeight + .4);
        let height = hills;
        if (lake > LAKE_EDGE) {
            // The bed falls away smoothly from the shoreline to swimming depth.
            height = this.waterHeight - .04 - smooth((lake - LAKE_EDGE) / .16) * LAKE_DEPTH;
        } else if (lake > SHORE_START) {
            // A beach eases the hills down to meet the waterline.
            height = mix(hills, this.waterHeight + .02, smooth((lake - SHORE_START) / (LAKE_EDGE - SHORE_START)));
        }
        // Blend rather than snap between a flat spawn clearing and hillside.
        const t = Math.max(0, Math.min(1, (distance - this.spawnAreaRadius) / 10));
        const blend = t * t * (3 - 2 * t);
        return this.spawnHeight + (height - this.spawnHeight) * blend;
    }

    // Low-frequency field whose peaks are the lakes.
    waterNoise(x, z) {
        return Math.sin(x * 0.005) * Math.cos(z * 0.005);
    }

    // Check if a position should be water
    isWaterArea(x, z) {
        return this.waterNoise(x, z) > LAKE_EDGE;
    }

    // Sand and shallows: kept clear of trees, rocks and tall grass.
    isShore(x, z) {
        return this.waterNoise(x, z) > SHORE_START + .03;
    }

    // Metres of water above the lake bed (0 on dry land).
    waterDepthAt(x, z) {
        return this.isWaterArea(x, z) ? Math.max(0, this.waterHeight - this.getPerlinHeight(x, z)) : 0;
    }

    // Per-vertex biome tint: meadow greens, sandy shores, rocky heights and a
    // dim lake bed. Multiplied with the neutral detail texture.
    terrainColor(x, z, height, lake=this.waterNoise(x,z)) {
        const patch = .5 + .5 * Math.sin(x * .031 + 1.7) * Math.cos(z * .027 - .6);
        // Meadow green, snow, sand or bog, blended across each border.
        // Inside HOME_RADIUS the meadow has weight one in every season.
        // Skip the four-way blend and its per-vertex temporary objects.
        const grounds=this.game?.seasons?.look.ground;
        let region='meadow',r,g,b;
        if(x*x+z*z<=HOME_RADIUS*HOME_RADIUS){
            const colors=grounds?.meadow || REGIONS.meadow.ground;
            const lo=colors[0],hi=colors[1];
            r=mix(lo[0],hi[0],patch);
            g=mix(lo[1],hi[1],patch);
            b=mix(lo[2],hi[2],patch);
        }else{
            const weights=regionWeights(x,z);
            [r,g,b]=groundColor(x,z,patch,grounds,weights);
            region=regionAt(x,z,weights);
        }
        const dry = smooth((height - 4.9) / 2.4) * .65 * (region === 'meadow' ? 1 : .25);
        // Bare rock on the heights, under snow in winter everywhere but the desert.
        const snow = region === 'desert' ? 0 : this.game?.seasons?.look.snow || 0;
        r = mix(r, mix(.50, .86, snow), dry); g = mix(g, mix(.50, .89, snow), dry); b = mix(b, mix(.44, .92, snow), dry);
        const sand = smooth((lake - (SHORE_START - .03)) / .09);
        r = mix(r, .77, sand); g = mix(g, .70, sand); b = mix(b, .50, sand);
        if (lake > LAKE_EDGE) {
            const deep = smooth((this.waterHeight - height) / LAKE_DEPTH);
            r = mix(r, .20, deep); g = mix(g, .34, deep); b = mix(b, .33, deep);
        }
        return [r, g, b];
    }

    // Check if we need to update chunks based on player position
    checkChunkUpdates() {
        // Chunks are centred on multiples of 32. A small overlap prevents
        // unloading an entire row repeatedly when walking along a boundary.
        const {x,z}=this.game.playerSystem.camera.position, size=this.chunkSize;
        const centre=(v,n)=>Math.abs(v-n*size)<=size*.5+1.5 ? n : Math.round(v/size);
        const currentChunkX = centre(x,this.currentChunkX);
        const currentChunkZ = centre(z,this.currentChunkZ);

        if (currentChunkX !== this.currentChunkX || currentChunkZ !== this.currentChunkZ) {
            this.currentChunkX = currentChunkX;
            this.currentChunkZ = currentChunkZ;
            this.updateChunks();
        }
    }

    // Broad phase only. A hit still goes through the original ordered
    // multi-pass resolver, including contacts across chunk boundaries.
    hasNearbyResource(at) {
        const size=this.chunkSize, edge=size/2+3;
        for(const c of this.chunkMap.values()){
            if(Math.abs(c.x*size-at.x)>edge || Math.abs(c.z*size-at.z)>edge)continue;
            for(const obj of c.objects){
                const p=obj.mesh.position;
                if(Math.abs(p.x-at.x)<=3 && Math.abs(p.z-at.z)<=3)return true;
            }
        }
        return false;
    }

    // Remove one chunk, its props, water and grass, and anything found there.
    unloadChunk(key, chunk = this.chunkMap.get(key)) {
        if (!chunk) return false;
        this.game.explorationSystem?.disposeChunk(chunk);
        const gone = new Set(chunk.objects);
        for (const obj of gone) {
            obj.mesh.dispose(false, true);
            for (const mesh of obj.relatedMeshes || []) mesh.dispose(false, true);
        }
        const inventory = this.game.inventorySystem;
        if (gone.size) inventory.harvestableObjects = inventory.harvestableObjects.filter(obj => !gone.has(obj));
        const water = new Set(chunk.water);
        for (const mesh of water) mesh.dispose(false, false);
        if (water.size) this.waterMeshes = this.waterMeshes.filter(mesh => !water.has(mesh));
        chunk.groundCover?.dispose(false, false);
        chunk.mesh?.dispose(false, false);
        this.chunkMap.delete(key);
        return true;
    }

    // Update chunks as player moves
    updateChunks() {
        // Chunks that are now too far away are let go one a frame, not all at
        // once (see processChunkQueue). Nothing is lost by their lingering.
        this.unloading = this.unloading || [];
        for (const key of this.chunkMap.keys()) {
            const [chunkX, chunkZ] = key.split(',').map(Number);
            if (this.beyond(chunkX, chunkZ) && !this.unloading.includes(key)) this.unloading.push(key);
        }

        // Generate new chunks that are now in range
        for (let x = -this.renderDistance; x <= this.renderDistance; x++) {
            for (let z = -this.renderDistance; z <= this.renderDistance; z++) {
                const chunkX = this.currentChunkX + x;
                const chunkZ = this.currentChunkZ + z;
                this.queueChunk(chunkX, chunkZ);
            }
        }
        const distance = c => (c.x-this.currentChunkX)**2 + (c.z-this.currentChunkZ)**2;
        this.pendingChunks.sort((a,b)=>distance(a)-distance(b));
    }

    // Populate a chunk with trees, rocks, water, and other objects
    // `only` (a set of resource ids) replays the same deterministic placement
    // but recreates just those nodes: this is how gathered resources regrow.
    populateChunk(chunkX, chunkZ, only = null, plan=this.planChunk(chunkX,chunkZ)) {
        if(plan.hasWater && !only)this.createWater(plan.worldX,plan.worldZ);
        for(const {kind,seed,type,x,y,z,resourceId} of plan.nodes){
            // Recheck depletion at publication. Dawn can fall between
            // preparing a model and adding its instances to the world.
            if(this.harvestedIds.has(resourceId) || (only && !only.has(resourceId)))continue;
            const mesh=this.models().spawn(kind,seed);
            mesh.position.set(x,y,z);
            mesh.rotation.y=(seed%360)*Math.PI/180;
            settle(mesh);
            if(type==='tree' && (seed&3)===0)this.game.registerModelShadow(mesh);
            this.game.inventorySystem.harvestableObjects.push({mesh,type,resourceId});
        }
    }

    prepareNextModel(plan) {
        const pool=this.models();
        while(plan.next<plan.nodes.length){
            const {kind,seed}=plan.nodes[plan.next++];
            const variant=modelVariant(kind,seed);
            if(pool.sources.has(kind+':'+variant))continue;
            const source=pool.source(kind,variant);
            if(this.propGroups)this.propBatch(source);
            return true;
        }
        return false;
    }

    // Preserve the placement RNG sequence without allocating Babylon meshes.
    planChunk(chunkX, chunkZ) {
        const nodes=[];
        function add(type,x,y,z,resourceId,model){
            const seed=type==='rock' ? Math.floor(x*83492791)^Math.floor(z*2971215073)
                : Math.floor(x*73856093)^Math.floor(z*19349663);
            const kind=type==='tree' ? model || (seed%4===0 ? 'oak' : 'pine') : type;
            nodes.push({type,x,y,z,resourceId,kind,seed});
        }
        const random = seededRandom((Math.imul(chunkX, 73856093) ^ Math.imul(chunkZ, 19349663) ^ 0x4b1d) | 0);
        const key = `${chunkX},${chunkZ}`;
        // Calculate world position of chunk
        const worldX = chunkX * this.chunkSize - this.chunkSize / 2;
        const worldZ = chunkZ * this.chunkSize - this.chunkSize / 2;

        // A chunk needs a water surface when any part of it reaches a lake.
        // Sampling includes the far edges so no sliver of shoreline is missed.
        let hasWater = false;
        for (let i = 0; i <= 4 && !hasWater; i++) {
            for (let j = 0; j <= 4; j++) {
                if (this.waterNoise(worldX + i * this.chunkSize / 4, worldZ + j * this.chunkSize / 4) > LAKE_EDGE - .012) {
                    hasWater = true;
                    break;
                }
            }
        }

        // Add trees - REDUCED NUMBER significantly
        const numTrees = 6 + Math.floor(random() * 3); // Denser but still bounded.
        for (let i = 0; i < numTrees; i++) {
            // Random position within chunk
            const x = worldX + random() * this.chunkSize;
            const z = worldZ + random() * this.chunkSize;

            // Skip if in spawn area or water area
            if (this.isWithinSpawnArea(x, z) || this.isShore(x, z) || this.game.explorationSystem?.isClearing(x, z)) {
                continue;
            }

            const y = this.getPerlinHeight(x, z);
            // The frontier decides what stands here: a snowy pine, a cactus,
            // bleached deadwood, a bog tree or bare ground. The id keeps its
            // slot name so gathered nodes in old saves stay gathered.
            const growth = treeFor(x, z);
            if (!growth) continue;
            if (growth.type === 'cactus') add('cactus', x, y, z, `${key}:tree:${i}`);
            else add('tree', x, y, z, `${key}:tree:${i}`, growth.model);
        }

        // Add rocks - REDUCED NUMBER significantly
        const numRocks = 2 + Math.floor(random() * 3);
        for (let i = 0; i < numRocks; i++) {
            // Random position within chunk
            const x = worldX + random() * this.chunkSize;
            const z = worldZ + random() * this.chunkSize;

            // Skip if in spawn area or water area
            if (this.isWithinSpawnArea(x, z) || this.isShore(x, z) || this.game.explorationSystem?.isClearing(x, z)) {
                continue;
            }

            const y = this.getPerlinHeight(x, z);

            // Create rocks immediately - no need for staggering with fewer rocks
            add('rock', x, y, z, `${key}:rock:${i}`);
        }
        // Ores are scarcer than plants; keep both out of water and the safe clearing.
        for (const [index, type] of ['ore', 'fiber', 'fiber', 'herb', 'berry'].entries()) {
            if (chunkX === 0 && chunkZ === 0) {
                const [x, z] = [[12,6],[-12,6],[-11,9],[-6,12],[6,12]][index];
                add(type, x, this.getPerlinHeight(x,z), z, `${key}:${type}:${index}`);
                continue;
            }
            for (let attempt = 0; attempt < 5; attempt++) {
                const x = worldX + random() * this.chunkSize;
                const z = worldZ + random() * this.chunkSize;
                if (this.isWithinSpawnArea(x, z) || this.isShore(x, z) || this.game.explorationSystem?.isClearing(x, z)) continue;
                const plant = plantFor(type, x, z);
                if (plant) add(plant, x, this.getPerlinHeight(x, z), z, `${key}:${type}:${index}`);
                break;
            }
        }
        return {nodes,worldX,worldZ,hasWater,next:0};
    }

    // Create water for a chunk
    createWater(chunkX, chunkZ) {
        // Create a water plane for this chunk
        const water = BABYLON.MeshBuilder.CreateGround(
            `water_${chunkX}_${chunkZ}`,
            {
                width: this.chunkSize,
                height: this.chunkSize,
                subdivisions: 12
            },
            this.scene
        );

        // Position at water level
        water.position.x = chunkX + this.chunkSize / 2;
        water.position.z = chunkZ + this.chunkSize / 2;
        water.position.y = this.waterHeight;

        const p=water.getVerticesData(BABYLON.VertexBuffer.PositionKind);
        const paint=new Float32Array(p.length/3*4);
        for(let i=0,k=0;i<p.length;i+=3,k+=4){
            const x=p[i]+water.position.x,z=p[i+2]+water.position.z;
            const depth=smooth(this.waterDepthAt(x,z)/LAKE_DEPTH);
            const ripple=.06*Math.cos(x*1.3+z)*Math.sin(z*2);
            paint[k]=mix(.26,.07,depth); paint[k+1]=mix(.64,.31,depth)+ripple;
            paint[k+2]=mix(.67,.48,depth)+ripple; paint[k+3]=1;
        }
        water.setVerticesData(BABYLON.VertexBuffer.ColorKind,paint);
        water.material = this.waterMaterial;
        water.isPickable = false;

        // Store water mesh for updates
        this.waterMeshes.push(water);
    }

    // Check if a position is within the spawn area
    isWithinSpawnArea(x, z) {
        const distanceToSpawn = Math.sqrt(
            Math.pow(x - this.spawnPosition.x, 2) +
            Math.pow(z - this.spawnPosition.z, 2)
        );

        return distanceToSpawn <= this.spawnAreaRadius;
    }

    // Trees, rocks and plants are instances drawn from a shared pool of models.
    models() {
        if (!this.pool) {
            this.pool = new ModelPool(this.scene);
            this.pool.tint = this.game?.seasons?.look.foliage || null;
        }
        return this.pool;
    }

    propBatch(source) {
        if(!source.propGroup){
            this.fieldMaterial ??= fieldMaterial(this.scene);
            source.propGroup=new PropBatch(source,this.fieldMaterial);
            this.propGroups.push(source.propGroup);
        }
        return source.propGroup;
    }

    // Build the meadow's models up front, during loading, so the first steps
    // into the world are not spent making them.
    warmModels(kinds = ['pine', 'oak', 'rock', 'ore', 'fiber', 'herb', 'berry']) {
        const pool = this.models();
        for (const kind of kinds) for (let variant = 0; variant < VARIANTS[kind]; variant++){
            const source=pool.source(kind,variant);
            if(this.propGroups)this.propBatch(source);
        }
    }

    // Forget nodes whose regrowth time has passed. Returns the ids that grew back.
    expireRegrown(day) {
        const grown = [];
        for (const id of this.harvestedIds) {
            // Wild plants wait out the winter and hurry in spring.
            const type = String(id).split(':')[1];
            if (regrown(type, this.harvestedOn.get(id) ?? 1, day, REGROW_DAYS[type] ?? 3)) grown.push(id);
        }
        for (const id of grown) { this.harvestedIds.delete(id); this.harvestedOn.delete(id); }
        return grown;
    }

    // Called at dawn: regrown nodes in loaded chunks reappear immediately,
    // the rest simply return the next time their chunk streams in.
    regrow(day) {
        const byChunk = new Map();
        for (const id of this.expireRegrown(day)) {
            const key = String(id).split(':')[0];
            if (!byChunk.has(key)) byChunk.set(key, new Set());
            byChunk.get(key).add(id);
        }
        let restored = 0;
        for (const [key, ids] of byChunk) {
            const chunk = this.chunkMap.get(key);
            // A chunk still being built will plant these itself.
            if (!chunk || (chunk.pending && !chunk.objects.length)) continue;
            const [chunkX, chunkZ] = key.split(',').map(Number);
            const harvestables = this.game.inventorySystem.harvestableObjects;
            const before = harvestables.length;
            this.populateChunk(chunkX, chunkZ, ids);
            const added = harvestables.slice(before);
            for (const obj of added) obj.mesh.homeChunk = chunk;
            chunk.objects = (chunk.objects || []).concat(added);
            restored += added.length;
        }
        return restored;
    }

    // Hundreds of grass tufts rendered as ONE thin-instanced draw call per
    // chunk. Pure scenery: no collision, picking, or costly individual models.
    // Each blade retains its own colour from the current four-colour palette.
    coverColors(chunkX, chunkZ, colors) {
        const region = REGIONS[regionAt(chunkX * this.chunkSize, chunkZ * this.chunkSize)];
        const greens = this.game?.seasons?.look.grass[region.id] || region.grass;
        const {groups, light} = grassTuft();
        colors ??= new Float32Array(groups.length * 4);
        for (let i = 0; i < groups.length; i++) {
            const rgb = greens[groups[i]];
            for (let k = 0; k < 3; k++) colors[4*i+k] = Math.min(1, rgb[k] * light[i]);
            colors[4*i+3] = 1;
        }
        return colors;
    }

    groupGrass(mesh) {
        if(!this.grassGroups || !mesh.grassMatrices)return;
        const key=mesh.grassRegion+'/'+(this.game.seasons?.look.key ?? '');
        if(mesh.grassKey===key)return;
        this.releaseGrass(mesh);
        let group=this.grassGroups.get(key);
        if(!group) {
            group=new GrassBatch(mesh);
            group.members=0;
            this.grassGroups.set(key,group);
        }
        mesh.grassGroup=group;
        mesh.grassKey=key;
        group.members++;
    }

    releaseGrass(mesh) {
        const group=mesh.grassGroup;
        if(group && !--group.members){
            this.grassGroups.delete(mesh.grassKey);
            group.mesh.dispose(false,false);
        }
        mesh.grassGroup=null;
    }

    // Keep the random sequence and the original density across both
    // slices. Publish the mesh only when all 152 positions are settled.
    sampleCover(chunkX,chunkZ,end,partial) {
        const random = partial?.random ?? seededRandom((Math.imul(chunkX, 1013904223) ^ Math.imul(chunkZ, 1664525) ^ 0x5144) | 0);
        const region = REGIONS[regionAt(chunkX * this.chunkSize, chunkZ * this.chunkSize)];
        const matrices=partial?.matrices ?? new Float32Array(152*16);
        const keep=partial?.keep ?? Math.min(1, region.tufts)*(this.coverScale ?? 1);
        const rotation = new BABYLON.Quaternion(), transform = new BABYLON.Matrix();
        let used=partial?.used ?? 0;
        const x0 = chunkX * this.chunkSize - this.chunkSize / 2;
        const z0 = chunkZ * this.chunkSize - this.chunkSize / 2;
        const scale = new BABYLON.Vector3(), pos = new BABYLON.Vector3();
        for (let i=partial?.end ?? 0; i<end; i++) {
            const x = x0 + random() * this.chunkSize;
            const z = z0 + random() * this.chunkSize;
            if (x*x+z*z < 6 || this.isShore(x, z) || this.game.explorationSystem?.isClearing(x, z)) continue;
            const size = .57 + random() * 1.12;
            // Sparse where little grows, and thinner still on lower graphics settings.
            if (keep < 1 && (i % 20) / 20 >= keep) continue;
            scale.set(size, size * (region.tufts > 1 ? 1.5 : 1), size);
            pos.set(x, this.getPerlinHeight(x, z) - .012, z);
            BABYLON.Quaternion.RotationAxisToRef(BABYLON.Axis.Y, random() * Math.PI * 2, rotation);
            BABYLON.Matrix.ComposeToRef(scale, rotation, pos, transform);
            transform.copyToArray(matrices, used);
            used += 16;
        }
        return {random, matrices, used, end, region, keep};
    }

    createGroundCover(chunkX, chunkZ, partial) {
        const {matrices,used,region}=this.sampleCover(chunkX,chunkZ,152,partial);
        const mesh = new BABYLON.Mesh(`groundcover_${chunkX}_${chunkZ}`, this.scene);
        const {positions, indices, normals} = grassTuft();
        const data = new BABYLON.VertexData();
        data.positions = positions; data.indices = indices; data.normals = normals;
        data.applyToMesh(mesh);
        mesh.setVerticesData(BABYLON.VertexBuffer.ColorKind, this.coverColors(chunkX, chunkZ), true);
        mesh.material = this.grassMaterial;
        mesh.isPickable = false;
        mesh.checkCollisions = false;
        mesh.receiveShadows = false;

        if (used) {
            mesh.grassMatrices=matrices.subarray(0,used);
            mesh.grassRegion=region.id;
            mesh.thinInstanceSetBuffer('matrix',mesh.grassMatrices,16,true);
            this.groupGrass(mesh);
            mesh.onDisposeObservable.add(()=>this.releaseGrass(mesh));
        }
        else mesh.setEnabled(false);
        return mesh;
    }

}
