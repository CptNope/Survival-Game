// Tests for playing with a controller: what the sticks and buttons read as,
// what each one does in the world, how a menu is steered with one, and how
// the words on screen change to suit it.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { PAD, STICK_DEAD, TRIGGER_PULLED, LOOK_RATE, MENU_REPEAT, MENU_PUSH, stick, lookCurve, isDown, readPad, edges, pickPad,
    padFamily, padNames, padControls, padShortcuts, padHint, nextFocus, nearestTo, nudge } from '../js/gamepad.js';
import { GamepadControls } from '../js/components/gamepad.js';
import { UISystem } from '../js/components/ui.js';

const near = (a, b, slack = 1e-9) => Math.abs(a - b) <= slack;
const read = path => readFileSync(new URL('../' + path, import.meta.url), 'utf8');

// --- Reading the pad ---------------------------------------------------------------
test('the buttons are the standard layout, by position', () => {
    assert.deepEqual({...PAD}, {A: 0, B: 1, X: 2, Y: 3, LB: 4, RB: 5, LT: 6, RT: 7, BACK: 8, START: 9, L3: 10, R3: 11, UP: 12, DOWN: 13, LEFT: 14, RIGHT: 15});
    assert.ok(Object.isFrozen(PAD));
});

test('a stick has slack at its centre, builds from nothing past it, and is round', () => {
    assert.ok(STICK_DEAD >= .1 && STICK_DEAD <= .25, 'enough for a worn stick, not so much that it feels dead');
    assert.deepEqual(stick(0, 0), {x: 0, y: 0});
    assert.deepEqual(stick(STICK_DEAD, 0), {x: 0, y: 0}, 'the edge of the slack is still slack');
    assert.deepEqual(stick(.1, -.1), {x: 0, y: 0});
    const just = stick(STICK_DEAD + .01, 0);
    assert.ok(just.x > 0 && just.x < .02, 'no jump as the slack is left');
    assert.ok(near(stick(1, 0).x, 1) && near(stick(0, -1).y, -1));
    const half = stick(0, (1 + STICK_DEAD) / 2);
    assert.ok(near(half.y, .5), 'halfway between the slack and the rim is half speed');
    // A square corner (both axes at full) is no faster than straight ahead.
    const corner = stick(1, 1);
    assert.ok(near(Math.hypot(corner.x, corner.y), 1));
    assert.ok(near(corner.x, corner.y));
    // The slack is a circle, not a cross: a small diagonal counts by its length.
    const slant = stick(.15, .15);
    assert.ok(slant.x > 0 && near(slant.x, slant.y), 'two small pushes add up to one that counts');
    assert.deepEqual(stick(NaN, 1), {x: 0, y: 0});
    assert.deepEqual(stick(1, undefined), {x: 0, y: 0});
    assert.deepEqual(stick(Infinity, 0), {x: 0, y: 0}, 'a nonsense reading is no push at all');
    assert.ok(near(stick(.5, 0, .5).x, 0) && near(stick(.75, 0, .5).x, .5), 'the slack can be set');
});

test('looking is gentle near the centre and full at the rim', () => {
    assert.equal(lookCurve(0), 0);
    assert.equal(lookCurve(1), 1);
    assert.equal(lookCurve(-1), -1);
    assert.ok(lookCurve(.5) < .5 && lookCurve(.5) > .2, 'half a tilt is well under half speed');
    assert.ok(near(lookCurve(-.5), -lookCurve(.5)), 'the same both ways');
    assert.equal(lookCurve(3), 1, 'and never more than full');
    assert.ok(LOOK_RATE.turn > LOOK_RATE.tilt, 'turning is quicker than nodding');
    assert.ok(LOOK_RATE.turn >= 2 && LOOK_RATE.turn <= 4, 'about half a turn a second at full tilt');
});

test('a button is down when pressed, and a trigger once it is pulled far enough', () => {
    assert.equal(isDown({pressed: true, value: 1}), true);
    assert.equal(isDown({pressed: false, value: 0}), false);
    assert.equal(isDown({pressed: false, value: TRIGGER_PULLED + .01}), true, 'a trigger that reports only how far');
    assert.equal(isDown({pressed: false, value: TRIGGER_PULLED}), false);
    assert.equal(isDown(undefined), false);
    assert.equal(isDown(null), false);
});

test('one frame of a pad is two sticks and sixteen buttons, whatever is missing', () => {
    const buttons = Array.from({length: 17}, () => ({pressed: false, value: 0}));
    buttons[PAD.A] = {pressed: true, value: 1};
    buttons[PAD.RT] = {pressed: false, value: .8};
    const now = readPad({axes: [1, 0, 0, -1], buttons});
    assert.ok(near(now.move.x, 1) && now.move.y === 0);
    assert.ok(near(now.look.y, -1) && now.look.x === 0);
    assert.equal(now.down.length, 16);
    assert.deepEqual(now.down.map((on, i) => on ? i : -1).filter(i => i >= 0), [PAD.A, PAD.RT]);
    const bare = readPad({axes: [], buttons: []});
    assert.deepEqual(bare.move, {x: 0, y: 0});
    assert.deepEqual(bare.look, {x: 0, y: 0});
    assert.ok(bare.down.every(on => on === false) && bare.down.length === 16);
    assert.equal(readPad(null).down.length, 16);
});

test('what went down and what came up since the last frame', () => {
    const off = Array(16).fill(false), a = off.slice(), ab = off.slice();
    a[PAD.A] = true; ab[PAD.A] = true; ab[PAD.B] = true;
    assert.deepEqual(edges(off, a), {pressed: [PAD.A], released: []});
    assert.deepEqual(edges(a, ab), {pressed: [PAD.B], released: []}, 'a held button is not pressed again');
    assert.deepEqual(edges(ab, a), {pressed: [], released: [PAD.B]});
    assert.deepEqual(edges(a, off), {pressed: [], released: [PAD.A]});
    assert.deepEqual(edges([], a), {pressed: [PAD.A], released: []}, 'the first frame has no before');
    assert.deepEqual(edges(undefined, a), {pressed: [PAD.A], released: []});
});

test('the pad listened to is a standard one, else anything with two sticks', () => {
    const odd = {id: 'wheel', mapping: '', connected: true, axes: [0, 0], buttons: Array(4).fill({})};
    const plain = {id: 'old pad', mapping: '', connected: true, axes: [0, 0, 0, 0], buttons: Array(12).fill({})};
    const standard = {id: 'pad', mapping: 'standard', connected: true, axes: [0, 0, 0, 0], buttons: Array(17).fill({})};
    assert.equal(pickPad([null, odd, plain, standard]), standard, 'browsers leave gaps in the list');
    assert.equal(pickPad([plain, odd]), plain);
    assert.equal(pickPad([odd]), null, 'a steering wheel is not a controller');
    assert.equal(pickPad([{...standard, connected: false}]), null);
    assert.equal(pickPad([]), null);
    assert.equal(pickPad(null), null);
    assert.equal(pickPad(undefined), null);
});

