import { campMesh, keepCollision } from '../models/camp.js';
// Deterministic landmarks, zero-extra-draw-call dirt trails and discovery rewards.
// Intentionally independent of external assets, save data, and physics middleware.
import { seededRandom } from '../models/wilderness.js';
import { dungeonsNear } from '../dungeon.js';

export const SITE_SPACING = 96;
export const STARTER_SITES = Object.freeze([
    { id: 'first-camp', type: 'camp', name: 'Ember Camp', x: 43, z: 13 },
    { id: 'ridge-ruin', type: 'ruin', name: 'Old Watch Post', x: -57, z: 41 },
    { id: 'southern-shelter', type: 'shelter', name: 'Trapper Shelter', x: 26, z: -71 }
]);

const SITE_TYPES = ['camp', 'ruin', 'shelter', 'circle'];
const REWARDS = {
    camp: {wood: 3, berries: 3},
    ruin: {stone: 4, ironOre: 2},
    shelter: {fiber: 3, herbs: 2},
    circle: {herbs: 3, ironOre: 1}
};

// A cell's landmark never changes, and colouring one chunk of ground asks for
// it four thousand times, so each answer is worked out once and kept.
const LANDMARKS = new Map();
export function landmarkForCell(cx, cz) {
    // The hand-placed starter sites are the teaching route; leave the center
    // grid clear of unrelated procedural settlements.
    if (Math.abs(cx) + Math.abs(cz) <= 1) return null;
    const key = cx + ',' + cz;
    if (LANDMARKS.has(key)) return LANDMARKS.get(key);
    if (LANDMARKS.size > 4096) LANDMARKS.clear();
    const site = findLandmark(cx, cz);
    LANDMARKS.set(key, site);
    return site;
}

function findLandmark(cx, cz) {
    const seed = (Math.imul(cx, 73856093) ^ Math.imul(cz, 19349663) ^ 0x739b) | 0;
    const random = seededRandom(seed);
    const type = SITE_TYPES[Math.floor(random() * SITE_TYPES.length)];
    let x = cx * SITE_SPACING + SITE_SPACING / 2 + (random() - .5) * 32;
    let z = cz * SITE_SPACING + SITE_SPACING / 2 + (random() - .5) * 32;
    // Landmark positions must be on dry ground, even in the large lakes.
    // Deterministic fallback moves within the same cell or abandons an
    // unusable site rather than placing its roof underwater.
    let foundDry = false;
    for (let attempt = 0; attempt < 8; attempt++) {
        if (Math.sin(x * .005) * Math.cos(z * .005) <= .7) {
            foundDry = true;
            break;
        }
        x = cx * SITE_SPACING + 14 + random() * 68;
        z = cz * SITE_SPACING + 14 + random() * 68;
    }
    if (!foundDry) return null;
    return Object.freeze({
        id: 'site:' + cx + ':' + cz, type,
        name: {camp: 'Trail Camp', ruin: 'Forgotten Ruins', shelter: 'Hunter Hide', circle: 'Standing Stones'}[type],
        x, z
    });
}

export function landmarksNear(x, z, radius = 150) {
    const result = STARTER_SITES.filter(site => Math.hypot(site.x - x, site.z - z) <= radius);
    const range = Math.ceil(radius / SITE_SPACING) + 1;
    const centerX = Math.floor(x / SITE_SPACING), centerZ = Math.floor(z / SITE_SPACING);
    for (let cx = centerX - range; cx <= centerX + range; cx++) {
        for (let cz = centerZ - range; cz <= centerZ + range; cz++) {
            const site = landmarkForCell(cx, cz);
            if (site && Math.hypot(site.x - x, site.z - z) <= radius) result.push(site);
        }
    }
    return result;
}

export function distanceToSegment(x, z, a, b) {
    const dx = b.x - a.x, dz = b.z - a.z;
    const len = dx * dx + dz * dz;
    const t = len ? Math.max(0, Math.min(1, ((x - a.x) * dx + (z - a.z) * dz) / len)) : 0;
    return Math.hypot(x - a.x - dx * t, z - a.z - dz * t);
}

