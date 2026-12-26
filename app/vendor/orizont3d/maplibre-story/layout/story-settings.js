// SPDX-License-Identifier: MIT
// SPDX-FileCopyrightText: Copyright (c) 2026 Alexa Cristina (MapTheClouds)
// The stories' shared settings: one copy, read by every host of the story page (the examples' story.html and the
// OpenCity app's story route: the scene engine's mountScene decides, openStoryPage follows it) and by both
// repositories' release checks. No import: the page, the engine and the checks load it as it is.
//
// The steps a reader sees are the steps the story's Video plays (25 Dec). A step the Video leaves out (`clip:
// false` in the story file) is a Story-only step: it stays in the file and is hidden from the reading (no card, no dot,
// not counted in "Step X of N", no `s=` link to it, its layers and its camera never run) until it is checked, day by
// day, and listed below with the day of its check.
//
// The same for a step card's panels (25 Dec): the Video's own panels shown under the card's text (card-panels.js:
// the feature card, the kit card, the photo card...) are shown only where the posted Video showed them. A panel it did
// not show (or where that is unclear) is listed in VIDEO_PANELS and hidden until a check names its step and panel.

/** The engine says it hides steps by this rule (its `shown.rule`); the page hides the same ones only then, so the
 *  page's step i is always the scene's. */
export const SHOWN_RULE = "shown-steps:video-v1";

/** The Story-only steps checked and shown, per story id: `{ step: "<the step's name: stepKey>", date: "YYYY-MM-DD" }`,
 *  with `nth: 2` when two Story-only steps of the story have the same name (the second one). Empty until each step is
 *  checked. */
export const SHOWN_STORY_ONLY = {};

/** The step cards' panels as the posted Video showed them, per story id: `{ step: stepKey, panel: "<the panel's field,
 *  e.g. featureCard>", video: "yes" | "no" | "unclear", date: "YYYY-MM-DD" }`. A panel listed "no" or "unclear" is
 *  hidden from the reading until a check in SHOWN_STORY_ONLY names its step and panel (`{ step, panel, date }`). */
export const VIDEO_PANELS = {
  // step 5: the tree's OpenStreetMap card was not in the posted Video (the tree's tile was not loaded in its render)
  "01-copacii-cluj": [{ step: "What we don't know", panel: "featureCard", video: "no", date: "2026-12-25" }],
};
const VIDEO_SAYS = new Set(["yes", "no", "unclear"]);
const DAY = /^\d{4}-\d{2}-\d{2}$/;

/** Whether the story's Video plays the step. */
export function inVideo(st) {
  return !!st && st.clip !== false;
}

const en = (t) => String((typeof t === "string" ? t : t?.en) ?? "").trim();
const lead = (s) => s.split(/(?<=[.!?…])\s+/u)[0] ?? "";
/** A step's name for its check: its English title, else the first sentence of its English text (of its line). */
export function stepKey(st) {
  return en(st?.title) || lead(en(st?.text)) || lead(en(st?.sub));
}

/** The Story-only steps a check of the list names, by index (from 0); `bad`: the checks that name none, or two. */
function checkedOf(id, steps, shown) {
  const ok = new Set(), bad = [];
  for (const e of shown[id] ?? []) {
    if (e?.panel) continue;   // a panel's check (panelShown), not a step's
    const hits = steps.map((st, i) => (!inVideo(st) && stepKey(st) === String(e?.step ?? "").trim() ? i : -1)).filter((i) => i >= 0);
    const pick = e?.nth ? hits[e.nth - 1] : hits.length === 1 ? hits[0] : undefined;
    if (pick === undefined) bad.push({ e, hits: hits.length }); else ok.add(pick);
  }
  return { ok, bad };
}

/** The indices (from 0) of the steps a reader sees, in the story's order. `all`: every step (an editor, a dev build's
 *  `?all-steps=1`; never a public build). */
export function shownSteps(id, steps, { all = false, shown = SHOWN_STORY_ONLY } = {}) {
  const { ok } = checkedOf(id, steps, shown);
  const keep = steps.map((st, i) => (all || inVideo(st) || ok.has(i) ? i : -1)).filter((i) => i >= 0);
  // a story with no step in its Video keeps its steps (the release checks name it)
  return keep.length ? keep : steps.map((_, i) => i);
}

