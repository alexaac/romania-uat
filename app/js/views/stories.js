// #/stories: the map stories of this repository (stories/index.json), each one a card that opens it on the whole page
// (story.html, the map stories' Play layout: the map, the panel with the steps as cards, Play). The cards list the
// title, what the story shows (its x-alt), its length and steps. Nothing plays here; the story page has the text of
// every step, so the cards are not the only way to read them.
import { parseStory, totalSeconds } from "@orizont3d/maplibre-story";
import { t, lang } from "../i18n.js";
import { el } from "../ui.js";

const BASE = "../stories/";

export default async function stories(root) {
  root.append(el("p", { class: "lead" }, t("stories.intro")));
  let index;
  try { index = await (await fetch(BASE + "index.json")).json(); }
  catch (e) { console.error(e); root.append(el("p", { class: "warn", role: "alert" }, t("stories.error"))); return; }
  const L = lang();
  const txt = (x) => (x == null ? "" : typeof x === "string" ? x : x[L] ?? x.en ?? "");
  const list = el("ul", { class: "story-cards" });
  root.append(list);
  for (const meta of index.stories) {
    let story;
    try { story = parseStory(await (await fetch(BASE + meta.file)).json()); }
    catch (e) { console.error(e); list.append(el("li", {}, el("p", { class: "warn", role: "alert" }, t("stories.error")))); continue; }
    const href = `story.html?id=${encodeURIComponent(meta.id)}&lang=${L}`;
    const secs = Math.round(totalSeconds(story)), n = story.steps.length;
    list.append(el("li", { class: "story-card" },
      el("h2", {}, el("a", { href }, txt(story.title))),
      el("p", {}, txt(story["x-alt"])),
      el("p", { class: "note" }, t("stories.length").replace("{s}", String(secs)).replace("{n}", String(n))),
      el("a", { class: "story-open", href, "aria-hidden": "true", tabindex: "-1" }, t("stories.open"))));
  }
  root.append(el("p", { class: "made-with" }, t("stories.made"), " ",
    el("a", { href: "https://github.com/orizont3d/maplibre-story" }, "@orizont3d/maplibre-story"), "."));
  return { destroy() {} };
}
