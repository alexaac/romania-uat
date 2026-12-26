// What the reform's story page keeps of its own around the map stories page (openStoryPage, as the examples' story.html
// keeps its loading and its list): the story's top (what it measures, its links, "The story of" another commune), a click
// on the map (a unit's figures and a link to its story), the name tags and the dimmed circles of the commune story, the
// reader's choice of a line in a card, and the sizes of the circles in "Layers and legend" (uat-legend.js).
// Everything else on the page (the cards, the controls, the box, the credits, Story and Video) is the library's.
import { stepModules, sizeLegend } from "./uat-legend.js";

const esc = (t) => String(t ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
function h(tag, attrs = {}, ...kids) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) if (v != null && v !== false) e.setAttribute(k, v === true ? "" : v);
  e.append(...kids.filter((k) => k != null && k !== false));
  return e;
}

const TX = {
  en: {
    kicker: "Romania's 2,862 communes and three population lines mentioned in public proposals since 2023, measured, not judged.",
    layer: "Communes below the line", explorer: "Explorer of all 3,186 units",
    label: "The story of", button: "Show its story", placeholder: "type a commune", note: "or type another",
    notFound: "No such commune; pick one from the list.",
    na: "Not assessed: the lines apply to communes only.", pop: "Population by registered address", below: "Below 1,500 (by registered address on 1 January 2026)",
    yes: "yes", no: "no", nodata: "no data", nb: "Same-county neighbors", none: "none", self: "This is the commune of the story.", open: "Open its story",
    inh: "inhabitants by registered address", town: "A town or city: the lines apply to communes only.",
  },
  ro: {
    kicker: "Cele 2.862 de comune ale României și trei praguri de populație din propunerile publice din 2023 încoace, măsurate, nu judecate.",
    layer: "Comunele sub linie", explorer: "Toate cele 3.186 de unități",
    label: "Povestea comunei", button: "Arată povestea", placeholder: "scrie o comună", note: "sau scrie alta",
    notFound: "Nu am găsit comuna; alege una din listă.",
    na: "Neevaluat: pragurile se aplică doar comunelor.", pop: "Populația după domiciliu", below: "Sub 1.500 (după domiciliu, 1 ianuarie 2026)",
    yes: "da", no: "nu", nodata: "fără date", nb: "Vecini în același județ", none: "niciunul", self: "Aceasta este comuna poveștii.", open: "Deschide povestea ei",
    inh: "locuitori după domiciliu", town: "Oraș sau municipiu: pragurile se aplică doar comunelor.",
  },
};

/**
 * page: what openStoryPage returned ({ player, story, legend }); place: the place it was given (uat-legend.js uatPlace);
 * scene: plain-scene.js; raw: the story as written (filled for a commune); base: the map's layers before any step
 * (uat-legend.js mapDefaults).
 * o: { id, storyOf, skipHash, template }: this story's id, the story any commune gets, the link's step after the intro.
 */
