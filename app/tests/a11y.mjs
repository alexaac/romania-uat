// Accessibility and load check: every view, EN and RO, desktop and 360 px wide, light and dark theme, with axe-core
// (WCAG 2.2 A/AA), and the map stories (story.html: both stories and the story of another commune). The home map is checked empty, after a search, on six deep links, on four links to the layers
// Travel times and Communes below the line (14 Dec 2026), and through the old
// #/neighbors address. No screenshots. THEME=light or THEME=dark runs one theme only. Usage (repository root served over HTTP first, e.g. python3 -m http.server 8765):
//   CHROME_BIN=/path/to/chrome (optional) PLAYWRIGHT=/path/to/node_modules/playwright AXE=/path/to/axe-core/axe.min.js node app/tests/a11y.mjs http://127.0.0.1:8765/app/
import fs from "node:fs";
import { createRequire } from "node:module";
const { chromium } = process.env.PLAYWRIGHT ? createRequire(import.meta.url)(process.env.PLAYWRIGHT) : await import("playwright");
const axeSrc = fs.readFileSync(process.env.AXE || "node_modules/axe-core/axe.min.js", "utf8");
const base = process.argv[2] || "http://127.0.0.1:8765/app/";
const routes = ["", "stories", "?siruta=155243&step=2", "?siruta=54975&step=3", "?siruta=179132&step=4", "?siruta=179132&step=7", "?siruta=57706&step=5", "?siruta=83464&step=5", "?siruta=100521&step=8", "neighbors?siruta=54975", "?siruta=999999", "?layer=travel&siruta=62538", "?layer=travel&target=cj&siruta=159767", "?layer=threshold&t=2500&siruta=57449", "?layer=threshold&siruta=54975",
  "charts", "county", "bucharest", "changes", "seats", "join", "lookup", "downloads", "credits"];
