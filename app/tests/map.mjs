// Behavior check of the home map (#/): deep links, keyboard, reduced motion, 360 px, history, search, errors, and the
// rule that no source or layer is created after the view is mounted. No screenshots.
// Usage (repository root served over HTTP first, e.g. python3 -m http.server 8765):
//   CHROME_BIN=/path/to/chrome (optional) PLAYWRIGHT=/path/to/node_modules/playwright node app/tests/map.mjs http://127.0.0.1:8765/app/
import { createRequire } from "node:module";
const { chromium } = process.env.PLAYWRIGHT ? createRequire(import.meta.url)(process.env.PLAYWRIGHT) : await import("playwright");
const base = process.argv[2] || "http://127.0.0.1:8765/app/";
const browser = await chromium.launch({ executablePath: process.env.CHROME_BIN || undefined, args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
let n = 0, fails = 0;
const check = (name, ok, detail = "") => { n++; if (!ok) fails++; console.log(ok ? "OK  " : "FAIL", name, ok ? "" : detail); };
const state = (p) => p.evaluate(() => window.__uatMap?.state() ?? null);
const selected = (p, code) => p.waitForFunction((c) => window.__uatMap?.state().code === c, code, { timeout: 30000 });
const mounted = (p) => p.waitForFunction(() => !!window.__uatMap, null, { timeout: 60000 });
const txt = (p, sel) => p.evaluate((s) => document.querySelector(s)?.textContent ?? "", sel);
async function open(opts, hash, lang = "en") {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 }, ...opts });
  const p = await ctx.newPage();
  p.errors = [];
  p.on("pageerror", (e) => p.errors.push(`pageerror: ${e.message}`));
  p.on("console", (m) => { if (m.type() === "error") p.errors.push(`console: ${m.text()}`); });
  p.on("response", (r) => { if (r.status() >= 400 && !r.url().endsWith("favicon.ico")) p.errors.push(`HTTP ${r.status()} ${r.url()}`); });
  await p.goto(`${base}?lang=${lang}${hash}`, { waitUntil: "networkidle" });
  await mounted(p);
  return p;
}
const done = async (p, name) => { check(`${name}: no console error, no failed request`, !p.errors.length, p.errors.join(" | ")); await p.context().close(); };

