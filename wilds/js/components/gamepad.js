// A controller in the player's hands: sticks to move and look, a button for
// everything the keyboard does, and menus that can be steered with it.
import { PAD, LOOK_RATE, MENU_REPEAT, MENU_PUSH, readPad, edges, pickPad, lookCurve, padNames, nextFocus, nearestTo, nudge } from '../gamepad.js';
import { applyJoystick } from './touch.js';

const CHOOSABLE = 'button:not([disabled]), input[type="range"]:not([disabled]), summary, [role="button"], a[href]';
const box = element => element.getBoundingClientRect();
const DIRECTIONS = [[PAD.UP, 'up'], [PAD.DOWN, 'down'], [PAD.LEFT, 'left'], [PAD.RIGHT, 'right']];

export class GamepadControls {
    constructor(game) {
        this.game = game;
        this.enabled = typeof navigator !== 'undefined' && typeof navigator.getGamepads === 'function';
        this.active = false;      // Was the pad the last thing the player used?
        this.before = [];         // Last frame's buttons.
        this.still = true;        // Were both sticks at rest last frame?
        this.running = false;     // Sprint, switched on with a click of the left stick.
        this.held = null;         // The menu direction being held, and when it next repeats.
        this.lastSpot = null;     // Where the menu highlight was, to find it again after a redraw.
        this.names = padNames('');
        if (!this.enabled || typeof window === 'undefined') return;
        window.addEventListener('gamepadconnected', event => {
            this.names = padNames(event.gamepad?.id);
            game.uiSystem?.showNotification?.(`Controller connected · ${this.names.START} opens the menu`);
        });
        // Any key, click or touch hands the hints back to that way of playing.
        const other = () => this.setActive(false);
        window.addEventListener('keydown', other);
        window.addEventListener('pointerdown', other);
    }

    setActive(on) {
        if (this.active === on) return;
        this.active = on;
        // Handing over to the keyboard or the screen lets go of whatever the
        // pad was holding, so nothing is left pressed with no finger on it.
        if (!on) this.letGo();
        if (typeof document !== 'undefined') document.body?.classList.toggle('gamepad', on);
        // Everything on screen that names a key is reworded for whatever is in
        // the player's hands: the edge buttons, the field notes, the menu.
        const ui = this.game.uiSystem;
        ui?.labelShortcuts?.();
        ui?.updateInventoryUI?.();     // (Which redraws the field notes too.)
        if (this.game.paused) ui?.renderPanel?.();
    }

    // Called every frame, paused or not.
    update(seconds) {
        if (!this.enabled) return false;
        const pad = pickPad(navigator.getGamepads());
        if (!pad) { this.before = []; this.still = true; return false; }
        const now = readPad(pad), {pressed, released} = edges(this.before, now.down);
        this.before = now.down;
        // The pad takes over on something new: a button going down, or a stick
        // leaving rest. A stick still held from before a key was pressed does
        // not snatch the game back from the keyboard.
        const pushed = now.move.x !== 0 || now.move.y !== 0 || now.look.x !== 0 || now.look.y !== 0;
        const fresh = pressed.length > 0 || (pushed && this.still);
        this.still = !pushed;
        if (fresh && !this.active) { this.names = padNames(pad.id); this.setActive(true); }
        // Until the pad is touched it does nothing: a controller lying on the
        // desk must not fight the keyboard.
        if (!this.active) return false;
        // (A stall counts as a tenth of a second at most, so a hitch does not spin the view;
        // a slow phone at fifteen frames a second still turns at the full rate.)
        const game = this.game, dt = Math.min(.1, seconds > 0 ? seconds : 0);
        if (game.playerSystem?.isDead) return true;
        if (game.paused) this.steerMenu(now, pressed, dt);
        else this.play(now, pressed, released, dt);
        return true;
    }

