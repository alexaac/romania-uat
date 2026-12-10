import { t, tip } from "../i18n.js";
import { el, fmt, table, useBox, downloadCsv, announce } from "../ui.js";
import { siruta, UAT_TIPS, TIP } from "../data.js";
import { normalizeSiruta, guessDelimiter } from "../siruta-normalize.js";

const d3 = window.d3;

export default async function (root) {
  root.append(useBox("join"), el("p", { class: "note" }, t("join.tips")));
  const s = await siruta();
  const file = el("input", { type: "file", id: "join-file", accept: ".csv,.tsv,.txt,text/csv" });
  const area = el("textarea", { id: "join-text", spellcheck: "false" }, "siruta,value\n1017,10\n01017.0,11\n1.79132E+05,12\n54975,13\n4.11676E+11,14\n999999,15\nRO_179141,16\n");
  const colSel = el("select", { id: "join-col" });
  const out = el("div");
  let parsed = null, guessed = true;

  const parse = (text) => {
    const delim = guessDelimiter(text);
    const rows = d3.dsvFormat(delim).parse(text.replace(/^﻿/, ""));
    parsed = { rows, columns: rows.columns };
    colSel.replaceChildren(...rows.columns.map((c) => el("option", { value: c }, c)));
    const guess = rows.columns.find((c) => /siruta|natcode|cod/i.test(c));
    guessed = Boolean(guess);
    colSel.value = guess || rows.columns[0];
  };
  file.addEventListener("change", async () => {
    const f = file.files?.[0];
    if (!f) return;
    area.value = await f.text();
    parse(area.value);
    run();
  });
  area.addEventListener("change", () => parse(area.value));
  colSel.addEventListener("change", () => { guessed = true; });

  function run() {
    if (!parsed) parse(area.value);
    if (!parsed.rows.length) {
      announce(t("join.empty"));
      out.replaceChildren(el("p", { class: "warn", role: "status" }, t("join.empty")));
      return;
    }
    const col = colSel.value;
    const noCol = !guessed && col === parsed.columns[0];
    const counts = { uat: 0, county: 0, loc: 0 };
    const fixed = [], unmatched = [], joined = [];
    const uats = new Set();
    let buc = false;
    parsed.rows.forEach((r, i) => {
      const raw = r[col];
      const { code, note } = normalizeSiruta(raw);
      const hit = code ? s.byCode.get(code) : null;
      if (note && code) fixed.push({ row: i + 2, input: raw, code, note: note.split(",").map((n) => t(`join.note.${n}`)).join("; ") });
      if (!hit) {
        unmatched.push({ row: i + 2, input: raw ?? "", code: code ?? "", note: t(`join.note.${code ? "unknown" : note}`) });
        joined.push({ ...r, siruta_normalized: code ?? "", match: "none" });
        return;
      }
      if (code === "179132") buc = true;
      const level = UAT_TIPS.has(hit.tip) ? "uat" : hit.tip === "40" ? "county" : "loc";
      counts[level]++;
      if (level === "uat") uats.add(code);
      const uatRow = level === "loc" ? s.byCode.get(hit.sirsup) : level === "uat" ? hit : null;
      const county = s.counties.get(hit.jud);
      joined.push({ ...r, siruta_normalized: code, match: level, name: hit.name, type: tip(TIP, hit.tip),
        uat_siruta: uatRow?.siruta ?? "", uat_name: uatRow?.name ?? "", county: county?.name ?? "",
        gisco_id: uatRow ? `RO_${uatRow.siruta}` : "" });
    });
    const matched = counts.uat + counts.county + counts.loc;
    const extra = ["siruta_normalized", "match", "name", "type", "uat_siruta", "uat_name", "county", "gisco_id"];
    const msg = t("join.summary", { rows: fmt(parsed.rows.length), matched: fmt(matched), uat: fmt(counts.uat),
      county: fmt(counts.county), loc: fmt(counts.loc), unmatched: fmt(unmatched.length), fixed: fmt(fixed.length) });
    announce(msg);
    out.replaceChildren(
      el("p", { role: "status" }, msg), noCol ? el("p", { class: "warn" }, t("join.nocol")) : "",
      el("p", {}, t("join.coverage", { n: fmt(uats.size) })),
      buc ? el("p", { class: "warn" }, t("join.buc_whole"), " ", el("a", { href: "#/bucharest" }, t("nav.bucharest"))) : "",
      el("p", {}, el("button", { type: "button", onclick: () => downloadCsv("joined.csv", [...parsed.columns, ...extra], joined) }, t("join.download"))),
      fixed.length ? table(t("join.fixed"), [{ key: "row", label: t("col.row"), num: true }, { key: "input", label: t("col.input") },
        { key: "code", label: t("col.normalized") }, { key: "note", label: t("col.note") }], fixed) : "",
      unmatched.length ? table(t("join.unmatched"), [{ key: "row", label: t("col.row"), num: true }, { key: "input", label: t("col.input") },
        { key: "code", label: t("col.normalized") }, { key: "note", label: t("col.note") }], unmatched) : "",
      table(t("join.preview"), [...parsed.columns, ...extra].map((c) => ({ key: c, label: c })), joined, { limit: 100, sortable: false }));
  }

  root.append(
    el("div", { class: "controls" }, el("div", {}, el("label", { for: "join-file" }, t("join.file")), file)),
    el("div", {}, el("label", { for: "join-text" }, t("join.paste")), area),
    el("div", { class: "controls" }, el("div", {}, el("label", { for: "join-col" }, t("join.column")), colSel),
      el("button", { type: "button", onclick: run }, t("join.run"))),
    out);
  parse(area.value);
}
