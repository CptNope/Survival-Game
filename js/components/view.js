import { poseFlame } from '../models/tools.js';
// First-person, third-person and overhead views. The original first-person
// camera stays the player's "body": it still takes all movement and look
// input and every system still reads its position. In the other views a
// second camera does the looking and the body is drawn as an avatar.
import { VIEW_LABELS, ZOOM, isView, nextView, clampZoom, followZoom, cameraRig, clampRig, coneTarget } from '../view.js';
import { cellOf, isOpen, lineOfSight } from '../dungeon.js';
import { createAvatarModel } from '../models/avatar.js';
import { DODGE } from './player.js';
import { AVATAR, avatarPose, gait, ease } from '../avatar.js';
import { createAxeModel, createSpearModel, createTorchModel } from '../models/wilderness.js';
import { CREATURES } from '../creatures.js';
import { withinReach } from '../solids.js';

const EYE_HEIGHT = 2;

export class ViewSystem {
    constructor(game) {
        this.game = game;
        this.scene = game.scene;
        this.body = game.playerSystem.camera;
        this.mode = 'first';
        this.zoom = {third: ZOOM.third.start, overhead: ZOOM.overhead.start};
        this.camera = new BABYLON.TargetCamera('viewCamera', this.body.position.clone(), this.scene);
        this.camera.fov = this.body.fov;
        this.camera.minZ = .1;
        this.avatar = createAvatarModel(this.scene);
        this.avatar.root.setEnabled(false);
        game.registerModelShadow?.(this.avatar.root);
        this.heldKind = null;
        this.held = null;
        this.torch = null;
        this.gait = {phase: 0, stride: 0, speed: 0, turn: 0, forward: 0, right: 0};
        this.clock = 0;
        this.last = {x: this.body.position.x, z: this.body.position.z};
        this.target = null;
        this.marker = this.createMarker();
        this.targetTimer = 0;
        this.setMode(isView(game.settings?.view) ? game.settings.view : 'first', false);
    }

    createMarker() {
        const ring = BABYLON.MeshBuilder.CreateTorus('target-marker', {diameter: 1.7, thickness: .09, tessellation: 24}, this.scene);
        const material = new BABYLON.StandardMaterial('target-marker-mat', this.scene);
        material.emissiveColor = new BABYLON.Color3(1, .86, .4);
        material.diffuseColor = BABYLON.Color3.Black();
        material.specularColor = BABYLON.Color3.Black();
        material.disableLighting = true;
        material.fogEnabled = false;
        ring.material = material;
        ring.isPickable = false;
        ring.setEnabled(false);
        return ring;
    }

    get firstPerson() { return this.mode === 'first'; }

    setMode(mode, announce = true) {
        if (!isView(mode)) return false;
        const game = this.game;
        // Overhead aims horizontally. Keep the previous eye angle for the
        // return trip so cycling the camera never recentres the player's aim.
        if(mode!==this.mode) {
            if(mode==='overhead') {
                this.savedPitch=this.body.rotation.x+(game.playerSystem.pitchTail || 0);
                this.body.rotation.x=0;
            } else if(this.mode==='overhead') this.body.rotation.x=this.savedPitch ?? 0;
            // All cameras share a heading. Clearing the pending yaw on each
            // switch lost part of every mouse or stick turn during cycling.
            if(mode==='overhead'||this.mode==='overhead'){
                game.playerSystem.lastPitch=this.body.rotation.x;
                game.playerSystem.pitchTail=0;
            }
        }
        this.mode = mode;
        this.scene.activeCamera = this.firstPerson ? this.body : this.camera;
        this.avatar.root.setEnabled(!this.firstPerson);
        this.marker.setEnabled(false);
        game.effects?.setFirstPerson?.(this.firstPerson);
        game.dungeonSystem?.setCeilingVisible?.(mode !== 'overhead');
        if (typeof document !== 'undefined') {
            document.body?.classList.toggle('view-overhead', mode === 'overhead');
            document.body?.classList.toggle('view-third', mode === 'third');
        }
        this.refreshHeld();
        if (game.archery?.drawing) game.archery.showBow(true);
        if (!this.firstPerson) this.place();
        if (announce) {
            game.updateSettings?.({view: mode});
            const touch = Boolean(game.touchControls?.enabled);
            game.uiSystem?.showNotification?.(VIEW_LABELS[mode] + (this.firstPerson ? '' : touch ? ' · Pinch to zoom' : ' · Mouse wheel zooms'));
            game.audio?.play('click');
        }
        return true;
    }