    // --- In the world ------------------------------------------------------------
    play(now, pressed, released, dt) {
        const game = this.game, player = game.playerSystem, camera = player.camera, keys = player.keys;
        // Back in the world: the next menu, even the same one, starts afresh.
        this.held = null; this.panelSeen = null;
        applyJoystick(camera, now.move, player.moveSpeed, dt);
        const speed = game.settings?.sensitivity > 0 ? game.settings.sensitivity : 1;
        camera.rotation.y += lookCurve(now.look.x) * LOOK_RATE.turn * speed * dt;
        camera.rotation.x = Math.max(-1.45, Math.min(1.45, camera.rotation.x + lookCurve(now.look.y) * LOOK_RATE.tilt * speed * dt));
        // Sprint lasts until the stick comes back to rest.
        if (this.running && now.move.x === 0 && now.move.y === 0) this.setRunning(false);

        for (const button of pressed) {
            game.audio?.unlock?.();
            if (button === PAD.A) { keys.jump = true; player.jump(); }
            else if (button === PAD.LB) keys.descend = true;
            else if (button === PAD.L3) this.setRunning(!this.running);
            else if (button === PAD.RT) { game.primaryHeld = true; game.primaryAction?.(true); }
            else if (button === PAD.LT) { if (!game.buildSystem?.placing) game.archery?.beginDraw(); }
            else if (button === PAD.RB) game.secondaryAction?.();
            else if (button === PAD.B) player.dodge?.();
            else if (button === PAD.X) game.survivalSystem?.interact();
            else if (button === PAD.Y) game.inventorySystem?.quickHeal?.();
            else if (button === PAD.UP) game.effects?.toggleTorch?.();
            else if (button === PAD.DOWN) game.companion?.toggleMode?.();
            else if (button === PAD.LEFT || button === PAD.RIGHT) {
                const way = button === PAD.RIGHT ? 1 : -1;
                if (game.buildSystem?.placing) game.buildSystem.rotatePlacement(way);
                else game.viewSystem?.zoomBy?.(-way);   // Right brings the camera in.
            }
            else if (button === PAD.R3) game.viewSystem?.cycle?.();
            else if (button === PAD.BACK) game.uiSystem?.toggleMap?.();
            else if (button === PAD.START) {
                // As Esc does: put a building down first, otherwise pause.
                if (!game.buildSystem?.cancelPlacement?.()) game.uiSystem?.toggleMenu?.();
                return;
            }
        }
        for (const button of released) {
            if (button === PAD.A) keys.jump = false;
            else if (button === PAD.LB) keys.descend = false;
            else if (button === PAD.RT) game.primaryHeld = false;
            else if (button === PAD.LT) game.archery?.release();
        }
    }

    // Everything the pad can hold down, released.
    letGo() {
        const game = this.game, keys = game.playerSystem?.keys, was = this.before || [];
        if (keys) {
            if (was[PAD.A]) keys.jump = false;
            if (was[PAD.LB]) keys.descend = false;
        }
        if (was[PAD.RT]) game.primaryHeld = false;
        if (was[PAD.LT]) game.archery?.release?.();
        if (this.running) this.setRunning(false);
        this.held = null;
    }

    setRunning(on) {
        this.running = Boolean(on);
        const keys = this.game.playerSystem?.keys;
        if (keys) keys.sprint = this.running;
    }

    // --- In a menu ----------------------------------------------------------------
    // Everything in the open panel that can be chosen, in page order.
    choices() {
        const modal = typeof document !== 'undefined' ? document.getElementById('modal') : null;
        if (!modal) return [];
        return [...modal.querySelectorAll(CHOOSABLE)].filter(element => {
            if (element.closest('[hidden]')) return false;
            // The lines inside a folded section are not on the page.
            const fold = element.closest('details');
            if (fold && !fold.open && element.tagName !== 'SUMMARY') return false;
            const size = box(element);
            return size.width > 0 && size.height > 0;
        });
    }

    focus(element) {
        if (!element) return;
        element.focus({preventScroll: true});
        element.scrollIntoView?.({block: 'nearest', inline: 'nearest'});
        const at = box(element);
        this.lastSpot = {x: (at.left + at.right) / 2, y: (at.top + at.bottom) / 2};
    }

    // The highlighted thing, picking one if nothing is (a panel has just
    // opened, or redrawn itself and thrown the old one away).
    current(choices) {
        const held = choices.indexOf(document.activeElement);
        if (held >= 0) return held;
        if (!choices.length) return -1;
        const boxes = choices.map(box);
        let pick = this.lastSpot ? nearestTo(boxes, this.lastSpot.x, this.lastSpot.y) : -1;
        // A fresh panel starts on its main button if it has one, else on its first line.
        if (!this.lastSpot) {
            const main = choices.findIndex(element => element.id === 'resume');
            const first = choices.findIndex(element => !element.closest('#panel-tabs'));
            pick = this.game.uiSystem?.panel === 'menu' && main >= 0 ? main : first >= 0 ? first : 0;
        }
        this.focus(choices[pick]);
        return pick;
    }

