// TEMPORARY, until the scene engine offers a scene for any MapLibre map (@orizont3d/maplibre-story-scene 0.1.1).
//
// The map stories page of the examples (openStoryPage, layout/story-page.js of @orizont3d/maplibre-story 0.1.0, used
// here unchanged) drives a "scene": the thing that moves the map with the reading and plays the Video. The examples get
// it from @orizont3d/maplibre-story-scene (mountScene), which only knows the places it was built with and makes its
// own map. This repository's stories run on their own MapLibre map (uat-story-map.js), so this file is the smallest
// scene for such a map, made of the library's own parts and nothing else:
// - the reading: one StoryPlayer of the library on the whole story (camera, layer states, motions), moved to the time
//   the page's scroll asks for (`scroll`: a step's own moment on the first 70 % of its way, the flight to the next
//   step on the rest, as the scene engine reads it);
// - the Video: the library's own video view (attachVideo) on the same player;
// - each step's box fitted to what the page leaves free (the map's padding, `pad`), again when the window changes.
// Not here: the scene engine's clip frame (its title card, cards, legend and logo on the frame), its charts, numbers
// and relief. The page asks for those and gets nothing.
import { StoryPlayer, attachVideo, VIDEO_EN, fitStory, stepStart, flightSeconds, cameraAt, stepCamera } from "@orizont3d/maplibre-story";
import { SHOWN_RULE, shownSteps, shownStory } from "@orizont3d/maplibre-story/layout/story-settings.js";

// the Video's controls in Romanian: the words of the page's own Video button (openStoryPage's RO_VIDEO)
const RO_VIDEO = { open: "Redă", close: "Înapoi la poveste", region: "Povestea ca video", controls: "Controalele videoclipului", prev: "Pasul anterior", next: "Pasul următor", play: "Redă", pause: "Pauză", mute: "Sunet oprit", unmute: "Sunet pornit", replay: "Vezi din nou", progress: "Progresul videoclipului", step: (n, t) => `Pasul ${n} din ${t}` };

/**
 * The scene of `story` (a parsed story whose steps may carry `x-fit` boxes) on `map`.
 * `pad(mode, step)`: the padding to fit step's box with, "read" (beside the page) or "video" (the whole frame).
 * The player is `scene.player`; its events ("layers", "step", "choice") are the map's.
 */
export function plainScene(map, story, { lang = "en", pad, north = true } = {}) {
  const all = story.steps.length;
  story = shownStory(story);
  const player = new StoryPlayer(map, story, { mode: "timed", lang, reducedMotion: "auto" });
  const listeners = new Set();
  const emit = (e) => { for (const l of listeners) l(e); };
  const fitted = { key: "" };
  // the boxes fitted to the map as it is now (its size, its padding): the cameras of the player's own story set again
  const refit = (mode) => {
    const el = map.getContainer(), key = JSON.stringify([mode, el.clientWidth, el.clientHeight, map.getPadding()]);
    if (key === fitted.key) return;
    fitted.key = key;
    story.steps.forEach((st, i) => {
      if (!st["x-fit"]) return;
      const cam = fitStory(map, { ...story, steps: [st] }, pad(mode, st)).steps[0].camera;
      st.camera = cam;
    });
  };
  // the player's own timing options: its reduced motion, the map's size as the flights' viewport
  const opts = () => { const el = map.getContainer(); return { reducedMotion: player.reducedMotion, viewport: { width: el.clientWidth, height: el.clientHeight } }; };
  const flight = (i) => flightSeconds(story, i, opts());
  const holdStart = (i) => stepStart(story, i) + flight(i);
  const holdLen = (i) => Math.max(0, story.steps[i].duration - flight(i));
  let inVideo = false, video = null;
  const still = () => { if (player.playing) player.pause(); };
  // a step as the reading shows it at its moment `share` (0..1): its layers, its motions; the camera after it
  const lookAt = (k, share) => player.seek(Math.min(player.total, holdStart(k) + Math.min(1, Math.max(0, share)) * holdLen(k)));
  player.on("step", (e) => { if (inVideo) emit({ type: "step", index: e.index }); });
  if (north) map.addControl(new maplibregl.NavigationControl({ showZoom: false, visualizePitch: true }), "bottom-right");
  const scene = {
    map, story, player,
    shown: { rule: SHOWN_RULE, of: all, steps: shownSteps(story.id, story.steps) },
    show(i) { if (inVideo) return; refit("read"); still(); lookAt(i, 0); map.jumpTo(stepCamera(story.steps[i])); },
    // progress: steps from the start (step i and the share f of its way to the next); k: the step whose moment the map
    // draws, at its moment `share`. The camera from the progress, the look from the step.
    scroll(progress, k, share = 0) {
      if (inVideo) return;
      refit("read"); still();
      lookAt(k, share);
      const n = story.steps.length, i = Math.max(0, Math.min(n - 1, Math.floor(progress))), f = progress - i;
      map.jumpTo(f <= 0.7 || i >= n - 1 ? stepCamera(story.steps[i]) : cameraAt(story, stepStart(story, i + 1) + ((f - 0.7) / 0.3) * flight(i + 1), opts()));
    },
    video(open, from = 0) {
      if (!open) { video?.close(); return; }
      inVideo = true; still();
      refit("video");
      video ??= attachVideo(document.body, story, player, lang, lang === "ro" ? RO_VIDEO : VIDEO_EN, () => {
        inVideo = false;
        emit({ type: "video", open: false, index: player.index });
      });
      video.open();
      if (from > 0) player.seek(stepStart(story, from));
    },
    run() {}, charts() {}, notes: () => [], relief: () => "", fill: (t) => t, epoch: () => null, year: () => null,
    buildings: () => null, pitches: () => null,
    on(cb) { listeners.add(cb); return () => listeners.delete(cb); },
    destroy() { video?.destroy(); player.destroy(); listeners.clear(); },
  };
  return scene;
}
