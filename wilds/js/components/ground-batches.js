// Draw the visible tiles in one call per material. The original meshes still
// own picking, culling bounds, seasonal paint and chunk lifetime. Only the
// renderer sees these batches. Nothing is merged in the simulation.
function displayMesh(scene,name,material) {
    const m=new BABYLON.Mesh(name,scene);
    m.material=material;
    m.isPickable=false;
    m.isVisible=false;
    m.alwaysSelectAsActiveMesh=true; // Each member already passed its own frustum check.
    m.doNotSyncBoundingInfo=true;
    m.renderBatch=true;
    m.freezeWorldMatrix();
    return m;
}

// Keep every tile's indices resident. Consecutive visible slots share one
// range. WebGL offsets are bytes, while the counts are 16-bit indices.
export function tileRanges(mask,faces,counts,offsets) {
    let i=0,n=0;
    while(mask){
        while(!(mask&1)){i++;mask>>>=1}
        const start=i;
        while(mask&1){i++;mask>>>=1}
        offsets[n]=start*faces*2;
        counts[n++]=(i-start)*faces;
    }
    return n;
}

function multiDraw(engine){
    if(engine?.webGLVersion!==2 || engine.isWebGPU || !engine._gl?.getExtension ||
       !engine.applyStates || !engine._reportDrawCall)return null;
    return engine._gl.getExtension('WEBGL_multi_draw');
}

function drawTiles(sub,mode,instances){
    const batch=this.groundBatch,engine=batch.engine;
    if(!batch.useRanges || mode!==0 || instances || engine._uintIndicesCurrentlySet)
        return BABYLON.Mesh.prototype._draw.call(this,sub,mode,instances);
    const gl=engine._gl;
    engine.applyStates();
    engine._reportDrawCall();
    batch.multi.multiDrawElementsWEBGL(gl.TRIANGLES,batch.counts,0,gl.UNSIGNED_SHORT,batch.offsets,0,batch.ranges);
    return this;
}

// Fixed slots keep vertices on the GPU when the camera turns. Change only
// the list of triangles when tiles enter or leave the view.
export class GroundBatch {
    constructor(tile,capacity) {
        const scene=tile.getScene(), count=tile.getTotalVertices(), indices=tile.getIndices();
        this.mesh=displayMesh(scene,tile.receiveShadows?'near-ground':'far-ground',tile.material);
        this.mesh.receiveShadows=tile.receiveShadows;
        this.slots=[];
        this.free=[];
        this.count=count;
        this.visible=0;
        for(let i=capacity-1;i>=0;i--){
            const faces=new Uint16Array(indices.length);
            for(let j=0;j<indices.length;j++) faces[j]=indices[j]+i*count;
            this.slots[i]={faces,bit:1<<i};
            this.free.push(this.slots[i]);
        }
        this.positions=new Float32Array(count*3);
        this.indices=new Uint16Array(capacity*indices.length);
        const uv=new Float32Array(capacity*count*2);
        for(let i=0;i<capacity;i++)uv.set(tile.getVerticesData('uv'),i*count*2);
        this.mesh.setVerticesData('uv',uv);
        for(const kind of ['position','normal','color'])
            this.mesh.setVerticesData(kind,new Float32Array(capacity*count*(kind==='color'?4:3)),true);
        this.engine=scene.getEngine();
        this.multi=multiDraw(this.engine);
        this.faces=indices.length;
        if(this.multi){
            this.counts=new Int32Array(capacity);
            this.offsets=new Int32Array(capacity);
            this.mesh.groundBatch=this;
            this.mesh._draw=drawTiles;
            for(let i=0;i<capacity;i++)this.indices.set(this.slots[i].faces,i*this.faces);
        }
        this.mesh.setIndices(this.indices,null,true);
        // These display meshes never participate in picking. The CPU-side
        // index array stays at full capacity. The fallback packs the visible
        // prefix on demand. Keep the submesh and its shader bindings
        // alive when the number of visible tiles changes.
        // Partial buffer updates don't keep CPU copies in Babylon.
        const engine=scene.getEngine();
        const observer=engine.onContextRestoredObservable.add(()=>{
            if(this.multi)this.multi=multiDraw(engine);
            this.useRanges=false;
            for(const slot of this.slots) if(slot.tile)this.upload(slot.tile);
            this.previous=-1;
        });
        this.mesh.onDisposeObservable.add(()=>engine.onContextRestoredObservable.remove(observer));
    }