// --- Names and words ---------------------------------------------------------------
test('buttons are called what is printed on the pad in hand', () => {
    assert.equal(padFamily('Xbox Wireless Controller (STANDARD GAMEPAD Vendor: 045e Product: 0b13)'), 'xbox');
    assert.equal(padFamily('DualSense Wireless Controller (STANDARD GAMEPAD Vendor: 054c Product: 0ce6)'), 'playstation');
    assert.equal(padFamily('Wireless Controller (Vendor: 054c Product: 09cc)'), 'playstation', 'known by its maker number alone');
    assert.equal(padFamily('Pro Controller (STANDARD GAMEPAD Vendor: 057e Product: 2009)'), 'nintendo');
    assert.equal(padFamily('8BitDo something'), 'xbox', 'anything else gets the common names');
    assert.equal(padFamily(), 'xbox');
    assert.equal(padFamily(null), 'xbox');
    assert.equal(padNames('Xbox').A, 'A');
    assert.equal(padNames('DualSense').A, 'Cross');
    assert.equal(padNames('DualSense').RT, 'R2');
    // On a Nintendo pad the letters are swapped round: the bottom button says B.
    assert.equal(padNames('Nintendo Switch Pro Controller').A, 'B');
    assert.equal(padNames('Nintendo Switch Pro Controller').B, 'A');
    assert.equal(padNames('Nintendo Switch Pro Controller').X, 'Y');
    assert.equal(padNames('Nintendo Switch Pro Controller').RT, 'ZR');
    for (const id of ['Xbox', 'DualSense', 'Nintendo'])
        for (const key of ['A', 'B', 'X', 'Y', 'LB', 'RB', 'LT', 'RT', 'L3', 'R3', 'START', 'BACK'])
            assert.ok(padNames(id)[key], `${id} has a name for ${key}`);
});

test('the list of controls names every button, in the pad\'s own words', () => {
    const xbox = padControls(), names = padNames('DualSense'), sony = padControls(names);
    assert.equal(xbox.length, sony.length);
    const keys = xbox.map(row => row[0]);
    for (const key of ['Left stick', 'Right stick', 'RT', 'LT', 'A', 'B', 'X', 'Y', 'RB', 'LB', 'L3', 'R3', 'D-pad up', 'D-pad down', 'D-pad left/right', 'Menu', 'View'])
        assert.ok(keys.includes(key), key + ' is listed');
    assert.equal(new Set(keys).size, keys.length, 'each once');
    assert.ok(xbox.every(row => row.length === 2 && row[1].length > 2));
    const sonyKeys = sony.map(row => row[0]);
    assert.ok(sonyKeys.includes('Cross') && sonyKeys.includes('R2') && sonyKeys.includes('Options') && !sonyKeys.includes('A'));
    const pause = sony.find(row => row[0] === 'Options')[1];
    assert.match(pause, /L1 and R1 change section, Cross chooses, Circle goes back/);
});

test('hints written for the keyboard are reworded for the pad', () => {
    assert.equal(padHint('Hold click to chop wood · 3 swings'), 'Hold RT to chop wood · 3 swings');
    assert.equal(padHint('Press E to open the chest'), 'Press X to open the chest');
    assert.equal(padHint('Press F to light your torch'), 'Press D-pad up to light your torch');
    assert.equal(padHint('Click to place campfire · R to rotate · Esc to cancel'), 'RT to place campfire · D-pad to turn · RB cancels');
    assert.equal(padHint('Aim at the ground · Esc to cancel'), 'Aim at the ground · RB cancels');
    assert.equal(padHint('Click to cast your line'), 'RT to cast your line');
    assert.equal(padHint('A bite! Click now!'), 'A bite! RT now!');
    assert.equal(padHint('Waiting for a bite · Click to reel in'), 'Waiting for a bite · RT to reel in');
    assert.equal(padHint('Flying · Space to land / Ctrl to descend'), 'Flying · A to land / LB to descend');
    assert.equal(padHint('Space to surface'), 'A to surface');
    assert.equal(padHint('Ctrl to dive'), 'LB to dive');
    // Field notes and recipe notes too.
    assert.equal(padHint('Press B and place a campfire. It keeps the cold off and lets you cook.'), 'Open Build (Menu, then RB) and place a campfire. It keeps the cold off and lets you cook.');
    assert.equal(padHint('Hold R to draw, release to loose · needs arrows'), 'Hold LT to draw, let go to loose · needs arrows');
    assert.equal(padHint('Stand at a lake shore and click to cast'), 'Stand at a lake shore and RT to cast');
    const sony = padNames('DualSense');
    assert.equal(padHint('Hold click to mine stone', sony), 'Hold R2 to mine stone');
    assert.equal(padHint('Press E to rest until dawn', sony), 'Press Square to rest until dawn');
    assert.equal(padHint('Nothing to change here'), 'Nothing to change here');
    assert.equal(padHint(''), '');
    assert.equal(padHint(undefined), '');
});

test('every hint the game can show is one the pad rewording knows', () => {
    // Each keyboard phrase used in a hint anywhere in the game must come out
    // of padHint with the key gone.
    const sources = ['js/components/ui.js', 'js/components/homestead.js', 'js/components/pois.js', 'js/components/dungeon.js', 'js/components/storage.js', 'js/components/companion.js'].map(read).join('\n');
    const phrases = new Set(sources.match(/(?:Press [EF]\b|Hold click|Click to \w+|Click now|Esc to cancel|R to rotate|Space to \w+|Ctrl to \w+)/g));
    assert.ok(phrases.size >= 10, 'found the phrases');
    for (const phrase of phrases) {
        if (phrase === 'Click to confirm') continue;      // A menu button's own label, pressed with A like any other.
        const hint = phrase === 'R to rotate' ? ' · R to rotate · Esc to cancel' : phrase === 'Esc to cancel' ? ' · Esc to cancel'
            : phrase === 'Space to land' || phrase === 'Ctrl to descend' ? 'Space to land / Ctrl to descend' : phrase;
        assert.notEqual(padHint(hint), hint, `"${phrase}" is reworded`);
    }
});

test('the edge buttons that have a pad button of their own', () => {
    assert.deepEqual(padShortcuts(), {'view-button': 'R3', 'menu-button': 'Menu', 'map-button': 'View'});
    assert.deepEqual(padShortcuts(padNames('DualSense')), {'view-button': 'R3', 'menu-button': 'Options', 'map-button': 'Create'});
});

// --- Steering a menu ---------------------------------------------------------------
const rect = (left, top, width = 100, height = 30) => ({left, top, right: left + width, bottom: top + height});

test('the highlight moves to the nearest thing in the direction pushed', () => {
    // Two columns of three.
    const grid = [rect(0, 0), rect(120, 0), rect(0, 40), rect(120, 40), rect(0, 80), rect(120, 80)];
    assert.equal(nextFocus(grid, 0, 'down'), 2);
    assert.equal(nextFocus(grid, 2, 'down'), 4);
    assert.equal(nextFocus(grid, 4, 'up'), 2);
    assert.equal(nextFocus(grid, 0, 'right'), 1);
    assert.equal(nextFocus(grid, 3, 'left'), 2);
    assert.equal(nextFocus(grid, 4, 'down'), 4, 'nothing below the bottom row');
    assert.equal(nextFocus(grid, 0, 'up'), 0);
    assert.equal(nextFocus(grid, 0, 'left'), 0);
    assert.equal(nextFocus(grid, 5, 'right'), 5);
});

test('something directly in line beats something closer but off to the side', () => {
    // A wide button below-left, and a small one nearer but well off to the right.
    const boxes = [rect(0, 0, 100, 30), rect(0, 120, 100, 30), rect(260, 40, 60, 30)];
    assert.equal(nextFocus(boxes, 0, 'down'), 1);
    // With nothing in line, the one off to the side is still reachable.
    assert.equal(nextFocus([boxes[0], boxes[2]], 0, 'down'), 1);
    // A full-width button under a row of three is reached from any of them, and leads back up.
    const row = [rect(0, 0, 90, 30), rect(100, 0, 90, 30), rect(200, 0, 90, 30), rect(0, 50, 290, 30)];
    for (const from of [0, 1, 2]) assert.equal(nextFocus(row, from, 'down'), 3);
    assert.equal(nextFocus(row, 3, 'up'), 1, 'to the one most nearly opposite: the middle of the three');
    assert.equal(nextFocus([rect(0, 0, 90, 30), rect(100, 0, 90, 30), rect(200, 0, 90, 30), rect(180, 50, 110, 30)], 3, 'up'), 2);
    assert.equal(nextFocus([rect(0, 0, 60, 30), rect(0, 40, 60, 30), rect(0, 80, 60, 30), rect(70, 0, 60, 110)], 3, 'left'), 1, 'and the same sideways');
    // Things on the same line are not "below" one another.
    assert.equal(nextFocus(row, 0, 'down'), 3);
    assert.equal(nextFocus([rect(0, 0), rect(120, 0)], 0, 'down'), 0);
    // Tabs along the top: right goes to the next tab, not to a nearer line below.
    const tabs = [rect(0, 0, 80, 30), rect(90, 0, 80, 30), rect(0, 36, 300, 30)];
    assert.equal(nextFocus(tabs, 0, 'right'), 1);
});

