// Graphics quality: what each level costs, and the rule that moves the
// automatic setting up and down to hold a steady frame rate. Pure maths.
export const QUALITY_LEVELS = Object.freeze(['low', 'medium', 'high']);
export const QUALITY_CHOICES = Object.freeze(['auto', ...QUALITY_LEVELS]);
export const QUALITY_LABELS = Object.freeze({auto: 'Auto', low: 'Low', medium: 'Medium', high: 'High'});

// pixelRatio: the most device pixels drawn per CSS pixel. shadowEvery: draw
// the shadow map every Nth frame (0 = no shadows). cover: share of ground
// cover planted in newly loaded country.
export const QUALITY = Object.freeze({
    low: {pixelRatio: 1, shadowEvery: 0, cover: .45},
    medium: {pixelRatio: 1.5, shadowEvery: 2, cover: .75},
    high: {pixelRatio: 2, shadowEvery: 1, cover: 1}
});

export const AUTO = Object.freeze({
    window: 2,         // Seconds of frames per judgement.
    slow: 42,          // Below this many frames a second, ease off.
    dire: 24,          // Below this the game is hard to play: act at once, and twice.
    fast: 57,          // At or above this, there is room to sharpen up.
    patience: 2,       // Slow windows in a row before easing off.
    confidence: 4,     // Fast windows in a row before sharpening.
    gain: 1.08,        // Fewer pixels must buy this much, or pixels are not the trouble.
    minScale: .6, step: .85
});

export const isQuality = value => QUALITY_CHOICES.includes(value);

// Where the automatic setting starts: phones and tablets a step lower.
export const startingLevel = touch => touch ? 'medium' : 'high';

// The engine's hardware scaling level (1 = one draw pixel per device pixel,
// 2 = half resolution each way) for a screen density, level and auto scale.
export function hardwareScale(devicePixelRatio, level, scale = 1) {
    const density = Math.max(1, Number.isFinite(devicePixelRatio) ? devicePixelRatio : 1);
    const drawn = Math.min(density, QUALITY[level].pixelRatio) * Math.max(AUTO.minScale, Math.min(1, scale));
    return Math.round(density / drawn * 100) / 100;
}

// One judgement of the automatic setting. `state` is {level, scale, slow,
// fast}; `fps` is the average over the last window. Returns the next state.
// Resolution gives way first because it costs the least to look at; only
// then does the level itself drop (losing shadows and some ground cover).
export function autoStep(state, fps) {
    const next = {...state};
    if (!(fps > 0)) return next;
    if (fps < AUTO.slow) {
        next.fast = 0;
        // A struggling phone should not be left struggling for four seconds
        // to be sure of it, nor brought down one small step at a time.
        const dire = fps < AUTO.dire;
        if (!dire && ++next.slow < AUTO.patience) return next;
        next.slow = 0;
        // If the last thing tried was fewer pixels and it bought nothing, the
        // pixels were never the trouble (a slow processor, not a slow graphics
        // chip): stop blurring the picture and give up shadows instead.
        const pixelsSpent = Boolean(next.noPixels) || (next.eased === 'pixels' && fps < next.easedAt * AUTO.gain);
        if (pixelsSpent) next.noPixels = true;   // Learnt once; not tried again at every level.
        for (let steps = dire ? 2 : 1; steps > 0; steps--) {
            const canShrink = next.scale > AUTO.minScale + 1e-6, canDrop = next.level !== 'low';
            if (canShrink && !(pixelsSpent && canDrop)) {
                next.scale = Math.max(AUTO.minScale, Math.round(next.scale * AUTO.step * 100) / 100);
                next.eased = 'pixels';
            } else if (canDrop) {
                next.level = QUALITY_LEVELS[QUALITY_LEVELS.indexOf(next.level) - 1];
                // Coming down for want of pixels starts the new level a step
                // short; coming down for any other reason gives them back.
                next.scale = pixelsSpent ? Math.min(1, Math.round(next.scale / AUTO.step * 100) / 100) : .85;
                next.eased = 'level';
            }
        }
        next.easedAt = fps;
    } else if (fps >= AUTO.fast) {
        next.slow = 0;
        if (++next.fast < AUTO.confidence) return next;
        next.fast = 0;
        if (next.scale < 1 - 1e-6) next.scale = Math.min(1, Math.round(next.scale / AUTO.step * 100) / 100);
        else if (next.level !== next.ceiling && QUALITY_LEVELS.indexOf(next.level) < QUALITY_LEVELS.indexOf(next.ceiling || 'high')) {
            next.level = QUALITY_LEVELS[QUALITY_LEVELS.indexOf(next.level) + 1];
            next.scale = AUTO.minScale + .15; // Come up gently: the new level costs more.
        }
    } else { next.slow = 0; next.fast = 0; }
    // What was tried last only matters while things are still slow.
    if (fps >= AUTO.slow) { delete next.eased; delete next.easedAt; delete next.noPixels; }
    return next;
}

// Where the automatic setting had settled is kept between visits, so a phone
// that needed Low last time starts there instead of stuttering down to it
// again. `recallAuto` reads what `rememberAuto` wrote, trusting none of it:
// anything odd, or above the device's ceiling, is ignored or brought down.
export const AUTO_KEY = 'the-wilds-auto-quality-v1';
export const rememberAuto = state => JSON.stringify({level: state.level, scale: state.scale});
export function recallAuto(raw, ceiling = 'high') {
    let saved = null;
    try { saved = typeof raw === 'string' ? JSON.parse(raw) : raw; } catch { return null; }
    if (!saved || !QUALITY_LEVELS.includes(saved.level) || !Number.isFinite(saved.scale)) return null;
    const top = QUALITY_LEVELS.indexOf(QUALITY_LEVELS.includes(ceiling) ? ceiling : 'high');
    const level = QUALITY_LEVELS[Math.min(QUALITY_LEVELS.indexOf(saved.level), top)];
    return {level, scale: Math.max(AUTO.minScale, Math.min(1, Math.round(saved.scale * 100) / 100))};
}