    cycle() { return this.setMode(nextView(this.mode)); }

    // Mouse wheel: closer or farther in the two outside views.
    zoomBy(steps) {
        if (this.firstPerson) return false;
        this.zoom[this.mode] = clampZoom(this.mode, this.zoom[this.mode] + steps * (this.mode === 'overhead' ? 2 : .7));
        return true;
    }

    // Is a point open air? Used to keep the third-person camera out of walls and hills.
    clear(x, y, z) {
        const game = this.game, dungeon = game.dungeonSystem;
        if (dungeon?.active) {
            const cell = cellOf(dungeon.layout, x, z);
            return isOpen(dungeon.layout, cell.x, cell.y) && y > dungeon.floorY + .35 && y < dungeon.floorY + dungeon.ceiling - .3;
        }
        return y > game.terrainSystem.getPerlinHeight(x, z) + .45;
    }

    // Put the view camera where this mode wants it.
    place(dt = 0) {
        const actual = this.body.position;
        // Absorb small vertical shocks on the follow cameras only. The feet
        // and first-person eye stay on the simulated surface at all times.
        const snap = !dt || Math.hypot(actual.x-this.last.x,actual.z-this.last.z)>4
            || this.eyeY==null || Math.abs(actual.y-this.eyeY)>1.25;
        const height = snap ? actual.y : ease(this.eyeY,actual.y,this.mode==='third' ? 30 : 20,dt);
        const limit = this.mode==='third' ? .095 : .22;
        this.eyeY=Math.max(actual.y-limit,Math.min(actual.y+limit,height));
        const eye={x:actual.x,y:this.eyeY,z:actual.z};
        // A tall, narrow screen needs the camera further back to show the same ground.
        const engine = this.game.engine, wide = engine?.getRenderWidth?.() || 16, tall = engine?.getRenderHeight?.() || 9;
        const desired = this.zoom[this.mode] * (wide < tall ? 1.3 : 1);
        [this.distance,this.zoomVelocity]=snap ? [desired,0]
            : followZoom(this.distance,this.zoomVelocity,desired,dt);
        const distance=this.distance;
        const rig = cameraRig(this.mode, eye, this.body.rotation.y, this.body.rotation.x, distance);
        let position = rig.position;
        if (this.mode === 'third') {
            const anchor = {x:eye.x, y:eye.y+.2, z:eye.z};
            const limit = clampRig(rig,anchor,(x,y,z)=>this.clear(x,y,z)).fraction;
            // Retract immediately at obstacles, then release smoothly.
            const t=this.arm=snap ? limit : Math.min(limit,ease(this.arm ?? limit,limit,9,dt));
            position={fraction:t};
            for (const k of ['x','y','z']) position[k]=anchor[k]+(rig.position[k]-anchor[k])*t;
        }
        // Backed against a wall, the camera ends up inside the player's head:
        // stop drawing the avatar until there is room again.
        this.cramped = this.mode === 'third' && position.fraction * distance < (this.cramped ? 1.84 : 1.63);
        this.avatar.root.setEnabled(!this.firstPerson && !this.cramped);
        this.camera.position.set(position.x, position.y, position.z);
        this.camera.setTarget(new BABYLON.Vector3(rig.target.x, rig.target.y, rig.target.z));
    }

