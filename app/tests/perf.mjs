// Performance check of the home map with the CPU slowed 4 times (Chrome DevTools Protocol), as a stand-in for a weak
// laptop: the time to build a ring and the frame times while the story plays. No screenshots.
// Budgets: buildRing p95 under 400 ms at CPU x4, Play at 30 frames per second or more (median frame 33.4 ms or less).
// Usage (repository root served over HTTP first):
//   PLAYWRIGHT=/path/to/node_modules/playwright node app/tests/perf.mjs http://127.0.0.1:8765/app/          3 cities
//   ... perf.mjs http://127.0.0.1:8765/app/ --all     also builds the ring of every unit in the browser (unslowed)
// The headless browser draws WebGL in software, so the frame times here are slower than on a real GPU.
const { chromium } = await import(process.env.PLAYWRIGHT || "playwright");
const base = process.argv[2] || "http://127.0.0.1:8765/app/";
const all = process.argv.includes("--all");
const RATE = 4;
const browser = await chromium.launch({ executablePath: process.env.CHROME_BIN || undefined, args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
const page = await ctx.newPage();
const cdp = await ctx.newCDPSession(page);
const q = (v, p) => v[Math.min(v.length - 1, Math.floor(v.length * p))];
let fails = 0;
const check = (name, ok, detail) => { if (!ok) fails++; console.log(ok ? "OK  " : "FAIL", name, detail); };

await page.goto(`${base}?lang=en#/`, { waitUntil: "networkidle" });
await page.waitForFunction(() => !!window.__uatMap, null, { timeout: 60000 });

// ---- buildRing on the main thread, CPU x4: every tenth unit plus the slowest known ones ----
await cdp.send("Emulation.setCPUThrottlingRate", { rate: RATE });
const built = await page.evaluate(async () => {
  const codes = (await (await fetch("../data/cc-by-4.0/uat.csv")).text()).trim().split("\n").slice(1).map((l) => l.split(",")[0]);
  const pick = [...codes.filter((_, i) => i % 10 === 0), "179132", "54975", "155243", "95060", "145499"];
  return pick.map((c) => { const t = performance.now(); window.__uatMap.build(c); return performance.now() - t; }).sort((a, b) => a - b);
});
check(`buildRing at CPU x${RATE}, ${built.length} units: p95 under 400 ms`, q(built, 0.95) < 400,
  `median ${q(built, 0.5).toFixed(0)} ms, p95 ${q(built, 0.95).toFixed(0)} ms, max ${built.at(-1).toFixed(0)} ms`);

// ---- Play, CPU x4: frame times over the animated steps 0 to 3 ----
for (const code of ["54975", "155243", "145499"]) {
  await page.evaluate((c) => { location.hash = `#/?siruta=${c}`; }, code);
  await page.waitForFunction((c) => window.__uatMap.state().code === c && window.__uatMap.state().playing, code, { timeout: 30000 });
  const r = await page.evaluate(() => new Promise((res) => {
    const dts = []; let last = 0;
    const tick = (ts) => {
      const s = window.__uatMap.state();
      if (last) dts.push(ts - last);
      last = ts;
      if (s.step >= 4 || !s.playing) res({ dts, whole: s.whole, n: s.n, ms: s.ms, worker: s.worker }); else requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }));
  const v = r.dts.sort((a, b) => a - b), mean = v.reduce((a, b) => a + b, 0) / v.length;
  check(`Play at CPU x${RATE}, ${code} (${r.n} neighbors): 30 fps or more`, q(v, 0.5) <= 33.4,
    `${(1000 / mean).toFixed(0)} fps on average, frame median ${q(v, 0.5).toFixed(1)} ms, p95 ${q(v, 0.95).toFixed(1)} ms, max ${v.at(-1).toFixed(0)} ms, over 40 ms: ${(100 * v.filter((x) => x > 40).length / v.length).toFixed(1)} % of ${v.length} frames; ring built in the ${r.worker ? "worker" : "page"} in ${r.ms} ms; slow-device mode ${r.whole ? "ON" : "off"}`);
}
await cdp.send("Emulation.setCPUThrottlingRate", { rate: 1 });

// ---- every unit, unslowed ----
if (all) {
  const r = await page.evaluate(async () => {
    const codes = (await (await fetch("../data/cc-by-4.0/uat.csv")).text()).trim().split("\n").slice(1).map((l) => l.split(",")[0]);
    const ms = [], bad = [];
    for (const c of [...codes, "179132"]) {
      try { const t = performance.now(), o = window.__uatMap.build(c); ms.push(performance.now() - t); if (!o.neighbors.length || o.neighbors.some((n) => !n.lines.length || !n.bandsDrawn)) bad.push(c); } catch (e) { bad.push(`${c}: ${e.message}`); }
    }
    return { ms: ms.sort((a, b) => a - b), bad };
  });
  check("buildRing in the browser for all 3,186 units and Bucharest: no exception, every neighbor with a border and a band", r.ms.length === 3187 && !r.bad.length,
    `${r.ms.length} built, median ${q(r.ms, 0.5).toFixed(0)} ms, p95 ${q(r.ms, 0.95).toFixed(0)} ms, max ${r.ms.at(-1).toFixed(0)} ms ${r.bad.slice(0, 5).join(" ")}`);
}
await browser.close();
process.exit(fails ? 1 : 0);