// ---- 1. deep link with a step: the final state of that step, paused ----
{
  const p = await open({}, "#/?siruta=54975&step=3");
  await selected(p, "54975");
  const s = await state(p);
  check("deep link #/?siruta=54975&step=3 opens step 3 of Cluj-Napoca, paused at its end", s.step === 3 && !s.playing && s.into === 9 && s.n === 7, JSON.stringify(s));
  check("step 3 shows the title, the figure and the bar chart", (await txt(p, "#ring-step-title")).includes("Cluj-Napoca") && (await txt(p, ".ring-figure")).includes("91.9") && !!(await p.$("svg.ring-bars")));
  check("the table has every neighbor and the story has 9 sentences", (await p.$$eval(".ring-alt tbody tr", (r) => r.length)) >= 7 && (await p.$$eval(".ring-storytext li", (r) => r.length)) === 9);
  check("the overview and its search are below the map", !!(await p.waitForSelector("#home-pick", { timeout: 20000 })) && (await p.$$eval(".ring-overview .cards li", (r) => r.length)) === 9);

  await p.waitForFunction(() => document.querySelector("#live").textContent.includes("Step 4 of 9"), null, { timeout: 5000 }).catch(() => {});
  check("the step is announced in the live region, after the city", (await txt(p, "#live")).includes("Step 4 of 9. Where does Cluj-Napoca end?"), await txt(p, "#live"));
  await p.click(".ring-next");
  await p.waitForTimeout(120);
  check("Next announces the new step", (await txt(p, "#live")).startsWith("Step 5 of 9. The neighbors, side by side."), await txt(p, "#live"));

  // ---- 2. between steps only state changes: no source or layer is created or removed ----
  await p.evaluate(() => {
    const m = window.__uatMap.map; window.__calls = [];
    for (const f of ["addLayer", "addSource", "removeLayer", "removeSource", "setStyle"]) { const o = m[f].bind(m); m[f] = (...a) => { window.__calls.push(f); return o(...a); }; }
    window.__layers = m.getStyle().layers.map((l) => l.id).join(",");
  });
  for (let i = 0; i < 9; i++) { await p.click(i < 8 ? ".ring-next" : ".ring-prev"); await p.waitForTimeout(80); }
  for (let i = 0; i < 9; i++) await p.click(`.ring-dots li:nth-child(${i + 1}) button`);
  check("the nine steps keep at most three text zones on the map", await p.evaluate(async () => {
    for (let i = 0; i < 9; i++) { document.querySelectorAll(".ring-dot")[i].click(); if ([...document.querySelectorAll(".ring-zone")].filter((z) => !z.hidden).length > 3) return false; }
    return true;
  }));
  await p.fill("#map-pick", "timisoara"); await p.keyboard.press("ArrowDown"); await p.keyboard.press("Enter");
  await selected(p, "155243");
  check("search without diacritics selects Timișoara and moves the focus to Play", await p.evaluate(() => document.activeElement?.classList.contains("ring-play")));
  check("a new city starts the story from step 0, playing", (await state(p)).playing && (await state(p)).step === 0);
  await p.click(".ring-next");
  const calls = await p.evaluate(() => ({ calls: window.__calls, same: window.__layers === window.__uatMap.map.getStyle().layers.map((l) => l.id).join(",") }));
  check("no source or layer was created or removed across 27 step changes and a new city", calls.calls.length === 0 && calls.same, JSON.stringify(calls));

  // ---- 3. history: a new city is a new entry, a step is not ----
  check("the address follows the city and the step", (await p.evaluate(() => location.hash)) === "#/?siruta=155243&step=1");
  await p.goBack();
  await selected(p, "54975");
  check("Back returns to the previous city", (await state(p)).code === "54975");
  await p.goForward();
  await selected(p, "155243");

  // ---- 4. keyboard ----
  await p.focus(".ring-next");
  await p.keyboard.press("ArrowRight"); const k1 = (await state(p)).step;
  await p.keyboard.press("ArrowLeft"); const k2 = (await state(p)).step;
  await p.keyboard.press("End"); const k3 = (await state(p)).step;
  await p.keyboard.press("Home"); const k4 = (await state(p)).step;
  await p.keyboard.press("PageDown"); const k5 = (await state(p)).step;
  check("arrow keys, Home, End and Page Down move between steps from the controls", k2 === k1 - 1 && k3 === 8 && k4 === 0 && k5 === 1, [k1, k2, k3, k4, k5].join(" "));
  await p.focus(".maplibregl-canvas");
  await p.keyboard.press(" "); const playing = (await state(p)).playing;
  await p.keyboard.press("Escape"); const paused = !(await state(p)).playing;
  check("Space on the map plays and Escape pauses", playing && paused);
  await p.keyboard.press("PageDown");
  check("Page Down works from the map too", (await state(p)).step === 2);
  await p.focus(".ring-play"); await p.keyboard.press(" ");
  check("Space on the Play button plays, and the button says Pause", (await state(p)).playing && (await txt(p, ".ring-play")) === "Pause");
  await p.keyboard.press(" ");
  await p.focus("#map-pick"); await p.keyboard.press("End");
  check("keys typed in the search field do not change the step", (await state(p)).step === 2);
  check("only the current step dot is a tab stop", (await p.$$eval(".ring-dot", (d) => d.filter((x) => x.tabIndex === 0).length)) === 1);

  // ---- 5. click on a neighbor selects it ----
  const pt = await p.evaluate(() => { const m = window.__uatMap.map, c = m.getCanvas().getBoundingClientRect(), q = m.project([21.03, 45.78]); return { x: c.left + q.x, y: c.top + q.y, at: m.queryRenderedFeatures([q.x, q.y], { layers: ["uat-fill"] })[0]?.properties.s }; });
  await p.mouse.click(pt.x, pt.y);
  await selected(p, pt.at);
  check("a click on a unit of the map selects it", pt.at && pt.at !== "155243" && (await state(p)).code === pt.at, JSON.stringify(pt));

  // ---- 6. language switch keeps the city and the step; dark theme repaints without new layers ----
  await p.click(".ring-next"); await p.click(".ring-next");
  await p.click("#lang");
  await p.waitForFunction(() => document.documentElement.lang === "ro" && window.__uatMap?.state().code);
  const s2 = await state(p);
  check("the language switch keeps the city and the step", s2.code === pt.at && s2.step === 2 && (await txt(p, ".ring-play")) === "Pornește", JSON.stringify(s2));
  await p.emulateMedia({ colorScheme: "dark" });
  await p.waitForTimeout(200);
  check("the dark theme turns the ink light", (await p.evaluate(() => window.__uatMap.map.getPaintProperty("borders", "line-color"))) === "#efe8d8");
  await done(p, "desktop run");
}

// ---- 7. no step in the address: Play from step 0; with reduced motion the same steps as still states ----
{
  const p = await open({}, "#/?siruta=95060");
  await selected(p, "95060");
  const a = await state(p); await p.waitForTimeout(700); const b = await state(p);
  check("a link without a step plays from step 0", a.playing && a.step === 0 && b.into > a.into, JSON.stringify([a, b]));
  await p.check("#ring-noanim");
  const c = await state(p); await p.waitForTimeout(400); const d = await state(p);
  check("the No animations switch stops the motion at the end of the step", !c.playing && c.into === d.into && d.into === 3.5);
  await done(p, "play run");
}
{
  const p = await open({ reducedMotion: "reduce" }, "#/?siruta=95060");
  await selected(p, "95060");
  const a = await state(p); await p.waitForTimeout(600); const b = await state(p);
  check("reduced motion: the step is shown in its final state and nothing moves", !a.playing && a.step === 0 && a.into === 3.5 && b.into === 3.5);
  const seen = [];
  for (let i = 0; i < 9; i++) { await p.click(".ring-play"); const s = await state(p); seen.push(`${s.step}${s.playing ? "p" : ""}`); }
  check("reduced motion: Play shows the next step each time, the same nine steps", seen.join(" ") === "1 2 3 4 5 6 7 8 0", seen.join(" "));
  await done(p, "reduced motion run");
}