const ORIGIN = Object.freeze({x: 0, z: 0}), JUNCTION = {x: 0, z: 0};
const SPUR_WIDTH = 1.65;
// Distance to the nearest path for feathering the visible edge. Keep the
// original hard footprint for resource placement and saved worlds.
export function trailDistance(x,z) {
    const cx=Math.floor(x/SITE_SPACING), cz=Math.floor(z/SITE_SPACING);
    const gx=(cx+.5)*SITE_SPACING, gz=(cz+.5)*SITE_SPACING;
    let d=Math.min(Math.abs(x-gx), Math.abs(z-gz));
    if (Math.abs(x)<SITE_SPACING && Math.abs(z)<SITE_SPACING) {
        for (const site of STARTER_SITES) d=Math.min(d,distanceToSegment(x,z,ORIGIN,site));
    }
    const site=landmarkForCell(cx,cz);
    if (site) {
        const dx=Math.max(0,Math.min(gx,site.x)-x,x-Math.max(gx,site.x));
        d=Math.min(d,Math.hypot(dx,z-site.z));
    }
    return d;
}

export function isTrailAt(x, z) {
    // Two networks of narrow trails intersect every 96 world units.
    const gridX = (Math.round(x / SITE_SPACING - .5) + .5) * SITE_SPACING;
    const gridZ = (Math.round(z / SITE_SPACING - .5) + .5) * SITE_SPACING;
    if (Math.abs(x - gridX) < 1.55 || Math.abs(z - gridZ) < 1.55) return true;

    if (Math.abs(x) < SITE_SPACING && Math.abs(z) < SITE_SPACING) {
        for (const site of STARTER_SITES) {
            if (distanceToSegment(x, z, ORIGIN, site) < SPUR_WIDTH) return true;
        }
    }

    // A site's most extreme dry-ground fallback is 14 m inside its cell.
    // The entire horizontal spur to the centre line stays in that cell,
    // including its 1.65 m margins. No neighbouring spur can reach here.
    const cellX = Math.floor(x / SITE_SPACING), cellZ = Math.floor(z / SITE_SPACING);
    const site = landmarkForCell(cellX, cellZ);
    if (!site || Math.abs(z - site.z) >= SPUR_WIDTH) return false;
    JUNCTION.x = (cellX + .5) * SITE_SPACING; JUNCTION.z = site.z;
    return distanceToSegment(x, z, site, JUNCTION) < SPUR_WIDTH;
}

// All landmark layouts are fixed in local coordinates. Retain their vertex data
// across chunk unloads so revisiting a site doesn't assemble every piece again.
const campLayouts = new Map();
function createLandmarkMesh(scene, site, terrain, material) {
    const cached = campLayouts.get(site.type);
    let model, hull;
    if (cached) {
        model = new BABYLON.Mesh(site.type, scene);
        hull = new BABYLON.Mesh('collision', scene);
        cached.visible.applyToMesh(model);
        cached.collision.applyToMesh(hull);
    } else {
        ({model, hull} = assembleLandmark(scene, site));
        if (model && hull) {
            campLayouts.set(site.type, {
                visible: BABYLON.VertexData.ExtractFromMesh(model),
                collision: BABYLON.VertexData.ExtractFromMesh(hull)
            });
        }
    }
    if (!model) return null;
    model.name = 'landmark:' + site.id;
    model.position.set(site.x, terrain.getPerlinHeight(site.x, site.z), site.z);
    model.material = material;
    if (hull) keepCollision(model, hull);
    else model.checkCollisions = true;
    model.isPickable = false;
    model.receiveShadows = false;
    model.metadata = {landmark: site.id};
    return model;
}