    add(tile) {
        const slot=this.free.pop();
        if(!slot)return; // A temporary overflow draws normally.
        tile.groundSlot=slot;
        slot.tile=tile;
        slot.start=this.slots.indexOf(slot)*this.count;
        this.upload(tile);
        tile.onDisposeObservable.add(()=>{
            slot.tile=null;
            this.free.push(slot);
        });
    }

    upload(tile) {
        const start=tile.groundSlot.start, p=tile.getVerticesData('position'), world=this.positions;
        const {x,y,z}=tile.position;
        for(let i=0;i<p.length;i+=3){
            world[i]=x+p[i];world[i+1]=y+p[i+1];world[i+2]=z+p[i+2];
        }
        this.mesh.getVertexBuffer('position').updateDirectly(world,start*3);
        this.mesh.getVertexBuffer('normal').updateDirectly(tile.getVerticesData('normal'),start*3);
        this.paint(tile);
    }

    paint(tile) {
        if(tile.groundSlot)this.mesh.getVertexBuffer('color').updateDirectly(tile.getVerticesData('color'),tile.groundSlot.start*4);
    }

    finish(data,count) {
        const mask=this.visible;
        this.visible=0;
        this.mesh.isVisible=!!mask;
        if(!mask)return count;
        const ranges=!!this.multi && !this.mesh.getScene().forceWireframe &&
            !this.mesh.getScene().forcePointsCloud && this.mesh.material.fillMode===0;
        if(ranges){
            if(!this.useRanges){
                // A fallback pass may have overwritten the index prefix.
                if(this.previous!==undefined){
                    for(let i=0;i<this.slots.length;i++)this.indices.set(this.slots[i].faces,i*this.faces);
                    this.engine.updateDynamicIndexBuffer(this.mesh.geometry.getIndexBuffer(),this.indices);
                }
            }
            if(!this.useRanges || mask!==this.previous){
                this.ranges=tileRanges(mask,this.faces,this.counts,this.offsets);
                let total=0;
                for(let i=0;i<this.ranges;i++)total+=this.counts[i];
                this.mesh.subMeshes[0].indexCount=total;
                this.previous=mask;
            }
        }else if(this.useRanges || mask!==this.previous){
            let n=0;
            for(const slot of this.slots)if(mask&slot.bit){
                this.indices.set(slot.faces,n);
                n+=slot.faces.length;
            }
            const buffer=this.mesh.geometry?.getIndexBuffer();
            if(buffer && this.engine?.updateDynamicIndexBuffer){
                this.engine.updateDynamicIndexBuffer(buffer,this.indices.subarray(0,n));
                this.mesh.subMeshes[0].indexCount=n;
            }else this.mesh.updateIndices(this.indices.subarray(0,n));
            this.previous=mask;
        }
        this.useRanges=ranges;
        data[count++]=this.mesh;
        return count;
    }
}

// The blades in one region and season have identical vertex colors. Reuse
// their exact world matrices, including the selected graphics density.
export class GrassBatch {
    constructor(tile) {
        this.mesh=displayMesh(tile.getScene(),'grass-field',tile.material);
        BABYLON.VertexData.ExtractFromMesh(tile,true,true).applyToMesh(this.mesh);
        this.tiles=[];
        this.used=0;
        this.dirtyFrom=0;
        this.buffer=new Float32Array(32*152*16);
        this.mesh.thinInstanceSetBuffer('matrix',this.buffer,16,false);
        const engine=tile.getScene().getEngine();
        const observer=engine.onContextRestoredObservable.add(()=>this.dirtyFrom=0);
        this.mesh.onDisposeObservable.add(()=>engine.onContextRestoredObservable.remove(observer));
    }
    include(tile) {
        if(this.tiles[this.used]!==tile && this.used<this.dirtyFrom)this.dirtyFrom=this.used;
        this.tiles[this.used++]=tile;
    }
    finish(data,count) {
        if(!this.used){
            this.mesh.isVisible=false;
            this.tiles.length=0;
            return count;
        }
        if(this.dirtyFrom<this.used || this.used!==this.tiles.length){
            this.tiles.length=this.used;
            // Tile lengths vary. The prefix before the first change is
            // still resident at exactly the right offsets, even on shrink.
            let offset=0, start=0;
            for(let i=0;i<this.used;i++){
                const matrices=this.tiles[i].grassMatrices;
                if(i<this.dirtyFrom)start+=matrices.length;
                else this.buffer.set(matrices,offset);
                offset+=matrices.length;
            }
            this.mesh.thinInstanceCount=offset/16;
            if(offset>start){
                if(this.mesh.thinInstancePartialBufferUpdate)
                    this.mesh.thinInstancePartialBufferUpdate('matrix',(offset-start)/16,start/16);
                else this.mesh.thinInstanceBufferUpdated('matrix');
            }
            this.dirtyFrom=Infinity;
        }
        this.mesh.isVisible=true;
        data[count++]=this.mesh;
        this.used=0;
        return count;
    }
}

