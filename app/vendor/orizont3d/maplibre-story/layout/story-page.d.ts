// SPDX-License-Identifier: MIT
// SPDX-FileCopyrightText: Copyright (c) 2026 Alexa Cristina (MapTheClouds)
// The types of story-page.js: the story page's layout (the card column, Story and Video, "Layers and legend") over a
// scene the host mounts (a map that plays the story's steps and its Video).
import type { Map as MLMap } from 'maplibre-gl';

type Lang = 'en' | 'ro';
type Listener = (e: { type: 'step' | 'video' | 'end' | 'pause' | 'notes'; index: number; open?: boolean }) => void;

/** The scene the page drives: the host's map, the steps it shows, its notes and numbers, its Video. */
export interface PageScene {
  map: MLMap;
  story: unknown;
  /** The steps the scene shows (story-settings.js `SHOWN_RULE`); `all`: every step and panel asked for. */
  shown: { rule: string; of: number; steps: number[]; all?: boolean };
  show(i: number, running?: boolean, left?: number): void;
  notes(): { scale: string | null; source: string | null }[];
  /** The map's relief as the map draws it now ("relief ×2.6"), "" on a flat map. */
  relief(): string;
  scroll(progress: number, step: number, share?: number, look?: number): void;
  charts(at: Map<number, HTMLElement>): void;
  /** A text with the place's numbers filled, null while a number is missing. */
  fill(text: string): string | null;
  epoch(): number | null;
  year(): number | null;
  buildings(i: number): { mode: string; facades: boolean; ink: boolean } | null;
  pitches(i: number): { count: number; head: string; sub: string } | null;
  run(on: boolean, left?: number): void;
  video(open: boolean, from?: number): void;
  on(cb: Listener): () => void;
  destroy(): void;
}

/** The story as a host writes it: the library's format and its `x-` fields. */
export type PageStory = Record<string, unknown> & { id: string; steps: Record<string, unknown>[] };

/** The place: its layers, their legends and titles. */
export interface PagePlace {
  place?: { bbox?: [number, number, number, number] };
  layers: Record<string, unknown[]>;
  legends: Record<string, unknown[]>;
  titles?: Record<string, unknown>;
}

/** The player of the story library (its `goTo`, its `index`, its events). */
export interface PagePlayer {
  readonly index: number;
  goTo(i: number): void;
  pause(): void;
  on(type: string, cb: (e: { index: number }) => void): () => void;
}

/** A plug that fills the page's cards (a host's own panels or drawings), called once they are there. */
export type PagePlug = (raw: PageStory, lang: Lang, scene: PageScene) => void;

/** `backHref: false`: the host has its own way back (its header), the page shows none. */
export function openStoryPage(o: { scene: PageScene; raw: PageStory; place: PagePlace; lang: Lang; backHref?: string | false; panels?: PagePlug; drawings?: PagePlug }): Promise<{ player: PagePlayer; story: unknown; legend: { refresh(): void } }>;

/** The story with the steps its scene shows (story-settings.js, the scene's `shown`); else every step. */
export function pageSteps(raw: PageStory, scene: Pick<PageScene, 'shown'> | null): PageStory;
/** The card's lead: the Video's lines of the step (x-overlay), its source line and its title left out. */
export function cardLead(step: Record<string, unknown>, lang: string, story?: Record<string, unknown>): string[];
/** The card's body without a sentence the card already shows. */
export function cardBody(body: string, shown: readonly string[]): string;
/** Each step's text as its card shows it in `lang`. */
export function cardTexts(raw: PageStory, lang: string): string[];
