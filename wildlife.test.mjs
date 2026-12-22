import {AnimalSystem} from './wilds/js/components/animals.js';
import {depths} from './wilds/js/models/depths.js';
import {caverns} from './wilds/js/models/caverns.js';
import {animateCavern} from './wilds/js/models/creatures.js';
import {woodland} from './wilds/js/models/woodland.js';
import {CreatureAI} from './wilds/js/components/creatures.js';
import {CREATURES} from './wilds/js/creatures.js';
import {createRequire} from 'node:module';
import assert from 'node:assert/strict';
import {test} from 'node:test';
import {Herd} from './wilds/js/models/herd.js';
import {animateWoodland, animateDeer, animateWolf, animateRabbit} from './wilds/js/models/wilderness.js';
import {createCreatureModel, createChestModel, poseChest, createShrineModel} from './wilds/js/models/creatures.js';
import {fauna} from './wilds/js/models/fauna.js';
import {points,faces} from './wilds/js/models/guardian.js';

const B = globalThis.BABYLON = createRequire(import.meta.url)('./wilds/vendor/babylon.js');

function sceneForTest(t) {
    const engine = new B.NullEngine();
    t.after(() => engine.dispose());
    const scene = new B.Scene(engine);
    const camera = new B.FreeCamera('camera', new B.Vector3(0, 1, -8), scene);
    camera.setTarget(new B.Vector3(0, 1, 0));
    return scene;
}

