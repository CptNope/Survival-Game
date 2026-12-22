// Deer, rabbits and wolves are built once per look and copied after that.
// Putting one together from its twenty-odd shapes takes most of a frame on a
// phone, and one wanders in every few seconds. A copy shares the original's
// geometry and materials and costs a fraction of that. (Nothing tints or
// fades one of these three by its material; an alpha wolf, which is tinted,
// is built on its own.)
import { animalRig, warmWoodland, createDeerModel, createRabbitModel, createWolfModel } from './wilderness.js';

// How many different-looking originals each kind has.
export const LOOKS = 3;
const BUILD = {deer: createDeerModel, rabbit: createRabbitModel, wolf: createWolfModel};

export class Herd {
    constructor(scene) {
        this.scene = scene;
        this.originals = new Map();
    }

    has(kind) { return Object.hasOwn(BUILD, kind); }

    // The hidden original that copies of (kind, look) are made from.
    original(kind, look) {
        const key = kind + ':' + look;
        if (this.originals.has(key)) return this.originals.get(key);
        const model = BUILD[kind](this.scene, 101 + look * 7919);
        // Never drawn, aimed at or bumped into itself.
        model.mesh.setEnabled(false);
        this.originals.set(key, model);
        return model;
    }

    // Build every original now (during loading) rather than mid-stride.
    warm(kinds = Object.keys(BUILD)) {
        warmWoodland();
        for (const kind of kinds) for (let look = 0; look < LOOKS; look++) this.original(kind, look);
    }

    // A new animal: {mesh, legs}, as the builders themselves return.
    spawn(kind, seed) {
        const whole = Math.abs(Math.floor(seed)) || 0, original = this.original(kind, whole % LOOKS);
        // A herd member is one skinned mesh. Rebuild just its private pose
        // instead of cloning the whole Babylon node and skeleton hierarchy.
        const mesh = new BABYLON.Mesh(original.mesh.name,this.scene);
        original.mesh.geometry.applyToMesh(mesh);
        mesh.material=original.mesh.material;
        mesh.numBoneInfluencers=original.mesh.numBoneInfluencers;
        // A copy shares its original's materials as well as its shape. The
        // game removes a dead animal with dispose(false, true), which would
        // throw those shared materials away with it; a copy never does.
        const dispose = mesh.dispose;
        mesh.dispose = function (doNotRecurse) { return dispose.call(this, doNotRecurse, false); };
        if (original.mesh.skeleton) {
            const rig = animalRig(this.scene,kind);
            mesh.skeleton = rig;
            mesh.onDisposeObservable.add(() => rig.dispose());
        }
        const legs = mesh.skeleton?.bones.slice(1,5) ?? [];
        mesh.metadata = {...original.mesh.metadata};
        return {mesh, legs};
    }

    dispose() {
        for (const model of this.originals.values()) model.mesh.dispose(false, true);
        this.originals.clear();
    }
}
