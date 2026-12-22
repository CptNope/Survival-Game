import {createRequire} from 'node:module';
import assert from 'node:assert/strict';
const B=globalThis.BABYLON=createRequire(import.meta.url)('../wilds/vendor/babylon.js');
const scene=new B.Scene(new B.NullEngine());
const versions=await Promise.all([import('../../highlands/wilds/js/models/pois.js'),import('../wilds/js/models/pois.js')]);
const peak={};
for(const kind of ['tower','waystone','den','trader','cairn','shrine','wreck','haven','cache']){
    for(const [i,region] of ['meadow','marsh','desert','tundra'].entries()){
        const p={kind,region,x:221+i*332,z:13-i*21,boon:['fury','haste','stoneskin','fury'][i]};
        const [a,b]=versions.map(v=>kind==='cache'?v.createCacheModel(scene,i):v.createPoiModel(scene,p));
        for(const attr of ['position','color','normal','indices','hull']){
            function values(m){
                if(attr==='indices')return m.getIndices();
                if(attr==='hull')return m.metadata.hull?.getVerticesData('position')??[];
                return m.getVerticesData(attr);
            }
            const left=values(a),right=values(b);
            assert.equal(left.length,right.length,kind+' '+attr);
            let diff=0;
            for(let k=0;k<left.length;k++)diff=Math.max(diff,Math.abs(left[k]-right[k]));
            if(diff>.0001&&i===0)console.log(kind,attr,diff);
            peak[attr]=Math.max(peak[attr]||0,diff);
        }
        a.dispose(false,true);b.dispose(false,true);
    }
}
console.log(peak);
assert.equal(scene.meshes.length,0);
for(const value of Object.values(peak))assert.ok(value<.0001);
scene.dispose();scene.getEngine().dispose();