test('with nothing in hand the first thing is taken, and an empty panel has nothing', () => {
    assert.equal(nextFocus([rect(0, 0), rect(0, 40)], -1, 'down'), 0);
    assert.equal(nextFocus([rect(0, 0)], 7, 'up'), 0);
    assert.equal(nextFocus([], 0, 'down'), -1);
});

test('after a redraw the highlight is picked up by where it was', () => {
    const boxes = [rect(0, 0), rect(0, 40), rect(0, 80)];
    assert.equal(nearestTo(boxes, 50, 55), 1);
    assert.equal(nearestTo(boxes, 50, 400), 2);
    assert.equal(nearestTo(boxes, -500, -500), 0);
    assert.equal(nearestTo([], 0, 0), -1);
});

test('a slider is nudged a step at a time and stops at its ends', () => {
    assert.equal(nudge(70, 0, 100, 10, 1), 80);
    assert.equal(nudge(70, 0, 100, 10, -1), 60);
    assert.equal(nudge(100, 0, 100, 10, 1), 100);
    assert.equal(nudge(0, 0, 100, 10, -1), 0);
    assert.equal(nudge(95, 0, 100, 10, 1), 100, 'the last step is cut short at the end');
    assert.ok(near(nudge(1, .4, 2.5, .1, 1), 1.1));
    assert.equal(nudge(5, 0, 10, 0, 1), 6, 'a slider with no step moves by one');
    assert.equal(nudge(5, 0, 10, NaN, -1), 4);
    assert.equal(nudge(NaN, 2, 10, 1, 1), 3, 'a slider with no value starts from its low end');
    assert.equal(nudge(5, NaN, NaN, 1, 1), 6, 'and one with no ends is taken as nought to a hundred');
    assert.equal(nudge(5, 0, 10, 1, 40), 6, 'however hard it is pushed');
});

test('a held direction steps at once, then after a pause, then steadily', () => {
    assert.ok(MENU_REPEAT.first > MENU_REPEAT.next * 2);
    assert.ok(MENU_REPEAT.first >= .25 && MENU_REPEAT.first <= .6);
    assert.ok(MENU_REPEAT.next >= .08 && MENU_REPEAT.next <= .2);
    assert.ok(MENU_PUSH > .4 && MENU_PUSH < .85, 'a deliberate push, not a brush');
});

// --- A stand-in page, pad and game -------------------------------------------------
function stage({panel = null, started = true, paused = false, id = 'Xbox Wireless Controller'} = {}) {
    const had = {window: globalThis.window, document: globalThis.document, navigator: Object.getOwnPropertyDescriptor(globalThis, 'navigator')};
    const listeners = {}, calls = [], note = name => (...args) => { calls.push(args.length ? [name, ...args] : name); };
    const pad = {id, mapping: 'standard', connected: true, axes: [0, 0, 0, 0], buttons: Array.from({length: 17}, () => ({pressed: false, value: 0}))};
    const bodyClasses = new Set();
    const modal = {id: 'modal', hidden: !panel, parent: null, tagName: 'DIV'};
    const tabBar = {id: 'panel-tabs', parent: modal, tagName: 'NAV', hidden: false};
    const scroller = {scrollTop: 0};
    let elements = [];
    const matches = (node, selector) => selector === '[hidden]' ? node.hidden === true
        : selector === 'details' ? node.tagName === 'DETAILS'
        : selector.startsWith('#') ? node.id === selector.slice(1) : false;
    const make = (spec, parent = modal) => {
        const element = {
            id: '', tagName: 'BUTTON', dataset: {}, hidden: false, disabled: false, clicks: 0, events: [], parent, ...spec,
            getBoundingClientRect() { return this.hidden ? {left: 0, top: 0, right: 0, bottom: 0, width: 0, height: 0} : {...this.box, width: this.box.right - this.box.left, height: this.box.bottom - this.box.top}; },
            closest(selector) { for (let node = this; node; node = node.parent) if (matches(node, selector)) return node; return null; },
            focus() { document.activeElement = this; },
            blur() { if (document.activeElement === this) document.activeElement = document.body; },
            scrollIntoView() { this.scrolled = (this.scrolled || 0) + 1; },
            click() { this.clicks++; this.onclick?.(); },
            dispatchEvent(event) { this.events.push(event.type); return true; }
        };
        elements.push(element);
        return element;
    };
    const document = {
        body: {classList: {toggle: (name, on) => on ? bodyClasses.add(name) : bodyClasses.delete(name), contains: name => bodyClasses.has(name)}, closest: () => null},
        activeElement: null,
        getElementById: name => name === 'modal' ? Object.assign(modal, {querySelectorAll: () => elements.filter(element => !element.disabled)}) : null,
        querySelectorAll: selector => selector.startsWith('#panel-tabs') ? elements.filter(element => element.dataset.panel) : [],
        querySelector: selector => selector === '#modal .panel-body' ? scroller : null
    };
    document.activeElement = document.body;
    globalThis.window = {addEventListener: (type, handler) => { (listeners[type] ||= []).push(handler); }};
    globalThis.document = document;
    Object.defineProperty(globalThis, 'navigator', {value: {getGamepads: () => [null, pad]}, configurable: true, writable: true});

    const camera = {rotation: {x: 0, y: 0}, cameraDirection: {x: 0, z: 0}, inertia: 0};
    const game = {
        paused, settings: {sensitivity: 1}, primaryHeld: false,
        playerSystem: {camera, keys: {jump: false, descend: false, sprint: false}, moveSpeed: 4, isDead: false, jump: note('jump'), dodge: note('dodge')},
        audio: {unlock() {}},
        primaryAction: first => calls.push(['primary', first]), secondaryAction: note('secondary'),
        archery: {beginDraw: note('draw'), release: note('loose')},
        survivalSystem: {interact: note('use')}, inventorySystem: {quickHeal: note('heal')},
        effects: {toggleTorch: note('torch')}, companion: {toggleMode: note('dog')},
        buildSystem: {placing: null, rotatePlacement: way => calls.push(['rotate', way]), cancelPlacement() { if (!this.placing) return false; this.placing = null; calls.push('cancel'); return true; }},
        viewSystem: {zoomBy: way => calls.push(['zoom', way]), cycle: note('view')},
        uiSystem: {
            panel, started,
            toggleMenu: note('menu'), toggleMap: note('map'), closePanel: note('close'),
            renderPanel: note('render'), labelShortcuts: note('labels'), updateInventoryUI: note('notes'), showNotification: text => calls.push(['toast', text])
        }
    };
    const controls = new GamepadControls(game);
    const fire = (type, event = {}) => (listeners[type] || []).forEach(handler => handler(event));
    const hold = (button, on = true) => { pad.buttons[button] = {pressed: on, value: on ? 1 : 0}; };
    const frame = (seconds = 1 / 60) => controls.update(seconds);
    // Press and let go, a frame each.
    const tap = button => { hold(button); frame(); hold(button, false); frame(); };
    // The pad is picked up: a flick of the right stick, which does nothing in a menu and, in no time at all, nothing in the world.
    const wake = () => { pad.axes[2] = 1; frame(0); pad.axes[2] = 0; frame(0); calls.length = 0; };
    const done = () => {
        globalThis.window = had.window; globalThis.document = had.document;
        if (had.navigator) Object.defineProperty(globalThis, 'navigator', had.navigator); else delete globalThis.navigator;
    };
    return {pad, game, camera, controls, calls, listeners, fire, hold, frame, tap, wake, done, make, document, modal, tabBar, scroller, bodyClasses, setElements: list => { elements = list; }, all: () => elements};
}
const on = async (options, body) => { const set = stage(options); try { await body(set); } finally { set.done(); } };

