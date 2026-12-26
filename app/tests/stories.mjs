// Gate for #/stories (the cards) and story.html (the story on the whole page, the map stories examples' page): every
// story of stories/index.json loads and validates; a card per story opens it; the page is the examples' (its panel, its
// "Layers and legend" box), with the steps as cards (the text alternative), the dots, the tour and one Play (the Video),
// in the page's language; a dot and the keyboard move the step; a hand scroll moves it too; Play opens the Video and
// Escape closes it; the highlights come from story.json; the legend draws lines as lines, areas as squares; the circles
// keep one size and the legend has their radii; the commune story fills every placeholder and links to the explorer's
// layer; a short table stops the story; under 600 px the panel is a sheet; no recording code; no console error.
// Usage (repository root served over HTTP first): node app/tests/stories.mjs http://127.0.0.1:8765/app/
import { createRequire } from "node:module";
const { chromium } = process.env.PLAYWRIGHT ? createRequire(import.meta.url)(process.env.PLAYWRIGHT) : await import("playwright");
const base = process.argv[2] || "http://127.0.0.1:8765/app/";
const browser = await chromium.launch({ executablePath: process.env.CHROME_BIN || undefined, args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
let ok = 0, fail = 0;
const check = (c, m) => { if (c) { ok++; console.log("OK  ", m); } else { fail++; console.log("FAIL", m); } };
const watch = (p) => { const e = []; p.on("pageerror", (x) => e.push(String(x))); p.on("console", (m) => { if (m.type() === "error") e.push(m.text()); }); return e; };

const index = await (await fetch(new URL("../stories/index.json", base))).json();
for (const lang of ["en", "ro"]) {
  const p = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  const errors = watch(p);
  await p.goto(`${base}?lang=${lang}#/stories`, { waitUntil: "load" });
  await p.waitForSelector(".story-card h2 a", { timeout: 60000 });
  const hrefs = await p.locator(".story-card h2 a").evaluateAll((as) => as.map((a) => a.getAttribute("href")));
  check(hrefs.length === index.stories.length && index.stories.every((s, k) => hrefs[k] === `story.html?id=${s.id}&lang=${lang}`), `${lang}: one card per story of stories/index.json, each opening its own page (${hrefs.join(", ")})`);
  check(await p.locator(".made-with a[href*='maplibre-story']").count() === 1, `${lang}: "Made with MapTheClouds Map Stories" with the player's link`);
  check(errors.length === 0, `${lang}: the tab without errors${errors.length ? " (" + errors[0].slice(0, 120) + ")" : ""}`);
  await p.close();
}

// the step the page shows: the card marked as current
const current = (p) => p.evaluate(() => [...document.querySelectorAll(".play-card")].findIndex((c) => c.getAttribute("aria-current") === "step"));
const ready = (p) => p.waitForFunction(() => !!window.__storyPlayer && document.querySelector(".play-card.is-active") && document.querySelector(".ex-legend"), null, { timeout: 60000 });
for (const lang of ["en", "ro"]) {
  const p = await browser.newPage({ viewport: { width: 1280, height: 900 }, reducedMotion: "reduce" });
  const errors = watch(p);
  await p.goto(`${base}story.html?id=below-the-line&lang=${lang}`, { waitUntil: "load" });
  await ready(p);
  // the page is the map stories examples' own (openStoryPage of the vendored library): its panel, its legend box
  check(await p.evaluate(() => !!document.querySelector(".play-story .play-head") && !!document.querySelector("details.ex-legend") && !document.querySelector(".uat-legend")), `${lang}: the examples' page: the story panel and the "Layers and legend" box (.ex-legend), no box of its own`);
  check(await p.locator("details.ex-legend summary").textContent() === (lang === "ro" ? "Straturi și legendă" : "Layers and legend"), `${lang}: the box is "${lang === "ro" ? "Straturi și legendă" : "Layers and legend"}"`);
  check(await p.locator(".play-card").count() === 6, `${lang}: six step cards (the text of the story)`);
  check(await p.locator(".play-dots button").count() === 6, `${lang}: six dots`);
  check(await current(p) === 0, `${lang}: the first card is the current step`);
  // one Play: the Video's, where the examples have it (after the arrows); the tour is "Tour"; "The story of" shows a story
  const btn = await p.evaluate(() => ({
    video: [...document.querySelectorAll(".play-video")].map((b) => b.textContent.trim()),
    plays: [...document.querySelectorAll("button")].filter((b) => /^(Play|Redă|Pornește)$/.test((b.getAttribute("aria-label") || b.textContent).trim())).length,
    after: document.querySelector(".play-controls .play-video")?.previousElementSibling?.getAttribute("aria-label") || "",
    tour: document.querySelector(".play-controls .play-toggle")?.textContent.trim() || "",
    pick: document.querySelector(".play-pick button[type=submit]")?.textContent.trim() || "", toggle: document.querySelectorAll(".play-pick-toggle").length }));
  check(btn.video.length === 1 && btn.video[0] === (lang === "ro" ? "Redă" : "Play") && btn.plays === 1, `${lang}: one Play button, the Video's (${JSON.stringify(btn.video)}, ${btn.plays} named Play)`);
  check(/^(Next step|Pasul următor)$/.test(btn.after) && btn.tour === (lang === "ro" ? "Tur" : "Tour"), `${lang}: Play after the arrows, the tour named "${btn.tour}", as in the examples`);
  check(btn.pick === (lang === "ro" ? "Arată povestea" : "Show its story") && btn.toggle === 0, `${lang}: "The story of" has "${btn.pick}", not a second Play`);
  await p.keyboard.press("ArrowRight");
  await p.waitForTimeout(600);
  check(await p.evaluate(() => window.__storyPlayer.index) === 1 && await current(p) === 1, `${lang}: the right arrow moves to step 2`);
  await p.locator(".play-dots button").nth(3).click();
  await p.waitForTimeout(900);
  check(await p.evaluate(() => window.__storyPlayer.index) === 3, `${lang}: a dot moves to its step`);
  // the neighbors' outlines come from the story's own layer states (story.json), on the steps of the example
  check(await p.evaluate(() => window.__storyPlayer.map.getLayoutProperty("st-nb-line", "visibility")) === "visible", `${lang}: step 4 shows the neighbors' outlines (its layers in story.json)`);
  // the legend draws a line as a line (the outlines), an area as a square
  const lg = await p.evaluate(() => { const li = [...document.querySelectorAll(".ex-legend .lg-list li")]; const sw = (x) => x.querySelector(".lg-sw")?.getAttribute("style") || "";
    return { lines: li.filter((x) => /border-top:3px solid/.test(sw(x))).length, squares: li.filter((x) => /^background:/.test(sw(x))).length, heads: [...document.querySelectorAll(".ex-legend .lg-head")].map((x) => x.textContent) }; });
  check(lg.lines === 2 && lg.squares === 3, `${lang}: the box shows the two outlines as lines and the three area classes as squares (${lg.lines} lines, ${lg.squares} squares; ${lg.heads.join(" / ")})`);
  await p.keyboard.press("ArrowLeft");
  await p.waitForTimeout(900);
  check(await p.evaluate(() => window.__storyPlayer.index) === 2, `${lang}: the left arrow moves back`);
  check(await p.evaluate(() => window.__storyPlayer.map.getLayoutProperty("st-nb-line", "visibility")) !== "visible", `${lang}: step 3 has no neighbors' outlines`);
  check(await p.locator('.play-card[aria-current="step"]').count() === 1, `${lang}: one card marked as the current step`);
  // credits once: the footer (the map's attribution) names the data, a card does not repeat it
  const cardCredit = await p.evaluate(() => [...document.querySelectorAll(".play-card p:not(.play-source)")].some((x) => /Data: ANCPI|Date: ANCPI/.test(x.textContent)));
  check(!cardCredit, `${lang}: no card repeats the data credit of the footer`);
  check(await p.evaluate(() => /ANCPI/.test(document.querySelector(".maplibregl-ctrl-attrib-inner")?.textContent || "")), `${lang}: the credits are at the foot of the map`);
  // Play: the story as a video over the page, the same steps; Escape brings the story back on the step it was on
  await p.locator(".play-video").click();
  await p.waitForTimeout(500);
  const v = await p.evaluate(() => ({ on: document.documentElement.classList.contains("is-story-video"), shown: !!document.querySelector(".msv:not([hidden])"), playing: window.__storyScene.player.playing }));
  check(v.on && v.shown && v.playing, `${lang}: Play opens the Video and plays it (${JSON.stringify(v)})`);
  await p.keyboard.press("Escape");
  await p.waitForTimeout(500);
  const back = await p.evaluate(() => ({ on: document.documentElement.classList.contains("is-story-video"), shown: !!document.querySelector(".msv:not([hidden])"), playing: window.__storyScene.player.playing }));
  check(!back.on && !back.shown && !back.playing, `${lang}: Escape closes the Video, back in the story (${JSON.stringify(back)})`);
  const lb = await p.locator(".play-list").boundingBox();
  await p.mouse.move(lb.x + lb.width / 2, lb.y + lb.height / 2);
  for (let k = 0; k < 16; k++) { await p.mouse.wheel(0, 500); await p.waitForTimeout(120); }
  await p.waitForTimeout(1500);
  check(await p.evaluate(() => window.__storyPlayer.index) === 5, `${lang}: scrolling the cards by hand moves the step`);
  check(await p.locator("script[src*=record], script[src*=story-record]").count() === 0, `${lang}: no recording code in the page`);
  // the story's top: "The story of" a commune (x-uat.storyOf in story.json) and the link to the layer of the explorer
  check(await p.evaluate(() => !!document.querySelector(".play-head .play-pick")), `${lang}: the page has "The story of" a commune`);
  check(await p.evaluate((l) => !!document.querySelector(`.play-links a[href="index.html?lang=${l}#/?layer=threshold"]`), lang), `${lang}: the story's top links to Communes below the line on the explorer map`);
  check(errors.length === 0, `${lang}: the story page without errors${errors.length ? " (" + errors[0].slice(0, 120) + ")" : ""}`);
  await p.close();
}

// the population circles: one size at every zoom; the legend's circles are the map's own radii (one function,
// circleRadius / circleRadiusExpr of threshold-style.js) for 1,500, 20,000 and 100,000 people
{
  const p = await browser.newPage({ viewport: { width: 1280, height: 900 }, reducedMotion: "reduce" });
  const errors = watch(p);
  await p.goto(`${base}story.html?id=commune&lang=en#step-8`, { waitUntil: "load" });
  await ready(p);
  await p.waitForFunction(() => window.__storyPlayer.index === 7 && document.querySelector(".ex-legend .lg-size circle"), null, { timeout: 30000 }).catch(() => {});
  const r = await p.evaluate(async () => {
    const S = await import("./js/layers/threshold-style.js"), m = window.__storyPlayer.map;
    // the map's expression ["max", min, ["*", k, ["sqrt", ["get", "p"]]]], worked out for a population
    const ev = (e, pop) => (Array.isArray(e) ? (e[0] === "max" ? Math.max(ev(e[1], pop), ev(e[2], pop)) : e[0] === "*" ? ev(e[1], pop) * ev(e[2], pop) : e[0] === "sqrt" ? Math.sqrt(ev(e[1], pop)) : e[0] === "get" ? pop : NaN) : e);
    const legend = () => [...document.querySelectorAll(".ex-legend .lg-size circle")].map((c) => [+c.dataset.pop, +c.getAttribute("r")]);
    const before = legend();
    const paint = ["st-circles", "st-dots"].map((id) => JSON.stringify(m.getPaintProperty(id, "circle-radius")));
    m.jumpTo({ zoom: m.getZoom() + 2 }); await new Promise((res) => setTimeout(res, 300));
    return { before, after: legend(), paint, expr: JSON.stringify(S.circleRadiusExpr(["get", "p"])),
      sizes: [1500, 20000, 100000].map((pop) => ({ pop, js: S.circleRadius(pop), map: ev(S.circleRadiusExpr(["get", "p"]), pop) })), zoomed: [...document.querySelectorAll(".ex-legend .lg-size")].length };
  });
  const same = r.sizes.every((x) => Math.abs(x.js - x.map) < 1e-9 && r.before.some(([pop, rr]) => pop === x.pop && Math.abs(rr - x.js) < 1e-9));
  check(r.before.length === 3 && same, `the legend's circles have the map's radii for 1,500, 20,000 and 100,000 (${r.sizes.map((x) => `${x.pop}: ${x.js.toFixed(2)} px`).join(", ")})`);
  check(r.paint.every((x) => x === r.expr), `both circle layers draw circleRadiusExpr, the legend's function (${r.paint[0]})`);
  check(JSON.stringify(r.before) === JSON.stringify(r.after), "the circles' legend stays the same when the map zooms");
  check(errors.length === 0, `the circles step without errors${errors.length ? " (" + errors[0].slice(0, 120) + ")" : ""}`);
  await p.close();
}

// the story of a commune: the template filled with the commune's own figures, nothing left unfilled
for (const [lang, siruta, name] of [["en", "", null], ["ro", "", null], ["en", "88216", "Bătrâna"], ["ro", "57449", null]]) {
  const p = await browser.newPage({ viewport: { width: 1280, height: 900 }, reducedMotion: "reduce" });
  const errors = watch(p);
  await p.goto(`${base}story.html?id=commune&lang=${lang}${siruta ? `&siruta=${siruta}` : ""}`, { waitUntil: "load" });
  await p.waitForFunction(() => !!window.__storyPlayer && document.querySelector(".play-card.is-active"), null, { timeout: 60000 });
  const n = await p.locator(".play-card").count();
  const text = await p.evaluate(() => [...document.querySelectorAll(".play-card")].map((c) => c.textContent).join(" "));
  check(n === 9, `commune ${lang}${siruta ? " " + siruta : ""}: nine step cards (${n})`);
  check(!/\{[a-zA-Z.]+\}/.test(text), `commune ${lang}${siruta ? " " + siruta : ""}: every {placeholder} filled`);
  if (name) check(text.includes(name), `commune ${lang} ${siruta}: the story is about ${name}`);
  if (siruta) check(await p.evaluate(() => window.__storyPlayer.map.__uat.example) === siruta, `commune ${lang} ${siruta}: the map's example is the chosen commune`);
  const ex = await p.evaluate(() => window.__storyPlayer.map.__uat.example);
  check(await p.evaluate(([l, e]) => !!document.querySelector(`#step-9 a.play-action[href="index.html?lang=${l}#/?layer=threshold&siruta=${e}"]`), [lang, ex]), `commune ${lang}${siruta ? " " + siruta : ""}: step 9 opens the commune on Communes below the line (index.html?lang=${lang}#/?layer=threshold&siruta=${ex})`);
  check(errors.length === 0, `commune ${lang}${siruta ? " " + siruta : ""}: without errors${errors.length ? " (" + errors[0].slice(0, 120) + ")" : ""}`);
  await p.close();
}
{
  const p = await browser.newPage({ viewport: { width: 390, height: 844 } });
  await p.goto(`${base}story.html?id=below-the-line&lang=ro`, { waitUntil: "load" });
  await p.waitForSelector(".play-story", { timeout: 60000 });
  check(await p.locator(".play-story.is-sheet.is-compact").count() === 1, "390 px: the panel is a compact sheet at the bottom");
  await p.locator(".play-grip").click();
  check(await p.locator(".play-story.is-tall").count() === 1, "390 px: the grip makes the sheet taller");
  await p.close();
}
// the commune story: a line chosen in a card (x-choices) is drawn on the map and named in the box; reached again, the
// step starts from its own line. On the last step (x-explore) a click on a unit outlines it and gives its figures.
{
  const p = await browser.newPage({ viewport: { width: 1280, height: 900 }, reducedMotion: "reduce" });
  const errors = watch(p);
  await p.goto(`${base}story.html?id=commune&lang=en#step-3`, { waitUntil: "load" });
  await ready(p);
  await p.waitForFunction(() => window.__storyPlayer.index === 2 && window.__storyScene.player.index === 2, null, { timeout: 30000 }).catch(() => {});
  const state = () => p.evaluate(() => ({ op: window.__storyScene.map.getPaintProperty("st-3000", "fill-opacity"), heads: [...document.querySelectorAll(".ex-legend .lg-head")].map((x) => x.textContent).join(" / "),
    pressed: [...document.querySelectorAll("#step-3 .play-choices button")].map((b) => b.getAttribute("aria-pressed") === "true" ? b.textContent : null).filter(Boolean).join("") }));
  const s0 = await state();
  check(s0.pressed === "2,500" && /the 2,500 line/.test(s0.heads), `step 3 opens on its own line, 2,500, in the card and the box (${JSON.stringify(s0)})`);
  await p.locator("#step-3 .play-choices button", { hasText: "3,000" }).click();
  await p.waitForTimeout(400);
  const s1 = await state();
  check(s1.op === 1 && /the 3,000 line/.test(s1.heads) && s1.pressed === "3,000", `the 3,000 button draws the 3,000 line and the box names it (${JSON.stringify(s1)})`);
  await p.keyboard.press("ArrowRight"); await p.waitForTimeout(900);
  await p.keyboard.press("ArrowLeft"); await p.waitForTimeout(900);
  const s2 = await state();
  check(s2.pressed === "2,500" && /the 2,500 line/.test(s2.heads) && s2.op !== 1, `back on step 3, the step's own line again (${JSON.stringify(s2)})`);
  await p.goto(`${base}story.html?id=commune&lang=en#step-9`, { waitUntil: "load" });
  await ready(p);
  await p.waitForFunction(() => window.__storyPlayer.index === 8 && window.__storyScene.player.index === 8, null, { timeout: 30000 }).catch(() => {});
  // Cornești (Cluj, 57449), at its label point
  const c = await p.evaluate(() => { const m = window.__storyScene.map, r = m.getCanvas().getBoundingClientRect(), f = m.querySourceFeatures("names").find((x) => String(x.properties.s) === "57449"), pt = m.project(f.geometry.coordinates); return { x: r.left + pt.x, y: r.top + pt.y }; });
  await p.mouse.click(c.x, c.y);
  await p.waitForTimeout(400);
  const pop = await p.evaluate(() => ({ text: document.querySelector(".maplibregl-popup .uatpop")?.textContent || "", filter: JSON.stringify(window.__storyScene.map.getFilter("st-sel-plain")), box: [...document.querySelectorAll(".ex-legend .lg-list li")].map((x) => x.textContent).join(" / ") }));
  check(/Cornești/.test(pop.text) && /Population by registered address/.test(pop.text) && pop.filter.includes('"57449"') && /the unit you chose/.test(pop.box), `step 9: a click on Cornești outlines it and gives its figures (${pop.text.slice(0, 80)})`);
  check(errors.length === 0, `the commune story's choices and click without errors${errors.length ? " (" + errors[0].slice(0, 120) + ")" : ""}`);
  await p.close();
}

// the inputs are checked on load: a short reform_package.csv stops the story with the reader's message, no map
{
  const p = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  await p.route(/reform_package\.csv$/, async (r) => { const res = await r.fetch(); const t = (await res.text()).trim().split("\n"); await r.fulfill({ status: 200, contentType: "text/csv", body: t.slice(0, 100).join("\n") }); });
  await p.goto(`${base}story.html?id=commune&lang=en`, { waitUntil: "load" });
  await p.waitForSelector("#load-error", { timeout: 30000 }).catch(() => {});
  const e = await p.evaluate(() => ({ alert: document.querySelector("#load-error")?.getAttribute("role"), panel: document.querySelectorAll(".play-story").length }));
  check(e.alert === "alert" && e.panel === 0, `a short table stops the story with its message, no story shown (${JSON.stringify(e)})`);
  await p.close();
}
{
  const p = await browser.newPage({ viewport: { width: 960, height: 540 } });
  await p.goto(`${base}story.html?id=below-the-line&capture=1`, { waitUntil: "load" });
  await p.waitForFunction(() => !!window.__storyPlayer, null, { timeout: 60000 });
  const r = await p.evaluate(() => { const pl = window.__storyPlayer; pl.seek(5 + 3.6); return { total: pl.total, op: pl.map.getPaintProperty("st-2500", "fill-opacity"), panel: document.querySelectorAll(".play-story").length }; });
  check(r.total === 30, `capture: the story lasts 30 s (${r.total})`);
  check(Math.abs(r.op - 1) < 1e-6, `capture: at the end of its motion the 2,500 layer is fully shown (${r.op})`);
  check(r.panel === 0, "capture: no panel on the page (the video tool draws its own text)");
  await p.close();
}
await browser.close();
console.log(`stories: ${ok} OK, ${fail} FAIL`);
process.exit(fail ? 1 : 0);
