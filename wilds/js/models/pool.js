// World props are drawn as instances of a few shared models. Building a tree
// from scratch takes milliseconds; placing an instance of one takes almost
// nothing and lets the GPU draw every copy in one call. Each kind has a
// handful of variants, and every instance gets its own turn and size, so a
// forest still looks hand-planted.
import { createTreeModel, createRockModel, createOreModel, createPlantModel, prepareFieldData, tintFoliage } from './wilderness.js';

export const VARIANTS = Object.freeze({
    pine: 6, oak: 5, snowpine: 4, bogtree: 4, deadwood: 3,
    rock: 6, ore: 3, fiber: 3, herb: 3, berry: 3, cactus: 3, mushroom: 3
});
const TREES = new Set(['pine', 'oak', 'snowpine', 'bogtree', 'deadwood']);
const sourceSeed=(kind,variant)=>7919*(variant+1)+kind.length*131;

export function modelVariant(kind, seed) {
    return (Math.abs(Math.floor(seed)) || 0) % (VARIANTS[kind] || 3);
}

export class ModelPool {
    constructor(scene) {
        this.scene = scene;
        this.sources = new Map();
        this.prepared = new Map();
        this.spawned = 0;
        // How the season colours leaves: (kind, index, base) => colour.
        this.tint = null;
    }

    // A new season: every tree model, and so every copy of it, changes colour.
    retint(tint) {
        this.tint = tint;
        let changed = 0;
        for (const [key, mesh] of this.sources) {
            const kind = key.split(':')[0];
            if (TREES.has(kind) && tint && tintFoliage(mesh, kind, tint)) {
                if(mesh.propGroup)mesh.propGroup.mesh.updateVerticesData('color',mesh.getVerticesData('color'));
                changed++;
            }
        }
        return changed;
    }

    // Prepare only CPU arrays while loading. No extra meshes, materials or
    // GPU uploads until a chunk actually calls for the variant.
    prepareFrontier() {
        for(const kind of ['snowpine','bogtree','deadwood','mushroom','cactus']){
            for(let i=0;i<VARIANTS[kind];i++){
                const key=kind+':'+i;
                if(!this.sources.has(key) && !this.prepared.has(key))
                    this.prepared.set(key,prepareFieldData(sourceSeed(kind,i),kind));
            }
        }
    }

    // The hidden original that instances of (kind, variant) are drawn from.
    source(kind, variant) {
        const key = kind + ':' + variant;
        if (this.sources.has(key)) return this.sources.get(key);
        const seed=sourceSeed(kind,variant), prepared=this.prepared.get(key);
        const mesh = TREES.has(kind) ? createTreeModel(this.scene, seed, kind,prepared)
            : kind === 'rock' ? createRockModel(this.scene, seed)
            : kind === 'ore' ? createOreModel(this.scene, seed)
            : createPlantModel(this.scene, seed, kind,prepared);
        this.prepared.delete(key);
        // The original itself is never seen, picked or bumped into.
        mesh.metadata = {...mesh.metadata, collides: Boolean(mesh.checkCollisions), pooled: true};
        mesh.isVisible = false;
        mesh.isPickable = false;
        mesh.checkCollisions = false;
        mesh.receiveShadows = true;
        mesh.alwaysSelectAsActiveMesh = false;
        if (this.tint && TREES.has(kind)) tintFoliage(mesh, kind, this.tint);
        this.sources.set(key, mesh);
        return mesh;
    }

    // A placed copy. `seed` picks the variant and the copy's size.
    spawn(kind, seed) {
        const whole = Math.abs(Math.floor(seed)) || 0;
        const source = this.source(kind, modelVariant(kind,seed));
        const mesh = source.createInstance(`${kind}-${this.spawned++}`);
        mesh.metadata = {model: source.metadata.model};
        mesh.isPickable = true;
        // What is solid is a circle round the trunk (see solids.js), not the
        // drawn shape: testing every triangle of every tree cost a great deal.
        mesh.checkCollisions = false;
        mesh.scaling.setAll(.88 + ((whole >>> 4) % 100) / 100 * .28);
        // The game removes a gathered node with dispose(false, true), which on
        // a copy would also throw away the material every other copy shares.
        const dispose = mesh.dispose;
        mesh.dispose = function (doNotRecurse) { return dispose.call(this, doNotRecurse, false); };
        return mesh;
    }

    dispose() {
        this.prepared.clear();
        for (const mesh of this.sources.values()) mesh.dispose(false, true);
        this.sources.clear();
    }
}
