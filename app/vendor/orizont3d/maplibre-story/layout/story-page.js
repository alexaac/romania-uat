// SPDX-License-Identifier: MIT
// SPDX-FileCopyrightText: Copyright (c) 2026 Alexa Cristina (MapTheClouds)
// The story page, once a day's scene is mounted: the Map Stories examples' story.html module script, moved here on
// 25 Dec so the examples and the app open a day with the same code; the one copy. The examples vendor this folder
// (their tools/vendor.sh, into vendor/story-page/) and their story.html calls openStoryPage after its own loading;
// the app's story route does the same after its own (apps/viewer/src/app/story-page-route.ts). What each host keeps
// of its own: the story / place loading, the list and the header (packages/story-scene/README.md, the rule);
// packages/story-scene/src/parity.test.ts checks both import these bytes.
import { parseStory, renderStoryPage, resolveText, StoryPlayer } from "@orizont3d/maplibre-story";
import { buildLegend } from "./legend.js";
import { SHOWN_RULE } from "./story-settings.js";

/** A sentence as a card compares it: its case, its spaces, its quotes and its end punctuation set aside. */
const sentenceKey = (s) => s.toLocaleLowerCase().replace(/\s+/g, " ").replace(/^[\s"'„“”«»(]+|[\s.!?…:;,"'„“”«»)]+$/gu, "");
/** The sentences of a text: it breaks after . ! ? or … and a space. */
const sentencesOf = (s) => String(s ?? "").split(/(?<=[.!?…])\s+/u).map((x) => x.trim()).filter(Boolean);

/** The card's lead as the library writes it (maplibre-story page.js): the Video's lines of the step (`x-overlay`, the
 *  source left out, a line that is the title left out), their counts filled. One string per line. */
export function cardLead(step, lang, story) {
  const txt = (x) => resolveText(x, [lang], story) ?? "";
  const counts = (step["x-motion"] ?? []).filter((m) => m.type === "count"), fmt = new Intl.NumberFormat(lang), title = txt(step.title);
  return (step["x-overlay"] ?? []).map((z, k) => ({ z, k })).filter(({ z }) => z.kind !== "source")
    .map(({ z, k }) => { const t = txt(z.text), c = counts.find((m) => (m.zone ?? 0) === k); return c && c.to !== undefined ? t.replace("{n}", fmt.format(c.to)) : t; })
    .filter((t) => t && t !== title);
}

/** The card's body without a sentence the card already shows (its title, its lead: the posted Video's lines, which stay
 *  as they are, or an earlier sentence of the body): no sentence twice in one card (25 Dec, day 18 step 6: "Null nu e
 *  zero" and the call to add the year read twice). Display only: the story's texts stay one source. "" when nothing is
 *  left; a paragraph with nothing removed is kept as written. */
export function cardBody(body, shown) {
  const seen = new Set(shown.flatMap(sentencesOf).map(sentenceKey).filter(Boolean));
  return String(body ?? "").split(/\n{2,}/).map((p) => {
    const all = sentencesOf(p), kept = all.filter((x) => { const k = sentenceKey(x); if (!k || seen.has(k)) return false; seen.add(k); return true; });
    return kept.length === all.length ? p.trim() : kept.join(" ");
  }).filter(Boolean).join("\n\n");
}

/** The story with the steps the reader sees, as its scene shows them: the scene engine decides (story-settings.js:
 *  the steps the Video plays, the checked ones) and says so (`shown`: its rule, how many steps it was given, the ones
 *  it shows), so the page's step i is always the scene's. A scene without the rule (an engine built before it), or
 *  given other steps, shows them all: the page shows them all too. */
export function pageSteps(raw, scene) {
  const sh = scene?.shown;
  if (sh?.rule !== SHOWN_RULE || sh.of !== raw.steps.length) {
    if (raw.steps.some((st) => st["x-video"] === false)) console.warn(`${raw.id}: the scene does not hide the steps the Video leaves out (${SHOWN_RULE}); the page shows every step`);
    return raw;
  }
  return sh.steps.length === raw.steps.length ? raw : { ...raw, steps: sh.steps.map((i) => raw.steps[i]) };
}

/** Each step's text as its card shows it in `lang` (cardBody under the title and the lead). */
export function cardTexts(raw, lang) {
  return raw.steps.map((st) => {
    const title = resolveText(st.title, [lang], raw) ?? "";
    return cardBody(resolveText(st.text, [lang], raw) ?? "", [title, ...cardLead(st, lang, raw)]);
  });
}

/**
 * The page of a day, once its scene is mounted.
 * - `backHref`: the page's own way back ("Stories"); `false` when the host has its own (the app's header).
 * - `panels`, `drawings`: the plugs the scene fills the cards with (the video's panels with data, day 30's drawings),
 *   each `(raw, lang, scene) => void`, called once the cards are there; the page draws none itself (it is MIT, the
 *   drawing is the scene's, Apache-2.0: each host passes them, `scene-plugs.js`). Missing: the cards have none.
 * - The steps: those the scene shows (pageSteps: the steps the Video plays and the checked ones, story-settings.js).
 */
export async function openStoryPage({ scene, raw, place, lang, backHref = "index.html", panels, drawings }) {
    raw = pageSteps(raw, scene);
    // the steps keep no clock of their own: in the story's play the clip's clock moves them (as in the video); each
    // card's text without a sentence its title or its lead already shows (cardTexts)
    const texts = cardTexts(raw, lang);
    const story = parseStory({ ...raw, steps: raw.steps.map(({ layers, ...st }, i) => ({ ...st, duration: 1e4, text: texts[i] })) });
    const wide = () => matchMedia("(min-width: 600px)").matches;
    // the map's center: above the steps' cards (centered at the foot of a wide window; the sheet on a phone)
    // (the map's own height: the window's, or the box a host puts the page in, under its header)
    const mapH = () => scene.map.getContainer().clientHeight || innerHeight;
    const pad = () => scene.map.setPadding(wide() ? { left: 0, right: 0, top: 0, bottom: Math.round(mapH() * 0.3) } : { left: 0, right: 0, top: 0, bottom: Math.round(mapH() * 0.38) });
    pad();
    addEventListener("resize", () => { if (!document.documentElement.classList.contains("is-story-video")) pad(); });

    const player = new StoryPlayer(scene.map, story, { lang, mode: "timed", camera: false });
    let inVideo = false, quiet = false;
    // in the reading the scroll alone draws the map (forward and back: the step's animation runs backwards as the
    // scroll goes up); a step reached by the scroll is not shown again from its start. The tour shows its steps.
    let reapply = () => {};
    player.on("step", (e) => { if (inVideo || quiet) return; reapply(); });
    // the page's play runs the step's motion on the map, as the video does, without its frame
    // the story's play: the clip beside the panel (its charts, cards, legend, sources), the panel following its steps
    const panelEdge = () => { const a = document.querySelector(".play-story"); return wide() && a ? Math.round(a.getBoundingClientRect().right + 16) : 0; };
    // the tour is the scroll, by itself: the list scrolls from the step in view to the end of the story, each step in
    // its clip's seconds (its hold, then the way to the next one), so the map, the effects, the bar of dots and the
    // "End" are the reading's own. A scroll by hand, a key or Pause stops it.
    let startTour = () => {}, stopTour = () => {};
    player.on("play", () => { if (!inVideo && !quiet) startTour(); });
    player.on("pause", () => { if (!quiet) stopTour(); });
    let scrollTargetFor = () => undefined;  // set once the scroll map is built (below)
    const RO_VIDEO = { open: "Redă", close: "Înapoi la poveste", region: "Povestea ca video", controls: "Controalele videoclipului", prev: "Pasul anterior", next: "Pasul următor", play: "Redă", pause: "Pauză", mute: "Sunet oprit", unmute: "Sunet pornit", replay: "Vezi din nou", progress: "Progresul videoclipului", step: (n, t) => `Pasul ${n} din ${t}` };
    // every text of the page in the page's language (25 Dec: "Step 1 of 19" and "Stories" were left in English on a Romanian page)
    const RO_PAGE = { story: "Poveste pe hartă", back: "Povești", cards: "Pașii poveștii", prev: "Pasul anterior", next: "Pasul următor", play: "Tur", pause: "Pauză", taller: "Mărește panoul poveștii", shorter: "Micșorează panoul poveștii", keys: "Săgețile schimbă pasul, Spațiu pornește sau oprește turul.", hint: "↓ Scroll: pasul următor · ↑ cel dinainte", made: "Făcut cu MapTheClouds Map Stories", step: (n, t) => `Pasul ${n} din ${t}`, dot: (n, t, title) => `${n} din ${t}: ${title}`, skip: (title) => `Sari peste introducere, la ${title}`, choices: "Arată pe hartă" };
    const EN_PAGE = { hint: "↓ Scroll: next step · ↑ previous", made: "Made with MapTheClouds Map Stories" };
    renderStoryPage(document.body, story, player, {
      lang, backHref: backHref || undefined, videoLabels: lang === "ro" ? RO_VIDEO : undefined, labels: lang === "ro" ? RO_PAGE : EN_PAGE, scrollTarget: (c) => scrollTargetFor(c),
      onVideo: (i) => {
        inVideo = true; player.pause();
        document.documentElement.classList.add("is-story-video");
        scene.map.setPadding({ left: 0, right: 0, top: 0, bottom: 0 });
        scene.video(true, i);
      },
    });
    // the video's steps move the page's dots; its close or its end brings the story back on that step
    scene.on((e) => {
      // (only while the video or the play runs: in the reading, the page leads and the scene follows its scroll)
      if (e.type === "step" && e.index !== player.index && inVideo) { quiet = true; player.goTo(e.index); quiet = false; }
      if (e.type === "pause" && !inVideo) { quiet = true; player.pause(); quiet = false; }
      if ((e.type === "video" && e.open === false) || e.type === "end") {
        if (!inVideo) { quiet = true; player.pause(); player.goTo(e.index); quiet = false; scene.show(e.index, false, panelEdge()); return; }
        inVideo = false; document.documentElement.classList.remove("is-story-video"); pad();
        quiet = true; player.goTo(e.index); quiet = false; scene.show(e.index, false, panelEdge());
      }
    });
    // a card without a title (an end step) shows no number in its place; a sentence its title or its lead already
    // shows is not in its text (cardTexts, above: day 25's title that is its text, the big phrase and the text of days
    // 17-19)
    raw.steps.forEach((st, i) => {
      const hd = document.getElementById(`step-${i + 1}`)?.querySelector("h2, h3");
      if (hd && !resolveText(st.title, [lang], raw)?.trim()) hd.remove();
    });
    // the wheel over the map scrolls the story on every wide window (16:9, 4:5, half a screen), as over the cards; zoom
    // stays on the + / - buttons. A phone has no wheel.
    {
      const mapEl = scene.map.getContainer(), list = document.querySelector(".play-list");
      const story = () => wide();
      const sync = () => { if (story()) scene.map.scrollZoom.disable(); else scene.map.scrollZoom.enable({ around: "center" }); };
      mapEl.addEventListener("wheel", (e) => {
        if (!story() || e.ctrlKey || !list || document.documentElement.classList.contains("is-story-video")) return;
        e.preventDefault(); list.dispatchEvent(new WheelEvent("wheel", { deltaY: e.deltaY, deltaMode: e.deltaMode }));
        list.scrollBy({ top: e.deltaY * (e.deltaMode === 1 ? 32 : 1), behavior: "auto" });
      }, { passive: false });
      addEventListener("resize", sync); sync();
    }
    // each step's figure (x-figure: a number, its unit and what it counts) in its card, under its text: the video
    // draws it big over the map, the page keeps the map clear. The number is the place's data,
    // filled by the scene once its data is in.
    const figures = [];
    raw.steps.forEach((st, i) => {
      const fg = st["x-figure"]; if (!fg) return;
      const card = document.querySelector(`#step-${i + 1} .play-card-inner`); if (!card) return;
      const el = document.createElement("p"); el.className = "ex-figure";
      const v = document.createElement("strong"), u = document.createElement("span"), l = document.createElement("small");
      u.textContent = fg.unit?.[lang] ? ` ${fg.unit[lang]}` : ""; l.textContent = fg.label?.[lang] ?? "";
      el.append(v, u, l); el.hidden = true; card.append(el); figures.push({ el, v, value: String(fg.value ?? "") });
    });
    let tries = 0;
    const fillFigures = () => {
      let left = 0;
      for (const f of figures) { if (!f.el.hidden) continue; const t = scene.fill(f.value); if (t && !/\{[\w-]+\.[\w-]+\}/.test(t)) { f.v.textContent = t; f.el.hidden = false; } else left++; }
      if (left && ++tries < 60) setTimeout(fillFigures, 500);
    };
    if (figures.length) fillFigures();
    // each step's football pitches (day 8) in its card: the video's panel over the map, here under the text: its line,
    // what it measures, and the pitches as small outlines, the last one cut to its fraction
    const pitchCards = raw.steps.map((st, i) => (st["x-effects"]?.pitches?.enabled ? i : -1)).filter((i) => i >= 0);
    let pitchTries = 0;
    const fillPitches = () => {
      let left = 0;
      for (const i of pitchCards) {
        const card = document.querySelector(`#step-${i + 1} .play-card-inner`); if (!card || card.querySelector(".ex-pitches")) continue;
        const p = scene.pitches(i); if (!p) { left++; continue; }
        const box = document.createElement("div"); box.className = "ex-pitches";
        const head = document.createElement("p"); head.className = "ex-pitches-head"; head.textContent = p.head;
        const sub = document.createElement("p"); sub.className = "ex-pitches-sub"; sub.textContent = p.sub;
        const grid = document.createElement("div"); grid.className = "ex-pitches-grid"; grid.setAttribute("aria-hidden", "true");
        const whole = Math.floor(p.count), part = p.count - whole;
        for (let n = 0; n < whole + (part > 0.05 ? 1 : 0); n++) { const c = document.createElement("span"); if (n === whole) c.style.setProperty("--part", String(part)); grid.append(c); }
        box.append(head, sub, grid); card.append(box);
      }
      if (left && ++pitchTries < 60) setTimeout(fillPitches, 500);
    };
    if (pitchCards.length) fillPitches();
    // the video's panels with data (days 16, 21, 22, 23; day 14's scale), under the card's text
    panels?.(raw, lang, scene);
    // day 30: the days' drawings of the video's sheet, in their cards (the scene's drawings plug)
    drawings?.(raw, lang, scene);
    // the video's source and honesty lines (fx.frameNote, x-info, x-label), as a small line under each card's text:
    // in the video they sat on the frame, the page had dropped them
    {
      const tx = (x) => (typeof x === "string" ? x : x?.[lang] ?? x?.en ?? "");
      raw.steps.forEach((st, i) => {
        const fxs = st["x-effects"] ?? {}, lb = st["x-label"];
        const lines = [tx(st["x-info"]), lb ? tx(lb.name) : "", tx(fxs.frameNote)].filter(Boolean);
        const card = document.querySelector(`#step-${i + 1} .play-card-inner`);
        if (!lines.length || !card) return;
        const p = document.createElement("p"); p.className = "ex-source-note"; card.append(p);
        let tries = 0;
        const fill = () => {
          const out = lines.map((l) => (l.includes("{") ? scene.fill(l) : l));
          if (out.some((l) => l == null || /\{[\w.-]+\}/.test(l))) { if (++tries < 60) setTimeout(fill, 500); p.textContent = out.filter((l) => l && !/\{[\w.-]+\}/.test(l)).join(" · "); return; }
          p.textContent = out.join(" · ");
        };
        fill();
      });
    }
    // each step's chart in its card, under its text
    const charts = new Map();
    raw.steps.forEach((st, i) => {
      if (!(st.chart ?? st["x-chart"])) return;
      const card = document.querySelector(`#step-${i + 1} .play-card-inner`) ?? document.getElementById(`step-${i + 1}`);
      if (card) {
        // the chart's headline and its note, as the video writes them over it (x-chartHeadline / x-chartDek: what it shows,
        // "seasons illustrated"); days 27 and 28
        const tx = (x) => (typeof x === "string" ? x : x?.[lang] ?? x?.en ?? "");
        for (const [k, cls] of [["x-chartHeadline", "ex-chart-head"], ["x-chartDek", "ex-chart-dek"]]) {
          const v = tx(st[k]); if (!v) continue;
          const p = document.createElement("p"); p.className = cls; card.append(p);
          let n = 0; const fill = () => { const o = v.includes("{") ? scene.fill(v) : v; if (o && !/\{[\w.-]+\}/.test(o)) p.textContent = o; else if (++n < 60) setTimeout(fill, 500); }; fill();
        }
        const el = document.createElement("div"); el.className = "ex-chart"; el.dataset.chart = st.chart ?? st["x-chart"]; card.append(el); charts.set(i, el);
      }
    });
    scene.charts(charts);
    // the scroll drives the map (scrollytelling). The cards keep the same distance between them all the time, as in a
    // list. A step without a long animation: the scroll goes on as usual, its card passes the middle on the way to the
    // next one. A step with a long animation: when its card reaches the middle, the whole list stands still while the
    // scroll plays the animation (a longer animation, a longer hold), then the scroll moves the list again. The first
    // card starts in the middle, the last one ends there. Nothing holds the scroll by time.
    // How: the cards sit in a track that sticks to the list's top; a spacer under it makes the scroll as long as the
    // list plus the holds; the scroll is mapped to the track's place (held on a long step).
    const list = document.querySelector(".play-list");
    if (list) {
      const reduce = matchMedia("(prefers-reduced-motion: reduce)");
      const cards = [...list.querySelectorAll(".play-card")];
      const track = document.createElement("div"); track.className = "ex-track";
      const rail = document.createElement("div"); rail.className = "ex-rail";
      rail.append(...list.childNodes); track.append(rail);
      const spacer = document.createElement("div"); spacer.className = "ex-spacer"; spacer.setAttribute("aria-hidden", "true");
      list.append(track, spacer);
      const pads = [...rail.querySelectorAll(".play-pad")];
      let geo = { n: [], hold: [], start: [], max: 0 };
      const holdOf = (i, H) => stepHold(raw.steps[i], H, reduce.matches);
      // on a wide window (16:9, 4:5, half a screen) the steps' cards sit centered at the foot of the window, the map free
      // above them; on a phone the sheet keeps them in its middle
      const layout = () => {
        const low = wide();
        document.documentElement.classList.toggle("ex-low", low);
        const H = list.clientHeight;
        track.style.height = `${H}px`;
        // where a card rests in the window: its top, for a card h high
        // on a wide window a card rests with its middle on one line in the lower part of the window (78 % down), so a
        // short and a tall card sit alike; a tall one is lifted so it keeps at least 6 % free under it
        // (at least 84 px free under a card: the scale bar sits there, bottom left, 36 px up and ~20 px high)
        const rest = (h) => cardRest(h, H, low);
        cards.forEach((c, i) => {
          const next = cards[i + 1];
          c.style.marginBottom = !next ? "0px" : `${cardGap(next.offsetHeight, H, low)}px`;
        });
        const inner0 = cards[0], innerN = cards[cards.length - 1];
        if (pads[0] && inner0) pads[0].style.height = `${Math.max(0, Math.round(rest(inner0.offsetHeight)))}px`;
        const tail = pads[pads.length - 1];
        if (tail && tail !== pads[0] && innerN) tail.style.height = `${Math.max(0, Math.round(H - rest(innerN.offsetHeight) - innerN.offsetHeight))}px`;
        geo = scrollGeo({ tops: cards.map((c) => c.offsetTop), heights: cards.map((c) => c.offsetHeight), holds: cards.map((_, i) => holdOf(i, H)), H, low, railH: rail.offsetHeight });
        spacer.style.height = `${geo.max}px`;
        apply();
      };
      // the page's scroll -> the track's place and the story's progress (scrollPlace, below the function)
      const map = (st) => scrollPlace(geo, st);
      // while a long step holds the list: a vertical bar of dots beside its card, filled as the scroll plays the
      // animation, so the reader knows where they are in it (and that the scroll goes on after it)
      const DOTS = 12;
      const bar = document.createElement("div"); bar.className = "ex-hold"; bar.hidden = true;
      bar.setAttribute("role", "progressbar"); bar.setAttribute("aria-valuemin", "0"); bar.setAttribute("aria-valuemax", "100");
      bar.setAttribute("aria-label", lang === "ro" ? "Progresul animației pasului" : "Step animation progress");
      for (let d = 0; d < DOTS; d++) bar.append(document.createElement("i"));
      document.body.append(bar);
      // the bar's own origin: (0, 0) of the window, or of the box a host puts the page in (the app's header above it)
      const origin = document.createElement("i"); origin.setAttribute("aria-hidden", "true");
      origin.style.cssText = "position: fixed; left: 0; top: 0; width: 0; height: 0; visibility: hidden; pointer-events: none;";
      document.body.append(origin);
      const showBar = (m) => {
        if (m.held < 0) { bar.hidden = true; return; }
        const o = origin.getBoundingClientRect(), c = cards[m.held].getBoundingClientRect();
        const r = { left: c.left - o.left, right: c.right - o.left, top: c.top - o.top, width: c.width, height: c.height };
        bar.hidden = false;
        // beside the card on a wide screen; above it on a phone (the panel is a sheet, as wide as the screen)
        const narrow = !wide();
        bar.classList.toggle("is-row", narrow);
        if (narrow) { bar.style.left = `${Math.round(r.left + 12)}px`; bar.style.top = `${Math.round(r.top - 14)}px`; bar.style.width = `${Math.round(r.width - 24)}px`; bar.style.height = "10px"; }
        else { bar.style.left = `${Math.round(r.right + 12)}px`; bar.style.top = `${Math.round(r.top)}px`; bar.style.height = `${Math.round(r.height)}px`; bar.style.width = "10px"; }
        const on = Math.round(m.share * DOTS);
        [...bar.children].forEach((el, d) => { el.className = d < on ? "on" : d === on ? "now" : ""; });
        bar.setAttribute("aria-valuenow", String(Math.round(m.share * 100)));
      };
      let raf = 0, follow = () => {};
      // whether the theme in view is light (the card's own color), for the video's charts drawn for a dark frame
      const probe = document.createElement("canvas").getContext("2d");
      let lastPanel = "";
      const lightTheme = () => {
        // the card's own background as the browser paints it (an rgb() color, the theme's variables resolved)
        const cardEl = document.querySelector(".play-story .play-card-inner");
        const v = cardEl ? getComputedStyle(cardEl).backgroundColor : "";
        if (!v || v === lastPanel || !probe) return; lastPanel = v;
        probe.clearRect(0, 0, 1, 1); probe.fillStyle = "#000"; probe.fillStyle = v; probe.fillRect(0, 0, 1, 1);
        const [r, g, b] = probe.getImageData(0, 0, 1, 1).data;
        document.documentElement.classList.toggle("ex-light", 0.2126 * r + 0.7152 * g + 0.0722 * b > 140);
      };
      const apply = () => {
        raf = 0;
        if (!geo.n.length) return;
        const m = map(list.scrollTop);
        rail.style.transform = `translateY(${-Math.round(m.nat)}px)`;
        showBar(inVideo ? { held: -1 } : m);
        if (inVideo) return;
        // the scene reads a step's progress 0..1 as: its own animation on the spot (the camera's hold, the light's
        // clock, the years of the trees) on the first 70 %, the way to the next view on the rest. A held step plays
        // that first part during the hold; a step without a hold takes its whole 0..1 on the way to the next one.
        const last = geo.n.length - 1, { i, f, k, share } = readingAt(geo, m);
        // the step the reader is on is the step the map shows (k): the dots, the count, the legend and the link follow it
        follow(k);
        // the step's clip ends with its chart and cards fading out: the page keeps the card's chart until the card goes,
        // so the clip's last 5 % (its exit) is never shown (at the end of a hold it made the chart blink on and off)
        // (the next step's look turned on early made the trees and the park rebuild on every scroll frame: the map's look
        // and the clip's moment on two steps; back to one step for both)
        scene.scroll(Math.min(last, i + f), k, Math.min(share, 0.95));
        lightTheme();
      };
      // a dot or an arrow brings a card to the start of its hold (during the tour, the tour moves the list; a step the
      // reader's own scroll reached stays where the scroll put it)
      let touring = false, following = false;
      // the reader's own scroll (the wheel, a touch, a press in the cards' list, Page Up / Down, Home, End) moves the step
      // with the map, to the last step at the end of the scroll and the first at its top. It is the one that sets the
      // step while it lasts: the library's own observer looks at the list's middle, where a card does not rest on a wide
      // window (the cards rest low), so it picked another card (day 18 ended on "05 / 06" under "Step 6 of 6"; day 30's
      // tall cards showed "Step 5 of 19" with the dots on 2). A step the observer sets then is set back to the scroll's
      // at once, and the list is not moved to its card. A dot, an arrow, the tour, the video or the link set a step of
      // their own (a press outside the list, any other key: the reader's scroll is over).
      let handUntil = 0;
      const scrolling = () => performance.now() <= handUntil;
      const hand = () => { handUntil = performance.now() + 1500; };
      for (const ev of ["wheel", "touchmove", "pointerdown"]) list.addEventListener(ev, hand, { passive: true });
      addEventListener("pointerdown", (e) => { if (!list.contains(e.target)) handUntil = 0; }, { capture: true, passive: true });
      addEventListener("keydown", (e) => { if (["PageDown", "PageUp", "Home", "End"].includes(e.key)) hand(); else handUntil = 0; }, { capture: true });
      scrollTargetFor = (c) => { if (touring || following || scrolling()) return list.scrollTop; const i = cards.indexOf(c); return i < 0 || !geo.start.length ? undefined : geo.start[i]; };
      // (a step the observer sets comes back through `reapply` above, the scroll's step put back at once)
      follow = (k) => {
        if (!followsScroll({ k, index: player.index, touring, inVideo, hand: scrolling() })) return;
        following = true; quiet = true; player.goTo(k); quiet = false; following = false;
      };
      const secs = raw.steps.map((st) => Math.max(1, Number(st.duration) || 4));
      let tourRaf = 0, t0 = 0, from = 0;
      const stepOfScroll = (st) => { let i = 0; while (i < geo.start.length - 1 && st >= geo.start[i + 1] - 1) i++; return i; };
      // the scroll's place at the tour's second T: step i from the start of its hold to the start of the next one's
      const placeAt = (T) => {
        let i = from, acc = 0;
        while (i < secs.length - 1 && T >= acc + secs[i]) { acc += secs[i]; i++; }
        const a = geo.start[i], b = i < secs.length - 1 ? geo.start[i + 1] : geo.max;
        return { pos: a + Math.min(1, (T - acc) / secs[i]) * (b - a), i, done: i === secs.length - 1 && T >= acc + secs[i] };
      };
      const tick = () => {
        tourRaf = 0;
        if (!touring) return;
        const { pos, i, done } = placeAt((performance.now() - t0) / 1000);
        // the map, the effects and the bar of dots beside the card follow in this same frame (not on a later scroll event);
        // only when the scroll moves (a still frame asked again made the card's chart blink)
        if (Math.round(pos) !== Math.round(list.scrollTop)) { list.scrollTop = pos; if (raf) { cancelAnimationFrame(raf); raf = 0; } apply(); }
        if (i !== player.index) { quiet = true; player.goTo(i); quiet = false; }
        if (done) { touring = false; quiet = true; player.pause(); quiet = false; return; }
        tourRaf = requestAnimationFrame(tick);
      };
      startTour = () => {
        if (touring || !geo.start.length) return;
        // from the step in view; at the end of the story, from the first step again
        from = list.scrollTop >= geo.max - 2 ? 0 : stepOfScroll(list.scrollTop);
        list.scrollTop = geo.start[from];
        touring = true; t0 = performance.now(); tourRaf = requestAnimationFrame(tick);
      };
      stopTour = () => {
        if (!touring) return;
        // the player's own clock ended the story with the tour on its last step: the tour finishes the scroll
        if (player.index === secs.length - 1 && !player.playing) list.scrollTop = Math.max(list.scrollTop, placeAt((performance.now() - t0) / 1000).pos);
        touring = false; if (tourRaf) cancelAnimationFrame(tourRaf); tourRaf = 0;
      };
      const byHand = () => { if (touring) player.pause(); };
      for (const ev of ["wheel", "touchstart"]) list.addEventListener(ev, byHand, { passive: true });
      addEventListener("keydown", (e) => { if (["ArrowDown", "ArrowUp", "PageDown", "PageUp", "Home", "End"].includes(e.key)) byHand(); });
      // ?rec=1: the 30 s clip for the post (recorded with the screen full, F11). Nothing moves until R is pressed (the
      // screen recorder starts first; the music needs a key press to play). Then: the title card on step 1, the scroll
      // down to step 3 and its hold (the trees bloom, the dots fill), a scroll back up (the bloom runs backwards), the
      // end card. The seconds are fixed, so a second take is the same.
      if (new URLSearchParams(location.search).get("rec") === "1") {
        document.documentElement.classList.add("is-rec");
        const ro = lang === "ro";
        const card = (cls, html) => { const d = document.createElement("div"); d.className = `ex-rec-card ${cls}`; d.innerHTML = html; document.body.append(d); return d; };
        // black until R: the recording's first frames, and the cut that tells where the clip starts (ffmpeg blackdetect)
        const curtain = document.createElement("div"); curtain.className = "ex-rec-curtain"; document.body.append(curtain);
        const intro = card("is-intro", ro ? "Toate cele 30 de povești <b>#30DayMapChallenge</b>, acum live" : "All 30 <b>#30DayMapChallenge</b> stories, now live");
        const outro = card("is-outro", `<strong>${ro ? "Explorează fiecare zi" : "Explore every day"}</strong><span>maptheclouds.com/30-day-map-challenge-2026</span>${raw["x-audio"]?.credit ? `<small>${raw["x-audio"].credit}</small>` : ""}`);
        const ease = (k) => k * k * (3 - 2 * k);
        // [second it starts, second it ends, scroll from, scroll to]; the place of a held step is its start + share of its hold
        const at = (i, share = 0) => geo.start[i] + share * (geo.hold[i] || 0);
        const plan = () => [
          [3, 5.5, at(0), at(1)],
          [5.5, 8.5, at(1), at(2)],
          [8.5, 20, at(2), at(2, 1)],
          [21, 25.5, at(2, 1), at(2, 0.3)],
        ];
        const OUTRO = 26, END = 30;
        // the cards in the middle of the window
        const center = () => { for (const c of [intro, outro]) c.style.left = "50%"; };
        const go = () => {
          const steps = plan(), audio = raw["x-audio"]?.src ? new Audio(raw["x-audio"].src) : null;
          if (audio && !/[?&]mute=1/.test(location.search)) { audio.volume = 0.8; audio.play().catch(() => {}); }
          list.scrollTop = at(0); if (raf) { cancelAnimationFrame(raf); raf = 0; } apply(); curtain.remove(); center(); intro.classList.add("on");
          const t0 = performance.now();
          let last = -1;
          const frame = () => {
            const T = (performance.now() - t0) / 1000;
            const seg = steps.find(([a, b]) => T >= a && T < b) ?? [...steps].reverse().find(([, b]) => T >= b);
            // the scene is asked only when the scroll moves: asked again on a still frame, the card's chart redrew and blinked
            if (seg) {
              const [a, b, x, y] = seg; const pos = Math.round(x + (y - x) * ease(Math.min(1, Math.max(0, (T - a) / (b - a)))));
              if (pos !== last) {
                last = pos; list.scrollTop = pos; if (raf) { cancelAnimationFrame(raf); raf = 0; } apply();
                // the step counter and the dots follow the card in view
                const k = stepOfScroll(pos); if (k !== player.index) { quiet = true; player.goTo(k); quiet = false; }
              }
            }
            intro.classList.toggle("on", T < 2.6);
            if (T >= OUTRO && !outro.classList.contains("on")) { center(); outro.classList.add("on"); }
            if (audio && T > END - 2) audio.volume = Math.max(0, 0.8 * (END - T) / 2);
            if (T < END) requestAnimationFrame(frame); else audio?.pause();
          };
          requestAnimationFrame(frame);
        };
        let started = false;
        addEventListener("keydown", (e) => { if ((e.key === "r" || e.key === "R") && !started) { started = true; go(); } });
        // or a click on the black screen (in Firefox's responsive mode a key may not reach the page)
        curtain.addEventListener("click", () => { if (!started) { started = true; go(); } });
      }
      list.addEventListener("scroll", () => { if (!raf) raf = requestAnimationFrame(apply); }, { passive: true });
      reapply = () => { if (!raf) raf = requestAnimationFrame(apply); };
      const ro = new ResizeObserver(() => layout());
      ro.observe(list); cards.forEach((c) => ro.observe(c));
      reduce.addEventListener?.("change", layout);
      layout();
    }
    // sound off: the story's music (the play and the video) muted or not, kept for the next stories (localStorage)
    if (raw["x-clip"]?.music || raw["x-audio"]) {
      const KEY = "maplibre-story-muted", media = new Set();
      const store = { get: () => { try { return localStorage.getItem(KEY); } catch { return null; } }, set: (v) => { try { localStorage.setItem(KEY, v); } catch { /* private mode: the choice lasts the page */ } } };
      let muted = store.get() === "1";
      const play0 = HTMLMediaElement.prototype.play;
      HTMLMediaElement.prototype.play = function (...a) { media.add(this); this.muted = muted; return play0.apply(this, a); };
      const L = lang === "ro" ? { on: "Sunet pornit", off: "Sunet oprit" } : { on: "Sound on", off: "Sound off" };
      const ICON_ON = '<path d="M4 9h4l5-4v14l-5-4H4zM16 9a4 4 0 0 1 0 6M18.5 6.5a7.5 7.5 0 0 1 0 11"/>';
      const ICON_OFF = '<path d="M4 9h4l5-4v14l-5-4H4zM16 9l6 6M22 9l-6 6"/>';
      const b = document.createElement("button");
      b.type = "button"; b.className = "icon-button ex-sound";
      const draw = () => {
        // one pattern: a fixed name, its state in aria-pressed (pressed = the sound is off)
        b.setAttribute("aria-pressed", String(muted));
        b.setAttribute("aria-label", L.off); b.title = muted ? L.on : L.off;
        b.innerHTML = `<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${muted ? ICON_OFF : ICON_ON}</svg>`;
      };
      b.addEventListener("click", () => { muted = !muted; store.set(muted ? "1" : "0"); media.forEach((m) => { m.muted = muted; }); draw(); });
      draw();
      const vb = document.querySelector(".play-video");
      if (vb) vb.after(b); else document.querySelector(".play-controls")?.append(b);
    }
    // the story's play shows only its step's card; at the pause the list comes back on that card
    player.on("pause", () => requestAnimationFrame(() => document.querySelector(".play-card.is-active")?.scrollIntoView({ block: "center", behavior: "auto" })));
    // the credits at the foot of the page, each once: MapLibre joins the sources' credits as they come, and the same
    // credit comes from several sources ("© OpenStreetMap contributors" from the base map and from a layer). Each
    // credit (a link, or a piece of text between "|" and "©") is kept the first time only, compared without "©",
    // "(c)", case and spaces.
    const dedupeCredits = (root) => {
      const inner = root.querySelector(".maplibregl-ctrl-attrib-inner");
      if (!inner || inner.dataset.dedupedFrom === inner.innerHTML) return;
      const key = (x) => x.toLowerCase().replace(/\(c\)|©|copyright|\bcontributors\b/g, "").replace(/[^a-z0-9]+/g, " ").trim();
      const seen = new Set(), parts = [];
      const tmp = document.createElement("div");
      for (const part of inner.innerHTML.split(/\s*\|\s*/)) {
        tmp.innerHTML = part;
        const kept = [];
        for (const node of [...tmp.childNodes]) {
          const pieces = node.nodeType === 3 ? node.textContent.split(/(?=©|\(c\))/) : [node];
          for (const pc of pieces) {
            const text = typeof pc === "string" ? pc : pc.textContent;
            const k = key(text);
            if (!k) { if (typeof pc === "string" && kept.length) kept.push(pc); continue; }
            // a credit already given goes, with the "Data from" that led to it
            if (seen.has(k)) { if (/\bfrom\s*$/i.test(kept[kept.length - 1] ?? "")) kept.pop(); continue; }
            seen.add(k); kept.push(typeof pc === "string" ? pc.trim() : pc.outerHTML);
          }
        }
        const html = kept.join(" ").replace(/\s+/g, " ").trim();
        if (html) parts.push(html);
      }
      // the story's music is credited here too, with the map's sources (the outro card says it at the end)
      const music = raw["x-audio"]?.credit;
      if (music && !seen.has(key(music))) { tmp.textContent = music; parts.push(tmp.innerHTML); }
      inner.innerHTML = parts.join(" | ");
      inner.dataset.dedupedFrom = inner.innerHTML;
    };
    const mapBox = scene.map.getContainer();
    new MutationObserver(() => dedupeCredits(mapBox)).observe(mapBox, { childList: true, subtree: true, characterData: true });
    dedupeCredits(mapBox);
    // the map's buttons, as on the reform story: zoom in, zoom out, the whole place back in view, above the north
    // button (no full screen here). Written here with MapLibre's own button classes, so they
    // need nothing but the map.
    {
      const T = lang === "ro"
        ? { zin: "Mărește", zout: "Micșorează", home: "Toată harta" }
        : { zin: "Zoom in", zout: "Zoom out", home: "Whole map" };
      const btn = (cls, label, on, icon) => {
        const b = document.createElement("button"); b.type = "button"; b.className = cls; b.title = label; b.setAttribute("aria-label", label);
        b.innerHTML = icon ?? '<span class="maplibregl-ctrl-icon" aria-hidden="true"></span>';
        b.addEventListener("click", on); return b;
      };
      const bbox = place.place?.bbox;
      const whole = () => bbox && scene.map.fitBounds([[bbox[0], bbox[1]], [bbox[2], bbox[3]]], { padding: 24, pitch: 0, bearing: 0, duration: matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : 900 });
      const HOME = '<svg viewBox="0 0 20 20" width="20" height="20" aria-hidden="true" focusable="false"><path d="M3 7V3h4M13 3h4v4M17 13v4h-4M7 17H3v-4" fill="none" stroke="currentColor" stroke-width="1.8"/><circle cx="10" cy="10" r="2.2" fill="currentColor"/></svg>';
      const box = document.createElement("div");
      const zoom = document.createElement("div"); zoom.className = "maplibregl-ctrl maplibregl-ctrl-group";
      zoom.append(btn("maplibregl-ctrl-zoom-in", T.zin, () => scene.map.zoomIn()), btn("maplibregl-ctrl-zoom-out", T.zout, () => scene.map.zoomOut()));
      const rest = document.createElement("div"); rest.className = "maplibregl-ctrl maplibregl-ctrl-group";
      if (bbox) rest.append(btn("ex-ctrl-home", T.home, whole, HOME));
      box.append(zoom, rest);
      scene.map.addControl({ onAdd: () => box, onRemove: () => box.remove() }, "bottom-right");
    }
    // at the end of the scroll (the last step read to its end) the hint says "End" in place of "Scroll for the next step"
    {
      const h = document.querySelector(".play-hint"), l = document.querySelector(".play-list");
      if (h && l) {
        const next = h.textContent, END = lang === "ro" ? "Sfârșit · ↑ înapoi" : "End · ↑ scroll back";
        const mark = () => {
          const atEnd = l.scrollTop >= l.scrollHeight - l.clientHeight - 2;
          if (atEnd) { h.textContent = END; h.hidden = false; }
          else if (h.textContent === END) h.textContent = next;
        };
        l.addEventListener("scroll", () => requestAnimationFrame(mark), { passive: true });
        mark();
      }
    }
    const legend = buildLegend(document.body, scene.map, player, story, place, lang, () => scene.notes(), scene);
    scene.on((e) => { if (e.type === "notes") legend.refresh(); });
    return { player, story, legend };
}

/** The page's scroll `st` -> the track's place: `nat` the list's natural scroll (the cards' own), `held` the step whose
 *  hold the scroll is in (-1: none), `share` how far through that hold (0..1). `geo`: per card its natural scroll
 *  to its resting place (`n`), its hold in pixels of scroll (`hold`), and the page's scroll where it starts (`start`). */
export function scrollPlace(geo, st) {
  const { n, hold, start } = geo;
  let i = -1; while (i < n.length - 1 && st >= start[i + 1]) i++;
  if (i < 0) return { nat: st, held: -1, share: 0 };
  if (hold[i] && st <= start[i] + hold[i]) return { nat: n[i], held: i, share: (st - start[i]) / hold[i] };
  return { nat: n[i] + (st - start[i] - hold[i]), held: -1, share: 1 };
}

/** What the map shows for the track's place `m` (scrollPlace): `i` the card last rested, `f` the share of the way from
 *  it to the next (its own animation on the first 70 %, the way to the next view on the rest), `k` the step whose
 *  moment the map draws (the step the reader is on), `share` that step's moment (0..1). */
export function readingAt(geo, m) {
  const { n, hold } = geo, last = n.length - 1;
  let i = 0, t = 0;
  if (m.nat > n[0]) { while (i < last && m.nat >= n[i + 1]) i++; t = i < last ? Math.min(1, (m.nat - n[i]) / Math.max(1, n[i + 1] - n[i])) : 0; }
  let f, k, share;
  if (m.held === i) { f = 0.7 * m.share; k = i; share = m.share; }
  else if (hold[i]) { f = 0.7 + 0.3 * t; k = t < 0.5 ? i : Math.min(last, i + 1); share = k === i ? 1 : 0; }
  else {
    f = t; k = t < 0.5 ? i : Math.min(last, i + 1); share = Math.min(1, Math.max(0, i + t - k + 0.5));
    // on the way into a held step its animation waits at its start: the hold plays it (it ran half way on the
    // approach, then went back to 0 when the hold began: day 4's 3D density showed, went, then rose)
    if (k !== i && hold[k]) share = 0;
  }
  return { i, f, k, share };
}

/** Where a card h px high rests in a window H px high: its top. On a wide window (`low`) its middle on one line in the
 *  lower part (78 % down), so a short and a tall card sit alike, a tall one lifted to keep at least 6 % (84 px) free
 *  under it (the scale bar sits there); on a phone in the middle of the sheet. */
export function cardRest(h, H, low) {
  const FOOT = Math.max(84, Math.round(H * 0.06)), LINE = H * 0.78;
  return low ? Math.max(0, Math.min(LINE - h / 2, H - h - FOOT)) : (H - h) / 2;
}

/** The space after a card whose next card is `nextH` high: 40 % of the window; low, enough that the card before has
 *  left the window when the next one rests (one step on the screen at a time). */
export function cardGap(nextH, H, low) {
  const gap = Math.round(H * 0.4);
  return low ? Math.max(gap, Math.round(cardRest(nextH, H, low) + 16)) : gap;
}

/** The hold of a step, in px of scroll for a window H high: a long step's (up to three screens), the step's own
 *  `x-hold` (screens, up to 5; `0`: none, a map that does not move, day 30), none under reduced motion or off the video. */
export function stepHold(step, H, reduced = false) {
  const d = Number(step?.duration) || 0;
  if (reduced || step?.["x-video"] === false) return 0;
  const own = Number(step?.["x-hold"]);
  if (step?.["x-hold"] != null && Number.isFinite(own)) return Math.round(Math.min(5, Math.max(0, own)) * H);
  if (d < 6) return 0;
  return Math.round(Math.min(3, Math.max(0.5, d / 6)) * H);
}

/** The page's scroll map from the cards as laid out (their tops and heights in the list, the list's height): `n`, the
 *  natural scroll that brings each card to its resting place; `start`, the same in the page's scroll (holds added). */
export function scrollGeo({ tops, heights, holds, H, low, railH }) {
  const n = tops.map((t, i) => t - cardRest(heights[i], H, low));
  const start = []; let acc = 0;
  n.forEach((v, i) => { start.push(v + acc); acc += holds[i]; });
  return { n, hold: holds, start, max: Math.max(0, railH - H) + acc };
}

/** Whether the reader's own scroll moves the story's step to `k`: only a scroll by hand (`hand`), not while the tour or
 *  the video leads (a dot, an arrow or the link end the scroll by hand: their step is theirs). */
export function followsScroll({ k, index, touring, inVideo, hand }) {
  return k !== index && !touring && !inVideo && hand;
}