// --- Taking over, and handing back -------------------------------------------------
test('a controller lying on the desk does nothing until it is touched', () => on({}, ({pad, game, controls, frame, bodyClasses, calls, camera}) => {
    assert.equal(controls.enabled, true);
    assert.equal(controls.active, false);
    for (let i = 0; i < 5; i++) assert.equal(frame(), false);
    // A worn stick resting just off centre is not a touch.
    pad.axes = [.1, -.1, .12, 0];
    assert.equal(frame(), false);
    assert.equal(controls.active, false);
    assert.equal(bodyClasses.has('gamepad'), false);
    assert.deepEqual(camera.cameraDirection, {x: 0, z: 0});
    assert.deepEqual(calls, []);
    assert.equal(game.playerSystem.keys.jump, false);
}));

test('pushing a stick or pressing a button takes over, and the screen is reworded', () => on({}, ({pad, controls, frame, bodyClasses, calls}) => {
    pad.axes = [0, -1, 0, 0];
    assert.equal(frame(), true);
    assert.equal(controls.active, true);
    assert.equal(bodyClasses.has('gamepad'), true);
    assert.ok(calls.includes('labels') && calls.includes('notes'), 'the edge buttons and field notes are reworded');
    assert.ok(!calls.includes('render'), 'the menu is not redrawn when it is not open');
    calls.length = 0;
    frame();
    assert.ok(!calls.includes('labels'), 'only on the change, not every frame');
}));

test('a button alone takes over too, and does its job in the same press', () => on({}, ({hold, frame, controls, calls}) => {
    hold(PAD.Y);
    frame();
    assert.equal(controls.active, true);
    assert.ok(calls.includes('heal'));
}));

test('the pad is named for what it is when it takes over', () => on({id: 'DualSense Wireless Controller'}, ({pad, frame, controls}) => {
    assert.equal(controls.names.A, 'A', 'until one is seen, the common names');
    pad.axes[0] = 1; frame();
    assert.equal(controls.names.A, 'Cross');
}));

test('a key, a click or a touch hands the screen back and lets go of everything', () => on({}, ({pad, game, controls, hold, frame, fire, bodyClasses, calls, listeners}) => {
    assert.ok(listeners.keydown?.length && listeners.pointerdown?.length);
    hold(PAD.A); hold(PAD.LB); hold(PAD.RT); hold(PAD.LT); pad.axes[1] = -1;
    frame();
    hold(PAD.L3); frame();
    const keys = game.playerSystem.keys;
    assert.deepEqual([keys.jump, keys.descend, keys.sprint, game.primaryHeld], [true, true, true, true]);
    calls.length = 0;
    fire('keydown');
    assert.equal(controls.active, false);
    assert.equal(bodyClasses.has('gamepad'), false);
    assert.deepEqual([keys.jump, keys.descend, keys.sprint, game.primaryHeld], [false, false, false, false], 'nothing is left held with no finger on it');
    assert.ok(calls.includes('loose'), 'a drawn bow is let go');
    assert.ok(calls.includes('labels'), 'and the keys are back on the edge buttons');
    assert.equal(controls.running, false);
    // More keys are just typing: nothing is redrawn for each one.
    calls.length = 0;
    fire('keydown'); fire('keydown'); fire('pointerdown');
    assert.deepEqual(calls, []);
    // Still held on the pad, but the keyboard has the game: nothing happens.
    assert.equal(frame(), false);
    assert.deepEqual(calls, []);
    for (let i = 0; i < 5; i++) assert.equal(frame(), false, 'a stick still held from before does not snatch the game back');
    // Let go and push again, and it does.
    hold(PAD.A, false); hold(PAD.LB, false); hold(PAD.RT, false); hold(PAD.LT, false); hold(PAD.L3, false); pad.axes[1] = 0; frame();
    assert.equal(controls.active, false);
    pad.axes[1] = -1; frame();
    assert.equal(controls.active, true);
    fire('keydown'); pad.axes[1] = 0; frame();
    // A touch does the same.
    hold(PAD.B); frame();
    assert.equal(controls.active, true);
    fire('pointerdown');
    assert.equal(controls.active, false);
}));

test('letting go only releases what the pad itself was holding', () => on({}, ({game, controls, wake, fire}) => {
    wake();
    // The keyboard's own Space is down when the key event arrives.
    game.playerSystem.keys.jump = true;
    game.primaryHeld = true;
    fire('keydown');
    assert.equal(game.playerSystem.keys.jump, true);
    assert.equal(game.primaryHeld, true);
    assert.equal(controls.active, false);
}));

test('the menu is redrawn for the pad if it is open when the pad takes over', () => on({panel: 'menu', paused: true}, ({pad, frame, calls}) => {
    pad.axes[2] = 1;
    frame();
    assert.ok(calls.includes('render'));
}));

test('plugging one in says so, in its own words', () => on({}, ({fire, calls, controls}) => {
    fire('gamepadconnected', {gamepad: {id: 'DualSense Wireless Controller'}});
    assert.deepEqual(calls, [['toast', 'Controller connected · Options opens the menu']]);
    assert.equal(controls.active, false, 'but it does not take over until used');
}));

test('with no pad, or in a browser that has none, nothing is read', () => on({}, ({pad, controls, frame, hold}) => {
    hold(PAD.A); frame();
    assert.equal(controls.before[PAD.A], true);
    pad.connected = false;
    assert.equal(frame(), false);
    assert.deepEqual(controls.before, [], 'a pad pulled out mid-press is not still pressing when it comes back');
    // No Gamepad API at all.
    Object.defineProperty(globalThis, 'navigator', {value: {}, configurable: true, writable: true});
    const none = new GamepadControls({});
    assert.equal(none.enabled, false);
    assert.equal(none.update(1 / 60), false);
    assert.equal(none.rumble(), false);
}));

// --- In the world ------------------------------------------------------------------
test('the left stick walks the way the player is facing', () => on({}, ({pad, camera, game, wake, frame}) => {
    wake();
    pad.axes = [0, -1, 0, 0];
    frame(.02);
    assert.ok(near(camera.cameraDirection.x, 0) && camera.cameraDirection.z > 0, 'up is forward, which is north when facing north');
    const step = camera.cameraDirection.z;
    camera.cameraDirection.x = camera.cameraDirection.z = 0;
    camera.rotation.y = Math.PI / 2;
    frame(.02);
    assert.ok(camera.cameraDirection.x > 0 && near(camera.cameraDirection.z, 0, 1e-6), 'and east when facing east');
    assert.ok(near(camera.cameraDirection.x, step, 1e-6));
    camera.cameraDirection.x = camera.cameraDirection.z = 0; camera.rotation.y = 0;
    pad.axes = [1, 0, 0, 0];
    frame(.02);
    assert.ok(camera.cameraDirection.x > 0, 'right is a step to the right');
    // Twice as fast when the player moves twice as fast; half a push is half the pace.
    camera.cameraDirection.x = 0;
    game.playerSystem.moveSpeed = 8;
    frame(.02);
    assert.ok(near(camera.cameraDirection.x, step * 2, 1e-6));
    camera.cameraDirection.x = 0;
    pad.axes = [(1 + STICK_DEAD) / 2, 0, 0, 0];
    frame(.02);
    assert.ok(near(camera.cameraDirection.x, step, 1e-6));
}));