    // --- The avatar ---------------------------------------------------------
    refreshHeld() {
        const effects = this.game.effects;
        // A hidden avatar also hides the held mesh. Reuse it when changing views.
        const kind = effects?.heldKind || null;
        if (kind !== this.heldKind) {
            this.held?.dispose(false, true);
            this.held = null;
            this.heldKind = kind;
            if (kind) {
                const mesh = kind === 'spear' ? createSpearModel(this.scene) : createAxeModel(this.scene, kind === 'ironTools');
                mesh.parent = this.avatar.rightHand;
                mesh.isPickable = false;
                // Gripped a third of the way up the haft; the pose tilts the hand, not the tool.
                if (kind === 'spear') { mesh.scaling.setAll(.62); mesh.position.set(0, 0, .2); }
                else { mesh.scaling.setAll(.62); mesh.position.set(0, .15, 0); }
                this.held = mesh;
            }
        }
        const lit = Boolean(!this.firstPerson && effects?.torchLit);
        if (lit && !this.torch) {
            this.torch = createTorchModel(this.scene);
            this.torch.parent = this.avatar.leftHand;
            this.torch.isPickable = false;
            this.torch.scaling.setAll(.7);
            this.torch.position.set(0, .17, 0);
            this.torch.material.emissiveColor = new BABYLON.Color3(.34, .21, .075);
        }
        this.torch?.setEnabled(lit);
    }

    animate(dt) {
        const game = this.game, player = game.playerSystem, body = this.body, avatar = this.avatar;
        const step = Math.max(dt, .001), yaw = body.rotation.y, sin = Math.sin(yaw), cos = Math.cos(yaw);
        // A jump of more than a few metres in one frame is a teleport (stairs, respawn), not a sprint.
        let dx = body.position.x - this.last.x, dz = body.position.z - this.last.z;
        if (Math.hypot(dx, dz) > 4) dx = dz = 0;
        this.last.x = body.position.x; this.last.z = body.position.z;
        const cap = value => Math.max(-14, Math.min(14, value / step));
        this.gait = gait(this.gait, cap(dx * sin + dz * cos), cap(dx * cos - dz * sin), dt, Boolean(player.isGrounded) && !player.isSwimming && !player.isFlying);
        this.clock += dt;
        if (this.firstPerson) return;
        avatar.root.position.set(body.position.x, body.position.y - EYE_HEIGHT, body.position.z);
        avatar.root.rotation.y = yaw;
        // Lean into flight and lie flatter in the water.
        const lean = player.isFlying ? .55 : player.isSwimming ? 1.1 : 0;
        avatar.root.rotation.x = ease(avatar.root.rotation.x, lean, 8, dt);
        if (player.isSwimming) avatar.root.position.y += .9;
        // The right arm follows the same swing timing as the first-person tool.
        const effects = game.effects, archery = game.archery;
        const attack = effects?.swingStart ? (performance.now() - effects.swingStart) / (effects.swingHeavy ? 420 : 300) / 1.25 : 1;
        const pose = avatarPose({
            ...this.gait, time: this.clock, grounded: Boolean(player.isGrounded), swimming: Boolean(player.isSwimming), flying: Boolean(player.isFlying),
            jumpProgress: .5-.5*(player.jumpVelocity||0)/(player.jumpHeight||.22),
            dodgeProgress: 1-(player.dodgeLeft||0)/DODGE.distance,
            dodging: (player.dodgeLeft || 0) > 0, attack: attack >= 0 && attack < 1 ? attack : null, heavy: Boolean(effects?.swingHeavy),
            held: this.heldKind, torch: Boolean(this.torch?.isEnabled()), draw: archery?.drawing ? archery.amount() : null, look: body.rotation.x
        });
        // Both hands are on the bow while it is drawn, so what they carried is put away.
        this.held?.setEnabled(!archery?.drawing);
        if (this.torch && archery?.drawing) this.torch.setEnabled(false);
        else if (this.torch && !this.firstPerson) this.torch.setEnabled(Boolean(effects?.torchLit));
        if (this.torch?.isEnabled()) poseFlame(this.torch,effects.reducedMotion ? 0 : this.clock);
        this.applyPose(pose, dt);
        if (archery?.drawing && archery.bow && !player.isSwimming && !(player.dodgeLeft > 0)) {
            this.alignDraw(archery);
        } else {
            avatar.arms[0].shoulder.rotation.y=avatar.arms[0].hand.rotation.y=0;
            avatar.arms[1].shoulder.rotation.y=0;
        }
    }