    steerMenu(now, pressed, dt) {
        const game = this.game, ui = game.uiSystem;
        this.running = false;
        if (!ui) return;
        // A different panel: forget where the highlight was, and let go of
        // whatever is still focused from the last one, so it starts afresh.
        const opened = ui.panel;
        if (this.panelSeen !== opened) {
            this.panelSeen = opened; this.lastSpot = null;
            const held = typeof document !== 'undefined' ? document.activeElement : null;
            if (held && held.closest?.('#modal')) held.blur();
        }
        for (const button of pressed) {
            game.audio?.unlock?.();
            if (button === PAD.START || button === PAD.B) {
                // On the title screen B has nowhere to go back to; Start begins.
                if (button === PAD.B && !ui.started) continue;
                ui.closePanel();
                return;
            }
            if ((button === PAD.LB || button === PAD.RB) && ui.started) { this.turnTab(button === PAD.RB ? 1 : -1); return; }
            if (button === PAD.A) {
                const choices = this.choices(), at = this.current(choices);
                if (at >= 0) choices[at].click();
                return;
            }
            if (button === PAD.BACK && ui.started) { ui.toggleMap?.(); return; }
        }
        // There is always a highlight: a panel that has just opened, or has
        // redrawn itself after a choice, gets one without waiting to be asked.
        if (typeof document !== 'undefined' && !document.activeElement?.closest?.('#modal')) this.current(this.choices());
        // The right stick scrolls a long panel.
        if (now.look.y !== 0 && typeof document !== 'undefined') {
            const body = document.querySelector('#modal .panel-body');
            if (body) body.scrollTop += now.look.y * 900 * dt;
        }
        const direction = this.heldDirection(now, dt);
        if (direction) this.step(direction);
    }

    // The direction being asked for this frame, if it is time for a step.
    heldDirection(now, dt) {
        let wanted = null;
        for (const [button, name] of DIRECTIONS) if (now.down[button]) wanted = name;
        if (!wanted) {
            const {x, y} = now.move;
            if (Math.abs(y) >= MENU_PUSH && Math.abs(y) >= Math.abs(x)) wanted = y < 0 ? 'up' : 'down';
            else if (Math.abs(x) >= MENU_PUSH) wanted = x < 0 ? 'left' : 'right';
        }
        if (!wanted) { this.held = null; return null; }
        if (!this.held || this.held.direction !== wanted) { this.held = {direction: wanted, wait: MENU_REPEAT.first}; return wanted; }
        this.held.wait -= dt;
        if (this.held.wait > 0) return null;
        this.held.wait = MENU_REPEAT.next;
        return wanted;
    }

    step(direction) {
        const choices = this.choices(), at = this.current(choices);
        if (at < 0) return;
        const here = choices[at];
        // On a slider, left and right move the slider, not the highlight.
        if (here.type === 'range' && (direction === 'left' || direction === 'right')) {
            const value = nudge(Number(here.value), Number(here.min), Number(here.max), Number(here.step), direction === 'right' ? 1 : -1);
            if (String(value) !== here.value) {
                here.value = String(value);
                here.dispatchEvent(new Event('input', {bubbles: true}));
                here.dispatchEvent(new Event('change', {bubbles: true}));
            }
            return;
        }
        const next = nextFocus(choices.map(box), at, direction);
        if (next !== at) this.focus(choices[next]);
    }

    // The next section along the top of the panel.
    turnTab(way) {
        const tabs = [...document.querySelectorAll('#panel-tabs button[data-panel]')].filter(tab => !tab.closest('[hidden]'));
        if (!tabs.length) return;
        const at = tabs.findIndex(tab => tab.dataset.panel === this.game.uiSystem.panel);
        // (From a panel with no tab of its own, a chest or a trader, either way leads back to the first.)
        const next = tabs[at < 0 ? 0 : (at + way + tabs.length) % tabs.length];
        next.click();
    }

    // A thump in the hands when the player is hurt, where the pad can do it.
    rumble(strength = .5, milliseconds = 150) {
        if (!this.enabled || !this.active) return false;
        try {
            const motor = pickPad(navigator.getGamepads())?.vibrationActuator;
            if (!motor?.playEffect) return false;
            const power = Math.max(0, Math.min(1, strength));
            motor.playEffect('dual-rumble', {duration: milliseconds, strongMagnitude: power, weakMagnitude: power * .6})?.catch?.(() => {});
            return true;
        } catch { return false; }
    }
}