export function uatPage({ page, place, scene, raw, map, lang, base }, { id, storyOf, skipHash = "", template = false }) {
  const L = TX[lang] ?? TX.en, u = map.__uat, R = u.rows, ex = String(u.example);
  const nf = new Intl.NumberFormat(lang === "ro" ? "ro-RO" : "en-US");
  const storyHref = (s) => `story.html?id=${storyOf}&lang=${lang}&siruta=${s}${storyOf === id ? skipHash : ""}`;

  // the story's top, where the library's page puts a `kicker` and its `head` (renderStoryPage): the line over the
  // title, then the links and "The story of"
  const head = document.querySelector(".play-head"), h1 = head?.querySelector("h1");
  if (head && h1) {
    head.querySelector(".eyebrow")?.replaceWith(h("p", { class: "play-kicker" }, L.kicker));
    const links = h("p", { class: "play-links" },
      h("a", { href: `index.html?lang=${lang}#/?layer=threshold` }, L.layer), " · ", h("a", { href: `index.html?lang=${lang}#/` }, L.explorer));
    const names = u.names.map((x) => ({ s: x.s, label: `${x.name}, ${x.county}` })).sort((a, b) => a.label.localeCompare(b.label, "ro"));
    const input = h("input", { id: "play-pick", list: "play-pick-list", autocomplete: "off", spellcheck: "false", placeholder: L.placeholder, "aria-describedby": "play-pick-note play-pick-msg" });
    const msg = h("p", { class: "play-pick-msg", id: "play-pick-msg", role: "status" });
    const form = h("form", { class: "play-pick", role: "search", "aria-label": L.label },
      h("label", { for: "play-pick" }, L.label),
      h("div", { class: "play-pick-row" }, input, h("button", { type: "submit", class: "play-action is-button" }, L.button)),
      h("p", { class: "play-pick-note", id: "play-pick-note" }, L.note),
      h("datalist", { id: "play-pick-list" }, ...names.map((x) => h("option", { value: x.label }))));
    // the field starts with the story's own commune; picking one from the list opens its story at once, Enter or the
    // button open the first that matches
    const own = names.find((x) => x.s === ex);
    if (own) input.value = own.label;
    const find = (v, start) => names.find((x) => x.label.toLowerCase() === v) || (start ? names.find((x) => x.label.toLowerCase().startsWith(v)) : null);
    input.addEventListener("change", () => { const hit = find(input.value.trim().toLowerCase(), false); if (hit && hit.s !== ex) location.href = storyHref(hit.s); });
    form.addEventListener("submit", (e) => { e.preventDefault(); const v = input.value.trim().toLowerCase(), hit = v && find(v, true); if (hit) location.href = storyHref(hit.s); else msg.textContent = L.notFound; });
    h1.after(links, form, msg);
  }

  // "Layers and legend": the circles' sizes under their part of the box, each time the box is drawn for a step
  const sizes = () => {
    for (const sec of document.querySelectorAll(".ex-legend .lg-mod")) {
      const t = sec.querySelector(".lg-head")?.textContent, m = Object.entries(place.titles).find(([k, v]) => v === t && (k === "circles" || k === "dots"))?.[0];
      if (m && !sec.querySelector(".lg-size")) sec.append(sizeLegend(lang, { outline: m === "circles" }));
    }
  };
  page.player.on("step", sizes); page.player.on("layers", sizes); sizes();
  // the reader's line in a card (x-choices): the page's buttons set it, the scene's player draws it on the map and the
  // box follows it; reached again, the step starts from its own line (the buttons back on their default)
  const modsOf = (i, chosen) => { page.story.steps[i]["x-modules"] = stepModules(scene.story, i, base, chosen); };
  const buttons = (i) => [...document.querySelectorAll(`#step-${i + 1} .play-choices button`)];
  page.player.on("choice", (e) => {
    const k = buttons(e.index).findIndex((b) => b.getAttribute("aria-pressed") === "true"), c = raw.steps[e.index]?.["x-choices"]?.[k];
    if (!c) return;
    scene.player.setLayers(c.layers ?? {});
    modsOf(e.index, c.layers); page.legend.refresh(); sizes();
  });
  scene.player.on("layers", (e) => {
    const cs = raw.steps[e.index]?.["x-choices"];
    if (!cs?.length) return;
    buttons(e.index).forEach((b, j) => b.setAttribute("aria-pressed", String(!!cs[j]?.default)));
    modsOf(e.index, null); if (page.player.index === e.index) { page.legend.refresh(); sizes(); }
  });

  // a click on the map: the unit's name, population and a link to its story; on a step marked "x-explore" the unit
  // also gets the magenta outline and its full figures (the chooser at the top does the same from the keyboard)
  const xf = (v) => (v === "" || v == null ? L.nodata : nf.format(+v));
  const pop = new maplibregl.Popup({ closeButton: true, maxWidth: "280px", className: "uatpop" });
  const onExplore = () => !!scene.story.steps[scene.player.index]?.["x-explore"];
  const describe = (sir) => {
    const r = R.get(sir); if (!r) return "";
    const head = `<strong>${esc(r.name)}</strong>, ${esc(r.county)}`;
    if (String(r.threshold_applies) !== "1") return `<p>${head}: ${xf(r.pop_domicile_2026)} ${L.inh}. ${L.town}</p>`;
    const link = sir === ex ? `<p>${L.self}</p>` : `<a href="${storyHref(sir)}">${L.open}</a>`;
    if (!onExplore()) return `<p>${head}: ${xf(r.pop_domicile_2026)} ${L.inh}.</p>${link}`;
    const b = r.below_1500_domicile, yn = b === "" || b == null ? L.nodata : String(b) === "1" ? L.yes : L.no;
    const nbn = r.neighbours_same_county ? String(r.neighbours_same_county).split(";").map((c) => esc(R.get(c)?.name)).join(", ") : L.none;
    return `<p>${head}. ${L.pop}: ${xf(r.pop_domicile_2026)}. ${L.below}: ${yn}. ${L.nb} (${esc(r.n_neighbours_same_county)}): ${nbn}.</p>${link}`;
  };
  const outline = (sir) => map.setFilter("st-sel-plain", ["==", ["to-string", ["get", "s"]], sir]);
  const unitAt = (e) => map.queryRenderedFeatures(e.point, { layers: ["uat-fill"] })[0];
  map.on("mousemove", (e) => { map.getCanvas().style.cursor = unitAt(e) ? "pointer" : ""; });
  map.on("click", (e) => {
    const f = unitAt(e); if (!f) return;
    const sir = String(f.properties.s);
    if (onExplore()) { outline(sir); map.setLayoutProperty("st-sel-plain", "visibility", "visible"); }
    pop.setLngLat(e.lngLat).setHTML(`<div class="uatpop">${describe(sir)}</div>`).addTo(map);
  });
  // a new step: the popup goes, the outline is the story's own again
  scene.player.on("layers", (e) => {
    pop.remove();
    if (!scene.story.steps[e.index]?.["x-explore"]) outline(ex);
    map.setPaintProperty("st-sel-plain", "line-width", scene.story.steps[e.index]?.["x-explore"] ? 4 : 5);
  });

  if (!template) return;
  // the commune story: the circles outside the county fade with the areas on the steps that dim the rest of the
  // country; a name on a dark area turns light, but outside the county on a dimmed step its area reads light, so its
  // name stays dark
  const NAMES = [0, 1, 2, 3, 4].map((r) => [`names-${r}`, r]);
  const dimCircles = (i) => {
    const dim = (scene.story.steps[i].layers?.["st-dim"]?.opacity ?? 0) > 0;
    map.setPaintProperty("st-circles", "circle-stroke-opacity", dim ? ["case", ["==", ["get", "out"], 1], 0.2, 1] : 1);
    const dark = dim ? ["all", ["==", ["get", "k"], 2], ["==", ["get", "out"], 0]] : ["==", ["get", "k"], 2];
    for (const [nid, rank] of NAMES) {
      map.setPaintProperty(nid, "text-color", ["case", dark, "#f4f6f9", rank === 4 ? "#5a5348" : "#0a0907"]);
      map.setPaintProperty(nid, "text-halo-color", ["case", dark, "rgba(10,30,55,0.55)", "rgba(255,255,255,0.4)"]);
      map.setPaintProperty(nid, "text-halo-width", ["case", dark, 0, 0.6]);
    }
  };
  // on a step with name tags (x-tags) the same units are left out of the map's names, so no name shows twice
  const tagged = ["literal", [ex, ...u.nbs]];
  const tagsOn = (i) => {
    const on = !!scene.story.steps[i]["x-tags"];
    for (const m of u.tags) m.getElement().hidden = !on;
    for (const [nid, rank] of NAMES) map.setFilter(nid, on ? ["all", ["==", ["get", "r"], rank], ["!", ["in", ["to-string", ["get", "s"]], tagged]]] : ["==", ["get", "r"], rank]);
  };
  scene.player.on("layers", (e) => { dimCircles(e.index); tagsOn(e.index); });
  dimCircles(scene.player.index); tagsOn(scene.player.index);
}
