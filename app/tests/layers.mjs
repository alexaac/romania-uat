// Gate for the one explorer map with layers (14 Dec 2026): Population (the ring story), Travel times and Communes
// below the line on the same MapLibre map (#/). No screenshots: DOM facts, map state and feature states only.
// Checks: switching layers creates and removes no source or layer (getStyle before and after, and the calls);
// ?layer= in the address is honored (with target= and t=); the card shows the figures of the layer; the selector
// works with the keyboard; the Delta units are null (no road) on Travel times; 437 communes below 1,500 on the
// threshold layer, as in reform_package.csv; the old address #/seats still leads somewhere; the notes link to the
// map story of a commune; a short reform_package.csv shows a data error on the layer, not a map with wrong counts.
// Usage (repository root served over HTTP first, e.g. python3 -m http.server 8765):
//   CHROME_BIN=/path/to/chrome (optional) PLAYWRIGHT=/path/to/playwright node app/tests/layers.mjs http://127.0.0.1:8765/app/
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";
const { chromium } = process.env.PLAYWRIGHT ? createRequire(import.meta.url)(process.env.PLAYWRIGHT) : await import("playwright");
const base = process.argv[2] || "http://127.0.0.1:8765/app/";
const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const csv = (f) => { const [h, ...rows] = fs.readFileSync(path.join(ROOT, "data", f), "utf8").trim().split("\n"); const c = h.split(",");
  return rows.map((l) => { const v = []; let cur = "", q = false; for (const ch of l) { if (ch === '"') q = !q; else if (ch === "," && !q) { v.push(cur); cur = ""; } else cur += ch; } v.push(cur); return Object.fromEntries(c.map((k, i) => [k, v[i]])); }); };
const rp = csv("cc-by-4.0/reform_package.csv"), ro = csv("odbl-1.0/travel_times_ro.csv");
const below = (th) => rp.filter((r) => r.threshold_applies === "1" && r[`below_${th}_domicile`] === "1").length;
const DELTA = ["159767", "160261", "161231", "159883"];
const browser = await chromium.launch({ executablePath: process.env.CHROME_BIN || undefined, args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
let ok = 0, fail = 0;
const check = (c, m) => { console.log((c ? "OK   " : "FAIL ") + m); c ? ok++ : fail++; };
const layerIs = (p, id) => p.waitForFunction((x) => window.__uatMap?.layer().id === x && !/Loading|încarcă/.test(document.querySelector("#ring-step-text")?.textContent || ""), id, { timeout: 60000 });
const card = (p) => p.evaluate(() => `${document.querySelector("#ring-step-title").textContent} | ${document.querySelector("#ring-step-text").textContent}`);
const style = (p) => p.evaluate(() => { const s = window.__uatMap.map.getStyle(); return { layers: s.layers.map((l) => l.id).join(","), sources: Object.keys(s.sources).sort().join(",") }; });

check(below(1500) === 437, `CSV: 437 communes below 1,500 (${below(1500)})`);
// the colors of "Communes below the line" (threshold-style.js, shared with the story page): every pair of classes that
// touch on the map, and the open class on the page background, at least 3:1 (WCAG 1.4.11, graphics)
{ const { COLORS: K } = await import(path.join(ROOT, "app", "js", "layers", "threshold-style.js"));
  const lum = (h) => { const c = [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255).map((x) => (x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4)); return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]; };
  const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m); return (x + 0.05) / (y + 0.05); };
  for (const [a, b] of [["above", "below"], ["above", "na"], ["above", "bg"], ["below", "na"]]) {
    const r = ratio(K[a], K[b]); check(r >= 3, `colors: ${a} ${K[a]} / ${b} ${K[b]} = ${r.toFixed(2)}:1, at least 3:1`); } }
