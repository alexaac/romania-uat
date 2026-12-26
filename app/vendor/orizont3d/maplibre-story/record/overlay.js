// SPDX-FileCopyrightText: 2026 Alexa Cristina (MapTheClouds)
// SPDX-License-Identifier: MIT
export { frameText, OVERLAY_CSS } from '../frame-text.js';
/**
 * The pixels to keep free beside or under the text panel when fitting boxes to a frame of `width` x `height`.
 * Landscape (`width > height`): the first value is 34% of the width, for the panel on the left, the others 30.
 * Otherwise the last value is 30% of the height, for the panel at the bottom, the others 24.
 */
export function fitPadding(width, height) {
    return width > height ? [Math.round(width * 0.34), 30, 30, 30] : [24, 24, 24, Math.round(height * 0.3)];
}