function assembleLandmark(scene, site) {
    const parts = [];
    const colors = {
        wood: [.33, .23, .14], dark: [.19, .17, .13], linen: [.56, .49, .35],
        stone: [.41, .43, .40], moss: [.29, .39, .25],
        ember: [.92, .38, .12], treasure: [.78, .65, .33]
    };
    function paint(mesh, color) {
        const rgba = colors[color];
        const vertexColors = new Float32Array(mesh.getTotalVertices() * 4);
        for (let i = 0; i < vertexColors.length; i += 4) {
            vertexColors[i] = rgba[0]; vertexColors[i+1] = rgba[1];
            vertexColors[i+2] = rgba[2]; vertexColors[i+3] = 1;
        }
        mesh.setVerticesData(BABYLON.VertexBuffer.ColorKind, vertexColors);
        parts.push(mesh);
    }
    function box(name, x, y, z, w, h, d, color, rotate = 0) {
        const mesh = BABYLON.MeshBuilder.CreateBox(name, {width: w, height: h, depth: d}, scene);
        mesh.position.set(x, y, z); mesh.rotation.y = rotate;
        paint(mesh, color);
    }
    function pillar(name, x, y, z, h, dia, color) {
        const mesh = BABYLON.MeshBuilder.CreateCylinder(name, {
            height: h, diameter: dia, tessellation: 6
        }, scene);
        mesh.position.set(x, y, z); paint(mesh, color);
    }
    function stone(x, y, z, size, color) {
        const mesh = BABYLON.MeshBuilder.CreateIcoSphere('landmark-stone', {
            radius: size, subdivisions: 1, flat: true
        }, scene);
        mesh.position.set(x, y, z); mesh.scaling.y = 0.65;
        paint(mesh, color);
    }

    if (site.type === 'camp') {
        // A small triangular tent, stacked logs and a fire circle.
        box('tent-front', -.9, .9, .1, .12, 1.8, 2.4, 'linen', -.52);
        box('tent-back', .25, .9, .1, .12, 1.8, 2.4, 'linen', .52);
        box('tent-floor', -.32, .10, .1, 2.1, .15, 2.2, 'wood');
        for (let i = 0; i < 6; i++) {
            const angle = i * Math.PI / 3;
            stone(2.3 + Math.cos(angle) * .7, .18, .3 + Math.sin(angle) * .7, .34, 'stone');
        }
        pillar('fire', 2.3, .40, .3, .70, .42, 'ember');
        box('supply-crate', -1.8, .33, -2.3, 1, .65, .9, 'wood', .2);
    } else if (site.type === 'ruin') {
        // Collapsed lookout arch, pillar stumps and stone rubble.
        box('ruined-wall', 0, 1.4, 2.2, 6, 2.8, .65, 'stone');
        box('broken-gate-left', -1.7, 2, -.6, .85, 4, 1, 'stone');
        box('broken-gate-right', 1.7, 1.2, -.6, .85, 2.4, 1, 'stone');
        box('gate-lintel', -.20, 3.6, -.6, 4, .5, 1, 'stone', -.06);
        for (let i = 0; i < 5; i++) stone(-2 + i * 1.1, .3, -2.5, .45 + i % 2 * .25, 'moss');
        box('relic', 0, .28, .1, .72, .55, .72, 'treasure');
    } else if (site.type === 'shelter') {
        // A simple lean-to for recovering supplies.
        pillar('post-left', -2, 1.5, 1.5, 3, .3, 'wood');
        pillar('post-right', 2, 1.5, 1.5, 3, .3, 'wood');
        box('roof', 0, 2.9, -.1, 4.8, .2, 4, 'dark', -.12);
        box('back-wall', 0, 1.5, -1.85, 4.6, 3, .28, 'wood');
        box('supply-chest', 0, .44, .75, 1.55, .85, .85, 'treasure');
        for (let i = 0; i < 3; i++) box('stacked-log', -2.7, .16 + i * .24, -1, .33, .28, 2.2, 'wood');
    } else {
        // Mysterious but nonmagical standing stones with a centerpiece.
        for (let i = 0; i < 6; i++) {
            const angle = i * Math.PI / 3;
            pillar('standing-stone', Math.cos(angle) * 3, 1.15, Math.sin(angle) * 3, 2.3, .75, 'stone');
        }
        pillar('central-plinth', 0, .52, 0, 1, 1.65, 'moss');
        stone(0, 1.2, 0, .58, 'treasure');
    }

    // Keep the original footprint even at the irregular edges of the ruins.
    const hull = BABYLON.Mesh.MergeMeshes(parts, true, true);
    const kind = {camp:'landCamp', shelter:'landShelter', ruin:'landRuin', circle:'landCircle'}[site.type];
    const model = campMesh(scene,kind);
    if (site.type !== 'camp' && site.type !== 'shelter') return {model,hull};
    const fire = site.type === 'camp';
    const prop = campMesh(scene,fire ? 'fire' : 'hide');
    if (fire) {
        prop.scaling.setAll(.88);
        prop.position.set(2.3,0,.3);
    }
    // Stay on the same index format (and shader) as ruins and circles.
    // A separate 32-bit effect was recompiled after the last camp streamed out.
    const needs32=model.getTotalVertices()+prop.getTotalVertices()>=65536;
    return {model:BABYLON.Mesh.MergeMeshes([model,prop],true,needs32),hull};
}

export class ExplorationSystem {
    constructor(game) {
        this.game = game;
        this.terrain = null;
        this.discovered = new Set();
        this.lastUpdate = 0;
        this.nearest = null;
    }

