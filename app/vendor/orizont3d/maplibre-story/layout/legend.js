// SPDX-License-Identifier: MIT
// SPDX-FileCopyrightText: Copyright (c) 2026 Alexa Cristina (MapTheClouds)
// "Layers and legend": the modules the current step shows, each with its title and its legend items
// (places/<place>/layers.json, from each module's own legend). Follows the step's layers (after the camera arrives).
const h = (tag, attrs = {}, ...kids) => { const e = document.createElement(tag); for (const [k, v] of Object.entries(attrs)) if (v != null && v !== false) e.setAttribute(k, v === true ? "" : v); e.append(...kids.filter((k) => k != null && k !== false)); return e; };
const t = (x, lang) => (typeof x === "string" ? x : x?.[lang] ?? x?.en ?? "");

export function buildLegend(container, map, player, story, place, lang, notes = () => [], scene = null) {
  // a text with the place's numbers in it ({flood-scene.smooth_m}); left out while a number is missing
  const filled = (x) => { if (!x || !x.includes("{")) return x; const o = scene?.fill?.(x); return o && !/\{[\w.-]+\}/.test(o) ? o : ""; };
  const body = h("div", { class: "lg-body" });
  const box = h("details", { class: "ex-legend", open: matchMedia("(min-width: 801px)").matches }, h("summary", {}, lang === "ro" ? "Straturi și legendă" : "Layers and legend"), body);
  container.append(box);
  const swatch = (it) => {
    const kind = it.kind ?? "fill", c = it.color ?? "#888";
    const style = kind === "line" || kind === "dashed" || kind === "dotted" ? `height:0;border-top:3px ${kind === "line" ? "solid" : kind};border-color:${c};background:none`
      : `background:${c}`;
    if (kind === "point") return h("span", { class: `lg-sw lg-pt lg-pt-${pointLook(it)}`, style: `--c:${c};--core:${pointColor(it) ?? c}` });
    return h("span", { class: "lg-sw", style });
  };
  // a point's look, read from its layers on the map: a halo layer = a dot with its halo; a faint blurred layer = a field
  // (an area drawn with dots): an area mark; else a soft dot
  const num = (v, d) => (typeof v === "number" ? v : d);
  // a layer's paint, from the place's layers (layers.json: "<module>::<id>"), the same the map draws; no wait for the map
  const all = Object.values(place.layers ?? {}).flatMap((v) => (Array.isArray(v) ? v : [v]));
  const lay = (id) => (id ? all.find((l) => l?.id === id || String(l?.id ?? "").endsWith(`::${id}`)) ?? null : null);
  const paint = (id, p, d) => num(lay(id)?.paint?.[p], d);
  const pointLook = (it) => {
    const ids = it.layers ?? [], main = ids[ids.length - 1];
    if (ids.some((id) => /-halo$/.test(id))) return "halo";
    if (main && paint(main, "circle-opacity", 1) <= 0.45 && paint(main, "circle-blur", 0) >= 0.9) return "field";
    return "soft";
  };
  const pointColor = (it) => { const ids = it.layers ?? [], main = ids[ids.length - 1]; const v = lay(main)?.paint?.["circle-color"]; return typeof v === "string" ? v : null; };
  // shaded relief drawn as the map draws it: from its shadow to its light (a flat square would not be the map's mark)
  const shade = (m, it) => {
    if ((it.kind ?? "fill") !== "fill") return null;
    const hs = (place.layers?.[m] ?? []).find((l) => l?.type === "hillshade");
    if (!hs) return null;
    const col = (v, d) => (typeof v === "string" ? v : Array.isArray(v) ? v.find((x) => typeof x === "string" && x.startsWith("#")) ?? d : d);
    const dark = col(hs.paint?.["hillshade-shadow-color"], "#000"), light = col(hs.paint?.["hillshade-highlight-color"], it.color);
    return h("span", { class: "lg-sw", style: `background:linear-gradient(135deg, ${light} 0%, ${light} 30%, ${dark} 100%)` });
  };
  const show = (i) => {
    // a drawn sheet over the whole map (day 6's 1955 paper): the map's layers under it are not seen, so they are not
    // listed (they showed "Buildings in 3D" over a sheet with none)
    const dr = story.steps[i]["x-effects"]?.drawn;
    if (dr?.enabled && (dr.sheet ?? 1) >= 0.9) {
      body.replaceChildren(h("p", { class: "lg-note" }, lang === "ro" ? "La acest pas, o foaie desenată acoperă harta: straturile de sub ea nu se văd." : "On this step a drawn sheet covers the map: the layers under it are not seen."));
      return;
    }
    // a module the step keeps loaded but at opacity 0 (day 27's missing trees, day 29's orthophoto: ready for a later
    // step) is not seen: not listed
    const op = story.steps[i]["x-opacity"] ?? {};
    const mods = (story.steps[i]["x-modules"] ?? []).filter((m) => op[m] !== 0);
    // a step that draws the buildings in one color or with their facades (day 8: extrusion "mono", realFacade) does not
    // color them by height: the height classes are not listed, the note says how they are drawn
    const fx = story.steps[i]["x-effects"] ?? {};
    // a step without modules may still draw on the map through its effects (day 7's ring, day 10's question map)
    const drawsOwn = Object.entries(fx).some(([k, v]) => !/^(clipMap|timecode|chartBox|frameNote|legendNone|legend|stepLegend|soundLegend|scaleBar|lensFlare|grade|light|sky|fog|camera)$/.test(k) && v && (typeof v !== "object" || v.enabled !== false));
    // how the map draws the buildings on this step, its theme included (the scene knows it): the height classes only
    // where they are colored by height (days 3, 5, 13, 14, 27 listed classes over gray,
    // white or facade buildings)
    const bl = scene?.buildings?.(i) ?? { mode: fx.extrusion?.mode ?? "ramp", facades: !!fx.realFacade?.enabled, ink: false };
    const facades = bl.facades, mono = !facades && (bl.ink || bl.mode !== "ramp");
    const notByHeight = (m) => m === "cladiri-3d" && (mono || facades);
    const ownLook = facades
      ? (lang === "ro" ? "La acest pas clădirile sunt desenate cu fațadele lor, nu colorate după înălțime." : "On this step the buildings are drawn with their facades, not colored by height.")
      : bl.mode === "use" ? (lang === "ro" ? "La acest pas clădirile sunt colorate după folosință, nu după înălțime." : "On this step the buildings are colored by use, not by height.")
      : (lang === "ro" ? "La acest pas clădirile au o singură culoare, nu sunt colorate după înălțime." : "On this step the buildings are drawn in one color, not colored by height.");
    // the step's own key from the video (x-key: its title, its colors, its note) and its legend (fx.stepLegend), first:
    // the video named the step's colors there, the module's classes alone did not match the map
    const key = story.steps[i]["x-key"], sl = fx.stepLegend;
    const keyItem = (it) => {
      const pt = it.shape === "dot" || it.ring || it.ground;
      const sw = pt ? h("span", { class: "lg-sw lg-pt lg-pt-soft", style: `--c:${it.ring ?? it.color};--core:${it.color}` }) : swatch({ color: it.color, kind: it.kind });
      return h("li", {}, sw, filled(t(it.label, lang)));
    };
    const keyNote = (k) => filled(t(k.noteFor?.["16x9"] ?? k.note, lang));
    const own = [];
    if (key && (key.items?.length || key.colors?.length)) own.push(h("section", { class: "lg-mod lg-key" },
      key.title ? h("p", { class: "lg-head" }, filled(t(key.title, lang))) : null,
      key.items?.length ? h("ul", { class: "lg-list" }, ...key.items.filter((it) => it.color && filled(t(it.label, lang))).map(keyItem)) : null,
      key.colors?.length ? h("div", { class: "lg-ramp" }, h("span", { class: "lg-ramp-bar", style: `background:linear-gradient(90deg, ${key.colors.join(", ")})` }),
        h("span", { class: "lg-ramp-ends" }, h("span", {}, filled(t(key.low, lang))), h("span", {}, filled(t(key.high, lang))))) : null,
      keyNote(key) ? h("p", { class: "lg-note" }, keyNote(key)) : null));
    if (sl) own.push(h("section", { class: "lg-mod lg-key" },
      sl.title ? h("p", { class: "lg-head" }, filled(t(sl.title, lang))) : null,
      // the module legends' labels filled with the place's numbers as every other label here (day 16: "{budget_cities.b3}
      // lei or more" was shown as written); a label still missing a number is left out until the numbers come
      h("ul", { class: "lg-list" }, ...(sl.modules ?? []).flatMap((m) => (place.legends?.[m] ?? []).filter((it) => it.color).slice(0, sl.max ?? 9).map((it) => [it, filled(t(it.label, lang))]).filter(([, l]) => l).map(([it, l]) => h("li", {}, swatch(it), l))),
        ...(sl.extra ?? []).filter((it) => it.label).map((it) => [it, filled(t(it.label, lang))]).filter(([, l]) => l).map(([it, l]) => h("li", {}, it.color ? swatch(it) : null, l)))));
    const snd = fx.soundLegend?.kind ? soundKey(fx.soundLegend, lang) : null;
    if (snd) own.push(snd);
    const shownBy = new Set(sl?.modules ?? []);
    // the video showed no module legend on this step (fx.legendNone), or the step's key already names the colors
    // (day 9 step 4: the key and the same module twice): the module legends are left out, their titles kept
    const titlesOnly = fx.legendNone === true || !!(key && key.items?.length) || !!snd;
    body.replaceChildren(...own, ...(mods.length ? mods.filter((m) => !shownBy.has(m)).map((m) => h("section", { class: "lg-mod" },
      h("p", { class: "lg-head" }, filled(t(place.titles?.[m], lang)) || m),
      titlesOnly ? null : notByHeight(m) ? h("p", { class: "lg-note" }, ownLook)
        : h("ul", { class: "lg-list" }, ...(place.legends?.[m] ?? []).filter((it) => it.color).map((it) => [it, filled(t(it.label, lang))]).filter(([, l]) => l).map(([it, l]) => h("li", {}, shade(m, it) ?? swatch(it), l)))))
      : own.length ? [] : [h("p", { class: "lg-note" }, drawsOwn
        ? (lang === "ro" ? "Semnele de pe hartă la acest pas sunt desenate de povestea însăși; textul pasului le explică." : "The marks on the map at this step are drawn by the story itself; the step's text explains them.")
        : (lang === "ro" ? "Doar harta de bază la acest pas." : "Only the base map on this step."))]));
    // the step's scales (the relief's exaggeration), after what the box already says; the sources stay in the credits
    // at the foot of the page
    const line = scaleLine(i, saidOf());
    if (line) body.append(h("p", { class: "lg-note lg-scale" }, line));
  };
  // 25 Dec (day 6 step 5: "relief ×1.3" here, "relief ×2.6" at the map's foot, the step's lift doubling it): the
  // relief's part is the map's own, as it draws it now (scene.relief, the words of the map's foot); the scene's other
  // scales (day 20's hex board) after it. The line follows the terrain as a lift runs.
  // A factor the box already writes (the step's key, in the Video's words: day 20's "mean height x3", day 26's "Relief
  // ×1.3") is not written again (the audit's C1, 25 Dec): one factor in the box.
  const FACTOR = /(relief|height|înălțime\w*)\s*[x×]\s*\d/i;
  const saidOf = () => [...body.children].filter((c) => !c.classList.contains("lg-scale")).map((c) => c.textContent).join(" ");
  const scaleLine = (i, said = "") => {
    const note = notes()[i]?.scale ?? "";
    const parts = typeof scene?.relief === "function" ? [scene.relief(), ...note.split(/\s{2,}/).filter((p) => p && !/^relief ×/.test(p))] : [note];
    const known = FACTOR.test(said);
    return parts.filter((p) => p && !(known && FACTOR.test(p))).join(" · ");
  };
  const follow = () => {
    const el = body.querySelector(".lg-scale"), now = scaleLine(player.index, saidOf());
    if (el ? el.textContent !== now : now) show(player.index);
  };
  map?.on?.("terrain", follow);
  // the step's layers as soon as the step is shown (by scroll, a dot or play), and again once they are on the map
  player.on("step", (e) => show(e.index));
  player.on("layers", (e) => show(e.index));
  show(player.index);
  box.refresh = () => show(player.index);
  return box;
}

