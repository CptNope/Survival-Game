import { stride as clips } from './models/stride.js';
// How the explorer's body moves, as numbers: the size of each part, how a
// stride is timed, and the angle of every joint for what the player is doing.
// Pure maths, no engine. The model (models/avatar.js) builds the parts and the
// view (components/view.js) eases the joints toward these angles.
//
// Conventions, matching the engine: the body faces +z; a negative angle on a
// shoulder, elbow or hip swings that limb forward, a positive knee angle folds
// the shin back; positive torso pitch leans forward.

// Lengths in metres before `scale`. Feet are at 0.
export const AVATAR = Object.freeze({
    scale: 1.08,
    hips: .95,          // Height of the pelvis joint.
    hipWidth: .105,     // Each leg sits this far from the centre line.
    thigh: .42,
    shin: .51,          // Knee to the sole of the boot.
    spine: .13,         // Pelvis joint up to the waist joint.
    neck: .48,          // Waist joint up to the neck joint.
    shoulderWidth: .268,
    shoulderHeight: .385, // Above the waist joint.
    upperArm: .3,
    forearm: .32        // Elbow to the palm.
});

const clamp = (value, low, high) => Math.max(low, Math.min(high, value));
const smooth = (from, to, value) => { const t = clamp((value - from) / (to - from), 0, 1); return t * t * (3 - 2 * t); };

// Move a value toward a target at a rate that does not depend on frame rate.
export function ease(current, target, rate, dt) {
    if (!(dt > 0)) return current;
    return current + (target - current) * (1 - Math.exp(-rate * dt));
}

// Turn this frame's movement into a walk: how fast, which way the hips face
// and how far the stride has advanced. `forward` and `right` are metres per
// second relative to where the body faces.
export function gait(state, forward, right, dt, moving = true) {
    const next = {...state};
    next.forward = ease(state.forward || 0, forward, 12, dt);
    next.right = ease(state.right || 0, right, 12, dt);
    const speed = Math.hypot(next.forward, next.right);
    const striding = moving && speed > .5;
    // Walking backwards steps backwards: the cycle runs in reverse and the hips stay square.
    const backwards = next.forward < -.35 && -next.forward > Math.abs(next.right) * .6;
    const turn = !striding ? 0 : backwards ? Math.atan2(-next.right, -next.forward) : Math.atan2(next.right, Math.max(0, next.forward));
    next.speed = speed;
    next.backwards = striding && backwards;
    next.turn = ease(state.turn || 0, clamp(turn, -1, 1), 10, dt);
    next.stride = ease(state.stride || 0, striding ? clamp(.45 + speed * .1, 0, 1) : 0, striding ? 10 : 7, dt);
    // Each cycle covers the authored distance, including the rig scale.
    const cycle=(2.22+(3.54-2.22)*smooth(6,9.5,speed))*AVATAR.scale;
    const cycles=Math.min(2.8,speed/cycle);
    next.phase = (state.phase || 0) + (striding ? (backwards ? -1 : 1) * cycles * Math.PI * 2 * dt : 0);
    return next;
}

// The attack, from 0 (started) to 1 (over): raise, strike, recover.
export function attackCurve(t) {
    if (!(t >= 0 && t < 1)) return {raise: 0, strike: 0};
    const down = smooth(.22, .42, t);
    return {raise: smooth(0, .2, t) * (1 - down), strike: down * (1 - smooth(.6, 1, t))};
}

// Blender clips are sampled by gait distance, action progress or time.
// Equipment, look and turn offsets are layered over the selected take.
function sample(name,t) {
    const rows=clips[name], f=clamp(t,0,1)*32;
    const i=Math.min(31,Math.floor(f)), weight=f-i;
    return n=>rows[i][n]+weight*(rows[i+1][n]-rows[i][n]);
}

export function avatarPose(input={}) {
    const {phase=0,stride=0,speed=0,turn=0,time=0,grounded=true,swimming=false,flying=false,
        dodging=false,dodgeProgress=.5,jumpProgress=.5,attack=null,heavy=false,held=null,torch=false,draw=null,look=0}=input;
    const run=smooth(6,9.5,speed);
    const u=((phase/(2*Math.PI))%1+1)%1;
    const idle=sample('Idle',(time*.276)%1);
    const walk=sample('Walk',u), sprint=sample('Sprint',u);
    let base=k=>idle(k)*(1-stride)+(walk(k)*(1-run)+sprint(k)*run)*stride;
    if(dodging) base=sample('Dodge',dodgeProgress);
    else if(swimming) base=sample('Swim',(time*.63662)%1);
    else if(flying) base=sample('Fly',(time*.49)%1);
    else if(!grounded) base=sample('Jump',jumpProgress);
    const pose={
        hipsX:base(0),hipsY:base(1),hipsYaw:turn+base(2),
        torsoPitch:base(3),torsoYaw:base(4)-turn*.7,torsoRoll:base(5),
        headPitch:base(6)+clamp(look,-.9,.9)*.55,headYaw:base(7)-turn*.3,
        packPitch:base(8),legs:[],arms:[]
    };
    for(const k of [9,15]){
        pose.arms.push({shoulder:base(k),spread:base(k+1),elbow:base(k+2),hand:null});
        pose.legs.push({hip:base(k+3),knee:Math.max(0,base(k+4)),ankle:base(k+5)});
    }
    const [left,right]=pose.arms, upright=!swimming&&!dodging;
    if(torch)left.hand=.15;
    if(held)right.hand=held==='spear'?-.12:.5;
    if(torch&&upright) {
        left.shoulder=-.6+left.shoulder*.19;
        left.elbow=-1.05;
        left.spread=.22;
    }
    if(held&&upright) {
        right.shoulder=-.12+right.shoulder*.31;
        right.elbow=held==='spear'?-.4:-.95;
        right.spread=.18;
    }
    if(draw!==null&&upright) {
        const bow=sample('Draw',draw);
        for(const [i,arm] of pose.arms.entries()){
            const k=9+6*i;
            arm.shoulder=bow(k);arm.spread=bow(k+1);arm.elbow=bow(k+2);
            arm.hand=i?null:0;
        }
        pose.torsoYaw+=bow(4);pose.headYaw+=bow(7);pose.torsoPitch*=.4;
    } else if(attack!==null&&!swimming) {
        const name=!held?'Punch':held==='spear'?'Thrust':heavy?'Sweep':'Chop';
        const action=sample(name,attack), {raise,strike}=attackCurve(attack);
        const mix=clamp(raise+strike,0,1);
        pose.torsoPitch+=action(3)-.008;
        pose.torsoYaw+=action(4);
        pose.headPitch+=action(6)+.0064;
        pose.headYaw+=action(7);
        pose.packPitch+=action(8);
        right.shoulder+=(action(15)-right.shoulder)*mix;
        right.spread+=(action(16)-right.spread)*mix;
        right.elbow+=(action(17)-right.elbow)*mix;
        if(held)right.hand=held==='spear'?-.12+.07*mix:.5-1.45*raise+.85*strike;
        if(!torch) {
            left.shoulder+=action(9)-.09;
            left.elbow+=action(11)+.276;
            left.spread+=action(10)-.119;
        }
    }
    return pose;
}
