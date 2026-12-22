import { highlands } from './highlands.js';
import { stockade } from './stockade.js';
import { timber } from './timber.js';
import { hearth } from './hearth.js';

// The preview and each built copy can share the same GPU buffers.
// Babylon releases a geometry when its last mesh streams out.
const byScene = new WeakMap();
export function campMesh(scene, kind) {
    let geometries = byScene.get(scene);
    if (!geometries) byScene.set(scene, geometries = new Map());
    const mesh = new BABYLON.Mesh(kind, scene);
    const existing = geometries.get(kind);
    if (existing && !existing.isDisposed()) {
        existing.applyToMesh(mesh);
    } else {
        const data=paintedData(kind);
        data.applyToMesh(mesh);
        geometries.set(kind, mesh.geometry);
    }
    mesh.isPickable = false;
    return mesh;
}

// Keep the original walkable surfaces and obstacle shapes under the artwork.
// A child follows rotation, enablement and disposal of its visible parent.
export function keepCollision(mesh, hull) {
    hull.name = mesh.name + '-collision';
    hull.parent = mesh;
    hull.isVisible = false;
    hull.isPickable = false;
    hull.checkCollisions = true;
    hull.material = mesh.material;
    hull.computeWorldMatrix(true);
}

export function paintedData(kind) {
    const {p,f,c} = hearth[kind] ?? timber[kind] ?? stockade[kind] ?? highlands[kind];
    const data = new BABYLON.VertexData();
    // Facets keep their own normals and paint along hard edges.
    data.positions = new Float32Array(3*f.length);
    data.normals = new Float32Array(3*f.length);
    data.colors = new Float32Array(4*f.length);
    data.indices = new Uint16Array(f.length);
    for (let i=0; i<f.length; i++) {
        const v = f[i]*3, face = i-i%3;
        data.indices[i] = i;
        for (let k=0; k<3; k++) {
            data.positions[i*3+k] = p[v+k]/10000;
            data.colors[i*4+k] = c[face+k]/255;
        }
        data.colors[i*4+3] = 1;
    }
    BABYLON.VertexData.ComputeNormals(data.positions, data.indices, data.normals);
    return data;
}
