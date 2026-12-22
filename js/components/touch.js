// Pointer-based mobile controls. Desktop keyboard/mouse remain unchanged.
// No virtual-gamepad dependency, rendering assets, or extra per-frame DOM writes.
import { MAX_STEP_SECONDS } from '../movement.js';

export const TOUCH_DEAD_ZONE = 0.10;
// Radians turned for each pixel dragged, at the menu's middle look speed.
export const TOUCH_LOOK = .0031;
// A press on a button may wobble this many pixels before it counts as a drag.
export const TURN_SLOP = 8;
// The thumb's side of the screen: a touch on the view here moves, elsewhere it looks.
export const MOVE_ZONE = Object.freeze({width: .42, top: .3});

// How far the stick is pushed, each way, from -1 to 1. The dead zone at the
// centre is taken out and the rest stretched to fill, so the pace builds
// from nothing instead of starting at a tenth.
export function joystickAxes(dx, dy, radius = 54) {
    const r = Math.max(1, radius);
    const length = Math.hypot(dx, dy) / r;
    if (!(length > TOUCH_DEAD_ZONE)) return {x: 0, y: 0};
    const push = (Math.min(1, length) - TOUCH_DEAD_ZONE) / (1 - TOUCH_DEAD_ZONE);
    return {x: dx / r / length * push, y: dy / r / length * push};
}

export function applyTouchLook(camera, dx, dy, sensitivity = TOUCH_LOOK) {
    if (!Number.isFinite(dx) || !Number.isFinite(dy)) return;
    camera.rotation.y += dx * sensitivity;
    camera.rotation.x = Math.max(-1.45, Math.min(1.45, camera.rotation.x + dy * sensitivity));
}

// The menu's look speed (0.3 to 2.5) applied to a dragging finger.
export function lookRate(setting) {
    return TOUCH_LOOK * (Number.isFinite(setting) && setting > 0 ? Math.max(.3, Math.min(2.5, setting)) : 1);
}

// What a touch on the open view is for: 'move' in the lower left, where the
// left thumb rests, and 'look' everywhere else.
export function touchZone(x, y, width, height) {
    if (!(width > 0) || !(height > 0)) return 'look';
    return x < width * MOVE_ZONE.width && y > height * MOVE_ZONE.top ? 'move' : 'look';
}

// Where the stick's centre should be for a thumb at (x, y): it stays where
// it was put until the thumb pulls further than `leash` from it, then follows.
export function trailOrigin(origin, x, y, leash) {
    const dx = x - origin.x, dy = y - origin.y, far = Math.hypot(dx, dy);
    if (!(far > leash) || !(leash > 0)) return origin;
    const pull = (far - leash) / far;
    return {x: origin.x + dx * pull, y: origin.y + dy * pull};
}

// Push the camera the way the stick points. A full push travels unitsPerSecond;
// less of a push, proportionally less.
export function applyJoystick(camera, axes, unitsPerSecond, seconds) {
    if (!axes || (!axes.x && !axes.y) || !Number.isFinite(seconds) ||
        !Number.isFinite(unitsPerSecond) || unitsPerSecond <= 0) return;
    // PlayerSystem integrates the combined keyboard and stick velocity. A
    // capped displacement here used to make stick sprint slower at 30 Hz.
    const speed = unitsPerSecond * Math.min(MAX_STEP_SECONDS,Math.max(0,seconds));
    const heading = camera.rotation.y;
    const rightX = Math.cos(heading), rightZ = -Math.sin(heading);
    const forwardX = Math.sin(heading), forwardZ = Math.cos(heading);
    // Babylon's cameraDirection uses WORLD-space movement. By adding to that
    // vector we keep the camera collision engine rather than teleporting.
    camera.cameraDirection.x += (rightX * axes.x - forwardX * axes.y) * speed;
    camera.cameraDirection.z += (rightZ * axes.x - forwardZ * axes.y) * speed;
}

// How far a pinch moves the camera: 40 pixels of spread is one wheel notch.
export function pinchSteps(before, after) {
    if (!Number.isFinite(before) || !Number.isFinite(after)) return 0;
    return Math.max(-3, Math.min(3, (before - after) / 40));
}

// Keep a finger's later moves coming to the thing it first touched. A finger
// that has already lifted cannot be captured, and the browser says so by
// throwing; that must never stop the press itself from counting.
function capture(target, pointerId) {
    try { target.setPointerCapture?.(pointerId); } catch { /* Already gone. */ }
}

