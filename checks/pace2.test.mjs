import {createRequire} from 'node:module';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {fieldInView} from '../wilds/js/components/terrain.js';
import {fieldMaterial} from '../wilds/js/components/ground-batches.js';
import {SurvivalGame} from '../wilds/js/game.js';
import {UISystem} from '../wilds/js/components/ui.js';
import {animalRig} from '../wilds/js/models/wilderness.js';

const B=globalThis.BABYLON=createRequire(import.meta.url)('../wilds/vendor/babylon.js');

test('field culling matches Babylon across turns, steep pitches and rotated boxes',()=>{
    const engine=new B.NullEngine(), scene=new B.Scene(engine);
    try {
        const mesh=B.MeshBuilder.CreateBox('prop',{width:2,height:7,depth:3},scene);
        mesh.cullingStrategy=B.AbstractMesh.CULLINGSTRATEGY_STANDARD;
        const camera=new B.FreeCamera('eyes',new B.Vector3(1,4,1),scene);
        let seen=0;
        const sets=[];
        for(let i=0;i<40;i++){
            camera.rotation.set(Math.sin(i*2)*1.35,i*.68,0);
            sets.push(B.Frustum.GetPlanes(camera.getViewMatrix(true).multiply(camera.getProjectionMatrix(true))));
        }
        for(let i=0;i<500;i++){
            mesh.position.set(55*Math.sin(7*i),24*Math.sin(.63*i),56*Math.cos(.9*i));
            mesh.scaling.set(.7+Math.abs(Math.cos(i)),.9+(i%6),.45);
            mesh.rotation.set(.6*Math.sin(i),i,.17);
            mesh.computeWorldMatrix(true);
            for(const planes of sets){
                const actual=fieldInView(mesh,planes);
                assert.equal(actual,mesh.isInFrustum(planes));
                if(actual)seen++;
            }
        }
        assert.ok(seen>500 && seen<19000);
    } finally {engine.dispose()}
});

test('field material binds again after a change of effect, pass or visibility',()=>{
    const engine=new B.NullEngine(), scene=new B.Scene(engine);
    const original=B.StandardMaterial.prototype.bindForSubMesh;
    let calls=0;
    try{
        B.StandardMaterial.prototype.bindForSubMesh=function(world,mesh,sub){
            calls++;
            this._afterBind(mesh,sub.effect);
        };
        const material=fieldMaterial(scene);
        const mesh={visibility:1},sub={effect:{}};
        const draw=()=>material.bindForSubMesh(null,mesh,sub);
        draw();draw();draw();assert.equal(calls,1);
        scene.incrementRenderId();draw();draw();assert.equal(calls,2);
        sub.effect={};draw();draw();assert.equal(calls,3);
        mesh.visibility=.4;draw();draw();assert.equal(calls,4);
        scene.resetCachedMaterial();draw();assert.equal(calls,5);
    }finally{B.StandardMaterial.prototype.bindForSubMesh=original;engine.dispose()}
});

test('streaming always advances even when the HUD is due every frame',t=>{
    globalThis.document={};
    t.after(()=>{delete globalThis.document});
    let loop;
    const noop=()=>{}, frames=[];
    const g=Object.assign(Object.create(SurvivalGame.prototype),{
        scene:{onBeforeRenderObservable:{add:noop},render:noop},
        viewSystem:{mode:'third'},lastDrawnMode:'third',
        engine:{runRenderLoop:fn=>loop=fn,getDeltaTime:()=>110},
        uiSystem:{lastRefresh:-1000,refreshDue:UISystem.prototype.refreshDue,update:noop},
        terrainSystem:{processChunkQueue:()=>frames.push(g.frame)},
        updateDayNightCycle:noop,weatherSystem:{update:noop},animalSystem:{update:noop},
        buildSystem:{defend:noop,update:noop},effects:{updateFires:noop}
    });
    g.setupGameLoop();
    for(let i=0;i<10;i++)loop();
    assert.deepEqual(frames,[2,4,6,8,10]);
    g.viewSystem.mode='overhead';loop();
    assert.equal(g.heavyFrame,11);
    g.uiSystem.lastRefresh=performance.now();loop();
    assert.equal(frames.at(-1),12);
});

test('herd pose uniforms require WebGL 2 and sufficient vertex capacity',()=>{
    const engine=new B.NullEngine(), scene=new B.Scene(engine);
    try{
        const caps=engine.getCaps();
        caps.maxVertexUniformVectors=1024;
        Object.defineProperty(engine,'webGLVersion',{value:2,configurable:true});
        assert.equal(animalRig(scene,'deer').useTextureToStoreBoneMatrices,false);
        assert.equal(animalRig(scene,'rabbit').useTextureToStoreBoneMatrices,false);
        caps.maxVertexUniformVectors=128;
        assert.equal(animalRig(scene,'deer').useTextureToStoreBoneMatrices,true);
        Object.defineProperty(engine,'webGLVersion',{value:1});
        caps.maxVertexUniformVectors=1024;
        assert.equal(animalRig(scene,'rabbit').useTextureToStoreBoneMatrices,true);
    }finally{engine.dispose()}
});
