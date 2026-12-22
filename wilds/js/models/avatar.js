// Keep the attachment nodes in the same space as their corresponding
// bones. The coat, boots, hood and rucksack share a single painted skin.
import { AVATAR } from '../avatar.js';
import { paintedModel } from './wilderness.js';
import { explorer } from './explorer.js';

export function createAvatarModel(scene) {
    const root=new BABYLON.Mesh('player-avatar',scene);
    root.isPickable=false;
    const rig=new BABYLON.TransformNode('avatar-scale',scene);
    rig.parent=root;
    rig.scaling.setAll(AVATAR.scale);
    const {mesh}=paintedModel(scene,'explorer',1907,explorer);
    mesh.parent=rig;
    mesh.isPickable=false;
    mesh.checkCollisions=false;
    // The rest pose is narrower than the swimming and archery poses.
    mesh.setBoundingInfo(new BABYLON.BoundingInfo(
        new BABYLON.Vector3(-1.08,-.23,-1),new BABYLON.Vector3(1.08,2.35,1.15)));
    const nodes=[];
    for(const [i,name] of explorer.names.entries()) {
        const parent=explorer.parents[i];
        const [x,y,z]=explorer.joints[i], base=explorer.joints[parent]||[0,0,0];
        const node=new BABYLON.TransformNode('avatar-'+name,scene);
        node.parent=nodes[parent]||rig;
        node.position.set(x-base[0],y-base[1],z-base[2]);
        nodes.push(node);
        mesh.skeleton.bones[i].linkTransformNode(node);
    }
    const [hips,torso,head,pack]=nodes;
    const arms=[4,9].map((n,i)=>{
        const hand=new BABYLON.TransformNode('avatar-grip-'+i,scene);
        hand.parent=nodes[n+1];
        hand.position.set(0,-AVATAR.forearm,.012);
        return {shoulder:nodes[n],elbow:nodes[n+1],hand,side:i?1:-1};
    });
    const legs=[6,11].map(n=>({hip:nodes[n],knee:nodes[n+1],ankle:nodes[n+2]}));
    return {root,rig,hips,torso,head,pack,arms,legs,parts:[mesh],material:mesh.material,
        leftHand:arms[0].hand,rightHand:arms[1].hand};
}
