// Gate for the travel time map, all of Romania (14 Dec 2026); since the same evening the layer Travel times of the
// explorer map (#/?layer=travel), no longer a map of its own on the seats page. Usage:
// PLAYWRIGHT=/path/to/playwright CHROME_BIN=/path/to/chrome node app/tests/travel-map.cjs [base]
// Checks: the country view by default, the four Delta units gray with "No road access" (never a number), a commune
// with a ferry (Ostrov, CT), a commune from another county (Nereju, VN) with the same minutes as the CSV, Cluj equal
// to the October sample, the switch to the county seat, the search box with the keyboard, the route drawn, the warnings.
const fs = require("fs"), path = require("path");
const { chromium } = require(process.env.PLAYWRIGHT || "playwright");
const base = process.argv[2] || "http://127.0.0.1:8766/app/";
const DATA = path.join(__dirname, "..", "..", "data", "odbl-1.0");
const readCsv = (f) => { const [h, ...rows] = fs.readFileSync(path.join(DATA, f), "utf8").trim().split("\n");
  const cols = h.split(","); return rows.map((line) => { const v = []; let cur = "", q = false;
    for (const ch of line) { if (ch === '"') q = !q; else if (ch === "," && !q) { v.push(cur); cur = ""; } else cur += ch; } v.push(cur);
    return Object.fromEntries(cols.map((c, i) => [c, v[i]])); }); };
