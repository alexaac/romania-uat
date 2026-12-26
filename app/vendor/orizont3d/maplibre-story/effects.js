import { stepStart } from './timeline.js';
/** The effects step `index` names in `x-effects`, by name; an empty object when it names none or there is no such step. */
export function effectsOf(story, index) {
    const e = story.steps[index]?.['x-effects'];
    return e && typeof e === 'object' ? e : {};
}
/** Runs the effects of the current step on the player's clock. Returns a function that stops them. */
export function attachEffects(player, story, plugins, options = {}) {
    const reported = new Set();
    let current = -1;
    let live = [];
    const leave = () => { for (const { effect, ctx } of live)
        effect.leave?.(ctx); live = []; };
    const enter = (i) => {
        leave();
        current = i;
        for (const [name, params] of Object.entries(effectsOf(story, i))) {
            if (params === false || params === null)
                continue;
            const effect = plugins[name];
            if (!effect) {
                if (!reported.has(name)) {
                    reported.add(name);
                    options.onMissing?.(name, i);
                }
                continue;
            }
            const ctx = {
                map: player.map, story, index: i, params, lang: options.lang ?? 'en', card: options.cardOf?.(i),
                // read on each call: the player's own setting wins, 'auto' follows the system as it changes
                get reducedMotion() { return player.reducedMotion; },
            };
            effect.enter?.(ctx);
            live.push({ effect, ctx });
        }
    };
    const tick = (time, index) => {
        if (index !== current)
            enter(index);
        const local = Math.max(0, time - stepStart(story, index)), dur = story.steps[index]?.duration ?? 1;
        for (const { effect, ctx } of live)
            effect.frame?.(ctx, local, Math.min(1, local / dur));
    };
    const offs = [
        player.on('progress', (e) => tick(e.time, e.index)),
        player.on('step', () => tick(player.time, player.index)),
    ];
    tick(player.time, player.index);
    return () => { for (const off of offs)
        off(); leave(); };
}