// The sound legend of days 11 and 12 (fx.soundLegend { kind, mark }): the same words and colors as the clip's
// (the engine's core/sound-legend.ts and ui/sound-legend-draw.ts, copied: the page has no engine
// code of its own). The step's module legends then show their titles only, as for a step key.
const SOUND_TEXT = {
  en: { estimate: "Estimated by road class (dB)", rail: "Railway: same scale, counted apart", cloud: "Cloud: color and height from the estimate (dB)",
    cloud2: "shapes decorative · illustrative night profile", quiet: "Streets below 53 dB (estimate)",
    grid: "Power lines (OpenStreetMap)", kindLine: "line", kindCable: "cable", kindMinor: "minor line", pulses: "Pulses: direction, illustrative",
    roofs: "Large or flat roofs (0.05 ha or more, or flat)", mark: "Marked on the scale" },
  ro: { estimate: "Estimat după clasa drumului (dB)", rail: "Calea ferată: aceeași scară, numărată separat", cloud: "Norul: culoarea și înălțimea din estimare (dB)",
    cloud2: "forme decorative · profil de noapte ilustrativ", quiet: "Străzi sub 53 dB (estimare)",
    grid: "Linii electrice (OpenStreetMap)", kindLine: "linie", kindCable: "cablu", kindMinor: "linie minoră", pulses: "Pulsuri: direcție, ilustrativ",
    roofs: "Acoperișuri mari sau plate (0,05 ha sau mai mult, sau plate)", mark: "Marcat pe scară" },
};
const BAND_RAMP = [[50, "#e8f3c6"], [55, "#c9d94a"], [60, "#f2b134"], [65, "#f26b3a"], [70, "#e5484d"], [75, "#b4186b"]];
const ESTIMATE_BANDS = [[45, "#4bd1a0"], ...BAND_RAMP];
const ESTIMATE_RAMP = [[45, "#4bd1a0"], [55, "#c9d94a"], [62, "#f2b134"], [67, "#f26b3a"], [72, "#e5484d"], [80, "#b4186b"]];
const ramp = (stops, lo, hi, banded, title, mark, markWord) => {
  const at = (d) => `${(((d - lo) / (hi - lo)) * 100).toFixed(1)}%`;
  const css = banded ? stops.map(([d, c], i) => `${c} ${at(d)} ${at(stops[i + 1]?.[0] ?? hi)}`).join(", ") : stops.map(([d, c]) => `${c} ${at(d)}`).join(", ");
  return [h("p", { class: "lg-head" }, title),
    h("div", { class: "lg-ramp" }, h("span", { class: "lg-ramp-bar", style: `background:linear-gradient(90deg, ${css})` }),
      h("span", { class: "lg-ramp-ends" }, h("span", {}, `${lo} dB`), h("span", {}, `${hi} dB`))),
    mark != null ? h("p", { class: "lg-note" }, `${markWord}: ${mark} dB`) : null];
};
const line = (color, kind, label, px = 3) =>
  h("li", {}, h("span", { class: "lg-sw", style: `height:0;border-top:${px}px ${kind === "line" ? "solid" : kind};border-color:${color};background:none` }), label);
