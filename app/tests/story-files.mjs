// Gate for the story files, no browser: every story of stories/index.json passes validateStory of the vendored
// @orizont3d/maplibre-story (the rules of its schema, schema/story.v1.json, plus a flight no longer than its step); every
// layer a step names is one the story map makes (app/js/stories/uat-story-map.js); no step text repeats the data credit,
// which is written once, in the map's attribution.
// Usage: node app/tests/story-files.mjs
import { readFileSync } from "node:fs";
import { validateStory } from "../vendor/orizont3d/maplibre-story/validate.js";

const root = new URL("../../", import.meta.url);
const read = (p) => readFileSync(new URL(p, root), "utf8");
let ok = 0, fail = 0;
const check = (c, m) => { if (c) { ok++; console.log("OK  ", m); } else { fail++; console.log("FAIL", m); } };

const made = new Set([...read("app/js/stories/uat-story-map.js").matchAll(/addLayer\(\{ id: "([\w-]+)"/g)].map((m) => m[1]));
for (const [, id] of read("app/js/stories/uat-story-map.js").matchAll(/\["(names-\d)"/g)) made.add(id);
const index = JSON.parse(read("stories/index.json"));
check(index.stories.length > 0, `stories/index.json lists ${index.stories.length} stories`);
for (const s of index.stories) {
  const raw = JSON.parse(read(`stories/${s.file}`));
  const v = validateStory(raw);
  check(v.ok, `${s.id}: valid story v1${v.ok ? "" : ": " + v.errors.map((e) => `${e.path} ${e.message}`).join("; ")}`);
  check(raw.id === s.id, `${s.id}: its id matches stories/index.json`);
  const named = new Set(raw.steps.flatMap((st) => [...Object.keys(st.layers ?? {}), ...(st["x-motion"] ?? []).map((m) => m.layer).filter(Boolean)]));
  const missing = [...named].filter((id) => !made.has(id));
  check(missing.length === 0, `${s.id}: every layer it names exists on the story map${missing.length ? " (missing: " + missing.join(", ") + ")" : ""}`);
  const texts = raw.steps.flatMap((st) => [st.text].filter(Boolean).flatMap((t) => (typeof t === "string" ? [t] : Object.values(t))));
  check(!texts.some((t) => /\b(Data|Date): ANCPI/.test(t)), `${s.id}: no step text repeats the data credit (it is in the map's attribution)`);
  if (raw["x-uat"]?.storyOf) check(index.stories.some((x) => x.id === raw["x-uat"].storyOf), `${s.id}: "The story of" opens a story of the index (${raw["x-uat"].storyOf})`);
}
console.log(`story files: ${ok} OK, ${fail} FAIL`);
process.exit(fail ? 1 : 0);