/** A panel's field on a step, in the story file's form (`featureCard`, `fx.featureCard`) or the page's (`x-featureCard`,
 *  `x-effects.featureCard`). */
const panelOf = (st, panel) => st?.[panel] ?? st?.fx?.[panel] ?? st?.[`x-${panel}`] ?? st?.["x-effects"]?.[panel];

/** Whether the reading shows this panel on this step: yes unless VIDEO_PANELS says the posted Video did not show it
 *  (or that it is unclear) and no dated check names it. `all`: every panel (a dev build's `?all-steps=1`). */
export function panelShown(id, st, panel, { all = false, shown = SHOWN_STORY_ONLY, panels = VIDEO_PANELS } = {}) {
  if (all) return true;
  const key = stepKey(st);
  const rec = (panels[id] ?? []).find((e) => e?.step === key && e?.panel === panel);
  if (!rec || rec.video === "yes") return true;
  return (shown[id] ?? []).some((e) => e?.panel === panel && String(e?.step ?? "").trim() === key && DAY.test(String(e?.date ?? "")));
}

/** The story with only the steps a reader sees; the same object when none is hidden. */
export function shownStory(story, opts) {
  if (!story?.steps) return story;
  const keep = shownSteps(story.id, story.steps, opts);
  return keep.length === story.steps.length ? story : { ...story, steps: keep.map((i) => story.steps[i]) };
}

/** Why a release fails on the stories' steps (an empty list passes): a step the public reading shows that the Video
 *  does not play and no check lists, a story with no step in its Video, a check that names no Story-only step of its
 *  story (or two, without `nth`) or carries no date, checks for a story the release does not have. `stories`:
 *  `{ id, steps }` as the release has them (the story files' form). */
export function shownStepsProblems(stories, shown = SHOWN_STORY_ONLY, panels = VIDEO_PANELS) {
  const out = [], ids = new Set(stories.map((s) => s.id));
  for (const s of stories) {
    if (!s.steps.some(inVideo)) out.push(`${s.id}: no step in its Video`);
    const { ok, bad } = checkedOf(s.id, s.steps, shown);
    for (const i of shownSteps(s.id, s.steps, { shown })) if (!inVideo(s.steps[i]) && !ok.has(i)) out.push(`${s.id} step ${i + 1} "${stepKey(s.steps[i])}": shown, not in the Video, not checked`);
    for (const { e, hits } of bad) out.push(`${s.id}: the check of "${String(e?.step ?? "")}" names ${hits} Story-only steps${hits > 1 ? " (add nth)" : ""}`);
    for (const e of shown[s.id] ?? []) if (!DAY.test(String(e?.date ?? ""))) out.push(`${s.id}: the check of "${String(e?.step ?? "")}" has no date (YYYY-MM-DD)`);
    // the panels: each entry names one step of the story that carries that panel, says yes / no / unclear, is dated
    const named = (e) => s.steps.filter((st) => stepKey(st) === String(e?.step ?? "").trim() && panelOf(st, e?.panel));
    for (const e of panels[s.id] ?? []) {
      if (named(e).length !== 1) out.push(`${s.id}: the panel entry "${String(e?.step ?? "")}" / ${String(e?.panel ?? "")} names ${named(e).length} steps with that panel`);
      if (!VIDEO_SAYS.has(e?.video)) out.push(`${s.id}: the panel entry "${String(e?.step ?? "")}" / ${String(e?.panel ?? "")} says "${String(e?.video ?? "")}", not yes / no / unclear`);
      if (!DAY.test(String(e?.date ?? ""))) out.push(`${s.id}: the panel entry "${String(e?.step ?? "")}" / ${String(e?.panel ?? "")} has no date (YYYY-MM-DD)`);
    }
    for (const e of (shown[s.id] ?? []).filter((x) => x?.panel)) if (named(e).length !== 1) out.push(`${s.id}: the check of the panel "${String(e?.step ?? "")}" / ${String(e.panel)} names ${named(e).length} steps with that panel`);
  }
  for (const id of Object.keys(shown)) if (!ids.has(id)) out.push(`${id}: checked steps listed for a story the release does not have`);
  for (const id of Object.keys(panels)) if (!ids.has(id)) out.push(`${id}: panels listed for a story the release does not have`);
  return out;
}
