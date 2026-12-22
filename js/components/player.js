// Player system for handling player controls and physics
import { SPEED, lookRemainder, MAX_STEP_UNITS, MAX_STEP_SECONDS } from '../movement.js';
import { difficultyOf } from '../difficulty.js';
import { clearOf, EYE } from '../solids.js';
// How close (beyond its own size) a wall or tower must be before the engine's
// collision test is switched on, and how often the list of them is refreshed.
export const SOLID_RANGE = 6, SOLID_LOOK = .25;
// Dodge timings (ms) and speed (m/s).
export const DODGE = Object.freeze({distance: 3.4, invulnerable: 340, cooldown: 1100, speed: 14});

// Harm that armour cannot turn aside.
const ENVIRONMENTAL = new Set(['drowning', 'starvation', 'thirst', 'the cold', 'a long fall', 'venom']);

// A camera normally passes no excluded mesh, so the collision coordinator
// scans every render mesh again on each slide. Use our non-solid player
// proxy to pass the current solids in scene order, including new builds.
export function bindCameraSolids(scene,camera,proxy) {
    const coordinator=scene.collisionCoordinator;
    if(!coordinator?.getNewPosition || !proxy)return;
    const original=coordinator.getNewPosition, nearby=[];
    coordinator.getNewPosition=function(position,velocity,collider,retries,excluded,done,id,slide){
        if(id===camera.uniqueId && !excluded && !proxy.checkCollisions){
            let used=0;
            const meshes=scene.meshes;
            for(let i=0;i<meshes.length;i++){
                const m=meshes[i];
                // Chunk resources use the separate trunk/rock resolver.
                if(!m.homeChunk && m.checkCollisions)nearby[used++]=m;
            }
            nearby.length=used;
            proxy.surroundingMeshes=nearby;
            proxy.collisionMask=collider.collisionMask;
            excluded=proxy;
        }
        return original.call(this,position,velocity,collider,retries,excluded,done,id,slide);
    };
}

export class PlayerSystem {
    constructor(game) {
        this.game = game;
        this.scene = game.scene;
        
        // Player properties
        this.jumpHeight = 0.22;
        this.gravity = 0.012;
        this.jumpVelocity = 0;
        this.isGrounded = true;
        this.isJumping = false;
        
        // Flying properties
        this.isFlying = false;
        this.canDoubleJump = false;
        this.flyingSpeed = 0.12; // Height units per normalized frame.
        this.jumpCount = 0;
        this.jumpTimer = 0;
        this.jumpTimerThreshold = 300; // ms to detect double jump
        this.flyingHeight = 0;
        
        // Swimming properties
        this.isSwimming = false;
        this.swimSpeed = 0.15; // Rising and sinking, in height units per normalized frame.
        this.underwaterDrag = 0.7; // Slows movement underwater
        this.oxygenLevel = 100; // Full oxygen
        this.maxOxygen = 100;
        this.oxygenDepletionRate = 0.2; // How fast oxygen depletes underwater
        this.oxygenRefillRate = 0.5; // How fast oxygen refills above water
        this.isUnderwater = false; // Eyes below the surface: oxygen is draining.
        this.swimDepth = 1.25; // Deeper than this and the player floats instead of wading.
        this.surfaceOffset = 0.35; // Eye height above the water while treading.
        
        // Health and respawn properties
        this.health = 100;
        this.maxHealth = 100;
        this.isDead = false;
        this.respawnPoint = { x: 0, y: 0, z: 0 }; // Default to origin
        this.lootDropped = false; // Track if loot was dropped on death
        this.lastDamageCause = 'the wilds';
        this.slowDamage = 0; // Accumulates gradual harm so feedback is not spammed.
        
        // Key states
        this.keys = {
            jump: false,  // Space
            descend: false, // Ctrl
            sprint: false // Shift
        };
        
        // Get spawn position from terrain system if available
        let spawnX = 0, spawnY = 2, spawnZ = 0;
        if (this.game.terrainSystem && this.game.terrainSystem.spawnPosition) {
            spawnX = this.game.terrainSystem.spawnPosition.x;
            spawnY = this.game.terrainSystem.spawnPosition.y + 2; // Add player height
            spawnZ = this.game.terrainSystem.spawnPosition.z;
        }
        
        // Create camera at spawn position
        this.camera = new BABYLON.FreeCamera("playerCamera", new BABYLON.Vector3(spawnX,
            this.game.terrainSystem ? this.game.terrainSystem.getPerlinHeight(spawnX, spawnZ) + 2 : spawnY, spawnZ), this.scene);
        this.camera.rotation.set(0, 0, 0);
        this.camera.inputs.removeByType("FreeCameraKeyboardMoveInput");
        this.camera.attachControl(this.game.engine.getRenderingCanvas(), true);
        
        // Spawn immediately: terrain generation is synchronous, so the delayed
        // camera teleport previously fought mouse movement just after startup.

        // Movement settings
        this.camera.ellipsoid = new BABYLON.Vector3(1, 1.8, 1);
        this.camera.checkCollisions = true;
        this.camera.applyGravity = false; // We'll handle gravity manually
        this.camera.inertia = 0;
        // All three look inputs share the time-based filter below.
        this.camera.movement.rotationInertia = 0;
        this.moveSpeed = SPEED.walk;
        this.resetMovement();
        this.camera.angularSensibility = 2200;
        this.camera.minZ = 0.1;

        
        // Trunks and boulders are circles to walk round. This runs once the
        // camera has taken its step and before the frame is drawn, so the
        // player is never seen standing inside one.
        this.camera.onAfterCheckInputsObservable?.add(() => this.clearSolids());

        // Create player mesh
        this.playerMesh = this.createPlayerMesh();
        bindCameraSolids(this.scene,this.camera,this.playerMesh);
    }