test('the right stick looks: faster with the look-speed setting, and never over the top', () => on({}, ({pad, camera, game, wake, frame}) => {
    wake();
    pad.axes = [0, 0, 1, 0];
    frame(.02);
    assert.ok(near(camera.rotation.y, LOOK_RATE.turn * .02), 'full tilt for a fiftieth of a second');
    assert.equal(camera.rotation.x, 0);
    game.settings.sensitivity = 2;
    camera.rotation.y = 0;
    frame(.02);
    assert.ok(near(camera.rotation.y, LOOK_RATE.turn * .04));
    game.settings.sensitivity = 0;
    camera.rotation.y = 0;
    frame(.02);
    assert.ok(near(camera.rotation.y, LOOK_RATE.turn * .02), 'a broken setting is taken as the middle');
    game.settings.sensitivity = 1;
    pad.axes = [0, 0, -1, 0]; camera.rotation.y = 0; frame(.02);
    assert.ok(camera.rotation.y < 0, 'left turns left');
    // Stick down looks down (the rotation grows); held, it stops short of straight down.
    pad.axes = [0, 0, 0, 1]; camera.rotation.y = 0;
    frame(.02);
    assert.ok(near(camera.rotation.x, LOOK_RATE.tilt * .02) && camera.rotation.y === 0);
    for (let i = 0; i < 200; i++) frame(.05);
    assert.equal(camera.rotation.x, 1.45);
    pad.axes = [0, 0, 0, -1];
    for (let i = 0; i < 400; i++) frame(.05);
    assert.equal(camera.rotation.x, -1.45);
    // A long frame (a hitch) does not spin the view round.
    pad.axes = [0, 0, 1, 0]; camera.rotation.y = 0;
    frame(2);
    assert.ok(near(camera.rotation.y, LOOK_RATE.turn * .1), 'a stall counts as a tenth of a second at most');
    camera.rotation.y = 0;
    frame(1 / 15);
    assert.ok(near(camera.rotation.y, LOOK_RATE.turn / 15), 'but a slow phone turns at the full rate');
    // A gentle tilt is slow enough to aim with.
    pad.axes = [0, 0, (1 + STICK_DEAD) / 2, 0]; camera.rotation.y = 0;
    frame(.02);
    assert.ok(near(camera.rotation.y, lookCurve(.5) * LOOK_RATE.turn * .02));
}));

test('each button does what the list of controls says', () => on({}, ({game, wake, tap, calls}) => {
    wake();
    const does = (button, expected) => { calls.length = 0; tap(button); assert.deepEqual(calls, expected, 'button ' + button); };
    does(PAD.A, ['jump']);
    does(PAD.B, ['dodge']);
    does(PAD.X, ['use']);
    does(PAD.Y, ['heal']);
    does(PAD.RB, ['secondary']);
    does(PAD.R3, ['view']);
    does(PAD.UP, ['torch']);
    does(PAD.DOWN, ['dog']);
    does(PAD.BACK, ['map']);
    does(PAD.START, ['menu']);
    does(PAD.RT, [['primary', true]]);
    does(PAD.LT, ['draw', 'loose']);
    does(PAD.LB, []);
    does(PAD.L3, []);
    assert.equal(game.playerSystem.keys.sprint, false, 'sprint needs the stick pushed');
}));

test('A and LB are held: rise while down, stop when let go', () => on({}, ({game, wake, hold, frame}) => {
    wake();
    const keys = game.playerSystem.keys;
    hold(PAD.A); frame();
    assert.equal(keys.jump, true);
    frame(); frame();
    assert.equal(keys.jump, true);
    hold(PAD.A, false); frame();
    assert.equal(keys.jump, false);
    hold(PAD.LB); frame();
    assert.equal(keys.descend, true);
    hold(PAD.LB, false); frame();
    assert.equal(keys.descend, false);
}));

test('the right trigger is held to keep gathering, and starts with a fresh swing', () => on({}, ({game, wake, hold, frame, calls}) => {
    wake();
    hold(PAD.RT); frame();
    assert.equal(game.primaryHeld, true);
    assert.deepEqual(calls, [['primary', true]]);
    frame(); frame();
    assert.equal(calls.length, 1, 'the game repeats the swing itself while it is held');
    hold(PAD.RT, false); frame();
    assert.equal(game.primaryHeld, false);
    // A trigger that only reports how far it is pulled.
    game.primaryHeld = false; calls.length = 0;
    wake();
}));

test('an analogue trigger counts once it is pulled far enough', () => on({}, ({pad, game, wake, frame}) => {
    wake();
    pad.buttons[PAD.RT] = {pressed: false, value: .2}; frame();
    assert.equal(game.primaryHeld, false);
    pad.buttons[PAD.RT] = {pressed: false, value: .9}; frame();
    assert.equal(game.primaryHeld, true);
    pad.buttons[PAD.RT] = {pressed: false, value: .1}; frame();
    assert.equal(game.primaryHeld, false);
}));

test('the left trigger draws the bow and looses on release, but not while building', () => on({}, ({game, wake, hold, frame, calls}) => {
    wake();
    hold(PAD.LT); frame();
    assert.deepEqual(calls, ['draw']);
    frame();
    assert.deepEqual(calls, ['draw']);
    hold(PAD.LT, false); frame();
    assert.deepEqual(calls, ['draw', 'loose']);
    calls.length = 0;
    game.buildSystem.placing = {type: 'campfire'};
    hold(PAD.LT); frame();
    assert.ok(!calls.includes('draw'));
}));

test('a click of the left stick sprints until the stick comes to rest', () => on({}, ({pad, game, controls, wake, tap, frame}) => {
    wake();
    const keys = game.playerSystem.keys;
    pad.axes = [0, -1, 0, 0]; frame();
    tap(PAD.L3);
    assert.equal(keys.sprint, true);
    assert.equal(controls.running, true);
    for (let i = 0; i < 10; i++) frame();
    assert.equal(keys.sprint, true, 'it stays on while moving');
    tap(PAD.L3);
    assert.equal(keys.sprint, false, 'a second click turns it off');
    tap(PAD.L3);
    assert.equal(keys.sprint, true);
    pad.axes = [0, 0, 0, 0]; frame();
    assert.equal(keys.sprint, false, 'and stopping ends it');
    assert.equal(controls.running, false);
    // Looking around is not moving.
    pad.axes = [0, -1, 0, 0]; frame(); tap(PAD.L3);
    pad.axes = [0, 0, 1, 0]; frame();
    assert.equal(keys.sprint, false);
}));

test('left and right on the D-pad turn a building being placed, else move the outside camera', () => on({}, ({game, wake, tap, calls}) => {
    wake();
    tap(PAD.RIGHT); tap(PAD.LEFT);
    assert.deepEqual(calls, [['zoom', -1], ['zoom', 1]], 'right brings the camera in, left takes it out');
    calls.length = 0;
    game.buildSystem.placing = {type: 'wall'};
    tap(PAD.RIGHT); tap(PAD.LEFT);
    assert.deepEqual(calls, [['rotate', 1], ['rotate', -1]]);
}));

test('Start puts a building down before it pauses, as Esc does', () => on({}, ({game, wake, tap, calls}) => {
    wake();
    game.buildSystem.placing = {type: 'wall'};
    tap(PAD.START);
    assert.deepEqual(calls, ['cancel']);
    assert.equal(game.buildSystem.placing, null);
    calls.length = 0;
    tap(PAD.START);
    assert.deepEqual(calls, ['menu']);
}));

test('nothing pressed with Start in the same frame leaks into the menu', () => on({}, ({wake, hold, frame, calls}) => {
    wake();
    hold(PAD.START); hold(PAD.RIGHT);
    frame();
    assert.deepEqual(calls, ['menu'], 'the pause wins and the rest of that frame is dropped');
}));

