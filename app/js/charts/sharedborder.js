// Step "Where it ends": the border the city shares with each neighbor as ordered bars, longest first, with the name
// and the kilometers written at the bar (no legend, no axis to look up). The bars are in the ink of the shared
// borders on the map. The chart measures the labels first: they sit after the bars when every one of them fits there,
// and above the bars otherwise, so no name is ever cut or shortened.
const d3 = window.d3;
const FONT = '12px system-ui, -apple-system, "Segoe UI", Roboto, "Noto Sans", sans-serif';
let ctx = null;
const textWidth = (s, bold) => {
  ctx ??= document.createElement("canvas").getContext("2d");
  ctx.font = `${bold ? "600 " : ""}${FONT}`;
  return ctx.measureText(s).width * 1.04 + 1; // a little slack for font differences between canvas and SVG
};

// neighbors: [{ name, km }]; opts: { width, fmt, aria }
export function borderBars(neighbors, { width, fmt, aria }) {
  const W = Math.max(240, Math.min(width, 380));
  const rows = [...neighbors].sort((a, b) => b.km - a.km);
  const max = d3.max(rows, (n) => n.km) || 1;
  const kmText = (n) => `${fmt(n.km, 1)} km`;
  const labelWidth = (n) => textWidth(n.name, true) + textWidth(` ${kmText(n)}`) + 4;
  // labels after the bars need room for the widest one next to the longest bar
  const room = W - (d3.max(rows, labelWidth) || 0) - 8;
  const beside = room >= 90;
  const row = beside ? 22 : 36, x = d3.scaleLinear([0, max], [0, beside ? room : W - 2]);
  const H = rows.length * row;
  const svg = d3.create("svg").attr("viewBox", `0 0 ${W} ${H}`).attr("width", W).attr("height", H)
    .attr("class", "real-px ring-bars").attr("role", "img").attr("aria-label", aria);
  const g = svg.selectAll("g").data(rows).join("g").attr("transform", (_, i) => `translate(0,${i * row})`);
  g.append("title").text((n) => `${n.name}: ${kmText(n)}`);
  g.append("rect").attr("class", "ring-bar-mark").attr("y", beside ? 5 : 21).attr("height", beside ? 12 : 10).attr("rx", 1.5)
    .attr("width", (n) => Math.max(2, x(n.km)));
  const tx = g.append("text").attr("class", "ring-label").attr("x", (n) => (beside ? Math.max(2, x(n.km)) + 6 : 0)).attr("y", 15);
  tx.append("tspan").attr("class", "nm").text((n) => n.name);
  tx.append("tspan").attr("class", "km").text((n) => ` ${kmText(n)}`);
  return svg.node();
}