    // Walls, towers, shelters and palisades are solid as built, and the
    // engine's test for that goes through every mesh in the world several
    // times a step whether or not anything solid is near. There are only ever
    // a few of them, so the test is switched on within a few paces of one (and
    // underground) and left off in open country, where trunks and boulders
    // are circles and the ground is a height.
    watchSolids(seconds) {
        const scene = this.game.scene, camera = this.camera;
        if (!scene?.meshes || !camera?.position) return Boolean(camera?.checkCollisions);
        this.solidTimer = (this.solidTimer || 0) - (seconds > 0 ? seconds : 0);
        if (this.solidTimer <= 0 || !this.solidThings) {
            this.solidTimer = SOLID_LOOK;
            // The ground belongs to a chunk; anything else that is solid is a thing built or found.
            this.solidThings = scene.meshes.filter(mesh => mesh.checkCollisions && !mesh.homeChunk);
        }
        let near = Boolean(this.game.dungeonSystem?.active);
        const at = camera.position;
        for (let i = 0; !near && i < this.solidThings.length; i++) {
            const mesh = this.solidThings[i];
            if (mesh.isDisposed() || !mesh.isEnabled()) continue;
            const sphere = mesh.getBoundingInfo().boundingSphere, centre = sphere.centerWorld, reach = sphere.radiusWorld + SOLID_RANGE;
            const dx = centre.x - at.x, dy = centre.y - at.y, dz = centre.z - at.z;
            near = dx * dx + dy * dy + dz * dz < reach * reach;
        }
        camera.checkCollisions = near;
        return near;
    }

    // Step out of any trunk, boulder, ore or cactus the last move walked into.
    clearSolids() {
        if (this.isDead || this.game.dungeonSystem?.active) return false;
        const objects = this.game.inventorySystem?.harvestableObjects, at = this.camera.position;
        if(this.game.terrainSystem?.hasNearbyResource?.(at)===false)return false;
        return objects ? clearOf(at, at.y - EYE, objects) : false;
    }
    
    createPlayerMesh() {
        // Player mesh - not visible in first person
        const player = BABYLON.MeshBuilder.CreateBox("player", { width: 1, height: 2, depth: 1 }, this.game.scene);
        player.position = this.camera.position;
        player.isVisible = false;
        
        // Make the player follow the camera
        this.game.scene.onBeforeRenderObservable.add(() => {
            player.position = this.camera.position;
        });
        
        return player;
    }
    
