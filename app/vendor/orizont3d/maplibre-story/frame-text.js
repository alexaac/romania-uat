// SPDX-FileCopyrightText: 2026 Alexa Cristina (MapTheClouds)
// SPDX-License-Identifier: MIT
/**
 * The clip's text at time t, computed here (not in the page): the zones of the current step, with any `count` motion
 * written into its `{n}`. The recorder puts the result over the page's map; the page itself carries no recording code.
 */
import { countAt, formatCount, motionsOf, progress } from './motion.js';
import { stepAt, stepStart } from './timeline.js';
import { zonesOf, zoneShows } from './zones.js';
const esc = (s) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
/**
 * The clip's text at second `t` in language `lang`: the current step's zones that show at that time, with each `count`
 * motion's number written into its zone's `{n}`, as on the page's card: in the motion's `locale`, else in `lang`.
 */
export function frameText(story, t, lang) {
    const pos = stepAt(story, t);
    const step = story.steps[pos.index];
    const local = t - stepStart(story, pos.index);
    const counts = motionsOf(step).filter((m) => m.type === 'count');
    const html = zonesOf(step, lang).map((z, k) => ({ z, k })).filter(({ z }) => zoneShows(z, local)).map(({ z, k }) => {
        const c = counts.find((m) => m.type === 'count' && m.zone === k);
        const text = c && c.type === 'count' ? z.text.replace('{n}', formatCount(countAt(c.from, c.to, progress(local, c.start, c.end)), c.locale, lang)) : z.text;
        return `<div class="msr-zone msr-${z.kind}">${esc(text)}</div>`;
    }).join('');
    return { html, end: step['x-end'] === true, step: pos.index };
}
/** The look of the text: a panel on the left in landscape (the page fits the map beside it), at the bottom in portrait; the end card over the frame. */
export const OVERLAY_CSS = `
.msr-overlay { position: fixed; z-index: 10; display: flex; flex-direction: column; justify-content: flex-end; gap: .35em;
  pointer-events: none; color: #fff; background: rgba(10, 24, 42, .86); font: 600 clamp(15px, 3vmin, 34px)/1.22 system-ui, "Segoe UI", sans-serif; }
.msr-land .msr-overlay { left: 3%; bottom: 9%; width: 28%; max-height: 82%; padding: 1em 1.1em 1.1em; border-radius: 8px; }
.msr-port .msr-overlay { left: 0; right: 0; bottom: 0; height: 27%; padding: 1em 7% 2.4em; }
.msr-headline { font: 700 1.5em/1.12 Georgia, "Noto Serif", serif; }
.msr-source { font-size: .62em; font-weight: 400; opacity: .92; }
.msr-overlay:empty { display: none; }
.maplibregl-ctrl-bottom-right, .maplibregl-ctrl-bottom-left { z-index: 11; } /* the attribution stays readable over the panel */
.msr-overlay[data-end="true"] { inset: 0; width: auto; height: auto; border-radius: 0; justify-content: center; align-items: center;
  text-align: center; padding: 8%; background: rgba(10, 24, 42, .9); }
.msr-overlay[data-end="true"] .msr-headline { font-size: 1.9em; }
`;