function soundKey({ kind, mark }, lang) {
  const w = SOUND_TEXT[lang] ?? SOUND_TEXT.en, sec = (...k) => h("section", { class: "lg-mod lg-key" }, ...k);
  if (kind === "estimate" || kind === "cloud")
    return sec(...ramp(kind === "cloud" ? ESTIMATE_RAMP : ESTIMATE_BANDS, 45, 80, kind !== "cloud", kind === "cloud" ? w.cloud : w.estimate, mark, w.mark),
      kind === "cloud" ? h("p", { class: "lg-note" }, w.cloud2) : h("ul", { class: "lg-list" }, line(ESTIMATE_RAMP[4][1], "line", w.rail)));
  if (kind === "quiet") return sec(h("ul", { class: "lg-list" }, line(ESTIMATE_RAMP[0][1], "line", w.quiet)));
  if (kind === "grid" || kind === "roofs")
    return sec(h("p", { class: "lg-head" }, w.grid),
      h("ul", { class: "lg-list" }, line("#ffd166", "line", w.kindLine, 4), line("#ffd166", "line", w.kindCable, 3), line("#ffd166", "line", w.kindMinor, 1),
        kind === "roofs" ? h("li", {}, h("span", { class: "lg-sw", style: "background:#dcb562" }), w.roofs) : null),
      h("p", { class: "lg-note" }, w.pulses));
  return null;
}
