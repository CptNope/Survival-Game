import {test} from 'node:test';
import {createRequire} from 'node:module';
import {createHash} from 'node:crypto';

import assert from 'node:assert/strict';

const B = globalThis.BABYLON = createRequire(import.meta.url)('../wilds/vendor/babylon.js');
const reference = '../../pace2/wilds/js/';
const current = '../wilds/js/';
const route = Array.from({length:128}, (_,i) => i<16 ? [i%4-2,(i>>2)-2] : [i%29-14, (i*11)%47-23]);
async function world(path) {
    const [{TerrainSystem},{ExplorationSystem},{PoiSystem},{seasonLook}] = await Promise.all(
        ['components/terrain.js','components/exploration.js','components/pois.js','seasons.js'].map(name=>import(path+name)));
    const engine = new B.NullEngine(),scene = new B.Scene(engine);
    const game={scene,inventorySystem:{harvestableObjects:[]},registerModelShadow(){},seasons:{look:seasonLook(1)}};
    game.pois = new PoiSystem(game);
    game.explorationSystem = new ExplorationSystem(game);
    class Terrain extends TerrainSystem {
        setupSharedMaterials() {
            this.terrainMaterial=this.grassMaterial=this.waterMaterial=new B.StandardMaterial('test',scene);
        }
        generateInitialChunks() { this.createFlatSpawnArea(); }
    }
    const terrain=game.terrainSystem=new Terrain(game);
    game.explorationSystem.attachWorld(terrain);
    return {game,terrain,engine,seasonLook};
}
function exercise({game,terrain,seasonLook},streamed) {
    const h=createHash('sha256');
    const hash=data=>h.update(JSON.stringify(data));
    let prepared=0;
    for (const [x,z] of route) {
        const key=x+','+z;
        game.seasons.look=seasonLook(1+Math.abs(x+z)%24);
        terrain.coverScale=[1,.75,.45][Math.abs(z)%3];
        terrain.currentChunkX=x; terrain.currentChunkZ=z;
        if(streamed){
            terrain.queueChunk(x,z);
            let turns=0;
            do {
                const count=terrain.models().sources.size;
                assert.ok(terrain.processChunkQueue(0));
                assert.ok(++turns<40);
                const added=terrain.models().sources.size-count;
                assert.ok(added<=1);
                if(added)assert.equal(game.inventorySystem.harvestableObjects.length,0);
                prepared+=added;
            }while(terrain.building);
        }else terrain.generateChunk(x,z);
        const c=terrain.chunkMap.get(key);
        assert.ok(!c.pending && c.objects.every(o=>o.mesh.homeChunk===c));
        assert.equal(c.objects.length,game.inventorySystem.harvestableObjects.length);
        {
            hash(c.objects.map(o=>[o.resourceId,o.type,o.mesh.sourceMesh.name,o.mesh.position.asArray(),o.mesh.scaling.asArray(),o.mesh.rotation.y]));
            for (const m of [c.mesh,c.groundCover,...c.landmarks,...c.water]) {
                hash(m.position.asArray());
                for (const kind of ['position','normal','color']) hash(Array.from(m.getVerticesData(kind)??[]));
                hash(Array.from(m.getIndices()));
            }
            hash(Array.from(c.groundCover._thinInstanceDataStorage.matrixData??[]));
            hash(c.groundCover.isEnabled());
        }
        game.seasons.look=seasonLook(17);
        terrain.recolorChunk(c);
        // Compare the shader inputs after WebGL's float32 conversion.
        hash(Array.from(Float32Array.from(c.mesh.getVerticesData('color'))));
        terrain.unloadChunk(key);
    }
    assert.equal(game.inventorySystem.harvestableObjects.length,0);
    assert.equal(terrain.chunkMap.size,0);
    if(streamed)assert.ok(prepared>=3);
    terrain.currentChunkX=terrain.currentChunkZ=0;
    while(terrain.extendHorizon()){}
    assert.equal(terrain.horizon.size,25);
    for(const {mesh} of terrain.horizon.values()){
        for(const key of ['position','color','normal'])hash(Array.from(mesh.getVerticesData(key)));
    }
    return h.digest('hex');
}
test('Pace 2 and streamed terrain match across 128 chunks and 25 distant tiles',async()=>{
    const a=await world(reference),b=await world(current);
    try{
        const previous=exercise(a,false),next=exercise(b,true);
        assert.equal(next,previous);
    }finally{a.engine.dispose();b.engine.dispose()}
});
import {ModelPool,VARIANTS} from '../wilds/js/models/pool.js';
import {seasonLook} from '../wilds/js/seasons.js';
import {SurvivalGame} from '../wilds/js/game.js';
import {UISystem} from '../wilds/js/components/ui.js';

