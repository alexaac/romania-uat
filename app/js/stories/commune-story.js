// One story for every commune: stories/commune.story.json is a template with {placeholders}; this file computes the
// values for the chosen commune from the open tables (reform_package.csv and adjacency.csv, with the groups of
// uat-story-map.js) and fills the template in.
//
// A placeholder is {key} or {a.b}. A string that is only a placeholder takes the value as it is (a camera box, a
// number); inside a longer text the value is written in. Texts in several languages ({ "en": ..., "ro": ... }) take
// each language's own values. A placeholder without a value is an error, never an empty text.

// Romanian puts "de" after numbers from 20 on (and after round hundreds), not after 1 to 19 or x01 to x19
const de = (n) => { const r = Math.abs(n) % 100; return n >= 20 && (r === 0 || r >= 20) ? " de" : ""; };
const fmtOf = (lang) => { const nf = new Intl.NumberFormat(lang === "ro" ? "ro-RO" : "en-US"); return (n) => nf.format(n); };

/** The values of the commune story, per language: { en: {...}, ro: {...} }. */
export function communeValues(rows, uat, sel) {
  const R = new Map(rows.map((r) => [String(r.siruta), r]));
  const S = R.get(String(sel));
  if (!S || String(S.threshold_applies) !== "1") throw new Error(`SIRUTA ${sel} is not a commune in the table`);
  const is = (r, th) => String(r[`below_${th}_domicile`]) === "1";
  const comm = rows.filter((r) => String(r.threshold_applies) === "1");
  const below = comm.filter((r) => is(r, 1500));
  const under = { 2500: comm.filter((r) => is(r, 2500)).length, 3000: comm.filter((r) => is(r, 3000)).length };
  const total = rows.reduce((a, r) => a + (+r.pop_domicile_2026 || 0), 0);
  const belowPop = below.reduce((a, r) => a + +r.pop_domicile_2026, 0);
  const county = S.county;
  const cComm = comm.filter((r) => r.county === county), cBelow = cComm.filter((r) => is(r, 1500));
  const inGroups = uat.groups.filter((c) => c.length > 1);
  const nInGroups = inGroups.reduce((a, c) => a + c.length, 0), alone = uat.aloneSet.size;
  const nbRows = uat.nbs.map((c) => R.get(c)).filter(Boolean).sort((a, b) => b.pop_domicile_2026 - a.pop_domicile_2026);
  const nbBelow = nbRows.filter((r) => String(r.threshold_applies) === "1" && is(r, 1500)).length;
  const nbC = nbRows.filter((r) => String(r.threshold_applies) === "1").length, nbT = nbRows.length - nbC;
  const largest = nbRows[0], reach = largest ? +S.pop_domicile_2026 + +largest.pop_domicile_2026 : null;
  const sBelow = is(S, 1500), half = under[3000] > comm.length / 2;
  const b25 = String(S.below_2500_domicile), b30 = String(S.below_3000_domicile), other = uat.otherNb;

  // the next commune of the same county, in alphabetical order: the story after this one
  const byName = cComm.slice().sort((a, b) => a.name.localeCompare(b.name, "ro"));
  const nx = byName[(byName.findIndex((r) => String(r.siruta) === String(sel)) + 1) % byName.length];
  const common = { box: uat.boxes, name: S.name, county, siruta: String(sel), next: { name: nx.name, siruta: String(nx.siruta) } };
  const en = (f) => ({
    ...common,
    pop: f(S.pop_domicile_2026), below: f(below.length), communes: f(comm.length),
    belowPop: f(Math.round(belowPop / 1000) * 1000), pctPeople: Math.round(100 * belowPop / total), pctCommunes: Math.round(100 * below.length / comm.length),
    n2500: f(under[2500]), n3000: f(under[3000]), half: half ? ", more than half of all communes" : "",
    inGroups: f(nInGroups), groups: f(inGroups.length), alone: f(alone), largestGroup: Math.max(...inGroups.map((c) => c.length)),
    cBelow: f(cBelow.length), cComm: f(cComm.length),
    side: sBelow ? "below" : "above",
    also: `${b25 === "1" ? "It is below 2,500 too" : b25 === "0" ? "It is above 2,500" : ""}${b30 === "1" ? " and below 3,000." : b30 === "0" ? " and above 3,000." : "."}`,
    nbHead: nbRows.length
      ? `${S.name} borders ${[nbC ? `${nbC} ${nbC === 1 ? "commune" : "communes"}` : "", nbT ? `${nbT} ${nbT === 1 ? "town" : "towns"}` : ""].filter(Boolean).join(" and ")} in ${county} County; ${nbBelow} of them ${nbBelow === 1 ? "has" : "have"} fewer than 1,500 inhabitants.`
      : `${S.name} has no neighbor in ${county} County that shares a border line.`,
    nbBody: (nbRows.length ? nbRows.map((r) => `${r.name} ${f(r.pop_domicile_2026)}`).join(", ") + ". " : "")
      + (other ? `${other === 1 ? "One more neighbor is" : `${other} more neighbors are`} in another county and not counted here. ` : "")
      + (largest && sBelow ? `With its largest neighbor, ${largest.name}, the total would be ${f(reach)}, a simple sum to show scale, not a proposal.` : ""),
  });
  const ro = (f) => ({
    ...common,
    pop: f(S.pop_domicile_2026), below: f(below.length), communes: f(comm.length),
    belowPop: f(Math.round(belowPop / 1000) * 1000), pctPeople: Math.round(100 * belowPop / total), pctCommunes: Math.round(100 * below.length / comm.length),
    n2500: f(under[2500]), n3000: f(under[3000]), half: half ? ", peste jumătate din toate comunele" : "",
    inGroups: f(nInGroups), groups: f(inGroups.length), alone: f(alone), largestGroup: Math.max(...inGroups.map((c) => c.length)),
    cBelow: f(cBelow.length), cComm: f(cComm.length) + de(cComm.length), popDe: f(S.pop_domicile_2026) + de(+S.pop_domicile_2026),
    side: sBelow ? "sub" : "peste",
    also: `${b25 === "1" ? "E și sub 2.500" : b25 === "0" ? "E peste 2.500" : ""}${b30 === "1" ? " și sub 3.000." : b30 === "0" ? " și peste 3.000." : "."}`,
    nbHead: nbRows.length
      ? `${S.name} se învecinează în județul ${county} cu ${[nbC ? `${nbC} ${nbC === 1 ? "comună" : "comune"}` : "", nbT ? `${nbT} ${nbT === 1 ? "oraș" : "orașe"}` : ""].filter(Boolean).join(" și ")}; ${nbBelow} ${nbBelow === 1 ? "are" : "au"} sub 1.500 de locuitori.`
      : `${S.name} nu are niciun vecin cu hotar comun în județul ${county}.`,
    nbBody: (nbRows.length ? nbRows.map((r) => `${r.name} ${f(r.pop_domicile_2026)}`).join(", ") + ". " : "")
      + (other ? `${other === 1 ? "Încă un vecin e în alt județ și nu e numărat aici" : `Încă ${other} vecini sunt în alt județ și nu sunt numărați aici`}. ` : "")
      + (largest && sBelow ? `Cu cel mai mare vecin, ${largest.name}, totalul ar fi ${f(reach)}: o simplă sumă, ca ordin de mărime, nu o propunere.` : ""),
  });
  const en0 = en(fmtOf("en"));
  return { en: { ...en0, popDe: en0.pop, lang: "en" }, ro: { ...ro(fmtOf("ro")), lang: "ro" } };
}