    // Prime any layouts beyond the starting area behind the loading screen.
    warmSites() {
        for(const type of SITE_TYPES) if(!campLayouts.has(type)) {
            const mesh=createLandmarkMesh(this.game.scene,{type,x:0,z:0,id:type},this.terrain,this.material);
            mesh?.dispose(false,false);
        }
    }

    attachWorld(terrain) {
        this.terrain = terrain;
        this.material = new BABYLON.StandardMaterial('landmark-vertex-colors', this.game.scene);
        this.material.diffuseColor = BABYLON.Color3.White();
        this.material.specularColor = BABYLON.Color3.Black();
        for (const [key, chunk] of terrain.chunkMap) {
            const [x, z] = key.split(',').map(Number);
            this.populateChunk(x, z, chunk);
        }
    }

    trailDistance(x,z) { return trailDistance(x,z); }
    isTrail(x, z) { return isTrailAt(x, z); }

    isClearing(x, z) {
        if (isTrailAt(x, z)) return true;
        // Consecutive placements usually belong to the same patch. Query
        // once around its centre, then keep the original exact radii below.
        const cx = Math.round(x / 32) * 32, cz = Math.round(z / 32) * 32;
        let area = this.clearingArea;
        if (!area || area.cx !== cx || area.cz !== cz) {
            const reach = Math.SQRT2 * 16;
            area = this.clearingArea = {cx, cz,
                landmarks: landmarksNear(cx, cz, reach + 8),
                doors: dungeonsNear(cx, cz, reach + 9),
                places: this.game.pois?.placesNear?.(cx, cz, reach + 11)};
        }
        for (const site of area.landmarks) if (Math.hypot(site.x - x, site.z - z) < 8) return true;
        for (const site of area.doors) if (Math.hypot(site.x - x, site.z - z) <= 9) return true;
        if (!area.places) return Boolean(this.game.pois?.isClearing(x, z));
        for (const site of area.places) if (Math.hypot(site.x - x, site.z - z) <= 11) return true;
        return false;
    }

    populateChunk(cx, cz, chunk) {
        chunk.landmarks = [];
        const size = this.terrain.chunkSize;
        for (const site of landmarksNear(cx * size, cz * size, size * .75)) {
            const siteChunkX = Math.floor((site.x + size / 2) / size);
            const siteChunkZ = Math.floor((site.z + size / 2) / size);
            if (siteChunkX !== cx || siteChunkZ !== cz) continue;
            const mesh = createLandmarkMesh(this.game.scene, site, this.terrain, this.material);
            if (mesh) chunk.landmarks.push(mesh);
        }
    }

    disposeChunk(chunk) {
        for (const mesh of chunk.landmarks || []) mesh.dispose(false, false);
        chunk.landmarks = [];
    }

    update() {
        if (this.game.paused || this.game.playerSystem.isDead) return;
        const now = performance.now();
        if (now - this.lastUpdate < 250) return;
        this.lastUpdate = now;
        const position = this.game.playerSystem.camera.position;
        const candidates = landmarksNear(position.x, position.z, 165);
        let nearest = null, closest = Infinity;
        for (const site of candidates) {
            const distance = Math.hypot(site.x - position.x, site.z - position.z);
            if (distance < 8 && !this.discovered.has(site.id)) this.discover(site);
            if (!this.discovered.has(site.id) && distance < closest) {
                nearest = site; closest = distance;
            }
        }
        this.nearest = nearest ? { ...nearest, distance: closest } : null;
        this.game.uiSystem?.updateExplorationUI?.(this.nearest, this.discovered.size);
    }

    discover(site) {
        if (this.discovered.has(site.id)) return false;
        this.discovered.add(site.id);
        const inventory = this.game.inventorySystem.inventory;
        const reward = REWARDS[site.type];
        for (const [item, amount] of Object.entries(reward)) inventory[item] += amount;
        this.game.uiSystem?.updateInventoryUI?.();
        this.game.uiSystem?.showNotification?.('Discovered ' + site.name + ' · Supplies recovered!');
        // One landmark in three also hides a piece of gear, better the farther out it lies.
        const cache = seededRandom(Math.floor(site.x * 7 + site.z * 13) | 0);
        if (this.game.gear && cache() < .34) {
            this.game.gear.dropRoll(new BABYLON.Vector3(site.x + 1.5, this.game.terrainSystem.getPerlinHeight(site.x + 1.5, site.z + 1.5), site.z + 1.5),
                {level: 1 + Math.floor(Math.hypot(site.x, site.z) / 220), luck: .2});
        }
        this.game.saveSystem?.save();
        return true;
    }
}
