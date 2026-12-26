/** x clamped to 0..1. NaN is returned as NaN. */
export const clamp01 = (x) => (x < 0 ? 0 : x > 1 ? 1 : x);
/** Where `t` is between `start` and `end`, 0 to 1. */
export function progress(t, start, end) {
    if (end <= start)
        return t >= start ? 1 : 0;
    return clamp01((t - start) / (end - start));
}
/** Ease-out (cubic): fast, then settles; never past 1. */
export const settle = (p) => 1 - Math.pow(1 - clamp01(p), 3);
/** A number settling from `from` to `to`, rounded. */
export const countAt = (from, to, p) => Math.round(from + (to - from) * settle(p));
/** A `count` motion's number as text, the same on the page's card and on the video's frame: in the motion's
 *  `locale`, else in the page language (`lang`), else in "en-US". */
export const formatCount = (n, locale, lang) => new Intl.NumberFormat(locale ?? (lang || 'en-US')).format(n);
/** A value settling from `from` to `to`. */
export const tween = (from, to, p) => from + (to - from) * settle(p);
/** A `line-gradient` that shows the first `p` of each line. */
export function outlineGradient(p, color) {
    const q = Math.min(1, Math.max(1e-6, settle(p)));
    if (q >= 1)
        return ['step', ['line-progress'], color, 1, color];
    return ['step', ['line-progress'], color, q, 'rgba(0,0,0,0)'];
}
/** The opacity of each feature while a front moves from 0 past `max` over the values of `key`: nearest first. */
export function revealOpacity(p, max, key = 'd', fade = max / 8) {
    const front = settle(p) * (max + fade);
    return ['min', 1, ['max', 0, ['/', ['-', front, ['to-number', ['get', key], 0]], Math.max(fade, 1e-9)]]];
}
/** The motions of a step (`x-motion`), or none. */
export const motionsOf = (step) => step['x-motion'] ?? [];
/** When the last motion of a step ends, seconds from its start (0 if none). */
export const motionEnd = (step) => motionsOf(step).reduce((a, m) => Math.max(a, m.end), 0);
/** The paint properties the motions of a story change, per layer. */
export function motionProperties(story) {
    const out = new Map();
    for (const st of story.steps)
        for (const m of motionsOf(st)) {
            if (m.type === 'count')
                continue;
            const prop = m.type === 'outline' ? 'line-gradient' : m.property;
            if (!out.has(m.layer))
                out.set(m.layer, new Set());
            out.get(m.layer).add(prop);
        }
    return out;
}
/** Puts a step's motions where they are `local` seconds into the step; with `reducedMotion`, at their end. */
export function applyMotions(map, step, local, options = {}) {
    for (const m of motionsOf(step)) {
        if (m.type === 'count')
            continue;
        if (!map.getLayer(m.layer))
            continue;
        const p = options.reducedMotion ? 1 : progress(local, m.start, m.end);
        if (m.type === 'outline')
            map.setPaintProperty(m.layer, 'line-gradient', outlineGradient(p, m.color));
        else if (m.type === 'reveal')
            map.setPaintProperty(m.layer, m.property, revealOpacity(p, m.max, m.key, m.fade));
        else
            map.setPaintProperty(m.layer, m.property, tween(m.from, m.to, p));
    }
}
/** The story with each `x-fit` box (`[[west, south], [east, north]]`) turned into a camera for this map's size. */
export function fitStory(map, story, padding = 40) {
    const m = map;
    if (typeof m.cameraForBounds !== 'function')
        return story;
    const steps = story.steps.map((s) => {
        const box = s['x-fit'];
        if (!box)
            return s;
        const cam = m.cameraForBounds(box, { padding });
        if (!cam || !cam.center || cam.zoom === undefined)
            return s;
        const c = cam.center;
        const camera = { ...s.camera, center: [c.lng, c.lat], zoom: cam.zoom };
        return { ...s, camera };
    });
    return { ...story, steps };
}
