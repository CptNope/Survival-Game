import { SPEED } from '../js/movement.js';

// Mirror PlayerSystem's input initialization on the isolated physics fixtures.
// Real FreeCameras retain Babylon's update. Vertical-only tests have no renderer.
export function prepareMovement(player) {
    const c=player.camera;
    c.inertia=0;
    c.rotation ??= {x:0,y:0,z:0};
    c.cameraDirection ??= {x:0,y:0,z:0};
    c.update ??= () => { c.cameraDirection.x=c.cameraDirection.y=c.cameraDirection.z=0; };
    player.moveSpeed=SPEED.walk;
    player.resetMovement();
}