test('the dead do not move, look or act', () => on({}, ({pad, game, camera, wake, hold, frame, calls}) => {
    wake();
    game.playerSystem.isDead = true;
    pad.axes = [1, -1, 1, 1]; hold(PAD.A); hold(PAD.START);
    assert.equal(frame(.02), true);
    assert.deepEqual(calls, []);
    assert.deepEqual(camera.cameraDirection, {x: 0, z: 0});
    assert.deepEqual(camera.rotation, {x: 0, y: 0});
}));

// --- In a menu ---------------------------------------------------------------------
// The pause panel, roughly as drawn: tabs across the top, a slider, a row of
// three choices, a folded list, and Resume along the bottom.
function menu(set) {
    const tabs = ['menu', 'craft', 'build', 'gear', 'perks', 'map'].map((name, i) => set.make({dataset: {panel: name}, box: rect(i * 90, 0, 80, 30), onclick() { set.game.uiSystem.panel = name; set.calls.push(['tab', name]); }}, set.tabBar));
    const slider = set.make({id: 'set-volume', tagName: 'INPUT', type: 'range', value: '70', min: '0', max: '100', step: '10', box: rect(60, 60, 400, 20)});
    const mute = set.make({id: 'mute', box: rect(470, 55, 60, 30)});
    const low = set.make({id: 'low', box: rect(60, 100, 120, 30)}), medium = set.make({id: 'medium', box: rect(190, 100, 120, 30)}), high = set.make({id: 'high', box: rect(320, 100, 120, 30)});
    const fold = {tagName: 'DETAILS', open: false, parent: set.modal};
    const summary = set.make({tagName: 'SUMMARY', id: 'controls-title', box: rect(60, 150, 480, 24)}, fold);
    const inside = set.make({id: 'inside', box: rect(60, 180, 100, 24)}, fold);
    const save = set.make({id: 'save-now', box: rect(0, 300, 60, 40)}), fresh = set.make({id: 'new-game', box: rect(70, 300, 110, 40)}), resume = set.make({id: 'resume', box: rect(190, 300, 350, 40)});
    return {tabs, slider, mute, low, medium, high, fold, summary, inside, save, fresh, resume};
}
const paused = {panel: 'menu', paused: true};

test('a menu that has just opened starts on its main button', () => on(paused, set => {
    const {resume} = menu(set);
    set.wake();
    assert.equal(set.document.activeElement, resume, 'highlighted without being asked');
    assert.equal(resume.scrolled > 0, true, 'and brought into view');
}));

test('other panels start on their first line, not on the tabs', () => on({panel: 'craft', paused: true}, set => {
    const parts = menu(set);
    set.wake();
    assert.equal(set.document.activeElement, parts.slider);
}));

test('a panel with nothing but tabs starts on a tab, and an empty one on nothing', () => on({panel: 'gear', paused: true}, set => {
    const tab = set.make({dataset: {panel: 'gear'}, box: rect(0, 0, 80, 30)}, set.tabBar);
    set.wake();
    assert.equal(set.document.activeElement, tab);
    set.setElements([]);
    set.document.activeElement = set.document.body;
    set.frame();
    assert.equal(set.document.activeElement, set.document.body);
    set.tap(PAD.A);      // Nothing to choose: no harm done.
    set.tap(PAD.DOWN);
}));

test('the D-pad moves the highlight, and A chooses what is highlighted', () => on(paused, set => {
    const {resume, fresh, save, summary, low, medium, slider, tabs} = menu(set);
    set.wake();
    set.tap(PAD.LEFT);
    assert.equal(set.document.activeElement, fresh);
    set.tap(PAD.LEFT);
    assert.equal(set.document.activeElement, save);
    set.tap(PAD.LEFT);
    assert.equal(set.document.activeElement, save, 'nothing further left');
    set.tap(PAD.UP);
    assert.equal(set.document.activeElement, summary);
    set.tap(PAD.UP);
    assert.equal(set.document.activeElement, medium, 'the middle of the row above');
    set.tap(PAD.LEFT);
    assert.equal(set.document.activeElement, low);
    set.tap(PAD.A);
    assert.equal(low.clicks, 1);
    set.tap(PAD.A);
    assert.equal(low.clicks, 2);
    assert.equal(medium.clicks + resume.clicks + summary.clicks, 0, 'and nothing else');
    set.tap(PAD.UP);
    assert.equal(set.document.activeElement, slider);
    set.tap(PAD.UP);
    assert.ok(tabs.includes(set.document.activeElement), 'and up again reaches the tabs');
    assert.deepEqual(set.calls.filter(call => call !== 'labels' && call !== 'notes' && call !== 'render'), []);
    assert.equal(set.game.playerSystem.keys.jump, false, 'A in a menu is not a jump');
}));

test('the left stick steers a menu too, but only when pushed properly', () => on(paused, set => {
    const {resume, fresh, summary} = menu(set);
    set.wake();
    set.pad.axes = [-(MENU_PUSH + STICK_DEAD) / 2, 0, 0, 0];      // A light lean.
    set.frame();
    assert.equal(set.document.activeElement, resume);
    set.pad.axes = [-1, 0, 0, 0]; set.frame();
    assert.equal(set.document.activeElement, fresh);
    set.pad.axes = [0, 0, 0, 0]; set.frame();
    set.pad.axes = [0, -1, 0, 0]; set.frame();
    assert.equal(set.document.activeElement, summary);
    // A diagonal goes the way it leans most.
    set.pad.axes = [0, 0, 0, 0]; set.frame();
    set.pad.axes = [.5, .9, 0, 0]; set.frame();
    assert.equal(set.document.activeElement, resume, 'mostly down');
    set.pad.axes = [0, 0, 0, 0]; set.frame();
    set.pad.axes = [-.75, -.65, 0, 0]; set.frame();
    assert.equal(set.document.activeElement, fresh, 'mostly left, though well up too');
    assert.deepEqual(set.camera.cameraDirection, {x: 0, z: 0}, 'and nobody walks anywhere');
    assert.deepEqual(set.camera.rotation, {x: 0, y: 0});
}));

test('holding a direction steps once, waits, then repeats', () => on({panel: 'craft', paused: true}, set => {
    const lines = Array.from({length: 12}, (unused, i) => set.make({id: 'line' + i, box: rect(0, 40 + i * 40, 400, 34)}));
    set.wake();
    const at = () => lines.indexOf(set.document.activeElement);
    assert.equal(at(), 0);
    set.hold(PAD.DOWN);
    set.frame(.016);
    assert.equal(at(), 1, 'at once');
    for (let t = .016; t < MENU_REPEAT.first - .02; t += .016) set.frame(.016);
    assert.equal(at(), 1, 'then a pause');
    set.frame(.05);
    assert.equal(at(), 2, 'then again');
    let steps = 0;
    for (let i = 0; i < 40; i++) { const before = at(); set.frame(MENU_REPEAT.next / 4 + .001); if (at() !== before) steps++; }
    assert.equal(steps, 9, 'and steadily after that, every fourth frame, to the bottom of the list');
    assert.equal(at(), 11);
    // Letting go and pressing again is a fresh step straight away.
    set.hold(PAD.DOWN, false); set.frame(.016);
    set.hold(PAD.UP); set.frame(.016);
    assert.equal(at(), 10);
    // Changing direction without letting go is too.
    set.hold(PAD.UP, false); set.hold(PAD.DOWN); set.frame(.016);
    assert.equal(at(), 11);
}));