// Only used by opaque field batches. They all have an identity world matrix,
// the same lighting and no per-mesh uniforms. In WebGL a consecutive draw
// can keep the previous binding. Always bind again on a new pass or effect.
export function fieldMaterial(scene) {
    const material=new BABYLON.StandardMaterial('field',scene);
    material.specularColor=BABYLON.Color3.Black();
    if(scene.getEngine().isWebGPU || !scene.isCachedMaterialInvalid)return material;
    const bind=material.bindForSubMesh;
    let pass=-1;
    material.bindForSubMesh=function(world,mesh,sub){
        const id=scene.getRenderId();
        if(pass===id && !scene.isCachedMaterialInvalid(this,sub.effect,mesh.visibility))return;
        bind.call(this,world,mesh,sub);
        pass=id;
    };
    return material;
}

// The field variants have identical attributes, material, identity world
// matrix and lights. Let Babylon prepare that state once for this pass.
// Each variant still binds its own geometry and exact thin-instance buffer.
// Keep the camera and shadow lists separate because they use different
// frusta. Fall back to normal mesh submission outside the bundled WebGL path.
export class FieldPass {
    constructor(scene){
        this.meshes=[];
        const engine=scene.getEngine();
        this.enabled=engine.webGLVersion===2 && !engine.isWebGPU &&
            typeof BABYLON.Mesh.prototype._renderWithThinInstances==='function';
    }

    finish(groups,data,count){
        const meshes=this.meshes;
        let n=0;
        for(const group of groups)n=group.finish(meshes,n);
        meshes.length=n;
        if(!n)return count;
        const first=meshes[0],scene=first.getScene();
        if(!this.enabled || scene.forceWireframe || scene.forcePointsCloud || scene.needsPreviousWorldMatrices){
            for(let i=0;i<n;i++)data[count++]=meshes[i];
            meshes.length=0;
            return count;
        }
        if(!first.fieldPass){
            first.fieldPass=this;
            first._renderWithThinInstances=drawField;
        }
        data[count++]=first;
        return count;
    }
}

function drawField(sub,mode,effect,engine){
    const draw=BABYLON.Mesh.prototype._renderWithThinInstances;
    draw.call(this,sub,mode,effect,engine);
    const meshes=this.fieldPass.meshes;
    if(meshes[0]!==this)return;
    for(let i=1;i<meshes.length;i++){
        const mesh=meshes[i];
        draw.call(mesh,mesh.subMeshes[0],mode,effect,engine);
    }
}

// The trees and plants keep their ordinary instances for picking, shadows,
// and hit reactions. For the main pass, upload the visible frozen transforms
// only when their membership changes. Moving or falling props render normally.
export class PropBatch {
    constructor(source,material) {
        this.mesh=displayMesh(source.getScene(),'field-'+source.name,material);
        const data=BABYLON.VertexData.ExtractFromMesh(source);
        data.applyToMesh(this.mesh,!!source.metadata.foliage);
        this.mesh.receiveShadows=source.receiveShadows;
        this.members=[];
        this.used=0;
        this.buffer=new Float32Array(16*32);
        this.mesh.thinInstanceSetBuffer('matrix',this.buffer,16,false);
        const engine=source.getScene().getEngine();
        const observer=engine.onContextRestoredObservable.add(()=>this.changed=true);
        this.mesh.onDisposeObservable.add(()=>engine.onContextRestoredObservable.remove(observer));
    }

    include(mesh) {
        const i=this.used++;
        if(this.members[i]!==mesh){
            this.members[i]=mesh;
            this.changed=true;
        }
    }

    finish(data,count) {
        const m=this.mesh,n=this.used;
        m.isVisible=n>0;
        this.members.length=n;
        if(!n)return count;
        if(this.changed){
            if(n*16>this.buffer.length){
                this.buffer=new Float32Array(n*32);
                m.thinInstanceSetBuffer('matrix',this.buffer,16,false);
            }
            for(let i=0;i<n;i++)this.members[i].getWorldMatrix().copyToArray(this.buffer,16*i);
            m.thinInstanceCount=n;
            m.thinInstanceBufferUpdated('matrix');
            this.changed=false;
        }else if(m.thinInstanceCount!==n)m.thinInstanceCount=n;
        data[count++]=m;
        this.used=0;
        return count;
    }
}
