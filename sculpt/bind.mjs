import {createRequire} from 'node:module';
import {writeFileSync} from 'node:fs';
import {createWolfModel} from '../wilds/js/models/wilderness.js';
import {createChestModel} from '../wilds/js/models/creatures.js';
const B = globalThis.BABYLON = createRequire(import.meta.url)('../wilds/vendor/babylon.js');
const scene = new B.Scene(new B.NullEngine());
const wolf = createWolfModel(scene,21).mesh;
const chest = createChestModel(scene,true);
function bind(mesh) {
    const positions = mesh.getVerticesData('position'), colors = mesh.getVerticesData('color');
    const joints = mesh.getVerticesData('matricesIndices'), indices = mesh.getIndices();
    const parts = {};
    for (let i=0;i<indices.length;i+=3) {
        const v = indices[i];
        const key = joints ? joints[4*v] : +(v*3 >= mesh.metadata.hinge.first);
        const piece = parts[key] ??= {vertices:[], colours:[]};
        for (const vertex of indices.slice(i,i+3)) {
            const [x,y,z] = positions.slice(vertex*3,vertex*3+3);
            piece.vertices.push([-x,-z,y]);
        }
        piece.colours.push(Array.from(colors.slice(v*4,v*4+4)));
    }
    return parts;
}
writeFileSync(new URL('bind.json',import.meta.url),JSON.stringify({wolf:bind(wolf), chest:bind(chest)}));