test('on a slider, left and right move the slider and tell the game', () => on(paused, set => {
    const {slider, medium} = menu(set);
    set.wake();
    slider.focus();
    set.tap(PAD.RIGHT);
    assert.equal(slider.value, '80');
    assert.deepEqual(slider.events, ['input', 'change']);
    assert.equal(set.document.activeElement, slider, 'the highlight stays on it');
    set.tap(PAD.LEFT); set.tap(PAD.LEFT);
    assert.equal(slider.value, '60');
    assert.equal(slider.events.length, 6);
    slider.value = '100'; slider.events.length = 0;
    set.tap(PAD.RIGHT);
    assert.equal(slider.value, '100');
    assert.deepEqual(slider.events, [], 'at the end, nothing changes and nothing is said');
    set.tap(PAD.DOWN);
    assert.equal(set.document.activeElement, medium, 'up and down still leave it');
    // A fine-stepped slider keeps its fine steps.
    slider.focus(); Object.assign(slider, {value: '1', min: '0.4', max: '2.5', step: '0.1'});
    set.tap(PAD.RIGHT);
    assert.ok(near(Number(slider.value), 1.1));
}));

test('B and Start close the panel; on the title screen only Start and A begin', () => on(paused, set => {
    menu(set);
    set.wake();
    set.tap(PAD.B);
    assert.deepEqual(set.calls, ['close']);
    set.calls.length = 0;
    set.tap(PAD.START);
    assert.deepEqual(set.calls, ['close']);
    set.calls.length = 0;
    set.game.uiSystem.started = false;
    set.tap(PAD.B);
    assert.deepEqual(set.calls, [], 'there is nowhere to go back to');
    set.tap(PAD.LB); set.tap(PAD.RB); set.tap(PAD.BACK);
    assert.deepEqual(set.calls, [], 'and no other sections yet');
    set.tap(PAD.START);
    assert.deepEqual(set.calls, ['close']);
}));

test('the shoulder buttons step through the sections and wrap round', () => on(paused, set => {
    menu(set);
    set.wake();
    const ui = set.game.uiSystem;
    set.tap(PAD.RB);
    assert.equal(ui.panel, 'craft');
    set.tap(PAD.RB);
    assert.equal(ui.panel, 'build');
    set.tap(PAD.LB); set.tap(PAD.LB);
    assert.equal(ui.panel, 'menu');
    set.tap(PAD.LB);
    assert.equal(ui.panel, 'map', 'back from the first is the last');
    set.tap(PAD.RB);
    assert.equal(ui.panel, 'menu', 'and on from the last is the first');
    // From a chest or a trader, which has no tab of its own, either way leads to the first.
    ui.panel = 'storage';
    set.tap(PAD.LB);
    assert.equal(ui.panel, 'menu');
    ui.panel = 'trade';
    set.tap(PAD.RB);
    assert.equal(ui.panel, 'menu');
}));

test('a new section starts with a fresh highlight, not the last one\'s', () => on(paused, set => {
    const {resume, slider, tabs} = menu(set);
    set.wake();
    assert.equal(set.document.activeElement, resume);
    set.tap(PAD.RB);
    assert.equal(set.game.uiSystem.panel, 'craft');
    assert.equal(set.document.activeElement, slider, 'the first line of the new section');
    assert.ok(!tabs.includes(set.document.activeElement));
}));

test('a menu closed and opened again starts afresh, however it was closed', () => on(paused, set => {
    const {resume, save} = menu(set);
    const reopen = () => { set.game.paused = true; set.document.activeElement = set.document.body; set.frame(); };
    set.wake();
    set.tap(PAD.LEFT); set.tap(PAD.LEFT);
    assert.equal(set.document.activeElement, save);
    // Closed with the pad, a moment in the world, and the same panel again.
    set.tap(PAD.B);
    set.game.paused = false; set.frame();
    reopen();
    assert.equal(set.document.activeElement, resume, 'not where the highlight was left');
    // Closed by choosing a button, which the pad only sees as the game going on.
    set.tap(PAD.LEFT);
    set.game.paused = false; set.frame();
    reopen();
    assert.equal(set.document.activeElement, resume);
}));

test('the View button opens the map from any section', () => on(paused, set => {
    menu(set);
    set.wake();
    set.tap(PAD.BACK);
    assert.deepEqual(set.calls, ['map']);
}));

test('when a panel redraws itself the highlight is picked back up where it was', () => on({panel: 'craft', paused: true}, set => {
    const lines = Array.from({length: 4}, (unused, i) => set.make({id: 'old' + i, box: rect(0, 40 + i * 40, 400, 34)}));
    set.wake();
    set.tap(PAD.DOWN); set.tap(PAD.DOWN);
    assert.equal(set.document.activeElement, lines[2]);
    // Crafting redraws the list: new buttons in the same places, the old one gone from the page.
    set.setElements([]);
    const fresh = Array.from({length: 4}, (unused, i) => set.make({id: 'new' + i, box: rect(0, 40 + i * 40, 400, 34)}));
    set.document.activeElement = set.document.body;
    set.frame();
    assert.equal(set.document.activeElement, fresh[2], 'without waiting for a press');
    // And if that line can no longer be chosen, the nearest that can.
    set.setElements([]);
    const fewer = [0, 1, 3].map(i => set.make({id: 'few' + i, box: rect(0, 40 + i * 40, 400, 34)}));
    set.document.activeElement = set.document.body;
    set.frame();
    assert.ok([fewer[1], fewer[2]].includes(set.document.activeElement));
}));

test('what cannot be seen cannot be chosen', () => on(paused, set => {
    const {fold, summary, inside, resume, low} = menu(set);
    const gone = set.make({id: 'gone', hidden: true, box: rect(60, 230, 100, 24)});
    const section = {hidden: true, parent: set.modal};
    const buried = set.make({id: 'buried', box: rect(60, 260, 100, 24)}, section);
    const dull = set.make({id: 'dull', disabled: true, box: rect(200, 230, 100, 24)});
    const flat = set.make({id: 'flat', box: rect(320, 230, 0, 24)}), thin = set.make({id: 'thin', box: rect(330, 230, 50, 0)});
    set.wake();
    const seen = set.controls.choices();
    assert.ok(!seen.includes(flat) && !seen.includes(thin), 'anything the stylesheet has folded away to nothing');
    assert.ok(seen.includes(summary) && seen.includes(resume) && seen.includes(low));
    assert.ok(!seen.includes(inside), 'the lines of a folded section');
    assert.ok(!seen.includes(gone) && !seen.includes(buried), 'anything hidden, or inside something hidden');
    assert.ok(!seen.includes(dull), 'anything that cannot be pressed');
    fold.open = true;
    assert.ok(set.controls.choices().includes(inside), 'unfolded, they can');
    set.modal.hidden = true;
    assert.deepEqual(set.controls.choices(), [], 'and nothing at all once the panel is shut');
}));

test('the right stick scrolls a long panel', () => on(paused, set => {
    menu(set);
    set.wake();
    set.pad.axes = [0, 0, 0, 1];
    set.frame(.02);
    assert.ok(near(set.scroller.scrollTop, 18), 'full tilt is 900 pixels a second');
    set.pad.axes = [0, 0, 0, -1];
    set.frame(.02); set.frame(.02);
    assert.ok(near(set.scroller.scrollTop, -18));
    set.pad.axes = [0, 0, 1, 0]; set.scroller.scrollTop = 0;
    set.frame(.02);
    assert.equal(set.scroller.scrollTop, 0, 'sideways does nothing');
    assert.deepEqual(set.camera.rotation, {x: 0, y: 0}, 'and the view behind does not turn');
}));