    // Reach the moving nock in torso space. The elbow stays outside the
    // chest while the drawing hand follows the string back toward the face.
    alignDraw({nocked}) {
        const {arms,torso}=this.avatar, [left,right]=arms;
        const cant=.31-.42*nocked.parent.morphTargetManager.getTarget(0).influence;
        left.shoulder.rotation.y=cant;
        left.hand.rotation.y=-cant;
        nocked.computeWorldMatrix(true);
        const B=BABYLON, V=B.Vector3;
        const nock=V.TransformCoordinates(new V(0,0,-.55),nocked.getWorldMatrix());
        const local=V.TransformCoordinates(nock,B.Matrix.Invert(torso.getWorldMatrix()));
        const delta=local.subtract(right.shoulder.position);
        const l=AVATAR.upperArm, r=Math.hypot(AVATAR.forearm,right.hand.position.z);
        const d=Math.min(l+r-.0001,Math.max(Math.abs(l-r)+.0001,delta.length()));
        const aim=delta.normalize(), out=new V(1,-.31,-.28);
        const side=out.subtract(aim.scale(V.Dot(out,aim))).normalize();
        const along=(l*l+d*d-r*r)/(2*d);
        const elbow=aim.scale(along).add(side.scale(Math.sqrt(Math.max(0,l*l-along*along))));
        const y=elbow.normalize().negate();
        const x=V.Cross(y,aim).normalize(), z=V.Cross(x,y);
        B.Quaternion.RotationQuaternionFromAxis(x,y,z).toEulerAnglesToRef(right.shoulder.rotation);
        right.elbow.rotation.x=Math.atan2(right.hand.position.z,AVATAR.forearm)
            -Math.acos(Math.max(-1,Math.min(1,(d*d-l*l-r*r)/(2*l*r))));
    }

    // Ease every joint toward the pose. A swing or a drawn bow moves faster than a stroll.
    applyPose(pose, dt) {
        const avatar = this.avatar, quick = 26, calm = 16;
        const to = (node, axis, value, rate = calm) => { node.rotation[axis] = ease(node.rotation[axis], value, rate, dt); };
        // Sample planted feet in phase with translation. Blend the legs
        // only across movement transitions to keep the soles level.
        const player=this.game.playerSystem;
        const mode=player.isSwimming?'water':player.isFlying?'fly':player.dodgeLeft>0?'dodge':player.isGrounded?'ground':'air';
        if(this.legMode!==mode) {
            this.legFade=this.legMode ? .075 : 0;
            this.legMode=mode;
        }
        this.legFade=Math.max(0,this.legFade-dt);
        const blend=this.legFade>0 ? 1-Math.exp(-36*dt) : 1;
        const follow=(obj,key,value)=>{obj[key]+=(value-obj[key])*blend;};
        follow(avatar.hips.position,'x',pose.hipsX);
        follow(avatar.hips.position,'y',AVATAR.hips+pose.hipsY);
        to(avatar.torso,'z',pose.torsoRoll,quick);
        to(avatar.pack,'x',pose.packPitch,quick);
        to(avatar.hips, 'y', pose.hipsYaw, 10);
        to(avatar.torso, 'x', pose.torsoPitch); to(avatar.torso, 'y', pose.torsoYaw, quick);
        to(avatar.head, 'x', pose.headPitch, 12); to(avatar.head, 'y', pose.headYaw, 12);
        avatar.legs.forEach((leg,n)=>{
            const target=pose.legs[n];
            follow(leg.hip.rotation,'x',target.hip);
            follow(leg.knee.rotation,'x',target.knee);
            follow(leg.ankle.rotation,'x',target.ankle);
        });
        avatar.arms.forEach((arm, n) => {
            const wanted = pose.arms[n];
            to(arm.shoulder, 'x', wanted.shoulder, quick); to(arm.elbow, 'x', wanted.elbow, quick);
            to(arm.shoulder, 'z', wanted.spread * arm.side, calm);
            // A carried thing keeps its own tilt whatever the arm is doing.
            arm.hand.rotation.x = wanted.hand === null ? ease(arm.hand.rotation.x, 0, calm, dt) : wanted.hand - arm.shoulder.rotation.x - arm.elbow.rotation.x;
        });
    }

