// SPDX-License-Identifier: MIT
// SPDX-FileCopyrightText: Copyright (c) 2026 Alexa Cristina (MapTheClouds)
// The types of story-settings.js.
/** A check: a Story-only step's (`step`, `nth`), or a panel's on a step (`step`, `panel`). */
export interface ShownCheck { step: string; date: string; nth?: number; panel?: string }
/** A panel as the posted Video showed it. */
export interface VideoPanel { step: string; panel: string; video: 'yes' | 'no' | 'unclear'; date: string }
export type VideoPanels = Record<string, VideoPanel[]>;
export type ShownChecks = Record<string, ShownCheck[]>;
interface StepLike { title?: unknown; text?: unknown; sub?: unknown; clip?: unknown }
export const SHOWN_RULE: string;
export const SHOWN_STORY_ONLY: ShownChecks;
export const VIDEO_PANELS: VideoPanels;
export function panelShown(id: string, st: object | null | undefined, panel: string, o?: { all?: boolean; shown?: ShownChecks; panels?: VideoPanels }): boolean;
export function inVideo(st: StepLike | null | undefined): boolean;
export function stepKey(st: StepLike | null | undefined): string;
export function shownSteps(id: string, steps: readonly StepLike[], o?: { all?: boolean; shown?: ShownChecks }): number[];
export function shownStory<S extends { id: string; steps: readonly StepLike[] }>(story: S, o?: { all?: boolean; shown?: ShownChecks }): S;
export function shownStepsProblems(stories: { id: string; steps: readonly StepLike[] }[], shown?: ShownChecks, panels?: VideoPanels): string[];