// On the home map: wait for the city of the address, then for the overview below the map.
const mapReady = async (p, r) => {
  const q = new URLSearchParams(r.split("?")[1] || ""), code = q.get("siruta");
  // a layer other than Population (14 Dec 2026): wait for its unit and its card
  if (q.get("layer")) await p.waitForFunction((c) => window.__uatMap?.layer().sel === c && document.querySelector(".ring-layerzone .tt-legend") && !/Loading|încarcă/.test(document.querySelector("#ring-step-text").textContent), code, { timeout: 60000 });
  else if (code && code !== "999999") await p.waitForFunction((c) => window.__uatMap?.state().code === c, code, { timeout: 30000 });
  await p.waitForSelector(".ring-overview .cards", { timeout: 30000 });
};
const actions = {
  "": async (p) => { await p.fill("#map-pick", "54975"); await p.keyboard.press("ArrowDown"); await p.keyboard.press("Enter"); await p.waitForSelector(".ring-alt table"); await p.click(".ring-next"); },
  lookup: async (p) => { await p.fill("#lk-pick", "179132"); await p.keyboard.press("Enter"); await p.waitForSelector("dl.card"); },
  // the choice dialog of a click in Bucharest, left open for axe
  "?siruta=179132&step=7": async (p) => {
    const pt = await p.evaluate(() => { const m = window.__uatMap.map; m.getCanvas().scrollIntoView({ block: "center" }); const c = m.getCanvas().getBoundingClientRect(); m.jumpTo({ center: [26.1, 44.43], zoom: 10 }); const q = m.project([26.17, 44.43]); return { x: c.left + q.x, y: c.top + q.y }; });
    await p.mouse.click(pt.x, pt.y);
    await p.waitForSelector(".ring-choose:not([hidden])", { timeout: 5000 });
  },
  join: async (p) => { await p.click("text=/^(Match|Potrivește)$/"); await p.waitForSelector("[role=status]"); },
};
const browser = await chromium.launch({ executablePath: process.env.CHROME_BIN || undefined, args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
let total = 0, problems = 0;
const themes = process.env.THEME ? [process.env.THEME] : process.env.DARK ? ["dark"] : ["light", "dark"];
for (const theme of themes) for (const lang of ["en", "ro"]) {
  for (const vp of [{ width: 1280, height: 900 }, { width: 360, height: 740 }]) {
    const ctx = await browser.newContext({ viewport: vp, reducedMotion: "reduce", colorScheme: theme });
    for (const r of routes) {
      const page = await ctx.newPage();
      const errors = [];
      page.on("pageerror", (e) => errors.push(`pageerror: ${e.message}`));
      page.on("console", (m) => { if (m.type() === "error") errors.push(`console: ${m.text()}`); });
      page.on("response", (res) => { if (res.status() >= 400 && !res.url().endsWith("favicon.ico")) errors.push(`HTTP ${res.status()} ${res.url()}`); });
      await page.goto(`${base}?lang=${lang}#/${r}`, { waitUntil: "networkidle" });
      await page.waitForFunction(() => document.querySelector("main h1") && !document.querySelector("main [role=status]")?.textContent.match(/Loading|încarcă/), null, { timeout: 60000 }).catch(() => errors.push("timeout waiting for view"));
      const isMap = r === "" || r.startsWith("?") || r.startsWith("neighbors");
      if (isMap) await mapReady(page, r).catch((e) => errors.push(`map: ${e.message}`));
      if (actions[r]) await actions[r](page).catch((e) => errors.push(`action: ${e.message}`));
      if (await page.$("main [role=alert]")) errors.push("view shows a load error");
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      if (overflow > 1) errors.push(`horizontal overflow ${overflow}px`);
      await page.addScriptTag({ content: axeSrc });
      const res = await page.evaluate(async () => await window.axe.run(document, {
        runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"] } }));
      const v = res.violations.map((x) => `${x.id} (${x.impact}, ${x.nodes.length}): ${x.nodes.slice(0, 2).map((n) => n.target.join(" ")).join(" | ")}`);
      total++;
      const ok = !v.length && !errors.length;
      if (!ok) problems++;
      console.log(`${ok ? "OK  " : "FAIL"} ${theme} ${lang} ${vp.width}px #/${r} axe violations ${v.length}, passes ${res.passes.length}`);
      for (const x of [...v, ...errors]) console.log("     ", x);
      await page.close();
    }
    await ctx.close();
  }
}
// the map stories (story.html): both stories, the story of another commune, in the same themes, languages and widths
for (const theme of themes) for (const lang of ["en", "ro"]) for (const vp of [{ width: 1280, height: 900 }, { width: 360, height: 740 }]) {
  const ctx = await browser.newContext({ viewport: vp, reducedMotion: "reduce", colorScheme: theme });
  for (const q of ["id=below-the-line", "id=commune", "id=commune&siruta=88216"]) {
    const page = await ctx.newPage();
    const errors = [];
    page.on("pageerror", (e) => errors.push(`pageerror: ${e.message}`));
    page.on("console", (m) => { if (m.type() === "error") errors.push(`console: ${m.text()}`); });
    page.on("response", (res) => { if (res.status() >= 400 && !res.url().endsWith("favicon.ico")) errors.push(`HTTP ${res.status()} ${res.url()}`); });
    await page.goto(`${base}story.html?${q}&lang=${lang}`, { waitUntil: "networkidle" });
    await page.waitForFunction(() => !!window.__storyPlayer && document.querySelector(".play-card.is-active") && document.querySelector(".ex-legend"), null, { timeout: 60000 }).catch(() => errors.push("timeout waiting for the story"));
    if (await page.$("#load-error")) errors.push("the story shows a load error");
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    if (overflow > 1) errors.push(`horizontal overflow ${overflow}px`);
    await page.addScriptTag({ content: axeSrc });
    const res = await page.evaluate(async () => await window.axe.run(document, {
      runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"] } }));
    const v = res.violations.map((x) => `${x.id} (${x.impact}, ${x.nodes.length}): ${x.nodes.slice(0, 2).map((n) => n.target.join(" ")).join(" | ")}`);
    total++;
    const ok = !v.length && !errors.length;
    if (!ok) problems++;
    console.log(`${ok ? "OK  " : "FAIL"} ${theme} ${lang} ${vp.width}px story.html?${q} axe violations ${v.length}, passes ${res.passes.length}`);
    for (const x of [...v, ...errors]) console.log("     ", x);
    await page.close();
  }
  await ctx.close();
}
await browser.close();
console.log(`${total} page checks, ${problems} with problems`);
process.exit(problems ? 1 : 0);
