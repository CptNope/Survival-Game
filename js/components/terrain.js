// Terrain generation and management system
import { seededRandom } from '../models/wilderness.js';
import { createTreeModel, createRockModel, createOreModel, createPlantModel } from '../models/wilderness.js';
import { REGROW_DAYS } from '../resources.js';
import { regrown } from '../seasons.js';
import { ModelPool, VARIANTS } from '../models/pool.js';
import { REGIONS, regionAt, groundColor, treeFor, plantFor } from '../regions.js';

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
export const CHUNK_BUDGET = 4;
const clock = () => (typeof performance !== 'undefined' ? performance.now() : Date.now());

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
        this.pendingChunks = [];
        this.pendingChunkKeys = new Set();
        this.currentChunkX = 0;
        this.currentChunkZ = 0;
        this.coverScale = game.quality?.preset.cover ?? 1;
        this.watchView();
        this.warmModels();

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
        // Procedural 128px grass texture: visually varied, deterministic, and
        // generated locally so offline play never waits on another asset host.
        const grass = new BABYLON.DynamicTexture('local-grass', {width: 128, height: 128}, this.scene, false);
        const context = grass.getContext();
        // Near-neutral detail: the biome colour itself is painted per vertex,
        // so one texture serves grass, sand, rock and lake bed alike.
        context.fillStyle = '#e3e6da';
        context.fillRect(0, 0, 128, 128);
        const scatter = seededRandom(4172026);
        const shades = ['#c3c9b2', '#f4f5ec', '#d2d8c2', '#b9c0a6', '#eceedf'];
        for (let i = 0; i < 1100; i++) {
            const px = Math.floor(scatter() * 128);
            const py = Math.floor(scatter() * 128);
            context.fillStyle = shades[Math.floor(scatter() * shades.length)];
            context.fillRect(px, py, 1 + Math.floor(scatter() * 3), 2 + Math.floor(scatter() * 6));
        }
        grass.update();
        grass.uScale = grass.vScale = 6;
        this.terrainMaterial.diffuseTexture = grass;
        this.terrainMaterial.specularColor = BABYLON.Color3.Black();

        this.waterMaterial = new BABYLON.StandardMaterial('world-water', this.scene);
        this.waterMaterial.diffuseColor = new BABYLON.Color3(.11, .33, .47);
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
                if (!home || home.inView !== false) data[count++] = mesh;
            }
            data.length = count;
            list.length = count;
            return list;
        };
    }

    // Called every frame. Country is let go of and built a piece at a time:
    // a whole chunk is too much for one frame on a phone, and crossing a
    // border used to throw five away and start five more in the same instant.
    // `budget` is the milliseconds this frame may spend; whatever the budget,
    // one piece of work is always done, so a slow device still gets there.
    processChunkQueue(budget = CHUNK_BUDGET) {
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
                this.building = this.chunkSteps(next.x, next.z);
            }
            this.building.shift()();
            worked = true;
            // One whole chunk a frame at most, however fast the device.
            if (!this.building.length) { this.building = null; break; }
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
    // chunk is on the map from the first step and marked `pending` until the
    // last, and is safe to unload or repaint at any point between.
    chunkSteps(chunkX, chunkZ) {
        const key = `${chunkX},${chunkZ}`;
        const chunk = {x: chunkX, z: chunkZ, mesh: null, objects: [], water: [], groundCover: null, pending: true};
        return [
            () => { chunk.mesh = this.buildGround(chunkX, chunkZ); chunk.mesh.homeChunk = chunk; this.chunkMap.set(key, chunk); },
            () => {
                // Populate with trees and rocks
                const before = this.game.inventorySystem.harvestableObjects.length;
                const waterBefore = this.waterMeshes.length;
                this.populateChunk(chunkX, chunkZ);
                chunk.objects = this.game.inventorySystem.harvestableObjects.slice(before);
                chunk.water = this.waterMeshes.slice(waterBefore);
                for (const obj of chunk.objects) obj.mesh.homeChunk = chunk;
            },
            () => { chunk.groundCover = this.createGroundCover(chunkX, chunkZ); if (chunk.groundCover) chunk.groundCover.homeChunk = chunk; },
            () => {
                if (this.game.explorationSystem?.terrain) this.game.explorationSystem.populateChunk(chunkX, chunkZ, chunk);
                delete chunk.pending;
            }
        ];
    }

    // The ground of one chunk: shaped, coloured and solid.
    buildGround(chunkX, chunkZ) {
        // Create a simple ground mesh for this chunk
        const ground = BABYLON.MeshBuilder.CreateGround(
            `terrain_${chunkX}_${chunkZ}`,
            {
                width: this.chunkSize,
                height: this.chunkSize,
                subdivisions: 20,
                updatable: true
            },
            this.game.scene
        );

        // Position the chunk correctly in world space
        ground.position.x = chunkX * this.chunkSize;
        ground.position.z = chunkZ * this.chunkSize;

        // Apply custom height modifications
        this.applyHeightMap(ground);

        // Apply materials and textures
        this.applyTerrainMaterial(ground);

        // Add collision detection
        ground.checkCollisions = true;
        ground.receiveShadows = true;
        // The ground does not move either.
        ground.freezeWorldMatrix();
        return ground;
    }

    // Apply height modifications to the terrain using our height function
    applyHeightMap(mesh) {
        // Get mesh data
        const positions = mesh.getVerticesData(BABYLON.VertexBuffer.PositionKind);
        const indices = mesh.getIndices();
        const normals = mesh.getVerticesData(BABYLON.VertexBuffer.NormalKind);
        const vertexColors = new Float32Array(positions.length / 3 * 4);

        if (!positions) {
            console.error('No position data found for mesh');
            return;
        }

        // Apply height function to each vertex
        for (let i = 0; i < positions.length; i += 3) {
            // Get the world position of this vertex
            const x = positions[i] + mesh.position.x;
            const z = positions[i + 2] + mesh.position.z;

            // Set the height based on our height function
            const height = this.getPerlinHeight(x, z);
            positions[i + 1] = height;
            const colour = this.vertexColor(x, z, height), at = i / 3 * 4;
            vertexColors[at] = colour[0]; vertexColors[at + 1] = colour[1]; vertexColors[at + 2] = colour[2]; vertexColors[at + 3] = 1;
        }

        // Update the mesh with the new heights
        mesh.updateVerticesData(BABYLON.VertexBuffer.PositionKind, positions);

        // Recompute normals for proper lighting
        BABYLON.VertexData.ComputeNormals(positions, indices, normals);
        mesh.updateVerticesData(BABYLON.VertexBuffer.NormalKind, normals);
        mesh.setVerticesData(BABYLON.VertexBuffer.ColorKind, vertexColors);

    }

    // A trodden trail stays bare earth; everything else takes the land's colour.
    vertexColor(x, z, height) {
        const onTrail = (this.game.explorationSystem?.isTrail(x, z) || false) && !this.isWaterArea(x, z);
        return onTrail ? [.47, .37, .25] : this.terrainColor(x, z, height);
    }

    // Repaint a loaded chunk for the season: its ground and its grass. The
    // heights are read back from the mesh, so nothing is regenerated.
    recolorChunk(chunk) {
        const mesh = chunk?.mesh;
        if (!mesh || mesh.isDisposed()) return false;
        const positions = mesh.getVerticesData(BABYLON.VertexBuffer.PositionKind), colors = [];
        for (let i = 0; i < positions.length; i += 3) {
            colors.push(...this.vertexColor(positions[i] + mesh.position.x, positions[i + 2] + mesh.position.z, positions[i + 1]), 1);
        }
        mesh.setVerticesData(BABYLON.VertexBuffer.ColorKind, colors);
        const cover = chunk.groundCover;
        if (cover && !cover.isDisposed()) cover.setVerticesData(BABYLON.VertexBuffer.ColorKind, this.coverColors(chunk.x, chunk.z));
        return true;
    }

    // Use the one shared material: disposing a chunk must not dispose this.
    applyTerrainMaterial(mesh) { mesh.material = this.terrainMaterial; }

    // Get height at a specific world position using Perlin noise
    // Perlin noise is a procedural generation algorithm that creates natural-looking random patterns
    // It's widely used in game development for terrain generation, as it creates smooth, continuous variations
    getPerlinHeight(x, z) {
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
        const lake = this.waterNoise(x, z);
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
    terrainColor(x, z, height) {
        const patch = .5 + .5 * Math.sin(x * .031 + 1.7) * Math.cos(z * .027 - .6);
        // Meadow green, snow, sand or bog, blended across each border.
        let [r, g, b] = groundColor(x, z, patch, this.game?.seasons?.look.ground);
        const region = regionAt(x, z);
        const dry = smooth((height - 4.9) / 2.4) * .65 * (region === 'meadow' ? 1 : .25);
        // Bare rock on the heights, under snow in winter everywhere but the desert.
        const snow = region === 'desert' ? 0 : this.game?.seasons?.look.snow || 0;
        r = mix(r, mix(.50, .86, snow), dry); g = mix(g, mix(.50, .89, snow), dry); b = mix(b, mix(.44, .92, snow), dry);
        const lake = this.waterNoise(x, z);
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
        const currentChunkX = Math.floor(this.game.playerSystem.camera.position.x / this.chunkSize);
        const currentChunkZ = Math.floor(this.game.playerSystem.camera.position.z / this.chunkSize);

        if (currentChunkX !== this.currentChunkX || currentChunkZ !== this.currentChunkZ) {
            this.currentChunkX = currentChunkX;
            this.currentChunkZ = currentChunkZ;
            this.updateChunks();
        }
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
    }

    // Populate a chunk with trees, rocks, water, and other objects
    // `only` (a set of resource ids) replays the same deterministic placement
    // but recreates just those nodes: this is how gathered resources regrow.
    populateChunk(chunkX, chunkZ, only = null) {
        this._only = only;
        try { this.placeChunkObjects(chunkX, chunkZ, only); }
        finally { this._only = null; }
    }

    placeChunkObjects(chunkX, chunkZ, only) {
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
        if (hasWater && !only) {
            this.createWater(worldX, worldZ);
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
            if (growth.type === 'cactus') this.createResource('cactus', x, y, z, `${key}:tree:${i}`);
            else this.createTree(x, y, z, `${key}:tree:${i}`, growth.model);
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
            this.createRock(x, y, z, `${key}:rock:${i}`);
        }
        // Ores are scarcer than plants; keep both out of water and the safe clearing.
        for (const [index, type] of ['ore', 'fiber', 'fiber', 'herb', 'berry'].entries()) {
            if (chunkX === 0 && chunkZ === 0) {
                const [x, z] = [[12,6],[-12,6],[-11,9],[-6,12],[6,12]][index];
                this.createResource(type, x, this.getPerlinHeight(x,z), z, `${key}:${type}:${index}`);
                continue;
            }
            for (let attempt = 0; attempt < 5; attempt++) {
                const x = worldX + random() * this.chunkSize;
                const z = worldZ + random() * this.chunkSize;
                if (this.isWithinSpawnArea(x, z) || this.isShore(x, z) || this.game.explorationSystem?.isClearing(x, z)) continue;
                const plant = plantFor(type, x, z);
                if (plant) this.createResource(plant, x, this.getPerlinHeight(x, z), z, `${key}:${type}:${index}`);
                break;
            }
        }
    }

    // Create water for a chunk
    createWater(chunkX, chunkZ) {
        // Create a water plane for this chunk
        const water = BABYLON.MeshBuilder.CreateGround(
            `water_${chunkX}_${chunkZ}`,
            {
                width: this.chunkSize,
                height: this.chunkSize,
                subdivisions: 2 // Low poly for performance
            },
            this.scene
        );

        // Position at water level
        water.position.x = chunkX + this.chunkSize / 2;
        water.position.z = chunkZ + this.chunkSize / 2;
        water.position.y = this.waterHeight;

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

    createResource(type, x, y, z, resourceId) {
        if (this.harvestedIds.has(resourceId) || (this._only && !this._only.has(resourceId))) return;
        const seed = Math.floor(x * 73856093) ^ Math.floor(z * 19349663);
        const mesh = this.models().spawn(type, seed);
        mesh.position.set(x, y, z);
        mesh.rotation.y = (seed % 360) * Math.PI / 180;
        settle(mesh);
        this.game.inventorySystem.harvestableObjects.push({mesh, type, resourceId});
    }

    // Trees, rocks and plants are instances drawn from a shared pool of models.
    models() {
        if (!this.pool) {
            this.pool = new ModelPool(this.scene);
            this.pool.tint = this.game?.seasons?.look.foliage || null;
        }
        return this.pool;
    }

    // Build the meadow's models up front, during loading, so the first steps
    // into the world are not spent making them.
    warmModels(kinds = ['pine', 'oak', 'rock', 'ore', 'fiber', 'herb', 'berry']) {
        const pool = this.models();
        for (const kind of kinds) for (let variant = 0; variant < VARIANTS[kind]; variant++) pool.source(kind, variant);
    }

    createTree(x, y, z, resourceId, model = null) {
        if (this.harvestedIds.has(resourceId) || (this._only && !this._only.has(resourceId))) return;
        const seed = Math.floor(x * 73856093) ^ Math.floor(z * 19349663);
        const mesh = this.models().spawn(model || (Math.abs(seed % 4) === 0 ? 'oak' : 'pine'), seed);
        mesh.position.set(x, y, z);
        mesh.rotation.y = (seed % 360) * Math.PI / 180;
        settle(mesh);
        if ((seed & 3) === 0) this.game.registerModelShadow(mesh);
        this.game.inventorySystem.harvestableObjects.push({ mesh, type: 'tree', resourceId });
    }

    createRock(x, y, z, resourceId) {
        if (this.harvestedIds.has(resourceId) || (this._only && !this._only.has(resourceId))) return;
        const seed = Math.floor(x * 83492791) ^ Math.floor(z * 2971215073);
        const mesh = this.models().spawn('rock', seed);
        mesh.position.set(x, y, z);
        mesh.rotation.y = (seed % 360) * Math.PI / 180;
        settle(mesh);
        this.game.inventorySystem.harvestableObjects.push({ mesh, type: 'rock', resourceId });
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
    // The colours of a chunk's four blades of grass: its region's, or the
    // season's where the season changes them.
    coverColors(chunkX, chunkZ) {
        const region = REGIONS[regionAt(chunkX * this.chunkSize, chunkZ * this.chunkSize)];
        const greens = this.game?.seasons?.look.grass[region.id] || region.grass, colors = [];
        for (let i = 0; i < 4; i++) for (let n = 0; n < 3; n++) colors.push(...greens[i], 1);
        return colors;
    }

    createGroundCover(chunkX, chunkZ) {
        const random = seededRandom((Math.imul(chunkX, 1013904223) ^ Math.imul(chunkZ, 1664525) ^ 0x5144) | 0);
        const mesh = new BABYLON.Mesh(`groundcover_${chunkX}_${chunkZ}`, this.scene);
        const positions = [], indices = [];
        // Each chunk's ground cover takes the colours and thickness of its region.
        const region = REGIONS[regionAt(chunkX * this.chunkSize, chunkZ * this.chunkSize)];
        const colors = this.coverColors(chunkX, chunkZ);
        for (let i = 0; i < 4; i++) {
            const angle = i * Math.PI / 2;
            const dx = Math.cos(angle), dz = Math.sin(angle);
            const o = positions.length / 3;
            positions.push(-dz * .16, 0, dx * .16, dz * .16, 0, -dx * .16, dx * .10, .50 + (i % 2) * .15, dz * .10);
            indices.push(o, o+1, o+2);
        }
        const data = new BABYLON.VertexData();
        data.positions = positions; data.indices = indices; data.colors = colors;
        data.normals = []; BABYLON.VertexData.ComputeNormals(positions, indices, data.normals);
        data.applyToMesh(mesh);
        mesh.material = this.grassMaterial;
        mesh.isPickable = false;
        mesh.checkCollisions = false;
        mesh.receiveShadows = false;

        const matrices = [];
        const x0 = chunkX * this.chunkSize - this.chunkSize / 2;
        const z0 = chunkZ * this.chunkSize - this.chunkSize / 2;
        const scale = new BABYLON.Vector3(), pos = new BABYLON.Vector3();
        for (let i = 0; i < 95; i++) {
            const x = x0 + random() * this.chunkSize;
            const z = z0 + random() * this.chunkSize;
            if (this.isWithinSpawnArea(x, z) || this.isShore(x, z) || this.game.explorationSystem?.isClearing(x, z)) continue;
            const size = .65 + random() * 1.2;
            // Sparse where little grows, and thinner still on lower graphics settings.
            const keep = Math.min(1, region.tufts) * (this.coverScale ?? 1);
            if (keep < 1 && (i % 20) / 20 >= keep) continue;
            scale.set(size, size * (region.tufts > 1 ? 1.5 : 1), size);
            pos.set(x, this.getPerlinHeight(x, z) + .04, z);
            const m = BABYLON.Matrix.Compose(scale, BABYLON.Quaternion.RotationAxis(BABYLON.Axis.Y, random() * Math.PI * 2), pos);
            matrices.push(...m.m);
        }
        if (matrices.length) mesh.thinInstanceSetBuffer('matrix', new Float32Array(matrices), 16, true);
        else mesh.setEnabled(false);
        return mesh;
    }

}