test('pausing lets go of the sprint, and nothing in a menu reaches the world', () => on({}, set => {
    set.wake();
    set.pad.axes = [0, -1, 0, 0]; set.frame(); set.tap(PAD.L3);
    assert.equal(set.controls.running, true);
    set.game.paused = true; set.game.uiSystem.panel = 'menu'; set.modal.hidden = false;
    menu(set);
    set.calls.length = 0;
    set.frame();
    assert.equal(set.controls.running, false);
    for (const button of [PAD.X, PAD.Y, PAD.RT, PAD.LT, PAD.R3, PAD.L3]) set.tap(button);
    assert.deepEqual(set.calls, []);
    assert.equal(set.game.primaryHeld, false);
}));

// --- A thump in the hands ----------------------------------------------------------
test('a blow rumbles the pad in use, where it can', () => on({}, ({pad, controls, wake}) => {
    const played = [];
    pad.vibrationActuator = {playEffect: (kind, options) => { played.push([kind, options]); return Promise.resolve(); }};
    assert.equal(controls.rumble(), false, 'not for someone playing on the keyboard');
    wake();
    assert.equal(controls.rumble(.5, 150), true);
    assert.deepEqual(played, [['dual-rumble', {duration: 150, strongMagnitude: .5, weakMagnitude: .3}]]);
    controls.rumble(7);
    assert.equal(played[1][1].strongMagnitude, 1, 'never more than full');
    controls.rumble(-2);
    assert.equal(played[2][1].strongMagnitude, 0);
    // A pad that cannot, or a browser that throws, is no trouble.
    pad.vibrationActuator = {};
    assert.equal(controls.rumble(), false);
    delete pad.vibrationActuator;
    assert.equal(controls.rumble(), false);
    pad.vibrationActuator = {playEffect() { throw new Error('no'); }};
    assert.equal(controls.rumble(), false);
    pad.vibrationActuator = {playEffect: () => Promise.reject(new Error('busy'))};
    assert.equal(controls.rumble(), true, 'a refusal after the fact is swallowed');
}));

test('being hurt is what sets it off', () => {
    const player = read('js/components/player.js');
    assert.match(player, /this\.health -= amount;[\s\S]{0,160}this\.game\.gamepad\?\.rumble\?\.\(/);
});

// --- The rest of the game knows about it ----------------------------------------------
test('the game reads the pad every frame, paused or not', () => {
    const game = read('js/game.js');
    assert.match(game, /this\.gamepad = new GamepadControls\(this\)/);
    const loop = game.slice(game.indexOf('runRenderLoop'));
    const poll = loop.indexOf('this.gamepad?.update('), draw = loop.indexOf('this.scene.render(false)');
    assert.ok(poll > 0 && draw > poll, 'before the frame is drawn, and outside the scene so a paused game still hears it');
});

test('leaving a menu with the pad does not ask the browser to capture the mouse', () => {
    const ui = read('js/components/ui.js');
    assert.match(ui, /if \(!this\.game\.touchControls\?\.enabled && !this\.game\.gamepad\?\.active\)\s+canvas\.requestPointerLock/);
});

test('words on screen are the pad\'s while it is in use, and the keyboard\'s again after', () => {
    const fake = {game: {gamepad: {active: true, names: padNames('DualSense')}}};
    assert.equal(UISystem.prototype.worded.call(fake, 'Hold R to draw, release to loose'), 'Hold L2 to draw, let go to loose');
    fake.game.gamepad.active = false;
    assert.equal(UISystem.prototype.worded.call(fake, 'Hold R to draw, release to loose'), 'Hold R to draw, release to loose');
    assert.equal(UISystem.prototype.worded.call({game: {}}, 'Press E'), 'Press E');

    // The keys on the edge buttons.
    const keys = Object.fromEntries(['view-button', 'menu-button', 'craft-button', 'building-button', 'gear-button', 'map-button']
        .map((id, i) => [id, {textContent: ['V', 'Esc', 'C', 'B', 'G', 'N'][i], dataset: {}, hidden: false}]));
    const ui = {game: {gamepad: {active: true, names: padNames('Xbox')}}, $: id => keys[id] ? {querySelector: () => keys[id]} : null};
    UISystem.prototype.labelShortcuts.call(ui);
    assert.deepEqual(Object.values(keys).map(key => key.hidden ? null : key.textContent), ['R3', 'Menu', null, null, null, 'View']);
    ui.game.gamepad.names = padNames('DualSense');
    UISystem.prototype.labelShortcuts.call(ui);
    assert.deepEqual(Object.values(keys).map(key => key.hidden ? null : key.textContent), ['R3', 'Options', null, null, null, 'Create']);
    ui.game.gamepad.active = false;
    UISystem.prototype.labelShortcuts.call(ui);
    assert.deepEqual(Object.values(keys).map(key => key.hidden ? null : key.textContent), ['V', 'Esc', 'C', 'B', 'G', 'N'], 'handed back exactly as they were');
    // A button that is not on the page is no trouble.
    delete keys['gear-button'];
    UISystem.prototype.labelShortcuts.call(ui);

    // The recipes are drawn once, so their notes are redrawn with the edge buttons.
    const line = id => ({dataset: {recipe: id}, text: {textContent: 'old'}, querySelector() { return this.text; }});
    const bow = line('bow'), rod = line('fishingRod'), spear = line('spear'), unknown = line('no-such-thing');
    const page = {game: {gamepad: {active: true, names: padNames('DualSense')}}, recipeLine: UISystem.prototype.recipeLine, worded: UISystem.prototype.worded,
        $: id => id === 'recipes' ? {querySelectorAll: () => [bow, rod, spear, unknown]} : null};
    UISystem.prototype.labelShortcuts.call(page);
    assert.match(bow.text.textContent, /→ 1 bow · Hold L2 to draw, let go to loose · needs arrows$/);
    assert.match(rod.text.textContent, /Stand at a lake shore and R2 to cast$/);
    assert.equal(unknown.text.textContent, 'old');
    page.game.gamepad.active = false;
    UISystem.prototype.labelShortcuts.call(page);
    assert.match(bow.text.textContent, /· Hold R to draw, release to loose · needs arrows$/, 'and back');
    assert.match(rod.text.textContent, /and click to cast$/);
});

test('the menu lists the pad\'s controls, the hint uses them, and the notes follow', () => {
    const ui = read('js/components/ui.js');
    assert.match(ui, /this\.game\.gamepad\?\.active \? whole\(padControls\(this\.game\.gamepad\.names\)\)/);
    assert.match(ui, /if \(this\.game\.gamepad\?\.active\) hint = padHint\(hint, this\.game\.gamepad\.names\);\s+else if \(this\.game\.touchControls\?\.enabled\)/, 'a pad on a phone wins over the touch wording');
    assert.match(ui, /this\.worded\(quest\.text\)/);
    assert.match(ui, /this\.worded\(quest\.progress\(this\.game\)\)/);
    assert.match(ui, /<span>\$\{this\.recipeLine\(recipe\)\}<\/span>/);
    assert.match(ui, /this\.\$\('toast'\)\.textContent = this\.worded\(message\);/, 'pop-up messages too');
    assert.match(ui, /this\.worded\('Your pack is empty · Hold click/);
    assert.match(ui, /\$\{this\.game\.gamepad\.names\.RT\} places it, the D-pad turns it and \$\{this\.game\.gamepad\.names\.RB\} cancels/);
    assert.match(read('js/components/ui.js').slice(ui.indexOf('    updateInventoryUI() {')), /^    updateInventoryUI\(\) \{[\s\S]{0,700}this\.updateObjectiveUI\(\);/, 'redrawing the pack redraws the notes');
});

test('the highlight is plain to see, the touch buttons step aside, and the files are kept for offline', () => {
    const css = read('styles.css'), worker = read('sw.js');
    assert.match(css, /body\.gamepad \.modal :focus\{outline:3px solid var\(--accent\)/);
    assert.match(css, /body\.gamepad #touch-controls\{display:none!important\}/);
    assert.ok(worker.includes("'./js/gamepad.js'") && worker.includes("'./js/components/gamepad.js'"));
});