    jump() {
        const now = Date.now();
        
        if (this.isGrounded) {
            // First jump
            this.isJumping = true;
            this.isGrounded = false;
            this.jumpVelocity = this.jumpHeight;
            this.jumpCount = 1;
            this.jumpTimer = now;
            this.canDoubleJump = true;
        } else if (this.canDoubleJump && !this.isFlying) {
            // Check for double jump (second jump while in air)
            if (this.game.dungeonSystem?.active) {
                this.canDoubleJump = false; // No room to take flight under a stone ceiling.
            } else if (now - this.jumpTimer < this.jumpTimerThreshold) {
                // Double jump detected, activate flying
                this.isFlying = true;
                this.jumpVelocity = this.jumpHeight * 0.5; // Initial upward boost
                this.flyingHeight = this.camera.position.y; // Set current height as base flying height
                this.game.audio?.play('whoosh');
            } else {
                // Reset timer for potential double jump
                this.jumpTimer = now;
            }
            this.jumpCount = 2;
            this.canDoubleJump = false;
        } else if (this.isFlying) {
            // While flying, jump again to deactivate flying and fall
            this.isFlying = false;
            this.jumpVelocity = 0; // Start falling
        }
    }
    
    // Handle key state updates
    updateKeyState(keyCode, isPressed) {
        if (Object.hasOwn(this.axes,keyCode)) this.axes[keyCode]=isPressed;
        if (keyCode === 32) { // Space key for jump
            this.keys.jump = isPressed;
        } else if (keyCode === 17) { // Ctrl key for descend
            this.keys.descend = isPressed;
        } else if (keyCode === 16) { // Shift to sprint
            this.keys.sprint = isPressed;
        }
    }
    
    // A quick sidestep along the way the player is moving (a hop backwards
    // when standing still). Blows that land during it miss.
    dodge() {
        const now = performance.now();
        if (this.game.paused || this.isDead || this.isSwimming || this.isFlying || now < (this.dodgeReadyAt || 0)) return false;
        const yaw = this.camera.rotation.y;
        let dx = this.moveX || 0, dz = this.moveZ || 0;
        const length = Math.hypot(dx, dz);
        if (length > .015) { dx /= length; dz /= length; } else { dx = -Math.sin(yaw); dz = -Math.cos(yaw); }
        this.dodgeX = dx; this.dodgeZ = dz;
        this.dodgeLeft = DODGE.distance;
        this.invulnerableUntil = now + DODGE.invulnerable;
        this.dodgeReadyAt = now + DODGE.cooldown * (1 - (this.game.perks?.value('dodge') || 0));
        this.game.audio?.play('dodge');
        return true;
    }

    resetMovement() {
        this.axes = {87:false, 65:false, 83:false, 68:false};
        this.vx = this.vz = this.moveX = this.moveZ = 0;
        this.previous = null;
        this.resetLook();
        this.camera.movement?.resetPanVelocity?.();
        this.camera.movement?.resetRotationVelocity?.();
    }

    resetLook() {
        this.lastPitch=this.camera.rotation?.x ?? 0;
        this.lastYaw=this.camera.rotation?.y ?? 0;
        this.pitchTail=this.yawTail=0;
    }

    settleLook(seconds) {
        const r=this.camera.rotation;
        if(this.lastYaw===undefined) this.resetLook();
        const overhead=this.game.viewSystem?.mode==='overhead';
        const yawChange=r.y-this.lastYaw, pitchChange=r.x-this.lastPitch;
        const yaw=lookRemainder(this.yawTail,yawChange,seconds);
        const pitch=overhead ? 0 : lookRemainder(this.pitchTail,pitchChange,seconds);
        this.lastYaw=r.y+=this.yawTail-yaw;
        this.lastPitch=r.x=overhead ? 0 : Math.max(-1.570796,Math.min(1.570796,r.x+this.pitchTail-pitch));
        this.yawTail=yaw;
        this.pitchTail=pitch;
    }

