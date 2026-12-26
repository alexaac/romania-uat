// SPDX-License-Identifier: MIT
// SPDX-FileCopyrightText: Copyright (c) 2026 Alexa Cristina (MapTheClouds)
// The types of legend.js ("Layers and legend").
/** Builds the story's "Layers and legend" box into `container`; `refresh()` draws it again for the step shown. */
export function buildLegend(container: HTMLElement, map: unknown, player: unknown, story: unknown, place: unknown, lang: 'en' | 'ro', notes?: () => unknown[], scene?: unknown): HTMLElement & { refresh(): void };