// ---- 8. inputs are checked and errors are visible ----
{
  const p = await open({ reducedMotion: "reduce" }, "#/?siruta=999999&step=3");
  await p.waitForSelector(".ring .warn");
  check("an unknown code shows a message and the whole country", (await txt(p, ".ring .warn")).includes("999999") && (await state(p)).code === null && (await txt(p, "#ring-step-title")) === "Pick a city");
  await p.evaluate(() => { location.hash = "#/?siruta=1026"; });
  await p.waitForFunction(() => document.querySelector(".ring .warn a"));
  check("a locality code is explained and linked to the SIRUTA lookup", (await txt(p, ".ring .warn")).includes("Alba Iulia") && (await p.getAttribute(".ring .warn a", "href")) === "#/lookup?siruta=1026");
  await p.evaluate(() => { location.hash = "#/?siruta=54975&step=99"; });
  await selected(p, "54975");
  check("an unknown step shows a message and the first step", (await txt(p, ".ring .warn")).includes("99") && (await state(p)).step === 0);
  await p.evaluate(() => { location.hash = "#/?siruta=054975.0&step=2"; });
  await p.waitForFunction(() => window.__uatMap.state().step === 2);
  check("a code damaged by a spreadsheet (054975.0) is repaired", (await state(p)).code === "54975");
  await p.evaluate(() => { location.hash = "#/neighbors?siruta=155243"; });
  await selected(p, "155243");
  check("the old #/neighbors?siruta= address opens the map at step 3", (await p.evaluate(() => location.hash)) === "#/?siruta=155243&step=3" && (await state(p)).step === 3);
  await p.evaluate(() => { location.hash = "#/"; });
  await p.waitForFunction(() => window.__uatMap.state().code === null);
  check("#/ shows the whole country again, with three places to try", (await p.$$eval(".ring-try a", (a) => a.length)) === 3 && (await p.isDisabled(".ring-play")));
  await p.click(".ring-try a");
  await selected(p, "54975");
  await done(p, "inputs run");
}

