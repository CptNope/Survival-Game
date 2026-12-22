// Tests for running smoothly on a phone and for the touch controls: trunks as
// circles, cheap aiming rays, country built and let go a piece at a time, one
// heavy job a frame, copied wildlife, warmed shaders, a quicker automatic
// setting, and a thumbstick that starts under the thumb.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import BABYLON from 'babylonjs';
import {FieldPass} from '../js/components/ground-batches.js';
import { BODY, EYE, SOLIDS, isSolid, standOff, clearOf, withinReach } from '../js/solids.js';
import { TerrainSystem, settle, CHUNK_BUDGET, CHUNK_BOX, chunkInView } from '../js/components/terrain.js';
import { ModelPool } from '../js/models/pool.js';
import { Herd, LOOKS } from '../js/models/herd.js';
import { AnimalSystem } from '../js/components/animals.js';
import { PlayerSystem, SOLID_RANGE, SOLID_LOOK } from '../js/components/player.js';
import { EffectsSystem } from '../js/components/effects.js';
import { UISystem } from '../js/components/ui.js';
import { SurvivalGame, pausesOnBlur } from '../js/game.js';
import { QualitySystem } from '../js/components/quality.js';
import { AUTO, AUTO_KEY, autoStep, rememberAuto, recallAuto } from '../js/quality.js';
import { landmarkForCell, isTrailAt } from '../js/components/exploration.js';
import { TOUCH_DEAD_ZONE, TOUCH_LOOK, TURN_SLOP, MOVE_ZONE, joystickAxes, lookRate, touchZone, trailOrigin, TouchControls } from '../js/components/touch.js';

globalThis.BABYLON = BABYLON;
const near = (a, b, slack = 1e-9) => Math.abs(a - b) <= slack;
const thing = (type, x, z, scale = 1, y = 0) => ({type, mesh: {position: {x, y, z}, scaling: {x: scale}, isPickable: true}});

// --- Trunks and boulders as circles ------------------------------------------------
test('what is solid out in the open is a circle round it, and only as tall as it is', () => {
    assert.deepEqual(Object.keys(SOLIDS).sort(), ['cactus', 'ore', 'rock', 'tree']);
    assert.ok(isSolid('tree') && isSolid('rock') && !isSolid('fiber') && !isSolid('herb') && !isSolid('berry') && !isSolid('mushroom'));
    assert.ok(SOLIDS.tree.radius < .5, 'a trunk, not a canopy');
    assert.ok(BODY < .6, 'and a player who is not a metre wide');
    assert.equal(standOff('tree'), SOLIDS.tree.radius + BODY);
    assert.ok(near(standOff('rock', 1.16), SOLIDS.rock.radius * 1.16 + BODY));
    assert.equal(standOff('fiber'), 0);
    assert.equal(standOff('tree', -3), SOLIDS.tree.radius + BODY, 'a nonsense size is taken as natural size');

    // Walking into a trunk from the west: stopped at arm's length, facing it.
    const tree = thing('tree', 10, 5), limit = standOff('tree');
    let at = {x: 9.6, z: 5};
    assert.equal(clearOf(at, 0, [tree]), true);
    assert.ok(near(at.x, 10 - limit) && near(at.z, 5), JSON.stringify(at));
    assert.equal(clearOf(at, 0, [tree]), false, 'on the line is not inside it');
    // From any side, out along the way you came.
    at = {x: 10.2, z: 5.2};
    clearOf(at, 0, [tree]);
    assert.ok(near(Math.hypot(at.x - 10, at.z - 5), limit) && at.x > 10 && at.z > 5);
    // Out of reach: untouched.
    at = {x: 10 + limit + .01, z: 5};
    assert.equal(clearOf(at, 0, [tree]), false);
    assert.equal(at.x, 10 + limit + .01);
    // Dead centre has no way out to prefer; it still gets out.
    at = {x: 10, z: 5};
    assert.equal(clearOf(at, 0, [tree]), true);
    assert.ok(near(Math.hypot(at.x - 10, at.z - 5), limit));

    // A push that is not square on slides round, a step at a time.
    at = {x: 8, z: 5.3};
    let passed = false;
    for (let step = 0; step < 80; step++) {
        at.x += .1;
        clearOf(at, 0, [tree]);
        assert.ok(Math.hypot(at.x - 10, at.z - 5) >= limit - 1e-9, 'never inside');
        if (at.x > 10 + limit) { passed = true; break; }
    }
    assert.ok(passed, 'the same push carries on past the tree');
    assert.ok(at.z > 5.3, 'having gone round the near side');

    // Bigger things are bigger; a bigger copy is bigger still.
    const rock = thing('rock', 0, 0, 1.1);
    at = {x: 1, z: 0};
    clearOf(at, 0, [rock]);
    assert.ok(near(at.x, SOLIDS.rock.radius * 1.1 + BODY));
    // Jumped clear of a boulder's top, it is no obstacle. A tree cannot be jumped.
    at = {x: .5, z: 0};
    assert.equal(clearOf(at, SOLIDS.rock.top * 1.1 + .01, [rock]), false);
    assert.equal(clearOf(at, SOLIDS.rock.top * 1.1 - .2, [rock]), true);
    at = {x: 9.9, z: 5};
    assert.equal(clearOf(at, 4, [tree]), true, 'a trunk still stands at four metres up');
    assert.equal(clearOf({x: 9.9, z: 5}, SOLIDS.tree.top + .1, [tree]), false, 'flying over the treetops is free');
    // Height is measured from where the thing stands.
    assert.equal(clearOf({x: .5, z: 0}, 5, [thing('rock', 0, 0, 1, 4)]), true, 'a boulder on a hill');

    // Grass, herbs and berries are walked through. So is a tree on its way down.
    for (const soft of ['fiber', 'herb', 'berry', 'mushroom']) assert.equal(clearOf({x: 0, z: 0}, 0, [thing(soft, 0, 0)]), false, soft);
    const felled = thing('tree', 0, 0);
    felled.mesh.isPickable = false;
    assert.equal(clearOf({x: .1, z: 0}, 0, [felled]), false);
    // Two close together: out of both, not ping-ponged back into the first.
    const pair = [thing('tree', 0, 0), thing('tree', 1.2, 0)];
    at = {x: .6, z: .1};
    const worst = () => Math.min(...pair.map(one => Math.hypot(at.x - one.mesh.position.x, at.z - one.mesh.position.z))) - limit;
    clearOf(at, 0, pair);
    assert.ok(worst() > -.06 && at.z > .1, 'nearly clear in one go, and heading for the gap\'s edge: ' + JSON.stringify(at));
    for (let frame = 0; frame < 12; frame++) clearOf(at, 0, pair);
    assert.ok(worst() > -1e-3, 'clear within a few frames: ' + worst());
    assert.ok(near(at.x, .6, .02) && at.z > .4, 'beside the pair, not between them');
    // Far-off things cost nothing and move nothing; odd input is ignored.
    assert.equal(clearOf({x: 500, z: 500}, 0, pair), false);
    assert.equal(clearOf(null, 0, pair), false);
    assert.equal(clearOf({x: 0, z: 0}, 0, null), false);
    assert.equal(clearOf({x: 0, z: 0}, 0, [{type: 'tree'}, {type: 'tree', mesh: {}}]), false);
});

test('the player steps out of trunks after every move, but not underground or when dead', () => {
    const player = Object.create(PlayerSystem.prototype);
    const tree = thing('tree', 3, 0);
    player.camera = {position: {x: 2.8, y: EYE, z: 0}};
    player.game = {inventorySystem: {harvestableObjects: [tree]}, dungeonSystem: {active: false}};
    player.isDead = false;
    assert.equal(player.clearSolids(), true);
    assert.ok(near(player.camera.position.x, 3 - standOff('tree')));
    assert.equal(player.camera.position.y, EYE, 'height is the terrain\'s business');
    // Feet are the eyes less the player's height: a jump over a boulder clears it.
    player.game.inventorySystem.harvestableObjects = [thing('rock', 0, 0)];
    player.camera.position = {x: .3, y: EYE + SOLIDS.rock.top + .05, z: 0};
    assert.equal(player.clearSolids(), false);
    player.camera.position.y = EYE + .5;
    assert.equal(player.clearSolids(), true);
    // A dungeon has walls of its own, and the dead go nowhere.
    player.camera.position = {x: .3, y: EYE, z: 0};
    player.game.dungeonSystem.active = true;
    assert.equal(player.clearSolids(), false);
    player.game.dungeonSystem.active = false; player.isDead = true;
    assert.equal(player.clearSolids(), false);
    assert.equal(player.camera.position.x, .3);
    player.isDead = false; player.game.inventorySystem = null;
    assert.equal(player.clearSolids(), false);
});

test('the real camera is put back outside a trunk before the frame is drawn', () => {
    const engine = new BABYLON.NullEngine(), scene = new BABYLON.Scene(engine);
    try {
        const camera = new BABYLON.FreeCamera('eyes', new BABYLON.Vector3(0, EYE, 0), scene);
        const player = Object.create(PlayerSystem.prototype);
        Object.assign(player, {camera, isDead: false, game: {inventorySystem: {harvestableObjects: [thing('tree', 1, 0)]}}});
        camera.onAfterCheckInputsObservable.add(() => player.clearSolids());
        // A step that would end inside the trunk.
        camera.cameraDirection.x = .8;
        scene.render();
        assert.ok(camera.position.x <= 1 - standOff('tree') + 1e-6, 'x ' + camera.position.x);
        assert.ok(camera.position.x > 0, 'but it did move');
    } finally { engine.dispose(); }
});