test('preparing 17 frontier variants uses no meshes and consumes each buffer once',()=>{
    const engine=new B.NullEngine(),scene=new B.Scene(engine);
    const lazy=new ModelPool(scene),warm=new ModelPool(scene);
    try{
        warm.prepareFrontier();
        assert.equal(scene.meshes.length,0);
        assert.equal(warm.prepared.size,17);
        const ids=[...warm.prepared.keys()];
        for(const key of ids){
            const [kind,n]=key.split(':');
            assert.ok(+n<VARIANTS[kind]);
            const a=lazy.source(kind,+n),b=warm.source(kind,+n);
            assert.equal(b,warm.source(kind,+n));
            assert.ok(!warm.prepared.has(key));
            assert.deepEqual(a.getIndices(),b.getIndices());
            for(const k of ['position','normal','color'])assert.deepEqual(a.getVerticesData(k),b.getVerticesData(k));
            for(const day of [1,12,19,26]){
                const tint=seasonLook(day).foliage;
                warm.retint(tint);lazy.retint(tint);
                assert.deepEqual(a.getVerticesData('color'),b.getVerticesData('color'));
            }
        }
        assert.equal(warm.prepared.size,0);
        warm.prepareFrontier();
        assert.equal(warm.prepared.size,0);
    }finally{engine.dispose()}
});

test('the HUD cannot become due during a terrain step',t=>{
    globalThis.document={};
    t.after(()=>{delete globalThis.document});
    let loop,sampled,streamed=0,painted=0;
    const noop=()=>{};
    const ui={
        lastRefresh:performance.now(),
        refreshDue(now){sampled=now;return UISystem.prototype.refreshDue.call(this,now)},
        update(now){
            assert.equal(now,sampled);
            if(this.refreshDue(now))painted++;
        }
    };
    const game=Object.assign(Object.create(SurvivalGame.prototype),{
        engine:{runRenderLoop:fn=>loop=fn,getDeltaTime:()=>16},
        scene:{onBeforeRenderObservable:{add:noop},render:noop},
        viewSystem:{mode:'third'},lastDrawnMode:'third',uiSystem:ui,
        terrainSystem:{processChunkQueue:()=>streamed++},
        updateDayNightCycle:noop,weatherSystem:{update:noop},animalSystem:{update:noop},
        buildSystem:{defend:noop,update:noop},effects:{updateFires:noop}
    });
    game.setupGameLoop();loop();
    assert.equal(streamed,1);assert.equal(painted,0);
    ui.lastRefresh-=125;loop();
    assert.equal(streamed,1);assert.equal(painted,1);
});

test('depletion changes between planning and placement remain authoritative',async()=>{
    const w=await world(current),t=w.terrain;
    try{
        const plan=t.planChunk(0,0);
        const id=plan.nodes[0].resourceId;
        t.harvestedIds.add(id);
        t.populateChunk(0,0,null,plan);
        const list=w.game.inventorySystem.harvestableObjects;
        assert.ok(list.every(o=>o.resourceId!==id));
        t.harvestedIds.delete(id);
        t.populateChunk(0,0,new Set([id]));
        assert.equal(list.filter(o=>o.resourceId===id).length,1);
        assert.equal(list.length,plan.nodes.length);
    }finally{w.engine.dispose()}
});
import {withinReach} from '../wilds/js/solids.js';
import {withinReach as oldFilter} from '../../pace2/wilds/js/solids.js';

test('short and follow-camera rays keep the same nearest object and distance',async()=>{
    const w=await world(current),terrain=w.terrain,scene=w.game.scene;
    try{
        terrain.generateChunk(0,0);
        let hits=0,pruned=0;
        for(let i=0;i<360;i++){
            const o=new B.Vector3(12*Math.sin(i*.54),3+i%7,12*Math.cos(i*.83));
            const d=new B.Vector3(Math.sin(i),-.05-i%10*.14,Math.cos(i)).normalize();
            const ray=new B.Ray(o,d,i%2===0?5:16);
            const prev=oldFilter(o,ray.length),next=withinReach(o,ray.length,d);
            const a=scene.pickWithRay(ray,prev),b=scene.pickWithRay(ray,next);
            assert.equal(a.hit,b.hit);
            assert.equal(a.pickedMesh?.uniqueId,b.pickedMesh?.uniqueId);
            assert.equal(a.distance,b.distance);
            if(a.hit)hits++;
            for(const m of scene.meshes)if(prev(m)&&!next(m))pruned++;
        }
        assert.ok(hits>50 && pruned>200);
    }finally{w.engine.dispose()}
});