const sectors6 = ["179141", "179150", "179169", "179178", "179187", "179196"];
// ---- 9. special units: Bucharest as six sectors, a sector, the edge of the country, a single neighbor ----
{
  const p = await open({ reducedMotion: "reduce" }, "#/?siruta=179132&step=2");
  await selected(p, "179132");
  const s = await state(p);
  check("Bucharest (179132) is the six sectors together, with a ring outside them", s.n > 6 && (await txt(p, "#ring-step-title")).includes(String(s.n)), JSON.stringify(s));
  check("Bucharest never lists a sector as its own neighbor", !(await p.$$eval(".ring-alt tbody th", (c) => c.some((x) => x.textContent.includes("Sectorul")))));
  // ---- Bucharest as a whole: one unit on all nine steps, found by name or code ----
  const bwhole = [];
  for (let i = 0; i < 9; i++) {
    await p.click(`.ring-dots li:nth-child(${i + 1}) button`);
    const r = await p.evaluate(() => ({ step: window.__uatMap.state().step, title: document.querySelector("#ring-step-title").textContent, text: document.querySelector("#ring-step-text").textContent }));
    if (r.step !== i || !r.title || !r.text || /undefined|NaN|null|\{|map\./.test(r.title + r.text)) bwhole.push(JSON.stringify(r));
  }
  check("Bucharest as a whole: steps 1 to 9 open without a hole in the text", !bwhole.length, bwhole.join(" | "));
  check("Bucharest as a whole: the county step says it is the municipality at county level, not in Ilfov",
    (await p.evaluate(() => { document.querySelectorAll(".ring-dot")[7].click(); return document.querySelector("#ring-step-text").textContent; })).startsWith("Bucharest is not in Ilfov County: it is the municipality of Bucharest, at county level"));
  const whole = await p.evaluate(() => {
    const m = window.__uatMap.map, rows = [...document.querySelectorAll(".ring-alt tbody tr")].map((r) => [r.children[0].textContent, r.children[5].textContent]);
    return { line: JSON.stringify(m.getFilter("uat-line")), city: JSON.stringify(m.getFilter("city-fill")), rows, info: document.querySelector(".ring-alt > p.note").textContent };
  });
  check("Bucharest as a whole: the lines between the sectors are not drawn", ["179141", "179150", "179169", "179178", "179187", "179196"].every((c) => whole.line.includes(c)) && whole.line.startsWith('["!"'), whole.line);
  // nothing is rendered along a border between two sectors: no feature of any line layer, and the same color on both
  // sides of it (the pixels are read from the map canvas right after a render)
  const seam = [];
  for (const step of [0, 1, 3, 7]) {
    await p.click(`.ring-dots li:nth-child(${step + 1}) button`);
    seam.push(await p.evaluate(async (stepNo) => {
      const m = window.__uatMap.map, g = window.__uatMap.geo, rings = (x) => (x.type === "Polygon" ? x.coordinates : x.coordinates.flat());
      const A = new Set();
      for (const r of rings(g.get("179178"))) for (let i = 1; i < r.length; i++) A.add(`${r[i - 1]}|${r[i]}`);
      let mid = null, best = Infinity;
      for (const r of rings(g.get("179187"))) for (let i = 1; i < r.length; i++) if (A.has(`${r[i]}|${r[i - 1]}`) || A.has(`${r[i - 1]}|${r[i]}`)) {
        const c = [(r[i][0] + r[i - 1][0]) / 2, (r[i][1] + r[i - 1][1]) / 2], d = Math.hypot(c[0] - 26.1, c[1] - 44.43);
        if (d < best) { best = d; mid = c; }
      }
      // the names layers are set aside for the color reading (a name may sit on that border); restored below
      const names = m.getStyle().layers.filter((l) => l.type === "symbol").map((l) => l.id);
      for (const l of names) m.setLayoutProperty(l, "visibility", "none");
      const q = m.project(mid), lines = m.getStyle().layers.filter((l) => l.type === "line").map((l) => l.id);
      const hits = m.queryRenderedFeatures([[q.x - 3, q.y - 3], [q.x + 3, q.y + 3]], { layers: lines }).map((f) => f.layer.id);
      m.triggerRepaint(); await new Promise((res) => m.once("render", res));
      const gl = m.painter.context.gl, k = devicePixelRatio, px = new Set();
      for (let dx = -6; dx <= 6; dx++) for (const dy of [-1, 0, 1]) { const a = new Uint8Array(4); gl.readPixels(Math.round((q.x + dx) * k), Math.round(gl.drawingBufferHeight - (q.y + dy) * k), 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, a); px.add(a.slice(0, 3).join(",")); }
      for (const l of names) m.setLayoutProperty(l, "visibility", "visible");
      return { step: stepNo, hits, colors: [...px] };
    }, step));
  }
  check("Bucharest as a whole: no line between two sectors is rendered (no line feature, one color across the border, steps 1, 2, 4 and 8)",
    seam.every((s) => !s.hits.length && s.colors.length === 1), JSON.stringify(seam));
  check("Bucharest as a whole: the table lists Pantelimon once, with its two borders added (3.796 km)", whole.rows.filter((r) => r[0] === "Pantelimon").length === 1 && whole.rows.find((r) => r[0] === "Pantelimon")[1] === "3.796", JSON.stringify(whole.rows));
  check("Bucharest as a whole: population 2,108,049, area of the six sectors, class city, and the note that it is the whole municipality",
    whole.info.includes("2,108,049 people") && whole.info.includes("239.0 km²") && whole.info.includes(": city.") && whole.info.includes("not of one of the 3,186 units"), whole.info);
  const found = [];
  for (const q of ["Bucuresti", "București", "179132", "bucharest"]) {
    await p.fill("#map-pick", q);
    await p.waitForTimeout(50);
    const first = await p.$eval("#map-pick-list li", (li) => li.firstChild.textContent).catch(() => "");
    found.push(`${q}: ${first}`);
  }
  check("the search finds Bucharest (whole municipality, 6 sectors) first, by Bucuresti, București, 179132 or Bucharest", found.every((x) => x.endsWith(": Bucharest (whole municipality, 6 sectors)")), found.join(" | "));
  await p.fill("#map-pick", "");
  await p.evaluate(() => { location.hash = "#/?siruta=179150&step=0"; });
  await selected(p, "179150");
  check("a sector draws the lines between the sectors again", (await p.evaluate(() => window.__uatMap.map.getFilter("uat-line"))) == null);
  // ---- a click in Bucharest asks: the whole municipality or the sector under the pointer ----
  await p.evaluate(() => { location.hash = "#/?siruta=179132&step=0"; });
  await selected(p, "179132");
  const sector3 = () => p.evaluate(() => { const m = window.__uatMap.map, c = m.getCanvas().getBoundingClientRect(), q = m.project([26.17, 44.43]); return { x: c.left + q.x, y: c.top + q.y, s: m.queryRenderedFeatures([q.x, q.y], { layers: ["uat-fill"] })[0]?.properties.s }; });
  const dialog = () => p.evaluate(() => { const d = document.querySelector(".ring-choose"); return { open: !d.hidden, role: d.getAttribute("role"), label: d.getAttribute("aria-label"), modal: d.getAttribute("aria-modal"),
    opts: [...d.querySelectorAll("button")].map((b) => `${b.dataset.siruta}${b.hasAttribute("aria-current") ? "*" : ""}`).join(" "), focus: document.activeElement?.dataset?.siruta ?? document.activeElement?.className, hash: location.hash, len: history.length, code: window.__uatMap.state().code }; });
  let pt3 = await sector3();
  await p.mouse.click(pt3.x, pt3.y);
  const d1 = await dialog();
  check("a click on Sector 3 opens a non-modal dialog with the whole city (current) and Sector 3, focus on the first button, nothing selected yet",
    pt3.s === "179169" && d1.open && d1.role === "dialog" && d1.label === "Choose in Bucharest" && d1.modal === null && d1.opts === "179132* 179169" && d1.focus === "179132" && d1.code === "179132" && d1.hash === "#/?siruta=179132&step=0", JSON.stringify(d1));
  await p.keyboard.press("Tab"); const f1 = (await dialog()).focus;
  await p.keyboard.press("Tab"); const f2 = (await dialog()).focus;
  await p.keyboard.press("Escape");
  const d2 = await dialog();
  check("Tab stays in the dialog; Escape closes it, returns the focus to the map and changes nothing", f1 === "179169" && f2 === "179132" && !d2.open && d2.focus === "maplibregl-canvas" && d2.code === "179132" && d2.hash === d1.hash && d2.len === d1.len, JSON.stringify([f1, f2, d2]));
  pt3 = await sector3();
  await p.mouse.click(pt3.x, pt3.y);
  await p.click(".ring-choose button[data-siruta='179169']");
  await selected(p, "179169");
  const d3 = await dialog();
  check("Sector 3 in the dialog selects the sector, as a new history entry, and the table links to all of Bucharest",
    !d3.open && d3.hash === "#/?siruta=179169&step=0" && d3.len === d1.len + 1 && (await txt(p, ".ring-buc-links")) === "See all of Bucharest." && (await p.getAttribute(".ring-buc-links a", "href")) === "#/?siruta=179132", JSON.stringify(d3));
  pt3 = await sector3();
  await p.mouse.click(pt3.x, pt3.y);
  const d4 = await dialog();
  await p.click(".ring-choose button[data-siruta='179132']");
  await selected(p, "179132");
  check("from a sector the dialog marks the sector as current, and the whole municipality selects 179132; its table lists the six sectors as links",
    d4.opts === "179132 179169*" && (await p.$$eval(".ring-buc-links a", (a) => a.map((x) => x.getAttribute("href")).join(" "))) === sectors6.map((c) => `#/?siruta=${c}`).join(" "), JSON.stringify(d4));
  await p.evaluate(() => { location.hash = "#/?siruta=179141&step=7"; });
  await selected(p, "179141");
  check("a sector has the other sectors in its ring and Bucharest as its county step", (await p.$$eval(".ring-alt tbody th", (c) => c.some((x) => x.textContent.includes("Sectorul")))) && (await txt(p, "#ring-step-text")).startsWith("Bucharest is the union of its six sectors"));
  await p.evaluate(() => { location.hash = "#/?siruta=100521&step=2"; });
  await selected(p, "100521");
  check("a unit on the edge of the country says the rest is the national border", (await txt(p, "#ring-step-text")).endsWith("The rest of the boundary is the national border."));
  await p.evaluate(() => { location.hash = "#/?siruta=54975&step=2"; });
  await selected(p, "54975");
  check("an inland unit does not mention the national border", !(await txt(p, "#ring-step-text")).includes("national border"));
  await p.evaluate(() => { location.hash = "#/?siruta=83464&step=6"; });
  await selected(p, "83464");
  check("a unit with one neighbor gets its own sentences", (await txt(p, "#ring-step-text")).startsWith("One unit touches Bălan"));
  // ---- the degree of urbanisation (step 4, table) and the functional urban area (step 5) ----
  const fuaState = () => p.evaluate(() => { const m = window.__uatMap.map, f = m.getFilter("fua-hatch"); return { n: Array.isArray(f?.[2]?.[1]) ? f[2][1].length : 0, hatch: m.getPaintProperty("fua-hatch", "fill-opacity"), line: m.getPaintProperty("fua-line", "line-opacity") }; });
  const at = async (code, step) => { await p.evaluate(([c, s]) => { location.hash = `#/?siruta=${c}&step=${s}`; }, [code, step]); await selected(p, code); await p.waitForFunction((s) => window.__uatMap.state().step === s, step); };
  await at("54975", 4);
  const side = await p.evaluate(() => ({ title: document.querySelector(".ring-chart-title").textContent, cls: [...document.querySelectorAll(".ring-multiples .mult-urb")].map((x) => x.textContent),
    head: [...document.querySelectorAll(".ring-alt thead th")].map((x) => x.textContent), size: Math.min(...[...document.querySelectorAll(".ring-multiples span")].map((x) => parseFloat(getComputedStyle(x).fontSize))) }));
  check("step 4 gives each neighbor its class, labeled Eurostat degree of urbanisation, 2024, at 11 px or more",
    side.title.endsWith("Eurostat degree of urbanisation, 2024") && side.cls.length === 7 && side.cls.every((c) => ["city", "town or suburb", "rural area"].includes(c)) && side.cls.includes("town or suburb") && side.size >= 11, JSON.stringify(side));
  check("the table has the degree of urbanisation and the functional urban area", side.head.some((h) => h.startsWith("Eurostat degree of urbanisation, 2024")) && side.head.some((h) => h.startsWith("Functional urban area (Eurostat, 2024)")), side.head.join(" | "));
  const off = await fuaState();
  await at("54975", 5);
  const own = await fuaState(), ownText = await txt(p, "#ring-step-text");
  check("the functional urban area is hidden before its step and drawn as a hatch in it (Cluj-Napoca: 49 units around the city)", off.hatch === 0 && off.line === 0 && own.n === 49 && own.hatch === 0.5 && own.line === 1, JSON.stringify([off, own]));
  check("step 5 for a center: 50 units, how many neighbors are in, and that it is not a count of commuters",
    (await txt(p, "#ring-step-title")) === "The functional urban area" && ownText.startsWith("Cluj-Napoca is also the center of a functional urban area of 50 units") && ownText.includes("at least 15% of employed residents") && /\d of the 7 direct neighbors are in it|All 7 direct neighbors are in it/.test(ownText) && ownText.endsWith("It is not a count of commuters.") && (await txt(p, ".ring-figure")).startsWith("50"), ownText);
  await at("57706", 5);
  check("step 5 for a unit of the commuting zone names the city of its area", (await txt(p, "#ring-step-text")).startsWith("Florești is part of the functional urban area of Cluj-Napoca, which has 50 units") && (await fuaState()).n === 49, await txt(p, "#ring-step-text"));
  await at("83464", 5);
  check("step 5 for a unit outside every area says so plainly and draws no hatch", (await txt(p, "#ring-step-text")).startsWith("Bălan is in none of the 32 functional urban areas") && (await fuaState()).n === 0 && (await p.isHidden(".ring-figure")), await txt(p, "#ring-step-text"));
  await at("179141", 5);
  const sec = await p.evaluate(() => [...document.querySelectorAll(".ring-alt tbody tr")].filter((r) => r.querySelector("th").textContent.includes("Sectorul")).map((r) => r.textContent));
  check("a sector says Eurostat lists Bucharest only as a whole, and sector rows are not classified", (await txt(p, "#ring-step-text")).startsWith("Eurostat lists Bucharest only as a whole, so București Sectorul 1 has no row of its own.") && sec.length > 0 && sec.every((r) => r.includes("not classified")) && (await txt(p, ".ring-alt")).includes("Eurostat degree of urbanisation, 2024: not classified."), await txt(p, "#ring-step-text"));
  await at("179132", 5);
  check("Bucharest as a whole is the center of its area of 255 units, hatched outside the six sectors", (await txt(p, "#ring-step-text")).startsWith("București is also the center of a functional urban area of 255 units") && (await fuaState()).n === 254, JSON.stringify(await fuaState()));
  await p.evaluate(() => { location.hash = "#/?siruta=54975&step=8"; });
  await selected(p, "54975");
  await p.waitForFunction(() => window.__uatMap.state().step === 8);
  check("the last step offers three other places and one line about the next edition", (await p.$$eval(".ring-try a", (a) => a.length)) === 3 && (await p.isVisible(".ring-coming")) && (await txt(p, ".ring-coming")).startsWith("Coming in the next edition"));
  await done(p, "special units run");
}

// ---- 10. the bar chart of step 3: every label fits, nothing is shortened (1280 and 360 px, both languages) ----
for (const [width, lang] of [[1280, "en"], [360, "ro"]]) {
  const p = await open({ viewport: { width, height: 800 }, reducedMotion: "reduce" }, "#/?siruta=155243&step=3", lang);
  const bad = [];
  for (const code of ["155243", "54975", "95060", "145499", "179132", "179141", "60482", "83464"]) {
    await p.evaluate((c) => { location.hash = `#/?siruta=${c}&step=3`; }, code);
    await selected(p, code);
    await p.waitForFunction(() => window.__uatMap.state().step === 3 && document.querySelector("svg.ring-bars"));
    const r = await p.evaluate(() => {
      const svg = document.querySelector("svg.ring-bars"), b = svg.getBoundingClientRect(), zone = document.querySelector(".ring-chartzone").getBoundingClientRect();
      const out = [...svg.querySelectorAll("text")].filter((t) => { const q = t.getBoundingClientRect(); return q.left < b.left - 0.5 || q.right > b.right + 0.5 || q.top < b.top - 0.5 || q.bottom > b.bottom + 0.5; }).map((t) => t.textContent);
      const names = [...document.querySelectorAll(".ring-alt tbody tr")].filter((tr) => tr.children[5].textContent !== "0.000" && tr.children[5].textContent !== "0,000").map((tr) => tr.children[0].textContent);
      const drawn = [...svg.querySelectorAll("tspan.nm")].map((s) => s.textContent);
      const kms = [...svg.querySelectorAll("rect")].map((r) => r.getBoundingClientRect().width);
      const fs = Math.min(...[...svg.querySelectorAll("text")].map((t) => parseFloat(getComputedStyle(t).fontSize) * (b.width / svg.viewBox.baseVal.width)));
      return { out, missing: names.filter((x) => !drawn.includes(x)), order: drawn.join("|") === names.join("|") && kms.every((w, i) => !i || w <= kms[i - 1] + 0.01), fs, wide: b.right > zone.right + 0.5 || b.left < zone.left - 0.5, over: document.documentElement.scrollWidth - innerWidth };
    });
    if (r.out.length || r.missing.length || !r.order || r.fs < 11 || r.wide || r.over > 1) bad.push(`${code}: ${JSON.stringify(r)}`);
  }
  check(`bar chart at ${width} px (${lang}): bars sorted by km, all labels inside the chart, full names, at least 11 px`, !bad.length, bad.join(" | "));
  await done(p, `chart run ${width}`);
}

// ---- 11. 360 px: no horizontal scroll on any step, text below the map, five names at most ----
{
  const p = await open({ viewport: { width: 360, height: 740 }, reducedMotion: "reduce" }, "#/?siruta=145499&step=0", "ro");
  await selected(p, "145499");
  const bad = [];
  for (const code of ["145499", "179132"]) {
    await p.evaluate((c) => { location.hash = `#/?siruta=${c}&step=0`; }, code);
    await selected(p, code);
    for (let i = 0; i < 9; i++) {
      const r = await p.evaluate(() => {
        const map = document.querySelector("#map").getBoundingClientRect(), story = document.querySelector(".ring-story").getBoundingClientRect();
        return { over: document.documentElement.scrollWidth - innerWidth, below: story.top >= map.bottom - 1, names: [...document.querySelectorAll(".ring-name")].filter((n) => n.style.visibility !== "hidden").length,
          share: map.height / innerHeight, fig: getComputedStyle(document.querySelector(".ring-figure")).display, bar: new Set([".ring-prev", ".ring-play", ".ring-next", ".ring-counter"].map((s) => Math.round(document.querySelector(s).getBoundingClientRect().top + document.querySelector(s).getBoundingClientRect().height / 2))).size };
      });
      if (r.over > 1 || !r.below || r.names > 5 || r.share < 0.55 || r.share > 0.6 || r.fig !== "none" || r.bar !== 1) bad.push(`${code} step ${i}: ${JSON.stringify(r)}`);
      await p.click(".ring-next");
    }
  }
  check("360 px: no horizontal scroll, the step text below the map, at most five names, the map 55 to 60 % of the height, the controls on one row", !bad.length, bad.slice(0, 4).join(" | "));
  const sizes = await p.$$eval(".ring-bar button", (b) => b.filter((x) => x.offsetParent).map((x) => Math.min(x.offsetWidth, x.offsetHeight)));
  check("360 px: every control is at least 36 px", sizes.length >= 3 && sizes.every((s) => s >= 36), sizes.join(" "));
  await done(p, "360 px run");
}

// ---- 12. names of the units: a MapLibre symbol layer, density by zoom under a cap per band ----
// Caps (names rendered in the map view; desktop 1280 x 900 / phone 360 x 740), adapted from the campaign guide
// (labels.maxPerStep) to an explorer of 3,186 units: country view (zoom < 7.5) 30 / 12, region (7.5 to 9.5) 45 / 20,
// county and closer (9.5 and up) 45 / 25.
const lum = (hex) => { const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)); return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]; };
const contrast = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((m, k) => k - m); return (x + 0.05) / (y + 0.05); };
const CAPS = { desktop: [30, 45, 45], phone: [12, 20, 25] };
const band = (z) => (z < 7.5 ? 0 : z < 9.5 ? 1 : 2);
// the names placed by MapLibre once the tiles and the placement have settled
const names = (p) => p.evaluate(async () => {
  const m = window.__uatMap.map; let last = "", same = 0;
  for (let i = 0; i < 80 && same < 3; i++) { await new Promise((r) => setTimeout(r, 300)); const k = m.areTilesLoaded() ? window.__uatMap.names().map((x) => x.code).sort().join() : "?"; same = k === last ? same + 1 : 0; last = k; }
  return { z: m.getZoom(), list: window.__uatMap.names() };
});
const jump = (p, center, zoom) => p.evaluate(([c, z]) => window.__uatMap.map.jumpTo({ center: c, zoom: z }), [center, zoom]);
for (const theme of ["light", "dark"]) {
  const p = await open({ reducedMotion: "reduce", colorScheme: theme }, "#/", "ro");
  const start = await names(p);
  const munis = start.list.filter((x) => x.rank <= 2);
  check(`${theme}: at the start zoom (${start.z.toFixed(1)}) at least 15 municipality names, Bucharest first in priority, with diacritics, and no commune`,
    munis.length >= 15 && start.list.every((x) => x.rank <= 2) && ["București", "Iași", "Timișoara"].every((n) => start.list.some((x) => x.name === n)), `${start.list.length}: ${start.list.map((x) => x.name).join(", ")}`);
  const counts = [], over = [];
  for (const [c, z] of [[null, null], [[24.8, 45.9], 7], [[24.5, 46], 8], [[23.6, 46.77], 9], [[23.6, 46.77], 9.6], [[23.6, 46.77], 10.5], [[26.1, 44.43], 11], [[21.9, 47.05], 11.5]]) {
    if (c) await jump(p, c, z);
    const r = await names(p);
    counts.push(`z${r.z.toFixed(1)}:${r.list.length}`);
    if (r.list.length > CAPS.desktop[band(r.z)]) over.push(`z${r.z.toFixed(1)} ${r.list.length} > ${CAPS.desktop[band(r.z)]}`);
  }
  check(`${theme}: the names rendered stay under the cap of every zoom band (30, 45, 45)`, !over.length, `${counts.join(" ")} ${over.join(" ")}`);
  if (theme === "light") console.log(`     names in view, 1280 px: ${counts.join(", ")}`);
  await jump(p, [23.6, 46.77], 10.2);
  const cluj = await names(p);
  check(`${theme}: zoomed on Cluj (10.2) the communes appear too`, cluj.list.some((x) => x.rank === 4) && cluj.list.some((x) => x.name === "Cluj-Napoca"), cluj.list.map((x) => x.name).join(", "));
  await jump(p, [24.1, 46.77], 10.2);
  const moved = await names(p), a = new Set(cluj.list.map((x) => x.code)), b = new Set(moved.list.map((x) => x.code));
  check(`${theme}: after a pan the set of names changes`, [...b].some((c) => !a.has(c)) && [...a].some((c) => !b.has(c)), `${a.size} -> ${b.size}`);
  // P1 and contrast: the names are ink or muted (never a data color) on a halo of the map paper, 4.5:1 or more
  const col = await p.evaluate(() => {
    const m = window.__uatMap.map, cs = getComputedStyle(document.querySelector(".ring")), v = (k) => cs.getPropertyValue(k).trim();
    return { ink: v("--ring-ink"), muted: v("--ring-muted"), paper: v("--ring-paper"), data: [v("--ring-city"), v("--ring-near"), v("--ring-far")],
      text: ["names-0", "names-1", "names-2", "names-3", "names-4", "names-sel"].map((l) => m.getPaintProperty(l, "text-color")), halo: ["names-1", "names-4"].map((l) => m.getPaintProperty(l, "text-halo-color")) };
  });
  check(`${theme}: names in ink or muted on a paper halo, never a data color, contrast 4.5:1 or more`,
    col.text.every((c) => c === col.ink || c === col.muted) && col.text.every((c) => !col.data.includes(c)) && col.halo.every((h) => h === col.paper) && contrast(col.ink, col.paper) >= 4.5 && contrast(col.muted, col.paper) >= 4.5,
    `${JSON.stringify(col)} ink ${contrast(col.ink, col.paper).toFixed(1)}:1 muted ${contrast(col.muted, col.paper).toFixed(1)}:1`);
  if (theme === "light") {
    // a click on a name picks the unit under it
    await p.evaluate(() => window.__uatMap.map.getCanvas().scrollIntoView({ block: "center" })); // the click must land inside the window
    await jump(p, [27.4, 47.2], 8.2);
    await names(p);
    const iasi = await p.evaluate(() => { const m = window.__uatMap.map, c = m.getCanvas().getBoundingClientRect(), q = m.project(window.__uatMap.labelAt("95060")); return { x: c.left + q.x, y: c.top + q.y }; });
    await p.mouse.click(iasi.x, iasi.y);
    await selected(p, "95060");
    // the picked unit and its neighbors: one name each (the neighbors' names are the step labels; the layer only
    // keeps their place, invisible), and the base turns muted
    await p.evaluate(() => { location.hash = "#/?siruta=54975&step=2"; });
    await selected(p, "54975");
    const sel = await names(p);
    const dom = await p.$$eval(".ring-name", (n) => n.map((x) => x.textContent));
    const visible = sel.list.filter((x) => x.layer !== "names-ring");
    const dupe = visible.filter((x) => dom.includes(x.name)).map((x) => x.name), counts2 = new Map();
    for (const x of visible) counts2.set(x.name, (counts2.get(x.name) || 0) + 1);
    check("light: no unit is named twice, the picked unit once in its own layer, no neighbor both as a step label and as a map name",
      !dupe.length && [...counts2.values()].every((k) => k === 1) && visible.filter((x) => x.name === "Cluj-Napoca").length === 1 && visible.find((x) => x.name === "Cluj-Napoca").layer === "names-sel", `${dupe.join(", ")} ${visible.map((x) => `${x.name}/${x.layer}`).join(", ")}`);
    check("light: with a unit picked the base names are muted (the picked unit and its neighbors stay ink)",
      (await p.evaluate(() => window.__uatMap.map.getPaintProperty("names-1", "text-color"))) === col.muted);
  }
  await done(p, `names ${theme}`);
}
{
  // a phone shows each class later, and fewer names
  const p = await open({ viewport: { width: 360, height: 740 }, reducedMotion: "reduce" }, "#/", "ro");
  const counts = [], over = [];
  for (const [c, z] of [[null, null], [[24.5, 46], 8], [[23.1, 47.2], 10], [[23.1, 47.2], 11], [[26.1, 44.43], 11.5]]) {
    if (c) await jump(p, c, z);
    const r = await names(p);
    counts.push(`z${r.z.toFixed(1)}:${r.list.length}${r.list.some((x) => x.rank === 4) ? "c" : ""}`);
    if (r.list.length > CAPS.phone[band(r.z)]) over.push(`z${r.z.toFixed(1)} ${r.list.length} > ${CAPS.phone[band(r.z)]}`);
  }
  console.log(`     names in view, 360 px: ${counts.join(", ")} (c = communes shown)`);
  check("360 px: names under the phone caps (12, 20, 25); no commune at zoom 8, communes at 10 (from 9.2 on a phone since 14 Dec; Sălaj)", !over.length && !counts[1].endsWith("c") && counts[2].endsWith("c"), `${counts.join(" ")} ${over.join(" ")}`);
  await done(p, "names on a phone");
}