    // One world-space step per render. Keep walking parallel to the ground
    // even when looking down. Stick input already arrives in world space.
    advance(seconds) {
        const cam=this.camera, dir=cam.cameraDirection, keys=this.axes;
        const side=Number(keys[68])-Number(keys[65]), front=Number(keys[87])-Number(keys[83]);
        const yaw=cam.rotation.y, sin=Math.sin(yaw), cos=Math.cos(yaw);
        const pace=this.moveSpeed/Math.max(1,Math.hypot(side,front));
        const pitch=this.isFlying ? cam.rotation.x : 0;
        const forward=front*pace*Math.cos(pitch);
        let vx=side*pace*cos+forward*sin, vz=forward*cos-side*pace*sin;
        if (seconds>0) {
            vx+=dir.x/seconds;
            vz+=dir.z/seconds;
        }
        const scale=Math.max(1,Math.hypot(vx,vz)/this.moveSpeed);
        vx/=scale; vz/=scale;
        // Integrate exponential acceleration analytically so a press covers
        // the same distance at different frame rates, even on release.
        const tau=(vx||vz) ? .048 : .029, weight=1-Math.exp(-seconds/tau);
        dir.x=vx*seconds+(this.vx-vx)*tau*weight;
        dir.z=vz*seconds+(this.vz-vz)*tau*weight;
        this.vx+=(vx-this.vx)*weight;
        this.vz+=(vz-this.vz)*weight;
        dir.y-=front*pace*Math.sin(pitch)*seconds;
        if (this.dodgeLeft>0) {
            const step=Math.min(this.dodgeLeft,DODGE.speed*seconds,MAX_STEP_UNITS);
            this.dodgeLeft-=step;
            dir.x+=this.dodgeX*step;
            dir.z+=this.dodgeZ*step;
        }
        cam.update();
        this.settleLook(seconds);
    }

