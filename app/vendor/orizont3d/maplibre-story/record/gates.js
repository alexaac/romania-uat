// SPDX-FileCopyrightText: 2026 Alexa Cristina (MapTheClouds)
// SPDX-License-Identifier: MIT
/**
 * The checks a clip passes before it is recorded: short, readable, with text on the first frame and an end card.
 */
import { totalSeconds } from '../index.js';
import { zonesOf } from './zones.js';
const DASHES = /[\u2013\u2014]/;
/** Checks a story against the clip rules; every problem is listed, in words. */
export function checkClip(story, options = {}) {
    const { maxSeconds = 30, maxZones = 3, charsPerSecond = 20, minStep = 1.5 } = options;
    const lang = options.lang ?? story.lang?.[0] ?? 'en';
    const problems = [];
    const seconds = totalSeconds(story);
    if (seconds > maxSeconds + 1e-9)
        problems.push({ path: 'steps', message: `the clip lasts ${seconds} s, more than ${maxSeconds} s` });
    story.steps.forEach((step, i) => {
        const path = `steps[${i}]`;
        const zones = zonesOf(step, lang);
        if (step.duration < minStep)
            problems.push({ path, message: `the step lasts ${step.duration} s, less than ${minStep} s` });
        if (zones.length > maxZones)
            problems.push({ path, message: `${zones.length} text zones, more than ${maxZones}` });
        const chars = zones.reduce((a, z) => a + z.text.replace(/\{n\}/g, '00,000').length, 0);
        const need = chars / charsPerSecond;
        if (need > step.duration + 1e-9)
            problems.push({ path, message: `${chars} characters need ${need.toFixed(1)} s to read, the step lasts ${step.duration} s` });
        for (const z of zones)
            if (DASHES.test(z.text))
                problems.push({ path, message: `a long dash in "${z.text}"; use a plain hyphen` });
    });
    const first = story.steps[0];
    if (first && zonesOf(first, lang).length === 0)
        problems.push({ path: 'steps[0]', message: 'the first frame is the cover: it needs its text' });
    const last = story.steps[story.steps.length - 1];
    if (!last || last['x-end'] !== true)
        problems.push({ path: `steps[${story.steps.length - 1}]`, message: 'the last step is not an end card ("x-end": true)' });
    const approved = story['x-approved'];
    if ((options.requireApproval ?? true) && !(typeof approved === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(approved)))
        problems.push({ path: 'x-approved', message: 'the story has not been played and approved yet: play it first, then set "x-approved": "YYYY-MM-DD"' });
    return { ok: problems.length === 0, problems, seconds };
}