// ---- 13. legend, chart dek, keyboard help, scale bar, and the text that fills its row ----
{
  const p = await open({ reducedMotion: "reduce" }, "#/?siruta=54975&step=2");
  await selected(p, "54975");
  const keysOf = () => p.$$eval(".ring-legend .ring-key", (k) => k.map((x) => x.className.replace("ring-key ring-key-", "")).join(" "));
  const at = async (step) => { await p.evaluate((s) => { location.hash = `#/?siruta=54975&step=${s}`; }, step); await p.waitForFunction((s) => window.__uatMap.state().step === s, step); return keysOf(); };
  const k = { 0: await at(0), 2: await at(2), 3: await at(3), 5: await at(5), 6: await at(6), 7: await at(7) };
  check("the legend lists exactly what each step draws", k[0] === "city" && k[2] === "city bands border" && k[3] === "city bands border" && k[5] === "city bands border fua" && k[6] === "city bands border hl" && k[7] === "city bands border county", JSON.stringify(k));
  await at(3);
  const chart = await p.evaluate(() => ({ dek: document.querySelector(".ring-chart-dek")?.textContent ?? "", font: Math.min(...[...document.querySelectorAll(".ring-legend li, .ring-chart-dek")].map((x) => parseFloat(getComputedStyle(x).fontSize))),
    zones: [...document.querySelectorAll(".ring-zone")].filter((z) => !z.hidden).length, scale: document.querySelector(".maplibregl-ctrl-scale")?.textContent ?? "" }));
  check("the bar chart has a dek with unit and source; legend and dek are 11 px or more; still three text zones; the map has a scale bar",
    chart.dek.includes("km") && chart.dek.includes("ANCPI 2026-07-09") && chart.font >= 11 && chart.zones === 3 && /\d+\s?k?m/.test(chart.scale), JSON.stringify(chart));
  const keys = await p.evaluate(() => { const d = document.querySelector("details.ring-keys"); return { open: d.open, rows: d.querySelectorAll("dt").length, wall: !!document.querySelector(".ring > p.note:not([role])") }; });
  await p.focus("details.ring-keys summary"); await p.keyboard.press("Enter");
  check("keyboard help is a closed disclosure with five short rows, opened from the keyboard", !keys.open && keys.rows === 5 && !keys.wall && (await p.$eval("details.ring-keys", (d) => d.open)), JSON.stringify(keys));
  const row = await p.evaluate(() => { const r = (s) => document.querySelector(s).getBoundingClientRect(); const h = r(".ring-head"), i = r(".ring-intro"), s = r(".ring-search"), w = r(".ring-wrap");
    return { side: s.left >= i.right && s.top < i.bottom, fill: Math.abs(s.right - w.right) <= 2 && Math.abs(i.left - w.left) <= 2, measure: i.width / parseFloat(getComputedStyle(document.querySelector(".ring-intro")).fontSize) }; });
  check("1280 px: the intro and the search share one row that ends where the map ends; the intro is at most 70 characters wide", row.side && row.fill && row.measure <= 41, JSON.stringify(row));
  await p.setViewportSize({ width: 800, height: 800 });
  await p.waitForTimeout(200);
  const narrow = await p.evaluate(() => { const r = (s) => document.querySelector(s).getBoundingClientRect(); return { stacked: r(".ring-search").top >= r(".ring-intro").bottom - 1, over: document.documentElement.scrollWidth - innerWidth }; });
  check("under 1000 px the intro and the search stack, without horizontal scroll", narrow.stacked && narrow.over <= 1, JSON.stringify(narrow));
  await done(p, "legend and layout run");
}
await browser.close();
console.log(`${n} checks, ${fails} failed`);
process.exit(fails ? 1 : 0);