    // --- Aiming without a first-person reticle ------------------------------
    candidates(reach) {
        const game = this.game, dungeon = game.dungeonSystem, eye = this.body.position;
        const underground = Boolean(dungeon?.active);
        const list = [];
        for (const animal of game.animalSystem?.animals || []) {
            if (!animal.mesh || Boolean(animal.dungeon) !== underground) continue;
            const spot = animal.mesh.position, def = CREATURES[animal.kind] || {};
            if (Math.abs(spot.y - (eye.y - EYE_HEIGHT)) > 4.5) continue;
            if (underground && !lineOfSight(dungeon.layout, eye.x, eye.z, spot.x, spot.z)) continue;
            list.push({x: spot.x, z: spot.z, radius: def.radius || .6, bias: def.brain ? 1.6 : .8, mesh: animal.mesh,
                point: new BABYLON.Vector3(spot.x, spot.y + 1, spot.z), ring: (def.radius || .6) * 2 + .9});
        }
        const inv=game.inventorySystem;
        if (!underground) for (const node of inv?.nearbyForAim?.(eye,reach+1) ?? inv?.harvestableObjects ?? []) {
            const spot = node.mesh?.position;
            if (!spot || Math.abs(spot.x-eye.x)>reach+1 || Math.abs(spot.z-eye.z)>reach+1 ||
                Math.hypot(spot.x - eye.x, spot.z - eye.z) > reach + 1) continue;
            list.push({x: spot.x, z: spot.z, radius: node.type === 'tree' || node.type === 'rock' ? .6 : .2, bias: 0, mesh: node.mesh,
                point: new BABYLON.Vector3(spot.x, spot.y + .8, spot.z), ring: node.type === 'tree' ? 2.2 : 1.6});
        }
        return list;
    }

    coneHit(reach) {
        const eye = this.body.position;
        const found = coneTarget({x: eye.x, z: eye.z}, this.body.rotation.y, this.candidates(reach), reach);
        if (!found) return null;
        return {hit: true, pickedMesh: found.mesh, pickedPoint: found.point, assisted: true,
            distance: Math.hypot(found.x - eye.x, found.z - eye.z), ring: found.ring, x: found.x, z: found.z};
    }

    // What the player is aiming at. Third person aims with the centre of the
    // screen; overhead (and a third-person miss) takes whatever is in front.
    thirdRay(reach) {
        const ray=this.camera.getForwardRay(reach+this.zoom.third+4);
        return this.scene.pickWithRay(ray,withinReach(ray.origin,ray.length,ray.direction));
    }

    pick(reach = 5, sharedHit) {
        if (this.mode === 'third') {
            const hit = sharedHit===undefined ? this.thirdRay(reach) : sharedHit;
            if (hit?.hit && hit.pickedPoint) {
                const eye = this.body.position, yaw = this.body.rotation.y;
                const dx = hit.pickedPoint.x - eye.x, dz = hit.pickedPoint.z - eye.z;
                const ahead = dx * Math.sin(yaw) + dz * Math.cos(yaw) > -.3;
                if (ahead && BABYLON.Vector3.Distance(eye, hit.pickedPoint) <= reach + .8) return hit;
            }
        }
        return this.coneHit(reach) || {hit: false};
    }

    // Called every frame after the player has been simulated.
    update(dt) {
        if (!this.firstPerson) this.place(dt);
        // Keep stride phase moving while the body is hidden.
        this.animate(dt);
        if (this.firstPerson) return;
        // A ring under whatever a swing would hit, since there is no reticle from above.
        this.targetTimer -= dt;
        if (this.targetTimer <= 0) {
            this.targetTimer = .1;
            const hit = this.mode === 'overhead' ? this.coneHit(this.game.combatSystem.reach()) : null;
            this.target = hit;
            this.marker.setEnabled(Boolean(hit));
            if (hit) {
                const dungeon = this.game.dungeonSystem;
                const ground = dungeon?.active ? dungeon.floorY : this.game.terrainSystem.getPerlinHeight(hit.x, hit.z);
                this.marker.position.set(hit.x, ground + .12, hit.z);
                this.marker.scaling.setAll(hit.ring / 1.7);
            }
        }
    }
}