export class TouchControls {
    constructor(game) {
        this.game = game;
        this.enabled = typeof window !== 'undefined' && (
            window.matchMedia?.('(any-pointer: coarse)').matches ||
            window.matchMedia?.('(pointer: coarse)').matches
        );
        this.axes = {x:0, y:0};
        this.movePointer = null;
        this.moveOrigin = null;
        this.lookPointer = null;
        this.lastLook = null;
        this.running = false;
        this.controls = null;
        if (!this.enabled) return;

        const camera = game.playerSystem.camera;
        // Babylon's native touch inputs would double-apply camera movement.
        camera.inputs?.removeByType?.('FreeCameraTouchInput');
        if (camera.inputs?.attached?.mouse) camera.inputs.attached.mouse.touchEnabled = false;

        const root = document.createElement('div');
        root.id = 'touch-controls';
        root.setAttribute('aria-label', 'Touch game controls');
        root.innerHTML = [
            '<div id="touch-stick" class="touch-stick" aria-label="Movement joystick">',
            '  <span class="touch-stick-track"><span class="touch-stick-knob"></span></span>',
            '</div>',
            '<div class="touch-actions">',
            '  <button type="button" data-action="attack" aria-label="Gather or attack">HIT</button>',
            '  <button type="button" data-action="jump" aria-label="Jump or fly">JUMP</button>',
            '  <button type="button" data-action="sprint" aria-label="Sprint on or off" aria-pressed="false">RUN</button>',
            '  <button type="button" data-action="drink" aria-label="Drink water or rest in a shelter">USE</button>',
            '  <button type="button" data-action="special" aria-label="Heavy sweep, or cancel building">SKILL</button>',
            '  <button type="button" data-action="descend" aria-label="Descend while flying or dive">DOWN</button>',
            '  <button type="button" data-action="torch" aria-label="Light or put away the torch">TORCH</button>',
            '  <button type="button" data-action="dodge" aria-label="Dodge out of the way">DODGE</button>',
            '  <button type="button" data-action="heal" aria-label="Use the best healing item">HEAL</button>',
            '  <button type="button" data-action="bow" aria-label="Hold to draw the bow, release to loose">BOW</button>',
            '</div>'
        ].join('');
        document.getElementById('hud').append(root);
        this.controls = root;
        this.stick = root.querySelector('#touch-stick');
        this.knob = root.querySelector('.touch-stick-knob');
        this.runButton = root.querySelector('[data-action="sprint"]');
        const canvas = game.engine.getRenderingCanvas();
        this.bindJoystick(canvas);
        this.bindLook(canvas);
        this.bindButtons();
        this.guard(root, canvas);
        this.setPaused(game.paused);
    }

    // A long press, a double tap or a pinch on the controls should do nothing
    // but play the game: no menu, no text selection, no zoomed page.
    guard(root, canvas) {
        const stop = event => event.preventDefault();
        for (const target of [root, canvas]) target.addEventListener('contextmenu', stop);
        root.addEventListener('selectstart', stop);
        for (const type of ['gesturestart', 'gesturechange']) document.addEventListener(type, stop);
        // A call or a switch of app can swallow the lifted finger: never leave
        // the player walking or swinging by themselves. (Only when the page is
        // really hidden. Losing focus alone means nothing on a touch screen,
        // and letting go then would drop the stick from under a thumb.)
        document.addEventListener('visibilitychange', () => { if (document.hidden) this.reset(); });
    }

    // Turn the view by what a finger moved, at the menu's look speed.
    turn(dx, dy) {
        applyTouchLook(this.game.playerSystem.camera, dx, dy, lookRate(this.game.settings?.sensitivity));
    }

    // The stick's travel in pixels, and its resting centre on the screen.
    measureStick() {
        this.stick.style.transform = '';
        const bounds = this.stick.getBoundingClientRect();
        this.stickRadius = Math.min(bounds.width, bounds.height) * .38;
        this.stickHome = {x: bounds.left + bounds.width / 2, y: bounds.top + bounds.height / 2};
    }

    // A thumb has come down to steer, on the stick or on open view in the
    // thumb's corner. The stick centres itself under it.
    beginMove(event, target, centred = false) {
        if (this.game.paused || this.movePointer !== null) return false;
        event.preventDefault();
        this.movePointer = event.pointerId;
        capture(target, event.pointerId);
        this.measureStick();
        this.moveOrigin = centred ? {...this.stickHome} : {x: event.clientX, y: event.clientY};
        this.stick.classList.add('held');
        this.trackMove(event);
        return true;
    }

