import { t, tip } from "../i18n.js";
import { el, fmt, table, useBox, combobox } from "../ui.js";
import { siruta, population, BUCHAREST, TIP, REGIONS, UAT_TIPS } from "../data.js";
import { normalizeSiruta } from "../siruta-normalize.js";

export default async function (root, params) {
  root.append(useBox("lookup"));
  const [s, p] = await Promise.all([siruta(), population()]);
  const out = el("div", { "aria-live": "polite" });
  const countyName = (r) => s.counties.get(r.jud)?.name ?? "";
  const items = s.rows.map((r) => ({ id: r.siruta, label: r.name, hint: `${tip(TIP, r.tip)}, ${countyName(r)}, ${r.siruta}` }));
  const box = combobox({ id: "lk-pick", label: t("lookup.pick"), placeholder: t("lookup.placeholder"), items,
    onSelect: (it) => show(it.id),
    // Nothing in the list: try the text as a code written by a spreadsheet (01017.0, 1.79132E+05), else say so.
    onNoMatch: (q) => { const { code } = normalizeSiruta(q); show(code && s.byCode.has(code) ? code : null, q); } });
  root.append(el("div", { class: "controls" }, box), out);

  function none(q) {
    out.replaceChildren(el("p", { class: "warn" }, t("lookup.none", { q })));
  }

  function show(code, typed) {
    const r = code ? s.byCode.get(code) : null;
    if (!r) { none(typed ?? code ?? ""); return; }
    const parent = s.byCode.get(r.sirsup);
    const isUat = UAT_TIPS.has(r.tip);
    const uatRow = isUat ? r : (["9", "10", "11", "17", "18", "19", "22", "23"].includes(r.tip) ? parent : null);
    const gisco = uatRow ? `RO_${uatRow.siruta}` : (code === "179132" ? "RO_179132" : "");
    const dl = el("dl", { class: "card" });
    const add = (k, v) => dl.append(el("dt", {}, t(k)), el("dd", {}, v ?? ""));
    add("f.name", r.name);
    add("f.name_siruta", r.name_siruta);
    add("col.siruta", r.siruta);
    add("f.type", `${r.tip}: ${tip(TIP, r.tip)}`);
    add("f.parent", parent ? `${parent.siruta}: ${parent.name} (${tip(TIP, parent.tip)})` : r.sirsup);
    if (uatRow && !isUat) add("f.uat", el("a", { href: `#/?siruta=${uatRow.siruta}&step=3` }, `${uatRow.siruta}: ${uatRow.name}`));
    if (isUat) add("f.uat", el("a", { href: `#/?siruta=${r.siruta}&step=3` }, `${r.siruta}: ${r.name}`));
    add("f.county", countyName(r));
    add("f.region", REGIONS[r.region] ? `${r.region}: ${REGIONS[r.region]}` : r.region);
    add("f.nuts", r.nuts);
    add("f.lau", r.lau_published || "");
    add("f.gisco", gisco);
    add("f.postal", r.postal && r.postal !== "0" ? r.postal : "");
    // Population by domicile is published per UAT (INS TEMPO POP107D; the sectors from INS DRSMB)
    // and for Bucharest as a whole, not per locality.
    const pv = (c) => p.byCode.get(c)?.population ?? null;
    const Y = { year: p.year };
    if (r.tip === "6") add("f.population", t("f.population.sector", { ...Y, e: fmt(pv(code)), n: fmt(pv(BUCHAREST)) }));
    else if (isUat || code === BUCHAREST) add("f.population", pv(code) === null ? "" : t("f.population.v", { ...Y, n: fmt(pv(code)) }));
    else if (uatRow && pv(uatRow.siruta) !== null) add("f.population", t("f.population.uat", { ...Y, n: fmt(pv(uatRow.siruta)), name: uatRow.name }));
    const notes = [];
    if ((isUat || code === "179132") && r.lau_published && r.lau_published !== `RO_${code}`) notes.push(el("p", { class: "warn" }, t("lookup.lau_mismatch")));
    if (!r.lau_published) notes.push(el("p", { class: "note" }, t("lookup.lau_empty")));
    if (r.tip === "6") notes.push(el("p", { class: "note" }, t("pop.sector.note", { ...Y, n: fmt(pv(BUCHAREST)) })));
    const same = s.rows.filter((x) => x.name === r.name && x.siruta !== code);
    out.replaceChildren(dl, ...notes, same.length ? table(t("lookup.homonyms"), [
      { key: "siruta", label: t("col.siruta") }, { key: "name", label: t("col.name") }, { key: "type", label: t("col.type") },
      { key: "county", label: t("col.county") }],
    same.map((x) => ({ ...x, type: tip(TIP, x.tip), county: countyName(x) }))) : "");
    history.replaceState(null, "", `#/lookup?siruta=${code}`);
  }
  const start = params.get("siruta");
  if (start) show(normalizeSiruta(start).code, start);
}
