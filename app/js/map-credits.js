// The credits start folded behind the (i) button: MapLibre opens a compact attribution at first and only folds it at the
// first drag. The button still opens and closes it, from the keyboard too.
export function foldCredits(container) {
  const el = container.querySelector(".maplibregl-ctrl-attrib.maplibregl-compact");
  if (!el) return;
  el.classList.remove("maplibregl-compact-show");
  el.removeAttribute("open");
}