    trackMove(event) {
        if (event.pointerId !== this.movePointer || !this.moveOrigin) return;
        event.preventDefault?.();
        const radius = this.stickRadius || 40;
        // Pull past the rim and the whole stick comes along, so a wandering
        // thumb never ends up steering from the edge of where it started.
        this.moveOrigin = trailOrigin(this.moveOrigin, event.clientX, event.clientY, radius * 1.6);
        const dx = event.clientX - this.moveOrigin.x, dy = event.clientY - this.moveOrigin.y;
        this.axes = joystickAxes(dx, dy, radius);
        const reach = Math.min(1, Math.hypot(dx, dy) / radius) || 0, far = Math.hypot(dx, dy) || 1;
        const home = this.stickHome || this.moveOrigin;
        this.stick.style.transform = 'translate(' + (this.moveOrigin.x - home.x) + 'px, ' + (this.moveOrigin.y - home.y) + 'px)';
        this.knob.style.transform = 'translate(' + (dx / far * reach * radius) + 'px, ' + (dy / far * reach * radius) + 'px)';
    }

    endMove(event) {
        if (event.pointerId !== this.movePointer) return;
        this.movePointer = null;
        this.moveOrigin = null;
        this.axes = {x:0,y:0};
        this.stick.classList.remove('held');
        this.stick.style.transform = '';
        this.knob.style.transform = 'translate(0, 0)';
        // Sprinting is switched on with a tap and lasts until you stop.
        this.setRunning(false);
    }

    bindJoystick(canvas) {
        // On the stick itself it works from the stick's own centre.
        this.stick.addEventListener('pointerdown', event => { this.beginMove(event, this.stick, true); });
        // Anywhere on open view in the thumb's corner, it starts under the thumb.
        canvas.addEventListener('pointerdown', event => {
            if (event.pointerType !== 'touch' || this.movePointer !== null) return;
            const box = canvas.getBoundingClientRect();
            if (touchZone(event.clientX - box.left, event.clientY - box.top, box.width, box.height) !== 'move') return;
            this.beginMove(event, canvas);
        });
        for (const target of [this.stick, canvas]) {
            target.addEventListener('pointermove', event => this.trackMove(event));
            for (const type of ['pointerup', 'pointercancel', 'lostpointercapture'])
                target.addEventListener(type, event => this.endMove(event));
        }
    }

    bindLook(canvas) {
        canvas.addEventListener('pointerdown', event => {
            if (this.game.paused || event.pointerType !== 'touch') return;
            // That finger has just taken the stick (see bindJoystick).
            if (event.pointerId === this.movePointer) return;
            if (this.lookPointer !== null) {
                // A second finger on the view: pinch to zoom the outside cameras.
                if (this.pinchPointer == null && this.lastLook) {
                    this.pinchPointer = event.pointerId;
                    this.pinchAt = {x: event.clientX, y: event.clientY};
                    this.pinchSpan = Math.hypot(event.clientX - this.lastLook.x, event.clientY - this.lastLook.y);
                    capture(canvas, event.pointerId);
                }
                return;
            }
            event.preventDefault();
            this.lookPointer = event.pointerId;
            this.lastLook = {x:event.clientX, y:event.clientY};
            capture(canvas, event.pointerId);
        });
        canvas.addEventListener('pointermove', event => {
            if (this.game.paused || !this.lastLook || event.pointerId === this.movePointer) return;
            if (this.pinchPointer != null && (event.pointerId === this.pinchPointer || event.pointerId === this.lookPointer)) {
                event.preventDefault();
                if (event.pointerId === this.pinchPointer) this.pinchAt = {x: event.clientX, y: event.clientY};
                else this.lastLook = {x: event.clientX, y: event.clientY};
                const span = Math.hypot(this.pinchAt.x - this.lastLook.x, this.pinchAt.y - this.lastLook.y);
                // Fingers apart brings the camera in, as on a map.
                this.game.viewSystem?.zoomBy?.(pinchSteps(this.pinchSpan, span));
                this.pinchSpan = span;
                return;
            }
            if (event.pointerId !== this.lookPointer) return;
            event.preventDefault();
            const dx = event.clientX - this.lastLook.x;
            const dy = event.clientY - this.lastLook.y;
            this.lastLook = {x:event.clientX, y:event.clientY};
            this.turn(dx, dy);
        });
        const release = event => {
            if (event.pointerId === this.pinchPointer) { this.pinchPointer = null; return; }
            if (event.pointerId !== this.lookPointer) return;
            this.lookPointer = null;
            this.lastLook = null;
            this.pinchPointer = null;
        };
        for (const type of ['pointerup','pointercancel','lostpointercapture'])
            canvas.addEventListener(type, release);
    }