    update(seconds=Math.min(MAX_STEP_SECONDS, Math.max(0,this.game.engine.getDeltaTime()/1000))) {
        const deltaTime=seconds*60;
        this.watchSolids(seconds);

        // Check for death first
        if (this.isDead) {
            this.handleDeath();
            return; // Skip other updates if dead
        }

        // Discard residual motion after a warp, respawn or dungeon change.
        if (this.previous && Math.hypot(this.camera.position.x-this.previous.x,this.camera.position.z-this.previous.z)>4) {
            this.vx=this.vz=this.moveX=this.moveZ=0;
            this.resetLook();
        }
        // Remember which way the player is travelling, for the dodge.
        const here = this.camera.position;
        if (this.previous) {
            const stepX = here.x - this.previous.x, stepZ = here.z - this.previous.z;
            if (Math.hypot(stepX, stepZ) < 2) { this.moveX = stepX; this.moveZ = stepZ; }
            this.previous.x = here.x; this.previous.z = here.z;
        } else this.previous = {x: here.x, z: here.z};
        this.advance(seconds);

        // Get current position info
        const x = this.camera.position.x;
        const y = this.camera.position.y;
        const z = this.camera.position.z;
        const terrain = this.game.terrainSystem;
        // Underground the floor is flat stone: no lakes, no sky to fly in.
        const dungeon = this.game.dungeonSystem?.active ? this.game.dungeonSystem : null;
        if (dungeon) this.isFlying = false;
        const terrainHeight = dungeon ? dungeon.floorY : terrain ? terrain.getPerlinHeight(x, z) : 0;
        const waterLevel = terrain?.waterHeight;

        // Deep water floats the player; shallows are simply waded through.
        const depth = !dungeon && terrain && terrain.isWaterArea(x, z) && Number.isFinite(waterLevel)
            ? waterLevel - terrainHeight : 0;
        const surface = waterLevel + this.surfaceOffset;
        const deep = depth > this.swimDepth;
        const wasSwimming = this.isSwimming;
        this.isSwimming = deep && !this.isFlying && y <= surface + 0.45;
        this.isUnderwater = this.isSwimming && y < waterLevel - 0.05;
        if (this.isSwimming && !wasSwimming) this.game.audio?.play('splash');

        // Handle oxygen and drowning
        if (this.isUnderwater) {
            this.oxygenLevel -= this.oxygenDepletionRate * deltaTime;

            // Damage player if out of oxygen
            if (this.oxygenLevel <= 0) {
                this.oxygenLevel = 0;
                this.takeDamage(0.5 * deltaTime, 'drowning'); // Drowning damage
            }
        } else {
            // Refill oxygen above water
            this.oxygenLevel = Math.min(this.maxOxygen, this.oxygenLevel + this.oxygenRefillRate * deltaTime);
        }
        this.moveSpeed = (this.isSwimming ? SPEED.swim
            : depth > 0.35 ? SPEED.wade // Wading through the shallows is slow going.
            : this.keys.sprint ? SPEED.sprint : SPEED.walk) * (1 + (this.game.gear?.stat('swiftness') || 0) / 100)
            * (this.game.buffs?.factor('speed') || 1) * (1 + (this.game.perks?.value('speed') || 0));
        // Venom works on its own clock and cannot be dodged or armoured against.
        if (this.poisonLeft > 0) {
            const seconds = Math.min(.05, (this.game.engine?.getDeltaTime?.() ?? 16) / 1000);
            this.poisonLeft -= seconds;
            this.takeDamage(this.poisonRate * seconds, 'venom');
        }
        // A jump cannot carry the player through a dungeon ceiling.
        if (dungeon && this.camera.position.y > dungeon.floorY + dungeon.ceiling - .5) {
            this.camera.position.y = dungeon.floorY + dungeon.ceiling - .5;
            this.jumpVelocity = Math.min(0, this.jumpVelocity);
        }

        if (this.isFlying) {
            // Handle flying controls
            if (this.keys.jump) {
                // Fly upward when space is held
                this.camera.position.y += this.flyingSpeed * deltaTime;
            }

            if (this.keys.descend) {
                // Descend when ctrl is held
                this.camera.position.y -= this.flyingSpeed * deltaTime;
            }
            // Never sink through the ground or the lake bed.
            if (terrain) this.camera.position.y = Math.max(this.camera.position.y, terrainHeight + 2);

        } else if (this.isSwimming) {
            // Tread water at the surface; hold descend to dive, jump to rise.
            if (this.keys.descend) {
                this.camera.position.y -= this.swimSpeed * deltaTime;
            } else if (this.keys.jump || y < surface) {
                this.camera.position.y = Math.min(surface,
                    y + (this.keys.jump ? this.swimSpeed : 0.05) * deltaTime);
            } else {
                this.camera.position.y = Math.max(surface, y - 0.06 * deltaTime);
            }
            // Keep the player above the lake bed.
            this.camera.position.y = Math.max(this.camera.position.y, terrainHeight + 0.7);

            // Reset jump parameters while swimming
            this.isGrounded = false;
            this.isJumping = false;
            this.jumpCount = 0;
            this.jumpVelocity = 0;
            this.canDoubleJump = false;

        } else if (wasSwimming) {
            // Feet found the bottom again: walk out of the lake.
            this.isGrounded = true;
            this.jumpVelocity = 0;
            if (terrain) this.camera.position.y = terrainHeight + 2;

        } else if (!this.isGrounded) {
            // Normal jumping and gravity when not flying or swimming
            this.camera.position.y += (this.jumpVelocity - this.gravity*(deltaTime+1)*.5)*deltaTime;
            this.jumpVelocity -= this.gravity * deltaTime;

            // Check if we've landed
            // Make sure terrainSystem is initialized before trying to get height
            if (terrain) {
                if (this.camera.position.y <= terrainHeight + 2 && this.jumpVelocity <= 0) {
                    this.camera.position.y = terrainHeight + 2;
                    this.isGrounded = true;
                    this.isJumping = false;
                    this.jumpCount = 0;
                    this.canDoubleJump = false;
                }
            }

            // Check for fall damage
            if (this.isGrounded && this.jumpVelocity < -0.6) {
                // Calculate fall damage based on velocity
                const fallDamage = (Math.abs(this.jumpVelocity) - 0.6) * 50;
                if (fallDamage > 0) {
                    this.takeDamage(fallDamage, 'a long fall');
                }
            }
        } else {
            // Keep camera at terrain height when grounded
            if (terrain) {
                this.camera.position.y = terrainHeight + 2;
            }
        }
    }

    // Handle player taking damage. `cause` names what hurt the player and is
    // A sting: `rate` health a second for `seconds`. A fresh sting restarts the clock.
    poison(rate, seconds) {
        if (this.isDead || this.game.buffs?.has('antivenom')) return;
        if (!(this.poisonLeft > 0)) this.game.uiSystem?.showNotification?.('Poisoned · It will pass');
        this.poisonRate = Math.max(this.poisonLeft > 0 ? this.poisonRate || 0 : 0, rate);
        this.poisonLeft = Math.max(this.poisonLeft || 0, seconds);
    }

