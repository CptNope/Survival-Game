// A controller: which button does what, how far a stick is pushed, and how a
// menu is steered without a mouse. Pure rules, no page and no scene.

// The standard layout browsers report (an Xbox pad's names, by position).
export const PAD = Object.freeze({
    A: 0, B: 1, X: 2, Y: 3, LB: 4, RB: 5, LT: 6, RT: 7,
    BACK: 8, START: 9, L3: 10, R3: 11, UP: 12, DOWN: 13, LEFT: 14, RIGHT: 15
});

// How far a stick must move before it counts, and a trigger before it is pulled.
export const STICK_DEAD = .18, TRIGGER_PULLED = .4;
// Full tilt on the right stick turns this many radians a second at the menu's
// middle look speed. Up and down is slower, as the neck is.
export const LOOK_RATE = Object.freeze({turn: 2.8, tilt: 1.9});
// A held direction in a menu: the first step is at once, then after a pause, then steadily.
export const MENU_REPEAT = Object.freeze({first: .38, next: .13});
// How far the left stick must be pushed to count as a direction in a menu.
export const MENU_PUSH = .6;

// A stick's reading with the slack at its centre taken out and the rest
// stretched to fill, so movement builds from nothing. Round, not square: a
// diagonal is no faster than straight ahead.
export function stick(x, y, dead = STICK_DEAD) {
    if (!Number.isFinite(x) || !Number.isFinite(y)) return {x: 0, y: 0};
    const length = Math.hypot(x, y);
    if (!(length > dead)) return {x: 0, y: 0};
    const push = (Math.min(1, length) - dead) / (1 - dead);
    return {x: x / length * push, y: y / length * push};
}

// Looking: a small tilt turns slowly enough to aim, a full one fast enough to spin.
export function lookCurve(value) {
    return Math.sign(value) * Math.pow(Math.min(1, Math.abs(value)), 1.7);
}

// Is this button down? Triggers report how far they are pulled.
export const isDown = button => Boolean(button) && (button.pressed === true || button.value > TRIGGER_PULLED);

// One frame's reading of a pad: both sticks and every button, down or not.
export function readPad(pad) {
    const axes = pad?.axes || [], buttons = pad?.buttons || [];
    const down = [];
    for (let i = 0; i < 16; i++) down.push(isDown(buttons[i]));
    return {move: stick(axes[0] || 0, axes[1] || 0), look: stick(axes[2] || 0, axes[3] || 0), down};
}

// Which buttons went down or came up since the last frame.
export function edges(before, now) {
    const pressed = [], released = [];
    for (let i = 0; i < now.length; i++) {
        if (now[i] && !before?.[i]) pressed.push(i);
        else if (!now[i] && before?.[i]) released.push(i);
    }
    return {pressed, released};
}

// The pad to listen to: a connected one with the standard layout, or failing
// that anything with two sticks and a full set of buttons.
export function pickPad(pads) {
    const live = Array.from(pads || []).filter(pad => pad && pad.connected !== false);
    return live.find(pad => pad.mapping === 'standard')
        || live.find(pad => pad.axes?.length >= 4 && pad.buttons?.length >= 12) || null;
}

// What the buttons are called on the pad in the player's hands. Positions
// are the same on all of them; only the letters differ.
const NAMES = Object.freeze({
    xbox: {A: 'A', B: 'B', X: 'X', Y: 'Y', LB: 'LB', RB: 'RB', LT: 'LT', RT: 'RT', L3: 'L3', R3: 'R3', START: 'Menu', BACK: 'View'},
    playstation: {A: 'Cross', B: 'Circle', X: 'Square', Y: 'Triangle', LB: 'L1', RB: 'R1', LT: 'L2', RT: 'R2', L3: 'L3', R3: 'R3', START: 'Options', BACK: 'Create'},
    nintendo: {A: 'B', B: 'A', X: 'Y', Y: 'X', LB: 'L', RB: 'R', LT: 'ZL', RT: 'ZR', L3: 'L3', R3: 'R3', START: '+', BACK: '−'}
});
export function padFamily(id = '') {
    const name = String(id).toLowerCase();
    if (/dualsense|dualshock|playstation|054c|sony/.test(name)) return 'playstation';
    if (/nintendo|switch|joy-con|pro controller|057e/.test(name)) return 'nintendo';
    return 'xbox';
}
export const padNames = id => NAMES[padFamily(id)];