    // RUN is a switch: tap it on, tap it off, and it goes off by itself when
    // the stick is let go. Holding a third finger on it was never possible.
    setRunning(on) {
        this.running = Boolean(on);
        const keys = this.game.playerSystem?.keys;
        if (keys) keys.sprint = this.running;
        this.runButton?.classList.toggle('on', this.running);
        this.runButton?.setAttribute('aria-pressed', String(this.running));
    }

    bindButtons() {
        const player = this.game.playerSystem;
        const action = name => {
            if (this.game.paused || player.isDead) return;
            this.game.audio?.unlock?.();
            if (name === 'attack') {
                // Holding HIT keeps swinging, exactly like holding the mouse button.
                this.game.primaryHeld = true;
                this.game.primaryAction?.(true);
            } else if (name === 'special') {
                this.game.secondaryAction?.();
            } else if (name === 'drink') {
                this.game.survivalSystem.interact();
            } else if (name === 'torch') {
                this.game.effects?.toggleTorch?.();
            } else if (name === 'dodge') {
                this.game.playerSystem.dodge?.();
            } else if (name === 'heal') {
                this.game.inventorySystem.quickHeal?.();
            }
        };
        for (const button of this.controls.querySelectorAll('[data-action]')) {
            const name = button.dataset.action;
            let heldPointer = null, pressed = null, dragging = false;
            button.addEventListener('pointerdown', event => {
                if (this.game.paused || heldPointer !== null) return;
                event.preventDefault();
                heldPointer = event.pointerId;
                pressed = {x: event.clientX, y: event.clientY};
                dragging = false;
                capture(button, event.pointerId);
                button.classList.add('pressed');
                if (name === 'jump') {
                    player.keys.jump = true;
                    player.jump();
                } else if (name === 'sprint') this.setRunning(!this.running);
                else if (name === 'descend') player.keys.descend = true;
                else if (name === 'bow') this.game.archery?.beginDraw();
                else action(name);
            });
            // The thumb holding HIT or BOW is the thumb that aims: dragging
            // from a held button turns the view, once it is plainly a drag.
            button.addEventListener('pointermove', event => {
                if (heldPointer !== event.pointerId || !pressed || this.game.paused) return;
                const dx = event.clientX - pressed.x, dy = event.clientY - pressed.y;
                if (!dragging && Math.hypot(dx, dy) < TURN_SLOP) return;
                event.preventDefault();
                pressed = {x: event.clientX, y: event.clientY};
                // The first move only uses up the slop; it does not jump the view.
                if (dragging) this.turn(dx, dy);
                dragging = true;
            });
            const release = event => {
                if (heldPointer !== event.pointerId) return;
                heldPointer = null; pressed = null; dragging = false;
                button.classList.remove('pressed');
                if (name === 'jump') player.keys.jump = false;
                else if (name === 'descend') player.keys.descend = false;
                else if (name === 'attack') this.game.primaryHeld = false;
                // Letting go looses the arrow; a cancelled touch just lowers the bow.
                else if (name === 'bow') event.type === 'pointerup' ? this.game.archery?.release() : this.game.archery?.cancel();
            };
            for (const type of ['pointerup','pointercancel','lostpointercapture'])
                button.addEventListener(type, release);
        }
    }

    setPaused(value) {
        if (!this.enabled) return;
        this.controls.hidden = !!value;
        if (value) this.reset();
    }

    reset() {
        this.axes = {x:0,y:0};
        this.movePointer = null;
        this.moveOrigin = null;
        this.lookPointer = null;
        this.lastLook = null;
        this.pinchPointer = null;
        if (this.knob) this.knob.style.transform = 'translate(0, 0)';
        if (this.stick) { this.stick.style.transform = ''; this.stick.classList.remove('held'); }
        this.game.primaryHeld = false;
        const keys = this.game.playerSystem.keys;
        keys.jump = false;
        keys.descend = false;
        this.setRunning(false);
        if (this.controls) for (const button of this.controls.querySelectorAll('.pressed'))
            button.classList.remove('pressed');
    }

    update(seconds=(this.game.engine?.getDeltaTime?.() ?? 16) / 1000) {
        if (!this.enabled || this.game.paused || this.game.playerSystem.isDead) return;
        const player = this.game.playerSystem;
        applyJoystick(player.camera, this.axes, player.moveSpeed, seconds);
    }
}
