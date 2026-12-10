// Step "Side by side": one small drawing per neighbor, all at the same scale, with the border it shares with the city
// drawn thick, and its numbers as plain text under it (a real list, so nothing here depends on the drawing).
// items: [{ name, type, rings, lines, km, pop, density, degurba }] (degurba: 1, 2, 3 or null = not classified)
import { el } from "../ui.js";

const NS = "http://www.w3.org/2000/svg";
const W = 88, H = 58;

export function multiples(items, { fmt, t, label }) {
  // one scale for all: the largest neighbor fills its cell
  const boxes = items.map((n) => {
    let b = [Infinity, Infinity, -Infinity, -Infinity];
    for (const r of n.rings) for (const p of r) b = [Math.min(b[0], p[0]), Math.min(b[1], p[1]), Math.max(b[2], p[0]), Math.max(b[3], p[1])];
    const k = Math.cos(((b[1] + b[3]) / 2) * Math.PI / 180);
    return { b, k, w: (b[2] - b[0]) * k, h: b[3] - b[1] };
  });
  const scale = Math.min(...boxes.map((x) => Math.min((W - 6) / x.w, (H - 6) / x.h)));
  const ul = el("ul", { class: "ring-multiples", "aria-label": label });
  items.forEach((n, i) => {
    const { b, k } = boxes[i], cx = (b[0] + b[2]) / 2, cy = (b[1] + b[3]) / 2;
    const P = (p) => `${(W / 2 + (p[0] - cx) * k * scale).toFixed(1)},${(H / 2 - (p[1] - cy) * scale).toFixed(1)}`;
    const svg = document.createElementNS(NS, "svg");
    svg.setAttribute("viewBox", `0 0 ${W} ${H}`); svg.setAttribute("width", W); svg.setAttribute("height", H);
    svg.setAttribute("aria-hidden", "true"); svg.setAttribute("focusable", "false");
    const shape = document.createElementNS(NS, "path");
    shape.setAttribute("d", n.rings.map((r) => `M${r.map(P).join("L")}Z`).join(""));
    shape.setAttribute("class", "mult-shape"); shape.setAttribute("fill-rule", "evenodd");
    const line = document.createElementNS(NS, "path");
    line.setAttribute("d", n.lines.map((l) => `M${l.map(P).join("L")}`).join(""));
    line.setAttribute("class", "mult-border");
    svg.append(shape, line);
    ul.append(el("li", {}, svg,
      el("strong", {}, n.name),
      el("span", {}, `${fmt(n.km, 1)} ${t("map.km")}`),
      el("span", {}, n.pop === null ? "" : `${fmt(n.pop)} ${t("map.people")}`),
      el("span", {}, n.density === null ? "" : `${fmt(n.density, 0)} ${t("map.perkm2")}`),
      el("span", { class: "mult-urb" }, t(`map.degurba.${n.degurba ?? "none"}`))));
  });
  return ul;
}