// The list of controls shown in the menu, in this pad's own words.
export function padControls(names = NAMES.xbox) {
    return [
        ['Left stick', 'Move'],
        ['Right stick', 'Look around'],
        [names.RT, 'Hold to gather or attack; places a building; casts a line'],
        [names.LT, 'Hold to draw the bow, let go to loose'],
        [names.A, 'Jump; double tap to fly; hold to rise'],
        [names.B, 'Dodge'],
        [names.X, 'Drink, sleep, open chests, plant, use places, take doors and stairs'],
        [names.Y, 'Quick heal'],
        [names.RB, 'Heavy sweep; cancels building'],
        [names.LB, 'Descend while flying, or dive'],
        [names.L3, 'Sprint on or off (click the left stick)'],
        [names.R3, 'Change view (click the right stick)'],
        ['D-pad up', 'Torch'],
        ['D-pad down', 'Dog: stay or follow'],
        ['D-pad left/right', 'Turn a build preview; zoom the outside views'],
        [names.START, 'Pause; in menus ' + names.LB + ' and ' + names.RB + ' change section, ' + names.A + ' chooses, ' + names.B + ' goes back'],
        [names.BACK, 'Map']
    ];
}

// The buttons along the edge of the screen show a key. These are the ones a
// pad has a button for; the rest are reached through the menu.
export const padShortcuts = (names = NAMES.xbox) => ({'view-button': names.R3, 'menu-button': names.START, 'map-button': names.BACK});

// A hint written for the keyboard, reworded for the pad.
export function padHint(hint, names = NAMES.xbox) {
    return String(hint || '')
        .replace(' · R to rotate · Esc to cancel', ` · D-pad to turn · ${names.RB} cancels`)
        .replace(' · Esc to cancel', ` · ${names.RB} cancels`)
        .replace('Press B and place', `Open Build (${names.START}, then ${names.RB}) and place`)
        .replace('Hold R to draw, release to loose', `Hold ${names.LT} to draw, let go to loose`)
        .replace('click to cast', names.RT + ' to cast')
        .replace('Hold click', 'Hold ' + names.RT).replace('Click to place', names.RT + ' to place')
        .replace('Click to cast', names.RT + ' to cast').replace('Click now', names.RT + ' now').replace('Click to reel', names.RT + ' to reel')
        .replace('Press E', 'Press ' + names.X).replace('Press F', 'Press D-pad up')
        .replace('Space to land / Ctrl to descend', `${names.A} to land / ${names.LB} to descend`)
        .replace('Space to surface', names.A + ' to surface').replace('Ctrl to dive', names.LB + ' to dive');
}

// Steering a menu. `boxes` are the things that can be chosen, each {left, top,
// right, bottom}; `from` is the index of the one in hand; `direction` is
// 'up', 'down', 'left' or 'right'. Returns the index to move to, or `from`
// if there is nothing that way. The nearest thing in that direction wins,
// one directly in line beats a closer one off to the side, and of several in
// line (a row of buttons under a wide one) the one most nearly opposite.
export function nextFocus(boxes, from, direction) {
    const here = boxes[from];
    if (!here) return boxes.length ? 0 : -1;
    const across = direction === 'left' || direction === 'right', forward = direction === 'right' || direction === 'down' ? 1 : -1;
    const centre = box => across ? (box.left + box.right) / 2 : (box.top + box.bottom) / 2;
    const middle = box => across ? (box.top + box.bottom) / 2 : (box.left + box.right) / 2;
    let best = from, least = Infinity;
    for (let i = 0; i < boxes.length; i++) {
        if (i === from) continue;
        const box = boxes[i], along = (centre(box) - centre(here)) * forward;
        if (!(along > 1)) continue;
        // How far out of line it is: nothing if the two overlap side to side.
        const aside = across
            ? Math.max(0, box.top - here.bottom, here.top - box.bottom)
            : Math.max(0, box.left - here.right, here.left - box.right);
        const cost = along + aside * 3 + Math.abs(middle(box) - middle(here)) * .01;
        if (cost < least) { least = cost; best = i; }
    }
    return best;
}

// The thing nearest a point, for picking the highlight back up after a panel
// has redrawn itself.
export function nearestTo(boxes, x, y) {
    let best = -1, least = Infinity;
    for (let i = 0; i < boxes.length; i++) {
        const box = boxes[i], distance = Math.hypot((box.left + box.right) / 2 - x, (box.top + box.bottom) / 2 - y);
        if (distance < least) { least = distance; best = i; }
    }
    return best;
}

// A slider's next value for a nudge left (-1) or right (1).
export function nudge(value, min, max, step, way) {
    const size = step > 0 ? step : 1, low = Number.isFinite(min) ? min : 0, high = Number.isFinite(max) ? max : 100;
    return Math.max(low, Math.min(high, (Number.isFinite(value) ? value : low) + size * Math.sign(way)));
}
