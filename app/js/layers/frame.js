// The geographic frame of the Romania maps (the reform story and the explorer map): relief shading, rivers, coast,
// country borders and names OUTSIDE the border, and from zoom 7 the rivers and physical names inside. One module so
// both maps show the same frame. Data: app/data/frame/ (built by app/scripts/build_frame.py).
// addFrame(map, { base, uatSource, before, bg, halo, names }) -> { setColors({ bg, halo, dark }) }, or null when the data is missing.
export async function addFrame(map, { base = "data/frame/", uatSource = "uat", before = "uat-fill", bg = "#f6f6f8", halo = "#f6f6f8", names = "name_ro" } = {}) {
  const FN = names;
  // The geographic frame, OUTSIDE the country only (as on the 1 December map, cut at the border): relief shading, the
  // rivers (the border rivers whole along the edge), the coast, the neighbors, the sea and the big rivers. Inside the
  // border the map stays the communes. The relief sits under the communes, so it only shows outside; the lines and the
  // names sit above them and never reach inside (built by app/scripts/build_frame.py). Natural Earth (public domain).
  const SERIF0 = ["Georgia", "Noto Serif", "serif"], ITAL = ["Italic", ...SERIF0];
  // the names outside the border in Romanian (the map is for Romania); `?names=en` shows the English exonyms
  const FR = { water: "#a9bfcf", name: "#3b6f94", land: "#6b6577", halo };
  const [frR, frC, frL, frS, frB, frRi, frLi] = await Promise.all(["rivers.geojson", "coast.geojson", "labels.geojson", "relief.json", "borders.geojson", "rivers_in.geojson", "labels_in.geojson"].map((n) => fetch(`${base}${n}`).then((r) => r.ok ? r.json() : null).catch(() => null)));
  if (frS) {
    map.addSource("frame-relief", { type: "image", url: `${base}relief.png`, coordinates: frS.coordinates });
    map.addLayer({ id: "frame-relief", type: "raster", source: "frame-relief", paint: { "raster-opacity": 0.55, "raster-fade-duration": 0 } }, before);
    // a plain mask of the country over the relief: inside stays clean even when the communes are dimmed or the areas are off
    map.addLayer({ id: "frame-mask", type: "fill", source: uatSource, paint: { "fill-color": bg, "fill-antialias": false } }, before);
  }
  if (frR && frL) {
    if (frC) { map.addSource("frame-coast", { type: "geojson", data: frC });
      map.addLayer({ id: "frame-coast", type: "line", source: "frame-coast", layout: { "line-join": "round", "line-cap": "round" }, paint: { "line-color": FR.water, "line-width": ["interpolate", ["linear"], ["zoom"], 5, 0.6, 8, 1.1], "line-opacity": 0.7 } }); }
    // the country borders: thin, gray, dashed, under the rivers (Natural Earth admin 0 boundary lines, public domain)
    if (frB) { map.addSource("frame-borders", { type: "geojson", data: frB });
      map.addLayer({ id: "frame-borders", type: "line", source: "frame-borders", layout: { "line-join": "round" }, paint: { "line-color": "#8a8597", "line-width": ["interpolate", ["linear"], ["zoom"], 5, 0.6, 8, 1.1], "line-dasharray": [3, 2], "line-opacity": 0.8 } }); }
    map.addSource("frame-rivers", { type: "geojson", data: frR });
    map.addLayer({ id: "frame-rivers", type: "line", source: "frame-rivers", layout: { "line-join": "round", "line-cap": "round" },
      paint: { "line-color": FR.water, "line-width": ["interpolate", ["linear"], ["zoom"], 5, ["*", 0.6, ["get", "w"]], 8, ["*", 1.4, ["get", "w"]]], "line-opacity": 0.7 } });
    map.addSource("frame-names", { type: "geojson", data: frL });
    const halo = { "text-halo-color": FR.halo, "text-halo-width": 1.2 };
    map.addLayer({ id: "frame-names-water", type: "symbol", source: "frame-names", filter: ["==", ["get", "kind"], "river"],
      layout: { "symbol-placement": "line-center", "text-field": ["get", FN], "text-font": ITAL, "text-size": 12, "text-letter-spacing": 0.08, "text-max-angle": 38, "text-keep-upright": true },
      paint: { "text-color": FR.name, ...halo, "text-opacity": 0.9 } });
    map.addLayer({ id: "frame-names-land", type: "symbol", source: "frame-names", filter: ["in", ["get", "kind"], ["literal", ["country", "sea"]]],
      layout: { "text-field": ["get", FN], "text-font": ["case", ["==", ["get", "kind"], "sea"], ["literal", ITAL], ["literal", SERIF0]], "text-size": ["case", ["==", ["get", "kind"], "sea"], 13, 12],
        "text-letter-spacing": ["case", ["==", ["get", "kind"], "country"], 0.3, 0.12], "text-allow-overlap": false, "text-padding": 4 },
      paint: { "text-color": ["case", ["==", ["get", "kind"], "sea"], FR.name, FR.land], ...halo, "text-opacity": 0.9 } });
    // inside the country only when zoomed in (a county or closer): the rivers as pale lines over the communes and the
    // physical names, both fading in from zoom 7; the commune names keep priority (the frame names never cover them)
    const IN_Z = 7, inFade = (a) => ["interpolate", ["linear"], ["zoom"], IN_Z, 0, IN_Z + 0.5, a];
    if (frRi) { map.addSource("frame-rivers-in", { type: "geojson", data: frRi });
      map.addLayer({ id: "frame-rivers-in", type: "line", source: "frame-rivers-in", minzoom: IN_Z, layout: { "line-join": "round", "line-cap": "round" },
        paint: { "line-color": "#e3eef7", "line-width": ["interpolate", ["linear"], ["zoom"], IN_Z, ["*", 1.2, ["get", "w"]], 10, ["*", 2.6, ["get", "w"]]], "line-opacity": inFade(0.85) } }); }
    if (frLi) { map.addSource("frame-names-in", { type: "geojson", data: frLi });
      map.addLayer({ id: "frame-names-in", type: "symbol", source: "frame-names-in", minzoom: IN_Z, filter: ["!=", ["get", "kind"], "delta"],
        layout: { "symbol-placement": "line-center", "text-field": ["case", ["==", ["get", "kind"], "mountain"], ["upcase", ["get", FN]], ["get", FN]], "text-font": ["case", ["==", ["get", "kind"], "mountain"], ["literal", SERIF0], ["literal", ITAL]],
          "text-size": 12, "text-letter-spacing": ["case", ["==", ["get", "kind"], "mountain"], 0.25, 0.06], "text-max-angle": 38, "text-keep-upright": true, "text-padding": 4 },
        paint: { "text-color": ["case", ["==", ["get", "kind"], "river"], FR.name, "#5e4a36"], ...halo, "text-opacity": inFade(0.8) } }); }
  }
  if (!frR) return null;
  const haloIds = ["frame-names-water", "frame-names-land", "frame-names-in"].filter((id) => map.getLayer(id));
  return {
    // the theme of the page changed (light / dark): the mask follows the map background, the halos the paper
    // and the names keep 4.5:1 on a dark sea (dark: true gives the light text colors)
    setColors({ bg: b, halo: h, dark }) {
      if (b && map.getLayer("frame-mask")) map.setPaintProperty("frame-mask", "fill-color", b);
      if (h) for (const id of haloIds) map.setPaintProperty(id, "text-halo-color", h);
      if (dark === undefined) return;
      const water = dark ? "#9cc3e0" : FR.name, land = dark ? "#bdb5a4" : FR.land, phys = dark ? "#c9b49c" : "#5e4a36";
      if (map.getLayer("frame-names-water")) map.setPaintProperty("frame-names-water", "text-color", water);
      if (map.getLayer("frame-names-land")) map.setPaintProperty("frame-names-land", "text-color", ["case", ["==", ["get", "kind"], "sea"], water, land]);
      if (map.getLayer("frame-names-in")) map.setPaintProperty("frame-names-in", "text-color", ["case", ["==", ["get", "kind"], "river"], water, phys]);
    },
  };
}