test('the engine\'s own collision test runs only near something built, and underground', () => {
    const engine = new BABYLON.NullEngine(), scene = new BABYLON.Scene(engine);
    try {
        const camera = new BABYLON.FreeCamera('eyes', new BABYLON.Vector3(0, 4, 0), scene);
        camera.ellipsoid = new BABYLON.Vector3(1, 1.8, 1);
        camera.checkCollisions = true;
        camera.inertia = .12;   // As the game sets it.
        const player = Object.create(PlayerSystem.prototype);
        Object.assign(player, {camera, isDead: false, game: {scene, dungeonSystem: {active: false}, inventorySystem: {harvestableObjects: []}}});
        // Open country: the ground is solid in name, but it belongs to a chunk and is a height to the player.
        const ground = BABYLON.MeshBuilder.CreateGround('terrain_0_0', {width: 32, height: 32}, scene);
        ground.checkCollisions = true; ground.homeChunk = {x: 0, z: 0}; ground.computeWorldMatrix(true);
        const deer = BABYLON.MeshBuilder.CreateBox('deer', {size: 1}, scene);
        deer.position.set(1, 4, 0); deer.computeWorldMatrix(true);
        assert.equal(player.watchSolids(.016), false);
        assert.equal(camera.checkCollisions, false, 'nothing built for miles: the test is off');
        assert.deepEqual(player.solidThings, []);
        // A wall goes up twenty paces off. It is noticed within a quarter of a second, and is still too far to matter.
        const wall = BABYLON.MeshBuilder.CreateBox('wall', {width: .4, height: 4, depth: 4}, scene);
        wall.position.set(20, 4, 0); wall.checkCollisions = true; wall.computeWorldMatrix(true);
        assert.equal(player.watchSolids(SOLID_LOOK / 2), false);
        assert.deepEqual(player.solidThings, [], 'not looked for every frame');
        assert.equal(player.watchSolids(SOLID_LOOK / 2 + .001), false);
        assert.deepEqual(player.solidThings, [wall]);
        const radius = wall.getBoundingInfo().boundingSphere.radiusWorld;
        // Walking up to it: on from a few paces out, so there is never a step taken blind.
        camera.position.x = 20 - radius - SOLID_RANGE - .1;
        assert.equal(player.watchSolids(.016), false);
        camera.position.x = 20 - radius - SOLID_RANGE + .1;
        assert.equal(player.watchSolids(.016), true);
        assert.equal(camera.checkCollisions, true);
        assert.ok(SOLID_RANGE >= 4, 'several paces, where a step is a third of one at most');
        // And it stops you, as it always did.
        camera.position.set(17.5, 4, 0);
        player.watchSolids(.016);
        camera.cameraDirection.x = 1.5;
        scene.render();
        assert.ok(camera.position.x > 18 && camera.position.x < 18.81, 'stopped a body\'s width short of the wall\'s face (19.8): x ' + camera.position.x);
        // Left off by mistake, the same step would carry straight through it.
        camera.position.set(17.5, 4, 0); camera.cameraDirection.set(1.5, 0, 0);
        camera.checkCollisions = false;
        scene.render();
        assert.ok(camera.position.x > 18.9, 'x ' + camera.position.x);
        // In open country the same step is simply taken.
        camera.position.set(-40, 4, 0);
        assert.equal(player.watchSolids(.016), false);
        camera.cameraDirection.set(.3, 0, 0);
        scene.render();
        assert.ok(camera.position.x > -39.75, 'x ' + camera.position.x);
        // A wall taken down or switched off no longer counts; underground the test is always on.
        camera.position.set(17.5, 4, 0);
        wall.setEnabled(false);
        assert.equal(player.watchSolids(.016), false);
        wall.setEnabled(true);
        assert.equal(player.watchSolids(.016), true);
        wall.dispose();
        assert.equal(player.watchSolids(.016), false);
        player.game.dungeonSystem.active = true;
        assert.equal(player.watchSolids(.016), true);
        // A stand-in scene with no meshes (as older tests use) is left alone.
        const bare = Object.create(PlayerSystem.prototype);
        Object.assign(bare, {camera: {checkCollisions: true}, game: {scene: {}}});
        assert.equal(bare.watchSolids(.016), true);
        assert.equal(bare.camera.checkCollisions, true);
    } finally { engine.dispose(); }
});