    // shown on the death screen.
    takeDamage(amount, cause = 'the wilds') {
        if (this.isDead || !(amount > 0)) return;
        // Armour turns blows, but does nothing against hunger, cold or water.
        if (!ENVIRONMENTAL.has(cause)) {
            if (performance.now() < (this.invulnerableUntil || 0)) return; // Dodged.
            amount *= (1 - (this.game.gear?.stat('armor') || 0) / 100) * (this.game.buffs?.factor('defence') || 1)
                * difficultyOf(this.game.settings).damage;
        }
        this.health -= amount;
        this.lastDamageCause = cause;
        // A blow is felt in the hands, where the controller can do it.
        if (amount >= 3) this.game.gamepad?.rumble?.(Math.min(1, .25 + amount / 30), 160);

        // Sudden blows land at once; gradual harm pulses every few points.
        if (amount >= 3) this.game.effects?.hurt?.(amount);
        else {
            this.slowDamage += amount;
            if (this.slowDamage >= 4) { this.slowDamage = 0; this.game.effects?.hurt?.(1); }
        }

        // Check for death
        if (this.health <= 0) {
            this.health = 0;
            this.isDead = true;
            this.game.progression?.record('deaths');
            this.game.audio?.play('death');

            // Save respawn position
            this.respawnPoint = {
                x: this.camera.position.x,
                y: this.camera.position.y,
                z: this.camera.position.z
            };
        }

        // Update UI if available
        if (this.game.uiSystem) {
            this.game.uiSystem.updateHealthUI(this.health, this.maxHealth);
        }
    }

    // Handle death and respawning
    // Respawning is a gaming term for bringing a character back to life after death
    // This process typically involves a delay and returning to a designated spawn point
    handleDeath() {
        // Drop loot once
        if (!this.lootDropped) {
            this.dropLoot();
            this.lootDropped = true;
            
            this.game.buildSystem?.cancelPlacement?.();
            this.game.uiSystem?.showDeath?.(this.lastDamageCause);

            // Set timer for respawn (a pause to read the summary before returning)
            setTimeout(() => this.respawn(), 4500);
        }
    }
    
    // Drop player's inventory items as loot
    dropLoot() {
        // If inventory system exists, drop items
        if (this.game.inventorySystem) {
            // Falling underground leaves the pack outside, by the entrance.
            const dropPosition = this.game.dungeonSystem?.deathDropPosition?.() || {
                x: this.camera.position.x,
                y: this.camera.position.y,
                z: this.camera.position.z
            };
            
            this.game.inventorySystem.dropAllItems(dropPosition);
        }
    }
    
    // Respawn player
    // This method resets the player's state and returns them to the spawn point
    // Part of the death/respawn cycle in survival games that allows players to continue after dying
    respawn() {
        // Dying underground ends the run: wake at camp, not in the dark.
        this.game.dungeonSystem?.leave?.(false);
        // Reset health
        this.health = this.maxHealth;
        this.isDead = false;
        this.lootDropped = false;
        
        // Move to spawn point
        if (this.game.terrainSystem && this.game.terrainSystem.spawnPosition) {
            const spawnX = this.game.terrainSystem.spawnPosition.x;
            const spawnZ = this.game.terrainSystem.spawnPosition.z;
            const spawnY = this.game.terrainSystem.spawnHeight + 2;
            
            this.camera.position = new BABYLON.Vector3(spawnX, spawnY, spawnZ);
        }
        
        // Reset other states
        this.jumpVelocity = 0;
        this.isGrounded = true;
        this.isJumping = false;
        this.isFlying = false;
        this.isSwimming = false;
        this.isUnderwater = false;
        this.slowDamage = 0;
        this.oxygenLevel = this.maxOxygen;
        
        this.game.survivalSystem && Object.assign(this.game.survivalSystem, {hunger: 75, thirst: 75, cold: 0});
        this.game.uiSystem?.hideDeath?.();
        
        // Update UI
        if (this.game.uiSystem) {
            this.game.uiSystem.updateHealthUI(this.health, this.maxHealth);
        }
        this.game.saveSystem?.save();
    }
}
