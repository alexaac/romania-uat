import { t } from "../i18n.js";
import { el, fmt, useBox } from "../ui.js";
import { DATA } from "../data.js";

const FOLDERS = [
  ["cc-by-4.0", "downloads.ccby", "CC BY 4.0", ["uat", "adjacency", "adjacency_changes", "uat_changes", "population", "urbanisation"], ["shared_borders_cluj.geoparquet"]],
  ["cc-by-sa-4.0", "downloads.ccbysa", "CC BY-SA 4.0", ["border_status", "missing_in_gso_line"], ["gso_segments_cluj.geoparquet", "qa_report.md"]],
  ["odbl-1.0", "downloads.odbl", "ODbL 1.0", ["seats", "travel_times_cluj_sample"], ["travel_times_ro.csv", "travel_routes_ro_web.geojson", "travel_routes_cluj_sample.geojson", "travel_routes_cluj_sample.geoparquet"]],
];

async function size(url) {
  try {
    const r = await fetch(url, { method: "HEAD" });
    if (!r.ok) return null;
    const n = +r.headers.get("content-length");
    return n ? (n > 1e6 ? `${fmt(n / 1e6, 1)} MB` : `${fmt(Math.ceil(n / 1e3))} kB`) : "";
  } catch (e) { return null; }
}

export default async function (root) {
  root.append(useBox("downloads"), el("p", { class: "note" }, t("downloads.note")));
  for (const [folder, key, lic, stems, extra] of FOLDERS) {
    const files = [...stems.flatMap((s) => [`${s}.csv`, `${s}.parquet`]), ...extra];
    const ul = el("ul");
    root.append(el("h2", {}, t(key)), el("p", {}, el("a", { href: `https://github.com/alexaac/romania-uat/tree/main/data/${folder}` }, `data/${folder}/`), ` (${lic})`), ul);
    for (const f of files) {
      const url = `${DATA}${folder}/${f}`;
      const li = el("li", {}, el("a", { href: url, download: f }, f));
      ul.append(li);
      size(url).then((s) => { if (s === null) li.remove(); else if (s) li.append(` (${s})`); });
    }
  }
  root.append(el("p", {}, el("a", { href: "../metadata.json" }, "metadata.json"), " (SHA-256)"));
}