test('the game itself is wired to all of this', () => {
    // The player's own constructor hooks the trunk check to the camera.
    const engine = new BABYLON.NullEngine(), scene = new BABYLON.Scene(engine);
    try {
        const game = {scene, engine, terrainSystem: {spawnPosition: {x: 0, y: 2, z: 0}, getPerlinHeight: () => 2},
            inventorySystem: {harvestableObjects: [thing('tree', 1, 0, 1, 2)]}};
        const player = new PlayerSystem(game);
        assert.equal(player.camera.onAfterCheckInputsObservable.observers.length, 1);
        player.camera.cameraDirection.x = .8;
        scene.render();
        assert.ok(player.camera.position.x > 0 && player.camera.position.x <= 1 - standOff('tree') + 1e-6, 'x ' + player.camera.position.x);
    } finally { engine.dispose(); }
    const read = name => readFileSync(new URL('../' + name, import.meta.url), 'utf8');
    // Shaders are warmed while the loading screen still covers the view.
    const main = read('js/main.js');
    assert.ok(main.indexOf('game.warmShaders()') > 0 && main.indexOf('game.warmShaders()') < main.indexOf("getElementById('loadingScreen').style.display = 'none'"));
    // Each turn of the loop is a new frame for the one-heavy-job rule, counted before country is loaded.
    const loop = read('js/game.js');
    const counted = loop.indexOf('this.frame = (this.frame || 0) + 1'), queued = loop.indexOf('this.terrainSystem.processChunkQueue()');
    assert.ok(counted > 0 && counted < queued);
    // The terrain installs its view shortcut as it is made, and the player checks for
    // anything built nearby at the top of every update.
    assert.match(read('js/components/terrain.js'), /this\.watchView\(\);\s+this\.warmModels\(\);/);
    assert.match(read('js/components/player.js'), /update\(seconds=[^\n]+\{\s+const deltaTime\s*=\s*seconds\*60;\s+this\.watchSolids\(seconds\)/);
    // Wildlife originals are made up front, and legends' lairs take their turn like places do.
    assert.match(read('js/components/animals.js'), /this\.herd = new Herd\(game\.scene\);\s+this\.herd\.warm\(\)/);
    assert.match(read('js/components/legends.js'), /!this\.markers\.has\(legend\.id\) && game\.claimHeavy\?\.\(\) !== false/);
    // The two new modules are kept for offline play.
    const worker = read('sw.js');
    for (const file of ['./js/solids.js', './js/models/herd.js']) assert.ok(worker.includes(`'${file}'`), file + ' is not precached');
    // The controls say how they now work.
    const ui = read('js/components/ui.js');
    assert.match(ui, /\['RUN', 'Tap to sprint; tap again, or stop, to walk'\]/);
    assert.match(ui, /It starts under your thumb anywhere in the lower left/);
});

// --- Aiming --------------------------------------------------------------------------
test('an aiming ray is only tried against what is near enough to hit', () => {
    const engine = new BABYLON.NullEngine(), scene = new BABYLON.Scene(engine);
    try {
        const box = (name, x) => { const mesh = BABYLON.MeshBuilder.CreateBox(name, {size: 1}, scene); mesh.position.x = x; mesh.computeWorldMatrix(true); return mesh; };
        const close = box('close', 3), far = box('far', 40), hidden = box('hidden', 2), ghost = box('ghost', 2.5), off = box('off', 2.2);
        hidden.isVisible = false; ghost.isPickable = false; off.setEnabled(false);
        const origin = new BABYLON.Vector3(0, 0, 0), allowed = withinReach(origin, 5);
        assert.deepEqual([close, far, hidden, ghost, off].map(allowed), [true, false, false, false, false]);
        // Big things count from their edge, not their middle.
        const ground = BABYLON.MeshBuilder.CreateGround('ground', {width: 32, height: 32}, scene);
        ground.position.x = 18; ground.computeWorldMatrix(true);
        assert.equal(allowed(ground), true, 'the chunk you are standing on the edge of');
        ground.position.x = 60; ground.computeWorldMatrix(true);
        assert.equal(allowed(ground), false);
        // The answer is the same as an unfiltered ray's.
        const ray = new BABYLON.Ray(origin, new BABYLON.Vector3(1, 0, 0), 5);
        assert.equal(scene.pickWithRay(ray, allowed).pickedMesh, scene.pickWithRay(ray).pickedMesh);
        assert.equal(scene.pickWithRay(ray, allowed).pickedMesh, close);
        // And the predicate was asked about everything but intersected almost nothing.
        let tried = 0;
        const counting = mesh => { const ok = allowed(mesh); if (ok) tried++; return ok; };
        scene.pickWithRay(ray, counting);
        assert.equal(tried, 1, 'one of six meshes went on to the triangle test');
        // The game's own aim uses it.
        const game = Object.create(SurvivalGame.prototype);
        const camera = new BABYLON.FreeCamera('eyes', new BABYLON.Vector3(0, 0, 0), scene);
        camera.setTarget(new BABYLON.Vector3(1, 0, 0)); camera.computeWorldMatrix(true);
        Object.assign(game, {scene, playerSystem: {camera}, viewSystem: null});
        let predicate = null;
        const real = scene.pickWithRay.bind(scene);
        scene.pickWithRay = (r, p) => { predicate = p; return real(r, p); };
        assert.equal(game.pickTarget(5).pickedMesh, close);
        assert.equal(typeof predicate, 'function');
        assert.equal(predicate(far), false);
    } finally { engine.dispose(); }
});

test('the hint under the crosshair looks once, not twice, through the player\'s own eyes', () => {
    const ui = Object.create(UISystem.prototype);
    const tree = {type: 'tree', hits: 0, mesh: {}}, deer = {kind: 'deer', health: 20, maxHealth: 20};
    let looks = [];
    const hits = {far: {hit: true, distance: 6, pickedMesh: 'deer'}};
    const game = ui.game = {
        buildSystem: {placing: null},
        inventorySystem: {inventory: {}, findTarget(hit) { this.given = hit; return hit?.pickedMesh === 'tree' ? tree : null; }},
        combatSystem: {reach: () => 7, targeted(hit) { this.given = hit; return hit?.pickedMesh === 'deer' ? deer : null; }},
        pickTarget(range) { looks.push(range); return hits.far; },
        viewSystem: {firstPerson: true}
    };
    // A deer six metres off: out of the axe's reach for gathering, inside the spear's.
    assert.match(ui.targetHint({isDead: false}), /20 \/ 20/);
    assert.deepEqual(looks, [7], 'one look, at the longer of the two reaches');
    assert.equal(game.inventorySystem.given, null, 'gathering was told nothing is within five metres');
    assert.equal(game.combatSystem.given, hits.far);
    // A tree three metres off.
    looks = []; hits.far = {hit: true, distance: 3, pickedMesh: 'tree'};
    assert.match(ui.targetHint({isDead: false}), /chop wood/);
    assert.deepEqual(looks, [7]);
    // Nothing in the way: both are told so, neither looks again.
    looks = []; hits.far = {hit: false};
    game.combatSystem.reach = () => 5;
    game.dungeonSystem = {interaction: () => ({label: 'something else'})};
    assert.equal(ui.targetHint({isDead: false}), 'something else');
    assert.deepEqual(looks, [5]);
    assert.deepEqual([game.inventorySystem.given, game.combatSystem.given], [null, null]);
    // The outside views aim differently for each question, so each still asks for itself.
    looks = []; game.viewSystem.firstPerson = false;
    ui.targetHint({isDead: false});
    assert.deepEqual(looks, [], 'left to findTarget and targeted');
    assert.deepEqual([game.inventorySystem.given, game.combatSystem.given], [undefined, undefined]);
});

test('the HUD writes to the page only when a value has changed', () => {
    const ui = Object.create(UISystem.prototype);
    const made = {};
    const element = id => made[id] || (made[id] = {writes: 0, _text: '', _value: 0, hidden: false,
        get textContent() { return this._text; }, set textContent(v) { this._text = v; this.writes++; },
        get value() { return this._value; }, set value(v) { this._value = v; this.writes++; },
        classList: {toggle() {}}});
    ui.$ = element;
    ui.game = {survivalSystem: {hunger: 80, thirst: 60.04, cold: 5, water: 0}, inventorySystem: {inventory: {waterskin: 0}}};
    ui.updateSurvivalUI(); ui.updateHealthUI(90, 100); ui.updateOxygenUI(50, 100);
    const first = Object.fromEntries(Object.entries(made).map(([id, e]) => [id, e.writes]));
    assert.equal(made['hunger-value'].textContent, '80%');
    assert.equal(made['health-value'].textContent, '90 / 100');
    assert.equal(made.thirst.value, 60);
    // The same again, and a change too small to see: nothing is written.
    ui.game.survivalSystem.thirst = 60.01;
    for (let n = 0; n < 5; n++) { ui.updateSurvivalUI(); ui.updateHealthUI(90, 100); ui.updateOxygenUI(50, 100); ui.updateWeatherUI('Clear skies'); }
    made['weather-status'].writes -= 1;   // Its one real write.
    assert.deepEqual(Object.fromEntries(Object.entries(made).map(([id, e]) => [id, e.writes])), {...first, 'weather-status': 0});
    // A real change writes just that.
    ui.game.survivalSystem.hunger = 70;
    ui.updateSurvivalUI();
    assert.equal(made['hunger-value'].textContent, '70%');
    assert.equal(made['hunger-value'].writes, first['hunger-value'] + 1);
    assert.equal(made['cold-value'].writes, first['cold-value']);
    // A waterskin shows its measures beside the thirst.
    ui.game.inventorySystem.inventory.waterskin = 1; ui.game.survivalSystem.water = 2;
    ui.updateSurvivalUI();
    assert.match(made['thirst-value'].textContent, /^●●○* 61%$/);
    // With a full breath the oxygen row is hidden and left alone.
    const before = made.oxygen.writes;
    ui.updateOxygenUI(100, 100);
    assert.equal(made['oxygen-row'].hidden, true);
    assert.equal(made.oxygen.writes, before);
});

// --- Country a piece at a time ---------------------------------------------------------
function country() {
    const engine = new BABYLON.NullEngine(), scene = new BABYLON.Scene(engine);
    const harvestables = [], claims = [];
    const terrain = Object.create(TerrainSystem.prototype);
    Object.assign(terrain, {
        scene, chunkSize: 32, renderDistance: 2, currentChunkX: 0, currentChunkZ: 0,
        spawnPosition: {x: 0, z: 0}, spawnHeight: 2, spawnAreaRadius: 10,
        waterHeight: 1, waterMeshes: [], harvestedIds: new Set(), harvestedOn: new Map(),
        chunkMap: new Map(), pendingChunks: [], pendingChunkKeys: new Set(),
        game: {scene, inventorySystem: {harvestableObjects: harvestables}, registerModelShadow() {}, claimHeavy() { claims.push(1); return true; }}
    });
    return {engine, scene, terrain, harvestables, claims, inventory: terrain.game.inventorySystem};
}

test('a chunk is the same built in pieces as built whole, and is on the map from the first piece', () => {
    const {engine, terrain, inventory} = country();
    try {
        terrain.generateChunk(1, 1);
        const whole = terrain.chunkMap.get('1,1');
        assert.equal(whole.pending, undefined);
        assert.ok(whole.mesh && whole.groundCover && whole.objects.length > 4);
        const ids = whole.objects.map(obj => obj.resourceId).sort();
        assert.equal(terrain.generateChunk(1, 1), undefined, 'asking twice builds nothing more');
        assert.equal(inventory.harvestableObjects.length, whole.objects.length);

        const steps = terrain.chunkSteps(3, 1);
        assert.ok(steps.length>6);
        assert.equal(terrain.chunkMap.has('3,1'), false);
        while(!terrain.chunkMap.has('3,1'))steps.shift()();
        const part = terrain.chunkMap.get('3,1');
        assert.deepEqual([part.pending, part.objects.length, part.water.length, part.groundCover], [true, 0, 0, null]);
        assert.ok(!part.mesh.checkCollisions && part.mesh.isWorldMatrixFrozen && part.mesh.isPickable, 'frozen ground is picked directly and height sampled');
        assert.equal(terrain.recolorChunk(part), true, 'a half-built chunk can be repainted');
        steps.shift()(); // placement plan
        steps.shift()(); // publish props
        assert.ok(part.objects.length > 4 && part.groundCover === null);
        assert.ok(part.objects.every(obj => inventory.harvestableObjects.includes(obj)));
        steps.shift()();
        assert.ok(part.groundCover);
        assert.equal(part.pending, true);
        steps.shift()();
        assert.equal(steps.length,0);
        assert.equal(part.pending, undefined);

        // The same country comes out either way.
        const again = country();
        try {
            for (const step of again.terrain.chunkSteps(1, 1)) step();
            assert.deepEqual(again.terrain.chunkMap.get('1,1').objects.map(obj => obj.resourceId).sort(), ids);
        } finally { again.engine.dispose(); }
    } finally { engine.dispose(); }
});

test('placed props are frozen in place, cheap to cull, and solid only as circles', () => {
    const {engine, scene, terrain, inventory} = country();
    try {
        terrain.generateChunk(1, 1);
        const props = inventory.harvestableObjects;
        assert.ok(props.some(obj => obj.type === 'tree') && props.some(obj => obj.type === 'rock'));
        for (const {mesh, type} of props) {
            assert.equal(mesh.isWorldMatrixFrozen, true, type);
            assert.equal(mesh.checkCollisions, false, type);
            // Frozen where it was put, not at the origin: a ray finds it there.
            const sphere = mesh.getBoundingInfo().boundingSphere.centerWorld;
            assert.ok(Math.hypot(sphere.x - mesh.position.x, sphere.z - mesh.position.z) < 4, type);
        }
        const loose = new BABYLON.Mesh('loose', scene);
        loose.position.x = 9;
        assert.equal(settle(loose), loose);
        assert.equal(loose.getWorldMatrix().m[12], 9);
        loose.position.x = 20; loose.computeWorldMatrix();
        assert.equal(loose.getWorldMatrix().m[12], 9, 'settled means it stays put');
        assert.doesNotThrow(() => settle({computeWorldMatrix() {}}), 'a stand-in mesh with nothing to freeze');

        // Struck, a frozen tree still shakes; the shake over, it is frozen again.
        const tree = props.find(obj => obj.type === 'tree');
        const effects = Object.create(EffectsSystem.prototype);
        Object.assign(effects, {tweens: [], reducedMotion: false, swing() {}, burst() {}});
        const rest = tree.mesh.rotation.x;
        effects.strike(tree, null, 'wood', false);
        assert.equal(tree.mesh.isWorldMatrixFrozen, false);
        const shake = effects.tweens.at(-1);
        shake.step(.1);
        assert.notEqual(tree.mesh.rotation.x, rest, 'it leans');
        // On the next frame the engine works its position out afresh, as it would not while frozen.
        const before = Array.from(tree.mesh.getWorldMatrix().m);
        scene.incrementRenderId();
        tree.mesh.computeWorldMatrix();
        assert.notDeepEqual(Array.from(tree.mesh.getWorldMatrix().m), before, 'and is seen to');
        shake.done();
        assert.equal(tree.mesh.rotation.x, rest);
        assert.equal(tree.mesh.isWorldMatrixFrozen, true);
        // Felled, it is unfrozen for good, so it can topple and shrink away.
        let released = false;
        effects.fell(tree, () => { released = true; });
        assert.equal(tree.mesh.isWorldMatrixFrozen, false);
        assert.equal(tree.mesh.isPickable, false);
        effects.tweens.at(-1).step(.5);
        assert.ok(tree.mesh.rotation.x !== rest);
        // A shake that ends after the felling began does not freeze it mid-fall.
        shake.done();
        assert.equal(tree.mesh.isWorldMatrixFrozen, false);
        effects.tweens.at(-1).done();
        assert.equal(released, true);
    } finally { engine.dispose(); }
});
test('the queue spreads streaming work across frames and never starts two chunks at once', () => {
    const {engine, terrain, claims} = country();
    try {
        assert.equal(CHUNK_BUDGET > 0 && CHUNK_BUDGET <= 6, true);
        assert.equal(terrain.processChunkQueue(), false, 'nothing queued, nothing done');
        assert.equal(claims.length, 0);
        terrain.queueChunk(1, 0); terrain.queueChunk(1, 1); terrain.queueChunk(1, 0);
        assert.equal(terrain.pendingChunks.length, 2, 'the same chunk is not queued twice');
        const finish = (id,budget) => {
            let ticks=0;
            do {
                assert.ok(++ticks<100,'chunk queue makes progress');
                assert.equal(terrain.processChunkQueue(budget),true);
            }while(!terrain.chunkMap.has(id)||terrain.chunkMap.get(id).pending);
            return ticks;
        };
        assert.ok(terrain.processChunkQueue(0));
        assert.ok(!terrain.chunkMap.has('1,0'),'no half-sampled ground');
        const stages=[];
        for(let frame=0;frame<80;frame++){
            assert.equal(terrain.processChunkQueue(0),true);
            const chunk=terrain.chunkMap.get('1,0');
            if(!chunk)continue;
            const stage=[Boolean(chunk.mesh),chunk.objects.length>0,Boolean(chunk.groundCover),chunk.pending===true];
            if(String(stage)!==String(stages.at(-1)))stages.push(stage);
            if(!chunk.pending){assert.equal(claims.length,frame+2);break}
        }
        assert.deepEqual(stages, [[true,false,false,true],[true,true,false,true],[true,true,true,true],[true,true,true,false]]);
        assert.equal(terrain.chunkMap.has('1,1'),false);
        terrain.queueChunk(0,1);
        assert.ok(finish('1,1',1e9)>1,'expensive stages still run separately');
        assert.equal(terrain.chunkMap.has('0,1'),false);
        finish('0,1',1e9);
        // A queued chunk that is out of range by the time its turn comes is dropped.
        terrain.queueChunk(2, 2); terrain.queueChunk(-1, 0);
        terrain.currentChunkX = -3;
        assert.equal(terrain.beyond(2, 2), true);
        finish('-1,0',1e9);
        assert.deepEqual([terrain.chunkMap.has('2,2'), terrain.chunkMap.has('-1,0')], [false, true]);
        assert.equal(terrain.pendingChunks.length, 0);
        // A chunk begun is finished even if the player has since moved on.
        terrain.currentChunkX = 0;
        terrain.queueChunk(2, 0);
        terrain.processChunkQueue(0);
        terrain.currentChunkX = 9;
        finish('2,0',0);
        assert.equal(terrain.chunkMap.get('2,0').pending, undefined);
    } finally { engine.dispose(); }
});

test('crossing a border lets distant chunks go one a frame, and never one half built or back in range', () => {
    const {engine, scene, terrain, inventory} = country();
    try {
        for (const [x, z] of [[0, 0], [1, 0], [2, 0], [-2, 0], [-2, 1]]) terrain.generateChunk(x, z);
        const total = inventory.harvestableObjects.length, west = terrain.chunkMap.get('-2,0');
        const westProps = west.objects.length, westMeshes = [west.mesh, west.groundCover, ...west.objects.map(obj => obj.mesh)];
        assert.ok(westProps > 3);
        // One chunk east: the two western chunks are now too far.
        terrain.currentChunkX = 1;
        terrain.updateChunks();
        assert.deepEqual(terrain.unloading, ['-2,0', '-2,1']);
        assert.equal(terrain.chunkMap.size, 5, 'nothing is thrown away on the spot');
        assert.equal(inventory.harvestableObjects.length, total);
        assert.ok(terrain.pendingChunks.length > 10, 'and the new country is queued');
        terrain.updateChunks();
        assert.deepEqual(terrain.unloading, ['-2,0', '-2,1'], 'asking again queues nothing twice');
        // First frame: one goes, with everything on it.
        terrain.processChunkQueue(0);
        assert.equal(terrain.chunkMap.has('-2,0'), false);
        assert.equal(terrain.chunkMap.has('-2,1'), true);
        assert.ok(westMeshes.every(mesh => mesh.isDisposed()));
        assert.equal(inventory.harvestableObjects.length, total - westProps, 'its props are no longer there to gather or bump into');
        assert.ok(inventory.harvestableObjects.every(obj => !obj.mesh.isDisposed()));
        // The player turns back before the second goes: it is kept.
        terrain.currentChunkX = 0;
        terrain.processChunkQueue(0);
        assert.equal(terrain.chunkMap.has('-2,1'), true);
        assert.deepEqual(terrain.unloading, []);
        // A chunk still being built is not pulled out from under its builder.
        terrain.pendingChunks.length = 0; terrain.pendingChunkKeys.clear();
        while (terrain.building) terrain.processChunkQueue(0);   // Whatever was under way is finished.
        terrain.queueChunk(0, 2);
        for(let i=0;i<40&&!terrain.chunkMap.has('0,2');i++)terrain.processChunkQueue(0);
        assert.equal(terrain.chunkMap.get('0,2').pending, true);
        terrain.currentChunkZ = -3;
        terrain.unloading = ['0,2'];
        terrain.processChunkQueue(0);
        assert.equal(terrain.chunkMap.has('0,2'), true, 'it is finished first');
        assert.deepEqual(terrain.unloading, ['0,2']);
        for (let frame = 0; frame < 64 && terrain.chunkMap.has('0,2'); frame++) terrain.processChunkQueue(0);
        assert.equal(terrain.chunkMap.has('0,2'), false, 'then let go');
        // Unloading by hand: gone from the map, and harmless to ask for twice.
        assert.equal(terrain.unloadChunk('1,0'), true);
        assert.equal(terrain.unloadChunk('1,0'), false);
        assert.equal(scene.meshes.filter(mesh => /^terrain_1_0$/.test(mesh.name)).length, 0);
        // Regrowth leaves a chunk whose props are not planted yet to plant its own.
        const steps = terrain.chunkSteps(3, 3);
        while(!terrain.chunkMap.has('3,3'))steps.shift()();
        terrain.harvestedIds.add('3,3:tree:0'); terrain.harvestedOn.set('3,3:tree:0', 1);
        const before = inventory.harvestableObjects.length;
        terrain.regrow(99);
        assert.equal(inventory.harvestableObjects.length, before, 'nothing planted early');
        for(const step of steps)step();
        const ids = terrain.chunkMap.get('3,3').objects.map(obj => obj.resourceId);
        assert.equal(new Set(ids).size, ids.length, 'and nothing planted twice');
    } finally { engine.dispose(); }
});

test('only one heavy job runs in a frame: country first, then an animal or a place the frame after', () => {
    const game = Object.create(SurvivalGame.prototype);
    game.frame = 7;
    assert.equal(game.claimHeavy(), true);
    assert.equal(game.claimHeavy(), false, 'the second to ask this frame waits');
    game.frame = 8;
    assert.equal(game.claimHeavy(), true);

    // An animal due to arrive waits out a busy frame without losing its turn.
    const engine = new BABYLON.NullEngine(), scene = new BABYLON.Scene(engine);
    try {
        engine.getDeltaTime = () => 16;
        let busy = true;
        const animals = Object.create(AnimalSystem.prototype);
        Object.assign(animals, {
            animals: [], animalSpawnTimer: 99999, animalSpawnInterval: 6500, maxAnimals: 12, maxWolves: 3,
            ai: {update() {}, updateBolts() {}, clearBolts() {}},
            game: {scene, engine, paused: false, dayTime: 100, dayLength: 300, dayCount: 1, settings: {}, audio: {play() {}},
                claimHeavy: () => !busy, registerModelShadow() {},
                playerSystem: {camera: {position: new BABYLON.Vector3(0, 4, 0)}, isDead: false},
                terrainSystem: {getPerlinHeight: () => 2, isWaterArea: () => false, waterHeight: 1},
                dungeonSystem: {active: false}, survivalSystem: {isNight: () => false}}
        });
        animals.isNight = () => false;
        animals.update();
        assert.equal(animals.animals.length, 0, 'not on a frame that is loading country');
        assert.ok(animals.animalSpawnTimer > animals.animalSpawnInterval, 'its turn is kept');
        busy = false;
        animals.update();
        assert.equal(animals.animals.length, 1);
        assert.equal(animals.animalSpawnTimer, 0);
    } finally { engine.dispose(); }
});

// --- Asking chunks, not trees, what is in view -------------------------------------------
test('a chunk is in view unless it lies wholly behind one side of the view', () => {
    // A view looking east from the origin: everything with x > 0, a hundred paces deep.
    const plane = (x, y, z, d) => ({normal: {x, y, z}, d});
    const east = [plane(1, 0, 0, 0), plane(-1, 0, 0, 100), plane(0, 1, 0, 50), plane(0, -1, 0, 50), plane(0, 0, 1, 50), plane(0, 0, -1, 50)];
    assert.equal(chunkInView(1, 0, 32, east), true);
    assert.equal(chunkInView(-2, 0, 32, east), false, 'behind');
    assert.equal(chunkInView(5, 0, 32, east), false, 'too far');
    assert.equal(chunkInView(1, 3, 32, east), false, 'off to one side');
    // Generous at the edges: a chunk whose own ground ends short of the view still counts
    // if a canopy could overhang into it.
    assert.equal(chunkInView(0, 0, 32, east), true, 'straddling the line');
    assert.equal(chunkInView(-1, 0, 32, east), false, 'its nearest edge, margin and all, is ten short of the line');
    const near = [plane(1, 0, 0, -(16 + CHUNK_BOX.margin - 1)), ...east.slice(1)];
    assert.equal(chunkInView(0, 0, 32, near), true, 'inside the margin');
    const beyond = [plane(1, 0, 0, -(16 + CHUNK_BOX.margin + 1)), ...east.slice(1)];
    assert.equal(chunkInView(0, 0, 32, beyond), false, 'outside it');
    // Tall: a view that only sees high up still sees a chunk's treetops, not the sky above them.
    assert.equal(chunkInView(1, 0, 32, [...east.slice(0, 2), plane(0, 1, 0, -(CHUNK_BOX.high - 1)), ...east.slice(3)]), true);
    assert.equal(chunkInView(1, 0, 32, [...east.slice(0, 2), plane(0, 1, 0, -(CHUNK_BOX.high + 1)), ...east.slice(3)]), false);
    assert.ok(CHUNK_BOX.margin >= 5 && CHUNK_BOX.high >= 30 && CHUNK_BOX.low <= -8, 'room for a canopy, a hilltop pine and a lake bed');
});

test('skipping chunks out of view never changes what is drawn', () => {
    const {engine, scene, terrain, inventory} = country();
    try {
        const camera = new BABYLON.FreeCamera('eyes', new BABYLON.Vector3(0, 4, 0), scene);
        camera.minZ = .1; camera.maxZ = 400;
        scene.activeCamera = camera;
        const everything = scene.getActiveMeshCandidates.bind(scene);
        terrain.propGroups=[];
        terrain.grassGroups=new Map();
        terrain.fieldPass=new FieldPass(scene);
        terrain.watchView();
        const watched = scene.getActiveMeshCandidates;
        for (let x = -2; x <= 2; x++) for (let z = -2; z <= 2; z++) terrain.generateChunk(x, z);
        const props = inventory.harvestableObjects;
        assert.ok(props.length > 150);
        // Everything a chunk owns knows its chunk; nothing else does.
        for (const [, chunk] of terrain.chunkMap) {
            assert.equal(chunk.mesh.homeChunk, chunk);
            assert.equal(chunk.groundCover.homeChunk, chunk);
            assert.ok(chunk.objects.every(obj => obj.mesh.homeChunk === chunk));
        }
        const deer = BABYLON.MeshBuilder.CreateBox('deer', {size: 1}, scene);
        deer.position.set(-40, 3, 0);
        assert.equal(deer.homeChunk, undefined);
        assert.ok([...terrain.pool.sources.values()].every(source => source.homeChunk === undefined), 'nor the hidden originals the copies are drawn from');

        const active = () => new Set(scene.getActiveMeshes().data.slice(0, scene.getActiveMeshes().length));
        // The engine itself only tests a mesh's bounding sphere, which lets in things whose
        // every corner is off screen. This is the exact test: is any of the mesh's true box in view?
        const trulyInView = (mesh, planes) => {
            if (mesh.thinInstanceCount) mesh.thinInstanceRefreshBoundingInfo(false);
            else if (!mesh.isAnInstance) { mesh.unfreezeWorldMatrix(); mesh.refreshBoundingInfo(); }   // The ground's box, from its real heights.
            return mesh.getBoundingInfo().boundingBox.isInFrustum(planes);
        };
        let fewest = Infinity, total = 0, poses = 0, spared = 0;
        // A walk about with the head turning every way, looking up and down, and from the air.
        for (let step = 0; step < 240; step++) {
            camera.position.set(Math.sin(step * .7) * 55, step % 9 === 8 ? 45 : 4 + (step % 4), Math.cos(step * 1.3) * 55);
            camera.rotation.set([0, -.6, .9, 1.45, -1.2][step % 5], step * .83, 0);
            scene.getActiveMeshCandidates = watched;
            scene.render();
            const quick = new Set([...active()].filter(m=>!m.renderBatch)), asked=scene.getActiveMeshCandidates().length;
            for(const group of terrain.propGroups)for(const m of group.members)quick.add(m);
            for(const group of terrain.grassGroups.values())for(const m of group.tiles)quick.add(m);
            for(const {mesh} of terrain.chunkMap.values())if(terrain.nearGround.mesh.isVisible && (terrain.nearGround.previous & mesh.groundSlot.bit))quick.add(mesh);
            scene.getActiveMeshCandidates = () => {
                const data=everything().data.filter(m=>!m.renderBatch);
                return {data,length:data.length};
            };
            scene.render();
            const full = active(), planes = scene.frustumPlanes;
            for (const mesh of quick) assert.ok(full.has(mesh), `pose ${step}: ${mesh.name} drawn only the quick way`);
            for (const mesh of full) {
                if (quick.has(mesh)) continue;
                spared++;
                assert.equal(trulyInView(mesh, planes), false, `pose ${step}: ${mesh.name} was skipped but part of it is on screen`);
            }
            fewest = Math.min(fewest, asked); total += asked; poses++;
        }
        assert.ok(spared > 0, 'and it spares the graphics chip some things the engine would have sent it for nothing');
        const all = scene.meshes.length;
        assert.ok(total / poses < all * .7, `on average ${Math.round(total / poses)} of ${all} meshes were asked`);
        assert.ok(fewest < all * .45, `at best ${fewest} of ${all}`);
        // Things that belong to no chunk are always asked, wherever the camera looks.
        scene.getActiveMeshCandidates = watched;
        camera.position.set(0, 4, 0); camera.rotation.set(0, Math.PI / 2, 0);   // East; the deer is behind.
        scene.render();
        const list = scene.getActiveMeshCandidates();
        assert.ok(list.data.slice(0, list.length).includes(deer));
        assert.equal(list.data.length, list.length, 'and the list holds nothing left over from the last frame');
        const behind = terrain.chunkMap.get('-2,0');
        assert.equal(behind.inView, false);
        assert.ok(!list.data.includes(behind.mesh) && behind.objects.every(obj => !list.data.includes(obj.mesh)));
        assert.equal(terrain.chunkMap.get('1,0').inView, true);
        // Only a chunk judged out of view is skipped. Something whose chunk has not been
        // judged (it is not on the map, say) is asked, never silently dropped.
        const stray = BABYLON.MeshBuilder.CreateBox('stray', {size: 1}, scene);
        stray.homeChunk = {x: -9, z: -9};
        const again = scene.getActiveMeshCandidates();
        assert.ok(again.data.slice(0, again.length).includes(stray));
        stray.homeChunk.inView = false;
        assert.ok(!scene.getActiveMeshCandidates().data.includes(stray));
        stray.dispose();
        // Regrown props join their chunk.
        const chunk = terrain.chunkMap.get('1,1'), tree = chunk.objects.find(obj => obj.type === 'tree');
        terrain.harvestedIds.add(tree.resourceId); terrain.harvestedOn.set(tree.resourceId, 1);
        tree.mesh.dispose(false, true);
        inventory.harvestableObjects.splice(inventory.harvestableObjects.indexOf(tree), 1);
        assert.equal(terrain.regrow(99), 1);
        assert.equal(inventory.harvestableObjects.at(-1).mesh.homeChunk, chunk);
        // Before the camera's planes exist, everything is asked as before.
        const bare = country();
        try {
            bare.terrain.watchView();
            bare.terrain.generateChunk(0, 0);
            assert.equal(bare.scene.getActiveMeshCandidates().length, bare.scene.meshes.length);
        } finally { bare.engine.dispose(); }
    } finally { engine.dispose(); }
});

// --- Copied wildlife -------------------------------------------------------------------
test('deer, rabbits and wolves are copies of a few originals, each its own animal', () => {
    const engine = new BABYLON.NullEngine(), scene = new BABYLON.Scene(engine);
    try {
        const herd = new Herd(scene);
        assert.deepEqual(['deer', 'rabbit', 'wolf', 'boar', 'bear'].map(kind => herd.has(kind)), [true, true, true, false, false]);
        herd.warm();
        assert.equal(herd.originals.size, 3 * LOOKS);
        const geometries = scene.geometries.length;
        for (const original of herd.originals.values()) assert.equal(original.mesh.isEnabled(), false, 'an original is never seen');

        const a = herd.spawn('deer', 4), b = herd.spawn('deer', 4 + LOOKS), c = herd.spawn('deer', 5);
        assert.equal(scene.geometries.length, geometries, 'three more deer, no new geometry');
        assert.ok(a.mesh.isEnabled() && a.mesh !== b.mesh);
        const bodies = [a.mesh,b.mesh,c.mesh];
        assert.equal(bodies[0].geometry, bodies[1].geometry, 'the same look shares its shape');
        assert.notEqual(bodies[0].geometry, bodies[2].geometry, 'another look has another');
        assert.equal(bodies[0].material, bodies[1].material, 'and its materials');
        const materials = scene.materials.length;
        herd.spawn('deer', 4).mesh.dispose(false, true);
        assert.equal(scene.materials.length, materials, 'a copy neither adds a material nor takes one away');
        // Four legs each, its own, in the builder's order.
        assert.equal(a.legs.length, 4);
        assert.deepEqual(a.mesh.skeleton.bones.slice(1,5),a.legs);
        assert.equal(a.mesh.metadata.model, 'deer');
        assert.ok(a.legs.every(leg => leg.getSkeleton()===a.mesh.skeleton && !b.legs.includes(leg)));
        const original = herd.original('deer', 4 % LOOKS);
        assert.deepEqual(a.legs.map(leg => leg.position.asArray()), original.legs.map(leg => leg.position.asArray()));
        a.legs[0].setRotation(new BABYLON.Vector3(.5,0,0));
        assert.equal(Math.abs(b.legs[0].rotation.x), 0, 'one deer walking does not move another\'s legs');
        assert.equal(Math.abs(original.legs[0].rotation.x), 0);
        // Killing one, the way the game does (materials and all), leaves the rest alone.
        const rig=a.mesh.skeleton;
        a.mesh.dispose(false, true);
        assert.ok(a.mesh.isDisposed() && !scene.skeletons.includes(rig) && !b.mesh.isDisposed());
        assert.ok(scene.materials.includes(bodies[1].material),'shared skin survives');
        assert.ok(!bodies[1].geometry.isDisposed(), 'and the shared shape');
        assert.ok(bodies[1].getTotalVertices() > 100);
        // Wolves and rabbits also get independent skeletons.
        const wolf = herd.spawn('wolf', 2), rabbit = herd.spawn('rabbit', -9);
        assert.deepEqual([wolf.legs.length,rabbit.legs.length],[4,4]);
        assert.equal(wolf.mesh.metadata.model, 'wolf');
        assert.ok(wolf.mesh.getTotalVertices() > 100 && rabbit.mesh.getTotalVertices() > 50);
        assert.equal(herd.spawn('wolf', 2).mesh.geometry, wolf.mesh.geometry);
        herd.dispose();
        assert.equal(herd.originals.size, 0);

        // The game uses the herd for the everyday three, and builds an alpha its own dark coat.
        const animals = Object.create(AnimalSystem.prototype);
        Object.assign(animals, {animals: [], herd: new Herd(scene), game: {scene, audio: {play() {}}, registerModelShadow() {}}});
        const before = scene.geometries.length;
        const deer = animals.spawnAnimal(5, 2, 5, 'deer'), rabbit2 = animals.spawnAnimal(6, 2, 5, 'rabbit'), plain = animals.spawnAnimal(7, 2, 5, 'wolf');
        const made = scene.geometries.length;
        animals.spawnAnimal(8, 2, 5, 'deer'); animals.spawnAnimal(9, 2, 5, 'rabbit'); animals.spawnAnimal(10, 2, 5, 'wolf');
        animals.spawnAnimal(5 + LOOKS / 1000, 2, 5, 'deer');
        assert.ok(made > before);
        assert.ok(scene.geometries.length <= made + 6 * 2, 'a second of each look at most; after that, none');
        const settled = scene.geometries.length;
        for (let n = 0; n < 12; n++) animals.spawnAnimal(20 + n, 2, 5, ['deer', 'rabbit', 'wolf'][n % 3]);
        assert.ok(scene.geometries.length <= settled + 9 * 5, 'never one build per animal');
        assert.deepEqual([deer.kind, deer.legs.length, deer.health > 0, deer.mesh.position.x], ['deer', 4, true, 5]);
        assert.equal(rabbit2.kind, 'rabbit');
        assert.equal(plain.elite, false);
        const count = scene.geometries.length;
        const alpha = animals.spawnAnimal(30, 2, 5, 'wolf', {elite: true, tier: 1});
        assert.equal(alpha.elite, true);
        assert.ok(scene.geometries.length > count, 'an alpha is built for itself');
        assert.notEqual(alpha.mesh.geometry, plain.mesh.geometry);
        // Without a herd (as in older saves' tests) the builders are used directly.
        animals.herd = null;
        assert.equal(animals.spawnAnimal(40, 2, 5, 'deer').legs.length, 4);
    } finally { engine.dispose(); }
});

// --- Shaders made before they are wanted ---------------------------------------------------
test('every lighting combination is drawn once behind the loading screen, then put back', () => {
    const light = on => ({on, isEnabled() { return this.on; }, setEnabled(v) { this.on = v; }});
    const seen = [];
    const makeGame=()=>Object.assign(Object.create(SurvivalGame.prototype),{
        viewSystem:{mode:'first',body:{rotation:{y:0}},setMode(mode){this.mode=mode},update(){}},
        pickTarget(){}
    });
    const game = makeGame();
    const torch = light(false), fire = light(false), sun = {shadowEnabled: true};
    Object.assign(game, {effects: {torchLight: torch, fireLight: fire}, sunLight: sun, quality: {choice: 'auto'},
        scene: {render() { seen.push([torch.on, fire.on, sun.shadowEnabled].map(Number).join('')); }}});
    assert.equal(game.warmShaders(),11);
    assert.deepEqual(seen, ['101','011','000','100','010',...Array(6).fill('001')],'lighting variants then camera passes');
    assert.deepEqual([torch.on, fire.on, sun.shadowEnabled], [false, false, true], 'left as it was found');
    assert.equal(game.warmShaders(), 0, 'once is enough');
    assert.equal(seen.length,11);
    const fixed=makeGame();
    const t2 = light(true), f2 = light(false), s2 = {shadowEnabled: false};
    let frames = 0;
    Object.assign(fixed, {effects: {torchLight: t2, fireLight: f2}, sunLight: s2, quality: {choice: 'low'}, scene: {render() { frames++; }}});
    assert.equal(fixed.warmShaders(),8);
    assert.deepEqual([t2.on, f2.on, s2.shadowEnabled], [true, false, false]);
    // A draw that fails stops the warm-up and still puts everything back.
    const broken=makeGame();
    const t3 = light(false), f3 = light(false), s3 = {shadowEnabled: true}, warn = console.warn;
    Object.assign(broken, {effects: {torchLight: t3, fireLight: f3}, sunLight: s3, quality: {choice: 'auto'}, scene: {render() { throw new Error('lost context'); }}});
    console.warn = () => {};
    try { assert.equal(broken.warmShaders(), 0); } finally { console.warn = warn; }
    assert.deepEqual([t3.on, f3.on, s3.shadowEnabled], [false, false, true]);
    // Nothing to warm before the lights exist.
    assert.equal(Object.assign(Object.create(SurvivalGame.prototype), {effects: null}).warmShaders(), 0);
});

// --- The automatic setting ---------------------------------------------------------------
test('a struggling phone is helped at once, and the setting it settles on is kept', () => {
    assert.ok(AUTO.dire < AUTO.slow && AUTO.gain > 1);
    const start = {level: 'medium', scale: 1, slow: 0, fast: 0, ceiling: 'medium'};
    // Merely slow: one window is not enough.
    assert.equal(autoStep(start, AUTO.slow - 1).scale, 1);
    // Barely playable: two steps on the first window.
    let state = autoStep(start, AUTO.dire - 1);
    assert.deepEqual([state.level, state.scale], ['medium', .72]);
    // Fewer pixels bought nothing, so shadows go next, and at once.
    state = autoStep(state, AUTO.dire - 1);
    assert.equal(state.level, 'low');
    // At the bottom it stays there, with no nonsense.
    for (let n = 0; n < 10; n++) state = autoStep(state, 5);
    assert.deepEqual([state.level, state.scale], ['low', AUTO.minScale]);
    // What was learnt is forgotten once things are well again.
    state = autoStep(state, 50);
    assert.deepEqual([state.eased, state.easedAt, state.noPixels], [undefined, undefined, undefined]);

    // Kept between visits, and never trusted further than it deserves.
    assert.deepEqual(recallAuto(rememberAuto({level: 'low', scale: .72, slow: 1, fast: 0}), 'medium'), {level: 'low', scale: .72});
    assert.deepEqual(recallAuto(rememberAuto({level: 'high', scale: 1}), 'medium'), {level: 'medium', scale: 1}, 'never above the device\'s ceiling');
    assert.deepEqual(recallAuto({level: 'medium', scale: .1}), {level: 'medium', scale: AUTO.minScale});
    assert.deepEqual(recallAuto({level: 'medium', scale: 7}), {level: 'medium', scale: 1});
    for (const junk of [null, undefined, '', 'nonsense{', '{}', {level: 'ultra', scale: 1}, {level: 'low'}, {level: 'low', scale: 'big'}, 42]) assert.equal(recallAuto(junk), null);

    // The system starts where it left off, and writes down each change.
    const store = new Map([[AUTO_KEY, rememberAuto({level: 'low', scale: .72})]]);
    const had = globalThis.localStorage;
    globalThis.localStorage = {getItem: key => store.get(key) ?? null, setItem: (key, value) => store.set(key, value)};
    try {
        const scaling = [];
        const game = {settings: {quality: 'auto'}, paused: false, engine: {setHardwareScalingLevel: level => scaling.push(level)}, updateSettings() {}};
        const quality = new QualitySystem(game);
        assert.deepEqual([quality.level, quality.scale], ['low', .72], 'not back at Medium to stutter down again');
        // A good spell brings it up a step, and that is remembered too.
        quality.settle = 0;
        for (let window = 0; window < AUTO.confidence; window++) for (let frame = 0; frame < 125; frame++) quality.update(1 / 60);
        assert.ok(quality.scale > .72);
        assert.deepEqual(recallAuto(store.get(AUTO_KEY), 'high'), {level: quality.level, scale: quality.scale});
        // Storage that refuses is no reason to fail.
        globalThis.localStorage = {getItem() { throw new Error('blocked'); }, setItem() { throw new Error('blocked'); }};
        const careful = new QualitySystem(game);
        assert.equal(careful.scale, 1);
        careful.settle = 0; careful.auto.slow = 0;
        assert.doesNotThrow(() => { for (let frame = 0; frame < 300; frame++) careful.update(1 / 15); });
        assert.ok(careful.scale < 1);
    } finally { globalThis.localStorage = had; }
});

// --- A trail that is cheap to ask about ---------------------------------------------------
test('a cell\'s landmark is worked out once, and the trails are where they were', () => {
    const first = landmarkForCell(3, -2);
    assert.equal(landmarkForCell(3, -2), first, 'the same answer, not a fresh copy');
    assert.equal(landmarkForCell(0, 1), null, 'the middle is kept for the starter sites');
    if (first) {
        assert.ok(Object.isFrozen(first));
        assert.match(first.id, /^site:3:-2$/);
    }
    // Asking about a great many cells does not grow without end, or change an answer.
    const sample = landmarkForCell(40, 40), copy = sample && {...sample};
    for (let n = 0; n < 5000; n++) landmarkForCell(1000 + n, 7);
    assert.deepEqual(landmarkForCell(40, 40) && {...landmarkForCell(40, 40)}, copy);
    // The grid trails and a spur to a landmark.
    assert.equal(isTrailAt(48, 13), true, 'on a grid trail');
    assert.equal(isTrailAt(20.3, 20.7), false, 'open meadow');
    const site = [[2, 1], [1, 2], [3, 3], [-2, 2], [2, -3]].map(([x, z]) => [x, z, landmarkForCell(x, z)]).find(entry => entry[2]);
    assert.ok(site, 'some cell nearby has a landmark');
    const [cx, , place] = site, junction = (cx + .5) * 96;
    assert.equal(isTrailAt((place.x + junction) / 2, place.z), true, 'half way along its spur');
    assert.equal(isTrailAt((place.x + junction) / 2, place.z), true, 'and the second time of asking');
});

// --- The thumbs --------------------------------------------------------------------------
test('the stick builds from nothing past its dead zone and starts under the thumb', () => {
    assert.deepEqual(joystickAxes(0, 0), {x: 0, y: 0});
    assert.deepEqual(joystickAxes(60 * TOUCH_DEAD_ZONE, 0, 60), {x: 0, y: 0});
    const just = joystickAxes(60 * TOUCH_DEAD_ZONE + .6, 0, 60);
    assert.ok(just.x > 0 && just.x < .02, 'no lurch at the edge of the dead zone: ' + just.x);
    assert.ok(near(joystickAxes(33, 0, 60).x, .5), 'half way between the dead zone and the rim is half pace');
    assert.deepEqual(joystickAxes(60, 0, 60), {x: 1, y: 0});
    const corner = joystickAxes(-300, 300, 60);
    assert.ok(near(Math.hypot(corner.x, corner.y), 1) && corner.x < 0 && corner.y > 0);
    assert.deepEqual(joystickAxes(NaN, 5, 60), {x: 0, y: 0});

    // Where on the open view a touch steers and where it looks.
    assert.equal(touchZone(100, 300, 844, 390), 'move');
    assert.equal(touchZone(844 * MOVE_ZONE.width + 1, 300, 844, 390), 'look');
    assert.equal(touchZone(100, 390 * MOVE_ZONE.top - 1, 844, 390), 'look', 'the top of the screen is for looking, either side');
    assert.equal(touchZone(700, 300, 844, 390), 'look');
    assert.equal(touchZone(60, 800, 412, 915), 'move', 'upright as well');
    assert.equal(touchZone(10, 10, 0, 0), 'look');

    // The stick stays where the thumb put it until pulled past its leash.
    const origin = {x: 100, y: 100};
    assert.equal(trailOrigin(origin, 130, 100, 60), origin);
    assert.deepEqual(trailOrigin(origin, 200, 100, 60), {x: 140, y: 100});
    const dragged = trailOrigin(origin, 100, 0, 60);
    assert.ok(near(dragged.y, 60) && dragged.x === 100);
    assert.equal(trailOrigin(origin, 500, 500, 0), origin);

    // The menu's look speed.
    assert.equal(lookRate(1), TOUCH_LOOK);
    assert.equal(lookRate(2), TOUCH_LOOK * 2);
    assert.equal(lookRate(.3), TOUCH_LOOK * .3);
    assert.equal(lookRate(99), TOUCH_LOOK * 2.5);
    for (const junk of [undefined, NaN, 0, -1]) assert.equal(lookRate(junk), TOUCH_LOOK);
});

// A stand-in for the few page elements the controls touch.
function page() {
    const element = (box = {left: 0, top: 0, width: 100, height: 100}) => {
        const listeners = {}, classes = new Set(), attributes = {};
        return {
            style: {}, captured: [], dataset: {}, attributes,
            classList: {add: name => classes.add(name), remove: name => classes.delete(name), contains: name => classes.has(name),
                toggle: (name, on) => { on ? classes.add(name) : classes.delete(name); }},
            setAttribute(name, value) { attributes[name] = value; },
            addEventListener(type, handler) { (listeners[type] = listeners[type] || []).push(handler); },
            fire(type, event) { for (const handler of listeners[type] || []) handler({type, pointerType: 'touch', preventDefault() {}, ...event}); },
            getBoundingClientRect: () => box,
            setPointerCapture(id) { this.captured.push(id); }
        };
    };
    return element;
}

function controls() {
    const element = page();
    const stick = element({left: 12, top: 270, width: 108, height: 108}), knob = element(), canvas = element({left: 0, top: 0, width: 844, height: 390});
    const names = ['attack', 'jump', 'sprint', 'drink', 'special', 'descend', 'torch', 'dodge', 'heal', 'bow'];
    const buttons = Object.fromEntries(names.map(name => { const button = element(); button.dataset.action = name; return [name, button]; }));
    const calls = [];
    const camera = {rotation: {x: 0, y: 0, z: 0}, cameraDirection: {x: 0, y: 0, z: 0}};
    const touch = Object.create(TouchControls.prototype);
    Object.assign(touch, {
        enabled: true, axes: {x: 0, y: 0}, movePointer: null, moveOrigin: null, lookPointer: null, lastLook: null, running: false,
        stick, knob, runButton: buttons.sprint,
        controls: {hidden: false, querySelectorAll: selector => selector === '[data-action]' ? Object.values(buttons) : Object.values(buttons).filter(b => b.classList.contains('pressed'))},
        game: {
            paused: false, settings: {sensitivity: 1}, primaryHeld: false,
            primaryAction: () => calls.push('swing'), secondaryAction: () => calls.push('sweep'),
            audio: {unlock() {}}, effects: {toggleTorch: () => calls.push('torch')},
            survivalSystem: {interact: () => calls.push('use')}, inventorySystem: {quickHeal: () => calls.push('heal')},
            archery: {beginDraw: () => calls.push('draw'), release: () => calls.push('loose'), cancel: () => calls.push('lower')},
            playerSystem: {isDead: false, camera, moveSpeed: 6, keys: {jump: false, sprint: false, descend: false}, jump: () => calls.push('jump'), dodge: () => calls.push('dodge')}
        }
    });
    touch.bindJoystick(canvas); touch.bindLook(canvas); touch.bindButtons();
    return {touch, stick, knob, canvas, buttons, calls, camera, keys: touch.game.playerSystem.keys};
}

test('a thumb anywhere in its corner gets the stick; the rest of the view looks', () => {
    const {touch, stick, knob, canvas, camera} = controls();
    // Down on open view, lower left, nowhere near the drawn stick.
    canvas.fire('pointerdown', {pointerId: 1, clientX: 250, clientY: 230});
    assert.equal(touch.movePointer, 1);
    assert.deepEqual(touch.moveOrigin, {x: 250, y: 230});
    assert.equal(touch.lookPointer, null, 'that finger steers; it does not also look');
    assert.equal(stick.style.transform, 'translate(184px, -94px)', 'the stick is drawn under the thumb');
    assert.ok(stick.classList.contains('held'));
    assert.deepEqual(touch.axes, {x: 0, y: 0});
    assert.deepEqual(canvas.captured, [1]);
    // Pushed up to the rim.
    const radius = touch.stickRadius;
    assert.ok(near(radius, 108 * .38));
    canvas.fire('pointermove', {pointerId: 1, clientX: 250, clientY: 230 - radius});
    assert.ok(near(touch.axes.y, -1) && touch.axes.x === 0);
    assert.equal(camera.rotation.y, 0, 'steering never turns the view');
    assert.match(knob.style.transform, /^translate\(0px, -41\.\d+px\)$/);
    // Pulled far past the rim, the stick follows and the thumb can still ease off.
    canvas.fire('pointermove', {pointerId: 1, clientX: 250, clientY: 230 - radius * 3});
    assert.ok(near(touch.moveOrigin.y, 230 - radius * 3 + radius * 1.6));
    canvas.fire('pointermove', {pointerId: 1, clientX: 250, clientY: 230 - radius * 3 + radius * 1.1});
    assert.ok(touch.axes.y < 0 && touch.axes.y > -.6, 'a small move back slows down: ' + touch.axes.y);
    // A second finger on the right looks while the first still steers.
    canvas.fire('pointerdown', {pointerId: 2, clientX: 600, clientY: 100});
    assert.equal(touch.lookPointer, 2);
    canvas.fire('pointermove', {pointerId: 2, clientX: 700, clientY: 100});
    assert.ok(near(camera.rotation.y, 100 * TOUCH_LOOK));
    assert.ok(touch.axes.y < 0, 'still walking');
    // A second finger in the thumb's corner looks too: the stick is taken.
    canvas.fire('pointerup', {pointerId: 2, clientX: 700, clientY: 100});
    canvas.fire('pointerdown', {pointerId: 3, clientX: 100, clientY: 300});
    assert.deepEqual([touch.movePointer, touch.lookPointer], [1, 3]);
    canvas.fire('pointerup', {pointerId: 3});
    // Lifted: stopped, and the stick goes home.
    touch.setRunning(true);
    canvas.fire('pointerup', {pointerId: 1});
    assert.deepEqual([touch.movePointer, touch.moveOrigin, touch.axes], [null, null, {x: 0, y: 0}]);
    assert.equal(stick.style.transform, '');
    assert.equal(stick.classList.contains('held'), false);
    assert.equal(touch.running, false, 'and sprinting ends with the stride');
    // On the drawn stick itself it works from the stick's own centre.
    stick.fire('pointerdown', {pointerId: 5, clientX: 20, clientY: 280});
    assert.deepEqual(touch.moveOrigin, {x: 66, y: 324});
    assert.ok(touch.axes.x < 0 && touch.axes.y < 0);
    stick.fire('lostpointercapture', {pointerId: 5});
    assert.equal(touch.movePointer, null);
    // A mouse on a hybrid laptop never grabs the stick; nor does anything while paused.
    canvas.fire('pointerdown', {pointerId: 6, pointerType: 'mouse', clientX: 100, clientY: 300});
    assert.equal(touch.movePointer, null);
    touch.game.paused = true;
    canvas.fire('pointerdown', {pointerId: 7, clientX: 100, clientY: 300});
    assert.deepEqual([touch.movePointer, touch.lookPointer], [null, null]);
    // A finger that has already gone cannot be captured, and that is not an error.
    touch.game.paused = false;
    canvas.setPointerCapture = () => { throw new Error('InvalidPointerId'); };
    assert.doesNotThrow(() => canvas.fire('pointerdown', {pointerId: 8, clientX: 100, clientY: 300}));
    assert.equal(touch.movePointer, 8);
});

test('the thumb holding HIT or BOW also aims, RUN is a switch, and the look speed is the menu\'s', () => {
    const {touch, buttons, calls, camera, keys, canvas} = controls();
    // Holding HIT swings; dragging from it turns the view once it is plainly a drag.
    buttons.attack.fire('pointerdown', {pointerId: 1, clientX: 700, clientY: 330});
    assert.deepEqual([calls.at(-1), touch.game.primaryHeld], ['swing', true]);
    buttons.attack.fire('pointermove', {pointerId: 1, clientX: 700 + TURN_SLOP - 2, clientY: 330});
    assert.equal(camera.rotation.y, 0, 'a wobbling thumb is not a drag');
    buttons.attack.fire('pointermove', {pointerId: 1, clientX: 700 + TURN_SLOP + 4, clientY: 330});
    assert.equal(camera.rotation.y, 0, 'crossing the slop does not jump the view');
    buttons.attack.fire('pointermove', {pointerId: 1, clientX: 700 + TURN_SLOP + 54, clientY: 310});
    assert.ok(near(camera.rotation.y, 50 * TOUCH_LOOK) && near(camera.rotation.x, -20 * TOUCH_LOOK));
    assert.equal(touch.game.primaryHeld, true, 'still swinging');
    buttons.attack.fire('pointermove', {pointerId: 9, clientX: 0, clientY: 0});
    assert.ok(near(camera.rotation.y, 50 * TOUCH_LOOK), 'another finger passing over does nothing');
    buttons.attack.fire('pointerup', {pointerId: 1});
    assert.equal(touch.game.primaryHeld, false);
    // The next press starts fresh: it needs its own drag.
    buttons.attack.fire('pointerdown', {pointerId: 2, clientX: 700, clientY: 330});
    buttons.attack.fire('pointermove', {pointerId: 2, clientX: 703, clientY: 330});
    assert.ok(near(camera.rotation.y, 50 * TOUCH_LOOK));
    buttons.attack.fire('pointerup', {pointerId: 2});
    // The bow: drawn while held, aimed by the same thumb, loosed on letting go.
    buttons.bow.fire('pointerdown', {pointerId: 3, clientX: 600, clientY: 300});
    buttons.bow.fire('pointermove', {pointerId: 3, clientX: 620, clientY: 300});
    buttons.bow.fire('pointermove', {pointerId: 3, clientX: 720, clientY: 300});
    assert.ok(near(camera.rotation.y, 150 * TOUCH_LOOK));
    buttons.bow.fire('pointerup', {pointerId: 3});
    assert.deepEqual(calls.slice(-2), ['draw', 'loose']);
    buttons.bow.fire('pointerdown', {pointerId: 4, clientX: 600, clientY: 300});
    buttons.bow.fire('pointercancel', {pointerId: 4});
    assert.equal(calls.at(-1), 'lower', 'a cancelled touch lowers the bow without loosing');
    // The menu's look speed applies to both kinds of drag.
    touch.game.settings.sensitivity = 2;
    const before = camera.rotation.y;
    canvas.fire('pointerdown', {pointerId: 5, clientX: 500, clientY: 100});
    canvas.fire('pointermove', {pointerId: 5, clientX: 550, clientY: 100});
    assert.ok(near(camera.rotation.y - before, 50 * TOUCH_LOOK * 2));
    canvas.fire('pointerup', {pointerId: 5});

    // RUN: a tap switches it on and it stays on with no finger on it.
    buttons.sprint.fire('pointerdown', {pointerId: 6, clientX: 0, clientY: 0});
    buttons.sprint.fire('pointerup', {pointerId: 6});
    assert.deepEqual([touch.running, keys.sprint, buttons.sprint.classList.contains('on'), buttons.sprint.attributes['aria-pressed']], [true, true, true, 'true']);
    buttons.sprint.fire('pointerdown', {pointerId: 7, clientX: 0, clientY: 0});
    buttons.sprint.fire('pointerup', {pointerId: 7});
    assert.deepEqual([touch.running, keys.sprint, buttons.sprint.classList.contains('on'), buttons.sprint.attributes['aria-pressed']], [false, false, false, 'false']);
    // The held ones are held, the tapped ones tapped.
    buttons.jump.fire('pointerdown', {pointerId: 8, clientX: 0, clientY: 0});
    assert.deepEqual([calls.at(-1), keys.jump], ['jump', true]);
    buttons.jump.fire('pointerup', {pointerId: 8});
    assert.equal(keys.jump, false);
    buttons.descend.fire('pointerdown', {pointerId: 8, clientX: 0, clientY: 0});
    assert.equal(keys.descend, true);
    for (const [name, call] of [['drink', 'use'], ['special', 'sweep'], ['torch', 'torch'], ['dodge', 'dodge'], ['heal', 'heal']]) {
        buttons[name].fire('pointerdown', {pointerId: 20, clientX: 0, clientY: 0});
        assert.equal(calls.at(-1), call);
        buttons[name].fire('pointerup', {pointerId: 20});
    }
    // Whatever is held, a pause or a lost focus lets go of all of it.
    touch.setRunning(true);
    buttons.attack.fire('pointerdown', {pointerId: 30, clientX: 0, clientY: 0});
    canvas.fire('pointerdown', {pointerId: 31, clientX: 100, clientY: 300});
    touch.reset();
    assert.deepEqual([touch.running, keys.sprint, keys.descend, keys.jump, touch.game.primaryHeld, touch.movePointer, touch.lookPointer],
        [false, false, false, false, false, null, null]);
    assert.equal(buttons.attack.classList.contains('pressed'), false);
    // Paused, the buttons do nothing.
    touch.game.paused = true;
    const count = calls.length;
    buttons.attack.fire('pointerdown', {pointerId: 40, clientX: 0, clientY: 0});
    buttons.sprint.fire('pointerdown', {pointerId: 41, clientX: 0, clientY: 0});
    assert.deepEqual([calls.length, touch.running], [count, false]);
});

// --- Not pausing at random ----------------------------------------------------------------
test('losing window focus pauses a keyboard player, never a touch player', () => {
    assert.equal(pausesOnBlur(null), true, 'no touch controls: a desktop');
    assert.equal(pausesOnBlur({enabled: false}), true, 'a desktop with the touch code idle');
    assert.equal(pausesOnBlur({enabled: true}), false, 'a phone: focus comes and goes for reasons of its own');
    const read = name => readFileSync(new URL('../' + name, import.meta.url), 'utf8');
    const game = read('js/game.js');
    // The handler asks first, and leaving the tab or app still pauses everyone.
    assert.match(game, /addEventListener\('blur', \(\) => \{ if \(pausesOnBlur\(this\.touchControls\)\) this\.uiSystem\.openPanel\('menu'\); \}\)/);
    assert.match(game, /addEventListener\('visibilitychange', \(\) => \{\s+if \(document\.hidden\) \{ this\.uiSystem\.openPanel\('menu'\);/);
    assert.doesNotMatch(game, /addEventListener\('blur', \(\) => this\.uiSystem\.openPanel/);

    // The controls let go of everything when the page is hidden, and only then.
    const listeners = {window: {}, document: {}}, had = {window: globalThis.window, document: globalThis.document};
    const target = kind => ({addEventListener(type, handler) { (listeners[kind][type] = listeners[kind][type] || []).push(handler); }});
    globalThis.window = target('window');
    globalThis.document = Object.assign(target('document'), {hidden: false});
    try {
        const touch = Object.create(TouchControls.prototype);
        let resets = 0;
        touch.reset = () => { resets++; };
        const element = {addEventListener() {}};
        touch.guard(element, element);
        assert.equal(listeners.window.blur, undefined, 'a lost focus does not drop the stick from under a thumb');
        assert.equal(listeners.document.visibilitychange.length, 1);
        listeners.document.visibilitychange[0]();
        assert.equal(resets, 0, 'still visible: nothing let go');
        globalThis.document.hidden = true;
        listeners.document.visibilitychange[0]();
        assert.equal(resets, 1);
        assert.ok(listeners.document.gesturestart.length === 1, 'and a pinch still does not zoom the page');
    } finally { globalThis.window = had.window; globalThis.document = had.document; }
});