for (const [kind, animate] of [['deer', animateDeer], ['wolf', animateWolf]]) {
    test(kind + ' copies share geometry but retain independent poses and lifetimes', t => {
        const scene = sceneForTest(t);
        const herd = new Herd(scene);
        const a = herd.spawn(kind, 1), b = herd.spawn(kind, 1);
        assert.equal(a.mesh.geometry, b.mesh.geometry);
        assert.equal(a.mesh.material, b.mesh.material);
        assert.notEqual(a.mesh.skeleton, b.mesh.skeleton);
        assert.equal(a.mesh.numBoneInfluencers, 2);
        assert.equal(a.legs.length, 4);
        const indices = a.mesh.getVerticesData(B.VertexBuffer.MatricesIndicesKind);
        assert.equal(new Set(indices).size, 15);
        const weights=a.mesh.getVerticesData(B.VertexBuffer.MatricesWeightsKind);
        for(let i=0;i<weights.length;i+=4)assert.ok(Math.abs(weights[i]+weights[i+1]-1)<1e-6);
        const pose = animal => Array.from(animal.mesh.skeleton.getTransformMatrices(animal.mesh));
        const initial = pose(b);
        animate(a, .05, 3);
        scene.render();
        assert.deepEqual(pose(b), initial);
        assert.notDeepEqual(pose(a), initial);
        assert.ok(a.legs[0].rotation.x * a.legs[1].rotation.x < 0);
        assert.ok(a.legs[0].rotation.x * a.legs[3].rotation.x > 0);
        a.mesh.dispose(false, true);
        assert.equal(scene.skeletons.length, 2);
        assert.ok(scene.materials.includes(b.mesh.material));
        assert.ok(b.mesh.getTotalVertices() > 0);
        b.mesh.dispose(false, true);
        herd.dispose();
        assert.equal(scene.skeletons.length, 0);
        assert.equal(scene.meshes.length, 0);
    });
}
test('rabbit arc is relative to ground without accumulating vertical drift', t => {
    const rabbit = new Herd(sceneForTest(t)).spawn('rabbit', 0);
    animateRabbit(rabbit, .1, 5, 7);
    assert.ok(rabbit.mesh.position.y > 7);
    animateRabbit(rabbit, .1, 5, 7, 0);
    assert.equal(rabbit.mesh.position.y, 7);
    assert.equal(rabbit.mesh.rotation.x, 0);
});
for (const [kind,animate] of [['deer',animateDeer],['wolf',animateWolf]]) test(kind+' Blender clips loop and keep contact through speed changes', t => {
    const scene=sceneForTest(t);
    const animal=new Herd(scene).spawn(kind, 1);
    const positions=animal.mesh.getVerticesData('position');
    const ids=animal.mesh.getVerticesData('matricesIndices');
    const motion=fauna[kind];
    for(const clip of ['walk','trot']) assert.deepEqual(motion[clip].at(-1),motion[clip][0]);
    for (const speed of [0,.12,.9,1.84,3]) {
        let highest=0;
        for (let frame=0;frame<128;frame++) {
            animal.stride=frame/128;
            animate(animal,0,speed);
            animal.mesh.skeleton.prepare(true);
            const matrices=animal.mesh.skeleton.getTransformMatrices(animal.mesh);
            const feet=[Infinity,Infinity,Infinity,Infinity];
            for(let i=0;i<positions.length;i+=3){
                const bone=ids[i/3*4];
                if(bone<9 || bone>12) continue;
                const offset=16*bone;
                const y=positions[i]*matrices[offset+1]+positions[i+1]*matrices[offset+5]+positions[i+2]*matrices[offset+9]+matrices[offset+13];
                feet[bone-9]=Math.min(feet[bone-9],y);
            }
            const contact=Math.min(...feet);
            assert.ok(Math.abs(contact)<.002,kind+' floor error '+contact);
            highest=Math.max(highest,...feet);
        }
        assert.ok(highest<.225);
        if(speed>=.9)assert.ok(highest>.1);
        if(speed===0)assert.ok(highest<.002);
    }
});
test('the chest is visible away from the origin and uses the saved open pose',t=>{
    const scene=sceneForTest(t);
    const mesh=createChestModel(scene,true),restored=createChestModel(scene,true,true);
    mesh.position.set(34,-240,-52);
    mesh.computeWorldMatrix(true);
    const before=mesh.getVerticesData('position').slice();
    for (let i=0;i<=32;i++){
        poseChest(mesh,i/32);
        const bounds=mesh.getBoundingInfo().boundingBox;
        assert.equal(bounds.centerWorld.x,34);
        const pos=mesh.getVerticesData('position');
        for(let v=0;v<pos.length;v+=3) assert.ok(bounds.minimum.y<=pos[v+1]&&pos[v+1]<=bounds.maximum.y&&bounds.minimum.z<=pos[v+2]&&pos[v+2]<=bounds.maximum.z);
    }
    assert.deepEqual(mesh.getVerticesData('position'),restored.getVerticesData('position'));
    assert.deepEqual(before.slice(0,mesh.metadata.hinge.first),mesh.getVerticesData('position').slice(0,mesh.metadata.hinge.first));
    assert.equal(mesh.subMeshes.length,1);
});
test('the guardian uses indexed triangles and a separately switchable rune',t=>{
    assert.equal(faces.length/3,1540);
    assert.ok(faces.every(i=>i>=0&&i<points.length/3));
    const shrine=createShrineModel(sceneForTest(t));
    assert.equal(shrine.subMeshes.length,1);
    assert.ok(shrine.getTotalIndices()>faces.length);
    shrine.metadata.rune.setEnabled(false);
    assert.ok(shrine.isEnabled());
});
test('ice wolves and Rime keep their scale and leg rig', t => {
    const scene = sceneForTest(t);
    for (const kind of ['icewolf', 'rime']) {
        const wolf = createCreatureModel(scene, kind);
        animateWolf(wolf, .05, 3);
        assert.equal(wolf.legs.length, 4);
        assert.equal(wolf.mesh.scaling.x, kind === 'rime' ? 1.9 : 1);
        wolf.mesh.dispose(false, true);
    }
    assert.equal(scene.skeletons.length, 0);
});
for(const kind of ['deer','wolf','bear','boar','rabbit','skeleton','spider','bat','wraith','slime','slimelet','mimic'])test('one main-pass draw per visible '+kind, async t => {
    const scene = sceneForTest(t);
    const deer = CREATURES[kind]?.brain ? createCreatureModel(scene,kind) : new Herd(scene).spawn(kind, 0);
    assert.equal(deer.mesh.subMeshes.length, 1);
    assert.equal(deer.mesh.getChildMeshes().length, 0);
    await scene.whenReadyAsync();
    let draws = 0;
    deer.mesh.onBeforeDrawObservable.add(() => draws++);
    scene.render();
    assert.equal(draws, 1);
});
for (const [kind,asset] of Object.entries(woodland)) {
    test(kind+' skin, loop seams, ground contact and disposal', t=>{
        const scene=sceneForTest(t),pool=new Herd(scene);
        const rabbit=kind==='rabbit';
        const a=rabbit ? pool.spawn(kind,2) : createCreatureModel(scene,kind);
        a.kind=kind;
        for(const clip of rabbit ? ['walk','trot'] : ['walk','trot','brace']){
            assert.equal(asset[clip].length,33);
            assert.deepEqual(asset[clip][0],asset[clip].at(-1));
        }
        assert.equal(a.mesh.skeleton.bones.length,rabbit?17:15);
        assert.equal(asset.c.length,asset.f.length);
        assert.equal(asset.skin.length,asset.p.length);
        assert.ok(asset.f.every(i=>i>=0 && 3*i<asset.p.length));
        const rig=a.mesh.skeleton;
        for(const speed of rabbit?[0,.12,1.45,6.2]:kind==='bear'?[0,1.02,3.4]:[0,.66,2.2,8.5]){
            let high=0;
            for(let j=0;j<128;j++){
                a.stride=j/128;
                a.gait=2*Math.PI*a.stride;
                if(rabbit)animateRabbit(a,0,speed);
                else animateWoodland(a,0,speed);
                rig.prepare(true);
                const m=rig.getTransformMatrices(a.mesh);
                const heights=[Infinity,Infinity,Infinity,Infinity];
                let floor=Infinity;
                for(let i=0;i<asset.p.length;i+=3){
                    const bone=asset.skin[i],other=asset.skin[i+1],t=asset.skin[i+2]/255;
                    const world=b=>((asset.p[i]*m[b*16+1]+asset.p[i+1]*m[b*16+5]+asset.p[i+2]*m[b*16+9])/10000+m[b*16+13]);
                    const y=world(bone)*(1-t)+world(other)*t+a.mesh.position.y;
                    floor=Math.min(floor,y);
                    if(bone>=9 && bone<=12)heights[bone-9]=Math.min(heights[bone-9],y);
                }
                assert.ok(floor>-.004,kind+' underground '+floor+' at '+speed+' frame '+j);
                if(!speed || (rabbit ? j>=101 : speed<=2.2))assert.ok(floor<.003,'floor '+floor);
                high=Math.max(high,...heights);
            }
            assert.ok(high<(rabbit?.46:.24));
            if(speed>1)assert.ok(high>.065);
        }
        a.mesh.dispose(false,true);
        pool.dispose();
        assert.equal(scene.skeletons.length,0);
    });
    if(kind!=='rabbit') test(kind+' attack animation follows the existing damage timer',t=>{
        const scene=sceneForTest(t),def=CREATURES[kind];
        const a={...createCreatureModel(scene,kind),kind};
        const player={health:100,camera:{position:new B.Vector3(0,1,1)},takeDamage(n){this.health-=n}};
        const ai=new CreatureAI({playerSystem:player,terrainSystem:{isWaterArea:()=>false,getPerlinHeight:()=>0}});
        ai.update(a,.01);
        assert.equal(a.state,'windup');
        ai.update(a,def.windup-.01);
        assert.equal(player.health,100);
        assert.ok(Math.abs(a.mesh.skeleton.bones[13].rotation.x)>.2);
        ai.update(a,.011);
        assert.equal(a.state,'recover');
        assert.equal(player.health,100-def.damage);
        assert.equal(a.timer,def.cooldown);
        ai.update(a,.2);
        assert.equal(player.health,100-def.damage);
        assert.equal(a.mesh.rotation.x,0);
    });
}