const ONE = /^\{([\w.]+)\}$/, ANY = /\{([\w.]+)\}/g;
const get = (vals, key) => {
  const v = key.split(".").reduce((o, k) => (o == null ? undefined : o[k]), vals);
  if (v === undefined || v === null) throw new Error(`story template: no value for {${key}}`);
  return v;
};
const isLangs = (o) => o && typeof o === "object" && !Array.isArray(o) && Object.keys(o).length > 0 && Object.keys(o).every((k) => /^[a-z]{2}$/.test(k));

/** Fills the template in: a new story, the template is not changed. values: { en: {...}, ro: {...} }. */
export function fillStory(template, values, lang = "en") {
  const walk = (node, vals) => {
    if (typeof node === "string") {
      const one = node.match(ONE);
      if (one) return get(vals, one[1]);
      return node.replace(ANY, (_, k) => String(get(vals, k)));
    }
    if (Array.isArray(node)) return node.map((x) => walk(x, vals));
    if (node && typeof node === "object") {
      if (isLangs(node)) return Object.fromEntries(Object.entries(node).map(([k, v]) => [k, walk(v, values[k] ?? values[lang])]));
      return Object.fromEntries(Object.entries(node).map(([k, v]) => [k, walk(v, vals)]));
    }
    return node;
  };
  return walk(template, values[lang] ?? values.en);
}
