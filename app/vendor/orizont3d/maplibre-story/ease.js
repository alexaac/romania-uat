// SPDX-FileCopyrightText: 2026 Alexa Cristina (MapTheClouds)
// SPDX-License-Identifier: MIT
/** Easing curves. Each maps progress 0..1 to progress 0..1 and returns exactly 0 and 1 at the ends. */
/** A CSS `cubic-bezier(x1, y1, x2, y2)` as a function of x (0..1): Newton's method on the curve's x, then its y. */
export function cubicBezier(x1, y1, x2, y2) {
    const cx = 3 * x1, bx = 3 * (x2 - x1) - cx, ax = 1 - cx - bx;
    const cy = 3 * y1, by = 3 * (y2 - y1) - cy, ay = 1 - cy - by;
    const xOf = (t) => ((ax * t + bx) * t + cx) * t;
    return (x) => {
        if (x <= 0)
            return 0;
        if (x >= 1)
            return 1;
        let t = x;
        for (let i = 0; i < 8; i++) {
            const d = (3 * ax * t + 2 * bx) * t + cx;
            if (Math.abs(d) < 1e-6)
                break;
            t = Math.min(1, Math.max(0, t - (xOf(t) - x) / d));
        }
        return ((ay * t + by) * t + cy) * t;
    };
}
/**
 * A move whose speed rises on a raised cosine over the first `a` of its time, runs even, and settles over the
 * last `b`. Speed and acceleration start and end at zero (no jerk at either end); the peak speed is
 * 1 / (1 - (a + b) / 2) of the mean speed.
 */
export function glide(a, b) {
    const v = 1 / (1 - (a + b) / 2);
    const ramp = (t, r) => (r > 0 ? v * (t / 2 - (r / (2 * Math.PI)) * Math.sin((Math.PI * t) / r)) : 0);
    return (x) => {
        if (x <= 0)
            return 0;
        if (x >= 1)
            return 1;
        if (x < a)
            return ramp(x, a);
        if (x > 1 - b)
            return 1 - ramp(1 - x, b);
        return v * (a / 2 + x - a);
    };
}
/** The flight easing: off the start over a quarter of the move, an even pace, onto the target over a longer third. */
export const FLIGHT_EASE = glide(0.25, 0.35);