for (const [kind,data] of Object.entries(caverns)){
    test(kind+' animation loops, planted feet and wing travel',t=>{
        const scene=sceneForTest(t);
        const a={...createCreatureModel(scene,kind),kind};
        const rig=a.mesh.skeleton;
        assert.equal(rig.bones.length,data.names.length);
        assert.equal(data.skin.length,data.p.length);
        assert.equal(data.c.length,data.f.length);
        assert.ok(data.f.every(i=>i*3<data.p.length && i>=0));
        for(const rows of data.clips){
            assert.equal(rows.length,33);
            assert.deepEqual(rows[0],rows.at(-1));
        }
        const contacts=new Map();
        let low=Infinity,high=-Infinity;
        for(let j=0;j<128;j++){
            a.stride=j/128;
            a.clock=a.stride*Math.PI*2/22;
            animateCavern(a,0,CREATURES[kind].speed);
            rig.prepare(true);
            const m=rig.getTransformMatrices(a.mesh);
            const feet=new Map();
            for(let i=0;i<data.p.length;i+=3) {
                const bone=data.skin[i],other=data.skin[i+1],w=data.skin[i+2]/255;
                const y=b=>(data.p[i]*m[b*16+1]+data.p[i+1]*m[b*16+5]+data.p[i+2]*m[b*16+9])/10000+m[b*16+13];
                const h=y(bone)*(1-w)+y(other)*w;
                assert.ok(Number.isFinite(h));
                if(kind==='bat'){
                    if(data.p[i]>11900){low=Math.min(low,h);high=Math.max(high,h)}
                } else if (data.p[i+1]===0) {
                    feet.set(bone,Math.min(feet.get(bone)??Infinity,h));
                }
            }
            if(kind!=='bat'){
                const floor=Math.min(...feet.values());
                assert.ok(Math.abs(floor)<.004,kind+' floor gap '+floor+' at '+j);
                assert.equal(feet.size,kind==='spider'?8:2);
                for(const [bone,h] of feet){
                    if(h<.004)contacts.set(bone,(contacts.get(bone)||0)+1);
                }
            }
        }
        if(kind==='bat')assert.ok(high-low>1.2);
        else {
            assert.equal(contacts.size,kind==='spider'?8:2);
            assert.ok([...contacts.values()].every(n=>n>54 && n<95));
        }
        a.mesh.dispose(false,true);
        assert.equal(scene.skeletons.length,0);
    });
    test(kind+' wind-up, damage and recovery keep their original timing',t=>{
        const scene=sceneForTest(t),def=CREATURES[kind];
        const a={...createCreatureModel(scene,kind),kind,seed:2};
        const player={health:100,camera:{position:new B.Vector3(0,1,.8)},takeDamage(n){this.health-=n}};
        const ai=new CreatureAI({playerSystem:player,terrainSystem:{isWaterArea:()=>false,getPerlinHeight:()=>0}});
        ai.update(a,.01);
        assert.equal(a.state,'windup');
        ai.update(a,def.windup-.01);
        assert.equal(player.health,100);
        ai.update(a,.011);
        assert.equal(a.state,'recover');
        assert.equal(player.health,100-def.damage);
        assert.equal(a.timer,def.cooldown);
        ai.update(a,.23);
        assert.equal(player.health,100-def.damage);
        assert.equal(a.mesh.scaling.x,1);
    });
}
test('spider lunge lasts .34 seconds and hits once',t=>{
    const scene=sceneForTest(t),kind='spider',def=CREATURES[kind];
    const a={...createCreatureModel(scene,kind),kind,seed:2};
    const player={health:100,camera:{position:new B.Vector3(0,1,4)},takeDamage(n){this.health-=n}};
    const ai=new CreatureAI({playerSystem:player,terrainSystem:{isWaterArea:()=>false,getPerlinHeight:()=>0}});
    ai.update(a,.01);
    assert.equal(a.state,'dash');
    assert.equal(a.timer,.34);
    for(let i=0;i<34;i++)ai.update(a,.01);
    assert.equal(a.state,'recover');
    assert.equal(player.health,100-def.damage);
    assert.ok(Math.abs(a.mesh.position.z-.34*def.lunge)<1e-5);
});
for(const kind of ['wraith','slime','slimelet','mimic']){
    test(kind+' skin, poses, seams and cleanup',t=>{
        const scene=sceneForTest(t);
        const a={...createCreatureModel(scene,kind),kind};
        const data=depths[kind==='slimelet'?'slime':kind];
        const rig=a.mesh.skeleton;
        assert.equal(a.mesh.subMeshes.length,1);
        assert.equal(rig.bones.length,data.names.length);
        assert.equal(data.p.length,data.skin.length);
        assert.equal(data.f.length,data.c.length);
        assert.ok(data.f.every(id=>id>=0 && 3*id<data.p.length));
        for(const rows of data.clips){
            assert.equal(rows.length,33);
            assert.deepEqual(rows[0],rows.at(-1));
            assert.ok(rows.some(row=>row.some((v,i)=>Math.abs(v-rows[0][i])>.04)));
        }
        const p=a.mesh.getVerticesData('position');
        const ids=a.mesh.getVerticesData('matricesIndices');
        const wt=a.mesh.getVerticesData('matricesWeights');
        for(let j=0;j<=96;j++){
            a.clock=j/60;
            const attack=j>=32 && j<=64, dash=kind==='mimic' && j>64 ? (j-64)/32 : null;
            const elapsed=j-32;
            animateCavern(a,1/60,attack?0:CREATURES[kind].speed,
                attack && elapsed<=21 ? elapsed/21 : 0,
                attack && elapsed>21 ? (32-elapsed)/11 : 0,dash);
            rig.prepare(true);
            const m=rig.getTransformMatrices(a.mesh);
            assert.ok(m.every(Number.isFinite));
            let floor=Infinity;
            for(let i=0;i<p.length;i+=3){
                const off=i/3*4;
                const y=n=>p[i]*m[n+1]+p[i+1]*m[n+5]+p[i+2]*m[n+9]+m[n+13];
                const h=y(ids[off]*16)*wt[off]+y(ids[off+1]*16)*wt[off+1];
                floor=Math.min(floor,h);
            }
            if (kind==='wraith')assert.ok(floor>-.12);
            else assert.ok(floor>-.004 && floor<.36,kind+' bottom '+floor+' at '+j);
            if(kind.startsWith('slime')){
                const {x,y,z}=rig.bones[0].getScale();
                assert.ok(Math.abs(x*y*z-1)<.04,'volume '+x*y*z);
            }
        }
        a.mesh.dispose(false,true);
        assert.equal(scene.skeletons.length,0);
    });
}
test('slime split and slimelet scale remain intact',t=>{
    const scene=sceneForTest(t),splits=[];
    const system=new AnimalSystem({scene,playerSystem:{camera:scene.activeCamera},
        terrainSystem:{isWaterArea:()=>true},dungeonSystem:{summonAround:(...params)=>splits.push(params)}});
    const slime=system.spawnAnimal(2,0,3,'slime',{dungeon:true});
    const small=system.spawnAnimal(4,0,5,'slimelet',{dungeon:true});
    const size=a=>a.mesh.getBoundingInfo().boundingBox.extendSize;
    assert.ok(size(slime).scale(.55).subtract(size(small)).length()<.0002);
    system.finish(slime,0);
    assert.deepEqual(splits[0].slice(1),['slimelet',2,1.3]);
    system.finish(small,0);
    assert.equal(splits.length,1);
    system.herd.dispose();
});
