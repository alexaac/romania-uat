// SPDX-FileCopyrightText: 2026 Alexa Cristina (MapTheClouds)
// SPDX-License-Identifier: MIT
/**
 * The story as a pure function of time. The same story, time and options always give the same camera,
 * so a live player and a frame by frame export show the same frames.
 */
import { FLIGHT_EASE } from './ease.js';
import { DEFAULT_VIEWPORT, flightPath } from './flight.js';
/** The longest automatic flight, in seconds. */
const MAX_AUTO_FLIGHT = 6;
/** The shortest automatic flight, in seconds (a turn in place still moves). */
const MIN_AUTO_FLIGHT = 0.6;
/** Path length (screen widths) flown per second on an automatic flight; MapLibre's flyTo default. */
const AUTO_SPEED = 1.2;
/** The story's length in seconds: the sum of its step durations. */
export const totalSeconds = (story) => story.steps.reduce((a, s) => a + s.duration, 0);
/** The step playing at t. t is clamped to the story; the end of the story belongs to the last step. */
export function stepAt(story, t) {
    const steps = story.steps;
    let start = 0;
    for (let i = 0; i < steps.length; i++) {
        const d = steps[i].duration;
        if (t < start + d || i === steps.length - 1)
            return { index: i, start, duration: d };
        start += d;
    }
    return { index: 0, start: 0, duration: steps[0]?.duration ?? 0 };
}
/** Second at which step i starts. */
export function stepStart(story, i) {
    let start = 0;
    for (let k = 0; k < i && k < story.steps.length; k++)
        start += story.steps[k].duration;
    return start;
}
/** A step's camera with defaults filled in. Always a fresh object. */
export function stepCamera(step) {
    const c = step.camera;
    return { center: [c.center[0], c.center[1]], zoom: c.zoom, bearing: c.bearing ?? 0, pitch: c.pitch ?? 0 };
}
/**
 * Seconds of flight at the start of step i: 0 for the first step and under reduced motion; the step's
 * `flight` when given (capped at its duration); otherwise chosen from the path length, at most half the duration.
 */
export function flightSeconds(story, i, options = {}) {
    const step = story.steps[i];
    if (!step || i === 0 || options.reducedMotion)
        return 0;
    if (step.flight !== undefined)
        return Math.max(0, Math.min(step.duration, step.flight));
    const path = flightPath(stepCamera(story.steps[i - 1]), stepCamera(step), options.viewport ?? DEFAULT_VIEWPORT);
    const auto = Math.min(MAX_AUTO_FLIGHT, Math.max(MIN_AUTO_FLIGHT, path.length / AUTO_SPEED));
    return Math.min(step.duration / 2, auto);
}
/** The camera at second t. Pure and deterministic: the same inputs give the same camera. */
export function cameraAt(story, t, options = {}) {
    const time = Math.min(Math.max(Number.isFinite(t) ? t : 0, 0), totalSeconds(story));
    const { index, start } = stepAt(story, time);
    const step = story.steps[index];
    const fly = flightSeconds(story, index, options);
    const u = time - start;
    if (fly <= 0 || u >= fly)
        return stepCamera(step);
    const path = flightPath(stepCamera(story.steps[index - 1]), stepCamera(step), options.viewport ?? DEFAULT_VIEWPORT);
    return path.at(FLIGHT_EASE(u / fly));
}
/**
 * The times of the frames of a video of the story at `fps` frames a second: k / fps for every frame
 * that starts before the end. Render each with `cameraAt(story, t)`.
 */
export function frameTimes(story, fps) {
    if (!(fps > 0))
        throw new RangeError('fps must be a number greater than 0');
    const n = Math.ceil(totalSeconds(story) * fps - 1e-9);
    const out = new Array(n);
    for (let k = 0; k < n; k++)
        out[k] = k / fps;
    return out;
}
/**
 * The layer states in force at step i: every step's `layers` from the first up to i, later ones winning
 * field by field. Layers no step has touched yet are absent.
 */
export function layerStateAt(story, i) {
    const out = {};
    for (let k = 0; k <= i && k < story.steps.length; k++) {
        const layers = story.steps[k].layers;
        if (!layers)
            continue;
        for (const [id, st] of Object.entries(layers))
            out[id] = { ...out[id], ...st };
    }
    return out;
}
/** Every layer id the story mentions, in order of first mention. */
export function storyLayerIds(story) {
    const ids = new Set();
    for (const s of story.steps)
        for (const id of Object.keys(s.layers ?? {}))
            ids.add(id);
    return [...ids];
}