import {createPoiModel,createCacheModel} from '../wilds/js/models/pois.js';
import * as before from '../../pace2/wilds/js/models/pois.js';
import {poisNear} from '../wilds/js/pois.js';
import {LegendSystem} from '../wilds/js/components/legends.js';
import {LegendSystem as OriginalLegends} from '../../pace2/wilds/js/components/legends.js';
import {LEGEND_LIST} from '../wilds/js/legends.js';

test('assembled points of interest, caches and lairs preserve vertex attributes and collision hulls',()=>{
    const engine=new B.NullEngine(),scene=new B.Scene(engine);
    const compare=(a,b)=>{
        assert.equal(a.name,b.name);
        for(const attr of ['position','normal','color','index']){
            const get=m=>attr==='index'?m.getIndices():m.getVerticesData(attr);
            const left=get(a),right=get(b);
            assert.equal(left?.length,right?.length);
            for(let i=0;i<(left?.length||0);i++){
                if(left[i]!==right[i])assert.fail(a.name+' '+attr+' at '+i+' '+left[i]+' vs '+right[i]);
            }
        }
        const ca=a.getChildMeshes(),cb=b.getChildMeshes();
        assert.equal(ca.length,cb.length);
        ca.forEach((child,i)=>compare(child,cb[i]));
    };
    try{
        const types=new Set();
        for(const poi of poisNear(0,0,1200)){
            const type=poi.kind==='haven'?poi.region:poi.kind;
            if(types.has(type))continue;
            types.add(type);
            compare(before.createPoiModel(scene,poi),createPoiModel(scene,poi));
        }
        assert.ok(types.size>=8);
        compare(before.createCacheModel(scene,317),createCacheModel(scene,317));
        const game={scene,playerSystem:{camera:{position:{}},isDead:true},terrainSystem:{getPerlinHeight:()=>2}};
        const old=new OriginalLegends(game),current=new LegendSystem(game);
        for(const legend of LEGEND_LIST){
            const spot=current.lair(legend.region);
            game.playerSystem.camera.position={x:spot.x+5,z:spot.z};
            old.update(1);current.update(1);
            compare(old.markers.get(legend.id),current.markers.get(legend.id));
        }
    }finally{engine.dispose()}
});

import {bindCameraSolids} from '../wilds/js/components/player.js';
test('camera collision filtering preserves walls, sliding and masks after building and removal',()=>{
    const engine=new B.NullEngine(),scene=new B.Scene(engine);
    try{
        const camera=new B.FreeCamera('eyes',B.Vector3.Zero(),scene);
        const proxy=new B.Mesh('body',scene);
        const make=(name,x,z,w,d)=>{
            const m=B.MeshBuilder.CreateBox(name,{width:w,height:4,depth:d},scene);
            m.position.set(x,0,z);m.computeWorldMatrix(true);m.checkCollisions=true;
            return m;
        };
        const wall=make('wall',2,0,.3,10);
        const tree=make('instance',0,.25,1,1);tree.homeChunk={};tree.checkCollisions=false;
        const cc=scene.collisionCoordinator;
        const old=cc.getNewPosition;
        bindCameraSolids(scene,camera,proxy);
        const run=(fn,velocity,mask)=>{
            const collider=cc.createCollider();
            collider._radius=new B.Vector3(.5,1,.5);
            collider.collisionMask=mask;
            let result;
            fn.call(cc,B.Vector3.Zero(),velocity,collider,3,null,(id,position,mesh)=>{
                result=[id,position.asArray(),mesh?.uniqueId];
            },camera.uniqueId);
            return result;
        };
        for(let step=0;step<5;step++){
            if(step===1)make('fence',0,1.8,8,.25).collisionGroup=2;
            if(step===2)wall.setEnabled(false);
            if(step===3)wall.dispose();
            if(step===4)make('replacement',1,0,.1,5);
            for(let i=0;i<45;i++){
                const v=new B.Vector3(Math.sin(i)*3,0,Math.cos(i)*3);
                const mask=i%3===0?-1:1;
                const a=run(old,v,mask),b=run(cc.getNewPosition,v,mask);
                assert.deepEqual(b,a);
                assert.ok(!proxy.surroundingMeshes.includes(tree));
            }
        }
    }finally{engine.dispose()}
});
