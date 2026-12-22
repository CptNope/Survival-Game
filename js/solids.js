// What stands in the player's way out in the open: trunks, boulders, ore and
// cactus, each as a circle on the ground with a height. Pure maths.
//
// These used to be solid as drawn, boughs and all, against a player a metre
// wide: a pine stopped you two paces short of its trunk, and every step was
// tested against every triangle of every tree nearby. A circle is what a
// trunk is, costs almost nothing, and lets you slide round it.

// The player's own radius, and how far their eyes are above their feet.
export const BODY = .45;
export const EYE = 2;

// radius: of the obstacle itself, at a model's natural size. top: how high it
// stands. Clear its top (a jump, or flight) and it is no obstacle.
export const SOLIDS = Object.freeze({
    tree: {radius: .32, top: 6},      // The trunk only. Boughs brush past.
    rock: {radius: 1.1, top: 1.4},
    ore: {radius: .85, top: 1.35},
    cactus: {radius: .5, top: 2.2}
});

export const isSolid = type => Object.hasOwn(SOLIDS, type);
// Further off than this, nothing here can be touching the player.
const FAR = 3;

// How close the player's centre may come to an object of this type and size.
export function standOff(type, scale = 1, body = BODY) {
    const solid = SOLIDS[type];
    return solid ? solid.radius * (scale > 0 ? scale : 1) + body : 0;
}

// Move `point` ({x, z}, changed in place) out of anything it is standing in.
// `feet` is the height of the player's feet. `objects` are the world's placed
// things: {type, mesh: {position, scaling, isPickable}}. Returns true if the
// point had to move.
export function clearOf(point, feet, objects, body = BODY) {
    if (!point || !objects) return false;
    let moved = false;
    // Further passes settle the corner between things standing together.
    for (let pass = 0; pass < 4; pass++) {
        let hit = false;
        for (const obj of objects) {
            const mesh = obj.mesh, at = mesh?.position;
            if (!at) continue;
            // Nearly everything is nowhere near: two subtractions settle it.
            const dx = point.x - at.x, dz = point.z - at.z;
            if (dx > FAR || dx < -FAR || dz > FAR || dz < -FAR) continue;
            const solid = SOLIDS[obj.type];
            // A felled tree is on its way down and out: nothing to bump into.
            if (!solid || mesh.isPickable === false) continue;
            const scale = mesh.scaling?.x > 0 ? mesh.scaling.x : 1, reach = solid.radius * scale + body;
            if (dx >= reach || dx <= -reach || dz >= reach || dz <= -reach) continue;
            if (feet >= at.y + solid.top * scale) continue;
            // (A hair inside the line counts as on it, or a player leaning on
            // a trunk would be nudged a millionth of a pace every frame.)
            const square = dx * dx + dz * dz, edge = reach - 1e-6;
            if (square >= edge * edge) continue;
            const distance = Math.sqrt(square);
            // Dead centre has no way out to prefer: take east.
            if (distance < 1e-6) point.x = at.x + reach;
            else { point.x = at.x + dx / distance * reach; point.z = at.z + dz / distance * reach; }
            hit = moved = true;
        }
        if (!hit) break;
    }
    return moved;
}

// For aiming: only things near enough to matter are worth a ray. `origin` is
// where the ray starts and `reach` how far it goes. Without this a ray is
// tested against every mesh in the country, most of them a long way off.
export function withinReach(origin, reach, direction) {
    // A frozen field object must overlap the finite sight line's world
    // bounds. Reject misses before Babylon constructs an inverse transform
    // and tests the model. Leave moving actors and other picks unchanged.
    const dx=(direction?.x ?? 0)*reach, dy=(direction?.y ?? 0)*reach, dz=(direction?.z ?? 0)*reach;
    const pad=.01;
    const x0=origin.x+Math.min(0,dx)-pad,x1=origin.x+Math.max(0,dx)+pad;
    const y0=origin.y+Math.min(0,dy)-pad,y1=origin.y+Math.max(0,dy)+pad;
    const z0=origin.z+Math.min(0,dz)-pad,z1=origin.z+Math.max(0,dz)+pad;
    return mesh => {
        if (!mesh.isPickable) return false;
        const bounds=mesh.getBoundingInfo?.();
        if(direction && mesh.homeChunk && mesh.isWorldMatrixFrozen && bounds?.boundingBox){
            const {minimumWorld:lo,maximumWorld:hi}=bounds.boundingBox;
            if(lo.x>x1 || hi.x<x0 || lo.z>z1 || hi.z<z0 || lo.y>y1 || hi.y<y0)return false;
        }
        if(!mesh.isVisible || !mesh.isEnabled())return false;
        const sphere = bounds?.boundingSphere;
        if (!sphere) return true;
        const centre = sphere.centerWorld, far = reach + sphere.radiusWorld;
        const dx = centre.x - origin.x, dy = centre.y - origin.y, dz = centre.z - origin.z;
        return dx * dx + dy * dy + dz * dz <= far * far;
    };
}

// A short aim ray crosses only a small fraction of a 40 x 40 height field.
// Babylon hands the submesh a local-space ray. Restrict its triangle loop
// to the rows and columns touched by the segment, in the original face order.
// There is still a single rendered submesh and the same exact triangle test.
export function boundGroundPicks(mesh,size,divisions) {
    const sub=mesh.subMeshes[0], count=divisions*divisions*6;
    if (!sub || sub.indexStart!==0 || sub.indexCount!==count || mesh.subMeshes.length!==1) return;
    const original=sub.intersects, scale=divisions/size, half=divisions*.5;
    sub.intersects=function(ray,points,indices,first,predicate) {
        if (predicate || !(ray.length<=size) || this.indexCount!==count || mesh.material?.fillMode!==0)
            return original.call(this,ray,points,indices,first,predicate);
        const a=half+ray.origin.x*scale, b=half-ray.origin.z*scale;
        const x=a+ray.direction.x*ray.length*scale, z=b-ray.direction.z*ray.length*scale;
        // Include a guard cell for floating point rounding at shared edges.
        const left=Math.max(0,Math.floor(Math.min(a,x))-1);
        const right=Math.min(divisions-1,Math.floor(Math.max(a,x))+1);
        const top=Math.max(0,Math.floor(Math.min(b,z))-1);
        const bottom=Math.min(divisions-1,Math.floor(Math.max(b,z))+1);
        let best=null;
        for(let row=top;row<=bottom;row++){
            const end=6*(row*divisions+right+1);
            for(let k=6*(row*divisions+left);k<end;k+=3){
                const hit=ray.intersectsTriangle(points[indices[k]],points[indices[k+1]],points[indices[k+2]]);
                if(hit && (!best || hit.distance<best.distance)){
                    hit.faceId=k/3;
                    if(first) return hit;
                    best=hit;
                }
            }
        }
        return best;
    };
}
