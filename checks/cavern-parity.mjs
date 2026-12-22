// Run with the previous build alongside this checkout.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
const B=globalThis.BABYLON=createRequire(import.meta.url)('../wilds/vendor/babylon.js');
const versions=await Promise.all(['../../frontier/wilds/js/','../wilds/js/'].map(async path=>{
    const [{CreatureAI},{createCreatureModel}]=await Promise.all([
        import(path+'components/creatures.js'),import(path+'models/creatures.js')]);
    return {CreatureAI,createCreatureModel};
}));
for(const kind of ['icewolf','rime','skeleton','spider','bat','wraith','slime','slimelet','mimic','scorpion','tyrant','toad','miremother','warden']) test(kind+' pursuit, sound and damage match Frontier',()=>{
    const engine=new B.NullEngine();
    try {
        const [previous,current]=versions.map(({CreatureAI,createCreatureModel})=>{
            const scene=new B.Scene(engine);
            const actor={...createCreatureModel(scene,kind,75),kind,seed:75,maxHealth:300,health:300};
            const venom=[],summons=[];
            const player={camera:{position:new B.Vector3(0,1.7,5)},health:500,
                takeDamage(n){this.health-=n},poison(...args){venom.push(args)}};
            const sounds=[];
            const ai=new CreatureAI({scene,playerSystem:player,
                dungeonSystem:{summonAround:(a,k,n)=>summons.push([k,n])},terrainSystem:{getPerlinHeight:()=>0,isWaterArea:()=>false},
                audio:{play:name=>sounds.push(name)}});
            const frames=[];
            for(let i=0;i<720;i++){
                player.camera.position.x=1.8*Math.sin(i/85);
                player.camera.position.z=i<310 ? 5 : 2;
                if(i===360)actor.health=100;
                ai.update(actor,1/60);
                ai.updateBolts(1/60);
                const {x,z}=actor.mesh.position;
                frames.push([actor.state,actor.timer,x,z,actor.mesh.rotation.y,player.health,sounds.length,ai.bolts.map(({mesh})=>mesh.position.asArray())]);
            }
            assert.ok(player.health<500);
            return {sounds,frames,venom,summons};
        });
        assert.deepEqual(current,previous);
    } finally {engine.dispose()}
});
