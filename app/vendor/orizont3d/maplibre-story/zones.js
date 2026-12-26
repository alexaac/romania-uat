// SPDX-FileCopyrightText: 2026 Alexa Cristina (MapTheClouds)
// SPDX-License-Identifier: MIT
/**
 * The text on the frame: a step's `x-overlay`, a list of zones. A zone is a headline, a line or a source note.
 */
import { resolveText } from './text.js';
/** The zones of a step in one language. A step with no `x-overlay` has none. */
export function zonesOf(step, lang) {
    const raw = step['x-overlay'];
    if (!Array.isArray(raw))
        return [];
    return raw.map((z) => ({ kind: z.kind ?? 'line', text: resolveText(z.text, [lang]) ?? '',
        ...(typeof z.start === 'number' ? { start: z.start } : {}), ...(typeof z.end === 'number' ? { end: z.end } : {}) }));
}
/** Whether a zone shows `local` seconds into its step. */
export function zoneShows(z, local) {
    return (z.start === undefined || local >= z.start) && (z.end === undefined || local < z.end);
}
