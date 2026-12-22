// Regression checks against the unmodified Wolf Vault build.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {seededRandom} from '../wilds/js/models/wilderness.js';
import {seasonLook} from '../wilds/js/seasons.js';
import {THEMES} from '../wilds/js/dungeon.js';
const B=globalThis.BABYLON=createRequire(import.meta.url)('../wilds/vendor/babylon.js');
async function load(path){
    const [{ExplorationSystem,landmarkForCell},{PoiSystem},{TerrainSystem},{SkySystem}]=await Promise.all(
        ['exploration','pois','terrain','sky'].map(name=>import(path+name+'.js')));
    const game={scene:{},seasons:{look:seasonLook(1)}};
    game.pois=new PoiSystem(game);
    game.explorationSystem=new ExplorationSystem(game);
    game.terrainSystem=Object.assign(Object.create(TerrainSystem.prototype),{game,waterHeight:1});
    return {game,landmarkForCell,SkySystem};
}
const [old,next]=await Promise.all(['../../expedition/wilds/js/components/','../wilds/js/components/'].map(load));
test('negative coordinates, patch edges, starter trails, spurs and clearings match',()=>{
    const a=old.game.explorationSystem,b=next.game.explorationSystem;
    const compare=(x,z)=>{
        assert.equal(a.isTrail(x,z),b.isTrail(x,z),`trail ${x} ${z}`);
        assert.equal(a.isClearing(x,z),b.isClearing(x,z),`clearing ${x} ${z}`);
    };
    const random=seededRandom(32147);
    for(let i=0;i<12000;i++){
        const x=random()*4200-2100,z=random()*4200-2100;
        compare(x,z);
        if(i%10===0)compare(Math.round(x/32)*32+16,Math.round(z/32)*32-16);
    }
    for(let cx=-10;cx<=10;cx++)for(let cz=-10;cz<=10;cz++){
        const site=old.landmarkForCell(cx,cz);
        if(!site)continue;
        for(const offset of [-8,-1.650001,-1.65,-1.649999,0,1.649999,1.65,1.650001,8]){
            compare(site.x,site.z+offset);
            compare((site.x+(cx+.5)*96)/2,site.z+offset);
        }
    }
    for(const [x,z] of [[-40,-56],[43,13],[-57,41],[26,-71]]) {
        for(const r of [0,7.99999,8,9,9.00001,11])compare(x+r,z);
    }
});
test('identical biome and shoreline colours in four seasons',()=>{
    const random=seededRandom(117);
    for(const day of [2,5,8,11]) {
        old.game.seasons.look=next.game.seasons.look=seasonLook(day);
        for(let i=0;i<2000;i++){
            const sample=[random()*3500-1750,random()*3500-1750,random()*12-3];
            assert.deepEqual(old.game.terrainSystem.vertexColor(...sample),next.game.terrainSystem.vertexColor(...sample));
        }
    }
});
test('sky and lighting survive daylight, rain, immersion, dungeon floors and return',t=>{
    const engine = new B.NullEngine();
    t.after(()=>engine.dispose());
    const systems=[old,next].map(({SkySystem})=>{
        const scene=new B.Scene(engine);
        const game={scene,dayTime:0,dayLength:300,playerSystem:{camera:{position:new B.Vector3(-1,2,6)}},
            weatherSystem:{type:'clear'},sunLight:new B.DirectionalLight('sun',new B.Vector3(0,-1,0),scene),
            ambientLight:new B.HemisphericLight('ambient',B.Vector3.Up(),scene),
            regions:{strength:.8,def:{fog:1.35,tint:[.86,.92,1]}}};
        return new SkySystem(game);
    });
    for(const mode of ['land','water','dungeon','water','land'])for(const time of [0,48,160,224,299]){
        const snapshots=systems.map(s=>{
            const g=s.game;
            g.dayTime=time;
            g.dungeonSystem={active:mode==='dungeon',theme:THEMES[time%THEMES.length]};
            g.weatherSystem.type=time>100?'rain':'clear';
            g.playerSystem.isUnderwater=mode==='water';
            s.update(.016);
            return [s.dome.isEnabled(),s.state.dayAmount,g.scene.fogDensity,g.scene.clearColor.asArray(),g.scene.fogColor.asArray(),
                    g.sunLight.position.asArray(),g.sunLight.intensity,g.ambientLight.diffuse.asArray(),g.ambientLight.intensity];
        });
        assert.deepEqual(...snapshots);
    }
});