const ro = readCsv("travel_times_ro.csv"), sample = readCsv("travel_times_cluj_sample.csv");
const row = (s, near) => ro.find((r) => r.siruta_from === s && (near ? r.target_type !== "resedinta_judetului" : r.target_type === "resedinta_judetului"));
const DELTA = ["159767", "160261", "161231", "159883"]; // Sulina, Crișan, Sfântu Gheorghe (TL), C.A. Rosetti (TL)
(async () => { const b = await chromium.launch({ executablePath: process.env.CHROME_BIN || undefined, args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
 let ok = 0, fail = 0; const check = (c, m) => { console.log((c ? "OK   " : "FAIL ") + m); c ? ok++ : fail++; };
 // data first, without the browser
 check(ro.length === 6325 && new Set(ro.map((r) => r.siruta_from)).size === 3186, "CSV: 6,325 rows, 3,186 units");
 check(DELTA.every((s) => ro.filter((r) => r.siruta_from === s).every((r) => r.min_freeflow === "" && r.via_ferry === "")), "CSV: the 4 Delta units have null minutes and null ferry");
 check(ro.filter((r) => r.via_ferry === "True").length === 14, "CSV: 14 rows via ferry");
 const cj = sample.every((r) => { const x = row(r.siruta_from, r.target_type !== "resedinta_cluj_napoca"); return x && x.min_freeflow === r.min_freeflow && x.siruta_to === r.siruta_to; });
 check(cj && sample.length === 161, "CSV: the 161 Cluj rows equal the October sample");
 const ner = row("176944", true), nerCs = row("176944", false), ost = row("62538", true);
 for (const [lng, vp] of [["en", [1280, 900]], ["ro", [390, 844]]]) { const p = await b.newPage({ viewport: { width: vp[0], height: vp[1] } }); const errs = []; p.on("pageerror", e => errs.push(String(e)));
  const M = "window.__uatMap", card = () => p.evaluate(() => document.querySelector("#ring-step-text").textContent);
  await p.goto(`${base}?lang=${lng}#/?layer=travel`); await p.waitForFunction(() => window.__uatMap?.layer().id === "travel" && document.querySelector(".ring-layerzone .tt-legend"), null, { timeout: 60000 });
  check(await p.evaluate(() => document.querySelectorAll(".ring-layerzone .tt-legend li").length === 11), `${lng}: legend has 6 steps + no road + no trip + ferry + route + roads`);
  const bb = await p.evaluate(() => window.__uatMap.map.getBounds().toArray());
  check(bb[0][0] < 21 && bb[1][0] > 29 && bb[0][1] < 44 && bb[1][1] > 48, `${lng}: the map opens on the whole country (${bb.flat().map((x) => x.toFixed(1)).join(", ")})`);
  const fsOf = (ids) => p.evaluate((x) => x.map((s) => { const f = window.__uatMap.map.getFeatureState({ source: "uat", id: s }); return [f.tn, f.tc]; }), ids);
  const delta = await fsOf(DELTA);
  check(delta.length === 4 && delta.every(([a, c]) => a === -2 && c === -2), `${lng}: the 4 Delta units are "no road" (-2, gray) in both modes`);
  const nerMap = (await fsOf(["176944"]))[0];
  check(nerMap[0] === +ner.min_freeflow && nerMap[1] === +nerCs.min_freeflow, `${lng}: Nereju (VN) on the map = CSV (${nerMap.join(" / ")} min)`);
  await p.evaluate(() => window.__uatMap.pick("159767")); const tS = await card();
  check(/no road access|fără acces rutier/i.test(tS) && !/\d+ (minutes|minute)/.test(tS), `${lng}: Sulina says no road access, no minutes ("${tS.slice(0, 60)}")`);
  await p.evaluate(() => window.__uatMap.pick("62538")); const tO = await card();
  check(/ferry|bac/i.test(tO) && tO.includes(String(Math.round(+ost.min_freeflow))) && /waiting|așteptare/.test(tO), `${lng}: Ostrov (CT) says via ferry, no waiting, ${Math.round(+ost.min_freeflow)} min`);
  check(await p.evaluate(() => window.__uatMap.map.getFilter("tt-ferry")[1][1] === "fnear"), `${lng}: ferry rings follow the nearest-town mode`);
  await p.evaluate(() => window.__uatMap.pick("176944")); const t1 = await card();
  check(t1.includes(ner.name_to) && t1.includes(String(Math.round(+ner.min_freeflow))), `${lng}: Nereju describes ${ner.name_to}, ${Math.round(+ner.min_freeflow)} min ("${t1.slice(0, 70)}")`);
  await p.locator(".ring-layerzone .tt-seg button").nth(1).click(); const t2 = await card();
  check(t2.includes(nerCs.name_to) && t2.includes(String(Math.round(+nerCs.min_freeflow))) && t2 !== t1, `${lng}: county seat mode gives ${nerCs.name_to}, ${Math.round(+nerCs.min_freeflow)} min`);
  check(await p.evaluate(() => [...document.querySelectorAll(".ring-layerzone .tt-seg button")].map((x) => x.getAttribute("aria-pressed")).join() === "false,true"), `${lng}: aria-pressed follows the switch`);
  check(await p.evaluate(() => location.hash.includes("target=cj") && window.__uatMap.map.getFilter("tt-ferry")[1][1] === "fcs"), `${lng}: the address carries target=cj and the ferry rings follow the county seat mode`);
  await p.locator(".ring-layerzone .tt-seg button").nth(0).click();
  check(await p.evaluate(() => [...document.querySelectorAll(".ring-layerzone .tt-seg button")].every((x) => x.getBoundingClientRect().height >= 44)), `${lng}: buttons at least 44 px`);
  // keyboard: the search box of the explorer picks a unit and the map shows its route
  await p.waitForFunction(() => window.__uatMap.layers.travel && document.querySelector("#map").dataset.routes === "1", null, { timeout: 60000 });
  await p.locator("#map-pick").fill("Cornești"); await p.waitForSelector("#map-pick-list li");
  const idx = await p.evaluate(() => [...document.querySelectorAll("#map-pick-list li")].findIndex((li) => /Cluj/.test(li.textContent)));
  for (let i = 0; i <= idx; i++) await p.keyboard.press("ArrowDown"); await p.keyboard.press("Enter");
  await p.waitForFunction(() => /Cornești/.test(document.querySelector("#ring-step-text").textContent), null, { timeout: 10000 });
  const c = sample.find((r) => r.siruta_from === "57449" && r.target_type !== "resedinta_cluj_napoca");
  const t3 = await card();
  check(t3.includes(c.name_to) && t3.includes(String(Math.round(+c.min_freeflow))), `${lng}: keyboard search picks Cornești (CJ), same as the Cluj sample (${Math.round(+c.min_freeflow)} min)`);
  await p.waitForFunction(() => new Promise((res) => { const m = window.__uatMap.map; if (m.loaded() && !m.isMoving()) res(true); else m.once("idle", () => res(true)); }), null, { timeout: 30000 });
  check(await p.evaluate(() => window.__uatMap.map.queryRenderedFeatures({ layers: ["tt-route"] }).length > 0), `${lng}: the route of the picked unit is drawn`);
  const notes = await p.evaluate(() => [...document.querySelectorAll(".ring-layeralt .tt-notes li")].map((x) => x.textContent));
  check(notes.length === 6 && /traffic|trafic/.test(notes[0]) && /OpenStreetMap/.test(notes[5]) && notes.some((n) => /30/.test(n) && /45/.test(n)), `${lng}: six warnings (no traffic, seat, ferry, nearest town, 30 / 45 bands, ODbL)`);
  check(await p.evaluate(() => document.querySelectorAll(".ring-layeralt .table-wrap tbody tr").length === 25), `${lng}: the table of the 25 farthest units`);
  // the Cluj roads load only when zoomed in on the layer
  await p.evaluate(() => window.__uatMap.map.jumpTo({ center: [23.6, 46.77], zoom: 9 }));
  await p.waitForFunction(() => window.__uatMap.map.getSource("tt-roads")._data?.features?.length > 0 || window.__uatMap.map.querySourceFeatures("tt-roads").length > 0, null, { timeout: 30000 }).catch(() => {});
  check(await p.evaluate(() => window.__uatMap.map.querySourceFeatures("tt-roads").length > 0), `${lng}: the Cluj main roads load when zoomed in`);
  check(errs.length === 0, `${lng}: no page errors ${errs[0] || ""}`); await p.close(); }
 console.log(`travel map: ${ok} OK, ${fail} FAIL`); await b.close(); process.exitCode = fail ? 1 : 0; })();
