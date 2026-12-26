// A MapLibre control: one button that brings the whole country back into view (useful in full screen, after zooming in).
// onClick does the fitting, so each page keeps its own padding (story column, layer box, text zone).
export class HomeControl {
  constructor({ label = "Whole country", onClick }) { this.label = label; this.onClick = onClick; }
  onAdd() {
    this.box = document.createElement("div");
    this.box.className = "maplibregl-ctrl maplibregl-ctrl-group";
    const b = document.createElement("button");
    b.type = "button"; b.className = "ctrl-home"; b.title = this.label; b.setAttribute("aria-label", this.label);
    b.innerHTML = '<svg viewBox="0 0 20 20" width="20" height="20" aria-hidden="true" focusable="false"><path d="M3 7V3h4M13 3h4v4M17 13v4h-4M7 17H3v-4" fill="none" stroke="currentColor" stroke-width="1.8"/><circle cx="10" cy="10" r="2.2" fill="currentColor"/></svg>';
    b.addEventListener("click", () => this.onClick());
    this.box.append(b);
    return this.box;
  }
  onRemove() { this.box.remove(); }
}