for (const [lang, vp] of [["en", { width: 1280, height: 900 }], ["ro", { width: 390, height: 844 }]]) {
  const p = await browser.newPage({ viewport: vp, reducedMotion: "reduce" });
  const errs = [];
  p.on("pageerror", (e) => errs.push(String(e)));
  p.on("console", (m) => { if (m.type() === "error") errs.push(m.text()); });
  p.on("response", (r) => { if (r.status() >= 400 && !r.url().endsWith("favicon.ico")) errs.push(`HTTP ${r.status()} ${r.url()}`); });

  // 1. ?layer=travel from the address, with a unit and the county seat target
  await p.goto(`${base}?lang=${lang}#/?layer=travel&target=cj&siruta=176944`);
  await layerIs(p, "travel");
  const l1 = await p.evaluate(() => window.__uatMap.layer());
  check(l1.opts.mode === "cs" && l1.sel === "176944", `${lang}: #/?layer=travel&target=cj&siruta=176944 opens Travel times, county seat, Nereju (${JSON.stringify(l1)})`);
  check(await p.evaluate(() => document.querySelector("#ring-layer-travel").checked && !document.querySelector("#ring-layer-population").checked), `${lang}: the selector shows Travel times`);
  const ner = ro.find((r) => r.siruta_from === "176944" && r.target_type === "resedinta_judetului");
  const c1 = await card(p);
  check(c1.includes(ner.name_to) && c1.includes(String(Math.round(+ner.min_freeflow))), `${lang}: the card gives the route to ${ner.name_to}, ${Math.round(+ner.min_freeflow)} min ("${c1.slice(0, 90)}")`);
  check(await p.evaluate(() => getComputedStyle(document.querySelector(".ring-bar")).visibility === "hidden" && !document.querySelector(".ring-layerzone").hidden), `${lang}: the story bar is invisible (its place kept, so the map does not move), the layer panel shown`);
  // Delta: null, never 0
  const delta = await p.evaluate((ids) => ids.map((s) => window.__uatMap.map.getFeatureState({ source: "uat", id: s })), DELTA);
  check(delta.every((f) => f.tn === -2 && f.tc === -2), `${lang}: the 4 Delta units are "no road" (null minutes) on Travel times (${JSON.stringify(delta.map((f) => f.tn))})`);
  await p.evaluate(() => window.__uatMap.pick("159767"));
  const c2 = await card(p);
  check(/no road access|fără acces rutier/i.test(c2) && !/\d+ (minutes|minute)/.test(c2), `${lang}: the card of Sulina says no road access, no minutes`);

  // 2. switching layers: no source or layer created or removed
  const before = await style(p);
  await p.evaluate(() => { const m = window.__uatMap.map; window.__calls = [];
    for (const f of ["addLayer", "addSource", "removeLayer", "removeSource", "setStyle"]) { const o = m[f].bind(m); m[f] = (...a) => { window.__calls.push(f); return o(...a); }; } });
  await p.click("label[for=ring-layer-threshold]");
  await layerIs(p, "threshold");
  await p.click("label[for=ring-layer-population]");
  await p.waitForFunction(() => window.__uatMap.layer().id === "population");
  await p.click("label[for=ring-layer-travel]");
  await layerIs(p, "travel");
  await p.click(".ring-layerzone .tt-seg button[data-t=near]");
  const after = await style(p), calls = await p.evaluate(() => window.__calls);
  check(before.layers === after.layers && before.sources === after.sources && calls.length === 0, `${lang}: four layer changes and a new target add or remove no source or layer (${calls.join(",") || "no calls"})`);
  check((await p.evaluate(() => location.hash)).includes("layer=travel") && !(await p.evaluate(() => location.hash)).includes("target="), `${lang}: the address follows the layer and the target`);
  check(await p.evaluate(() => window.__uatMap.layer().sel === "159767"), `${lang}: the unit chosen stays chosen across layers`);

  // 3. threshold: from the address, 437 below 1,500, the card links to the story
  await p.goto(`${base}?lang=${lang}#/?layer=threshold&t=2500&siruta=57449`);
  await layerIs(p, "threshold");
  check(await p.evaluate(() => window.__uatMap.layer().opts.th === 2500), `${lang}: #/?layer=threshold&t=2500 opens the 2,500 line`);
  const k = await p.evaluate(() => { const m = window.__uatMap.map, n = { 15: 0, 25: 0, 30: 0 };
    for (const s of window.__uatMap.geo.keys()) { const f = m.getFeatureState({ source: "uat", id: s }); for (const x of [15, 25, 30]) if (f[`k${x}`] === 2) n[x]++; } return n; });
  check(k[15] === 437 && k[25] === below(2500) && k[30] === below(3000), `${lang}: below the lines on the map = CSV (${k[15]} / ${k[25]} / ${k[30]}; 437 below 1,500)`);
  const c3 = await card(p), cornesti = rp.find((r) => r.siruta === "57449");
  check(c3.includes("Cornești") && c3.includes(Number(cornesti.pop_domicile_2026).toLocaleString(lang === "ro" ? "ro-RO" : "en-US")), `${lang}: the card of Cornești gives its population ("${c3.slice(0, 90)}")`);
  check(await p.evaluate((l) => !!document.querySelector(`#ring-step-text a[href="story.html?id=commune&lang=${l}&siruta=57449"]`), lang), `${lang}: the card has "Open its story" (the Map Story of the commune, story.html?id=commune&siruta=57449)`);
  check(await p.evaluate(() => document.querySelector(".ring-layerzone .tt-legend")?.textContent.includes("2")), `${lang}: the legend of the threshold layer is shown`);
  check(await p.evaluate(() => { const v = window.__uatMap.map.getPaintProperty("lyr-sel", "line-color"); return v === "#b3006b"; }), `${lang}: the chosen unit has the magenta outline of the story`);
  await p.click('.ring-layerzone .tt-seg button[data-th="1500"]');
  check((await p.evaluate(() => document.querySelector(".ring-layeralt")?.textContent || "")).includes(lang === "ro" ? "437 din" : "437 of"), `${lang}: the notes under the map count 437 communes below 1,500`);
  check(!(await p.evaluate(() => location.hash)).includes("t="), `${lang}: the 1,500 line leaves t= out of the address`);
  check(await p.evaluate((l) => !!document.querySelector(`.ring-layeralt a[href="story.html?id=commune&lang=${l}"]`), lang), `${lang}: the notes under the map link to the map story of a commune (story.html?id=commune)`);

  // 4. keyboard on the selector: Tab to it, arrows move and choose
  await p.goto(`${base}?lang=${lang}#/`);
  await p.waitForFunction(() => window.__uatMap?.layer().id === "population", null, { timeout: 60000 });
  await p.focus("#ring-layer-population");
  await p.keyboard.press("ArrowRight");
  await layerIs(p, "travel");
  check((await p.evaluate(() => document.activeElement?.id)) === "ring-layer-travel", `${lang}: ArrowRight on the selector chooses Travel times and keeps the focus there`);
  await p.keyboard.press("ArrowRight");
  await layerIs(p, "threshold");
  check(await p.evaluate(() => location.hash.includes("layer=threshold")), `${lang}: ArrowRight again chooses Communes below the line`);
  const size = await p.evaluate(() => [...document.querySelectorAll(".ring-layer input")].map((x) => x.getBoundingClientRect()).every((r) => r.width >= 24 && r.height >= 24)
    && [...document.querySelectorAll(".ring-layer")].every((x) => x.getBoundingClientRect().height >= 44));
  check(size, `${lang}: the radio buttons are 24 px, their labels 44 px high`);
  await p.keyboard.press("ArrowLeft"); await p.keyboard.press("ArrowLeft");
  await p.waitForFunction(() => window.__uatMap.layer().id === "population");
  check(await p.evaluate(() => getComputedStyle(document.querySelector(".ring-bar")).visibility === "visible" && document.querySelector(".ring-layerzone").hidden), `${lang}: back on Population the story bar returns`);

  // 5. Population keeps the ring story; Back goes to the previous layer
  await p.goto(`${base}?lang=${lang}#/?siruta=54975&step=3`);
  await p.waitForFunction(() => window.__uatMap?.state().code === "54975", null, { timeout: 60000 });
  await p.click("label[for=ring-layer-travel]");
  await layerIs(p, "travel");
  check(await p.evaluate(() => window.__uatMap.layer().sel === "54975" && window.__uatMap.map.getLayoutProperty("bands", "visibility") === "none"), `${lang}: from the ring of Cluj-Napoca, Travel times keeps the unit and hides the ring`);
  await p.goBack();
  await p.waitForFunction(() => window.__uatMap.layer().id === "population" && window.__uatMap.state().code === "54975", null, { timeout: 30000 });
  check(await p.evaluate(() => window.__uatMap.state().step === 3 && window.__uatMap.map.getLayoutProperty("bands", "visibility") === "visible"), `${lang}: Back returns to step 3 of the ring, its layers visible again`);

  // 6. a wrong layer or line: a plain note, never a blank map
  await p.goto(`${base}?lang=${lang}#/?layer=threshold&t=2000`);
  await layerIs(p, "threshold");
  check(await p.evaluate(() => window.__uatMap.layer().opts.th === 1500 && /2000/.test(document.querySelector(".ring .warn")?.textContent || "")), `${lang}: t=2000 shows 1,500 with a note`);
  await p.goto(`${base}?lang=${lang}#/?layer=rain`);
  await p.waitForFunction(() => window.__uatMap?.layer().id === "population", null, { timeout: 60000 });
  check(await p.evaluate(() => /rain/.test(document.querySelector(".ring .warn")?.textContent || "")), `${lang}: layer=rain shows Population with a note`);

  // 7. old address: #/seats links to the layer
  await p.goto(`${base}?lang=${lang}#/seats`);
  await p.waitForSelector(".tt-maplink a", { timeout: 30000 });
  check(await p.evaluate(() => document.querySelector(".tt-maplink a").getAttribute("href") === "#/?layer=travel" && !document.querySelector(".maplibregl-map")), `${lang}: #/seats has no map of its own and links to #/?layer=travel`);
  check(await p.evaluate(() => !!document.querySelector(".real-px") || !!document.querySelector("svg[role=img]")), `${lang}: #/seats keeps the Cluj chart`);
  check(errs.length === 0, `${lang}: no page error, console error or failed request ${errs[0] || ""}`);
  await p.close();
}
// 8. the table is checked on load: a short reform_package.csv shows a data error on the layer, not a map with wrong counts
{
  const p = await browser.newPage({ viewport: { width: 1280, height: 900 }, reducedMotion: "reduce" });
  await p.route(/reform_package\.csv$/, async (r) => { const res = await r.fetch(); const t = (await res.text()).trim().split("\n"); await r.fulfill({ status: 200, contentType: "text/csv", body: t.slice(0, 100).join("\n") }); });
  await p.goto(`${base}?lang=en#/?layer=threshold`);
  await p.waitForFunction(() => /Data error/.test(document.querySelector("#ring-step-text")?.textContent || ""), null, { timeout: 60000 }).catch(() => {});
  const e = await p.evaluate(() => ({ text: document.querySelector("#ring-step-text")?.textContent || "", alert: !!document.querySelector("#ring-step-text [role=alert]") }));
  check(/rows, expected 3186/.test(e.text) && e.alert, `a short table: the layer says "Data error" (${e.text.slice(0, 90)})`);
  await p.close();
}
await browser.close();
console.log(`layers: ${ok} OK, ${fail} FAIL`);
process.exit(fail ? 1 : 0);
