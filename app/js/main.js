// Router, language switch and page chrome. Views are loaded on demand.
import { t, initLang, setLang, lang, syncLangParam } from "./i18n.js";
import { el } from "./ui.js";

// The home route #/ is the map ("What's around a city?"), with the overview below it on the same page.
const VIEWS = [
  ["", "map"], ["charts", "charts"], ["county", "county"], ["bucharest", "bucharest"],
  ["changes", "changes"], ["stories", "stories"], ["seats", "seats"], ["join", "join"], ["lookup", "lookup"], ["downloads", "downloads"],
  ["credits", "credits"],
];
// Old addresses that now open the map: #/neighbors?siruta=X (the neighbors page merged into it) and #/map.
const ALIASES = { neighbors: 3, map: null };
export const ROUTES = VIEWS.map(([r, k]) => ({ route: r, key: k }));

const nav = document.getElementById("nav");
const toggle = document.getElementById("nav-toggle");

// Below 1000 px the menu folds behind a "Menu" button (disclosure pattern); from 1000 px up it is always shown.
function setMenu(open) {
  nav.classList.toggle("open", open);
  toggle.setAttribute("aria-expanded", open ? "true" : "false");
}

function chrome() {
  document.title = t("site.title");
  document.getElementById("site-title").textContent = t("site.title");
  document.getElementById("tagline").textContent = t("site.tagline");
  document.getElementById("skip").textContent = t("skip");
  nav.setAttribute("aria-label", t("nav.label"));
  toggle.textContent = t("nav.menu");
  toggle.hidden = false;
  const b = document.getElementById("lang");
  b.textContent = t("lang.switch");
  b.setAttribute("aria-label", t("lang.label"));
  b.setAttribute("lang", lang() === "en" ? "ro" : "en");
  document.getElementById("footer-by").textContent = t("footer.by");
  document.getElementById("footer-edition").textContent = t("edition");
  document.getElementById("footer-code").textContent = t("footer.code");
  document.getElementById("footer-report").replaceChildren(
    t("footer.report"), " ",
    el("a", { href: "https://github.com/alexaac/romania-uat/issues" }, t("footer.issue")), ` ${t("footer.or")} `,
    el("a", { href: "mailto:alexa@maptheclouds.com" }, "alexa@maptheclouds.com"), ".");
  const ul = document.getElementById("nav-list");
  // 12 Dec 2026: the API page is in the menu too (a separate page, in the same language).
  ul.replaceChildren(...VIEWS.map(([r, k]) => el("li", {}, el("a", { href: `#/${r}`, "data-route": r }, t(`nav.${k}`)))),
    el("li", {}, el("a", { href: `api.html?lang=${lang()}` }, t("nav.api"))),
    // the communes story, in the Map Stories format, in the page's language (its free map, Explore the map, is linked from it)
    el("li", {}, el("a", { href: `story.html?id=commune&lang=${lang()}` }, t("nav.reform"))));
}

function parse() {
  const h = location.hash.replace(/^#\/?/, "");
  const [path, query] = h.split("?");
  return { route: path.split("/")[0] || "", params: new URLSearchParams(query || "") };
}

// Rewrites an old address to the home route, keeping the unit: #/neighbors?siruta=54975 -> #/?siruta=54975&step=3.
function alias() {
  const { route, params } = parse();
  if (!(route in ALIASES)) return;
  const q = new URLSearchParams();
  if (params.get("siruta")) {
    q.set("siruta", params.get("siruta"));
    const step = params.get("step") ?? ALIASES[route];
    if (step !== null) q.set("step", step);
  }
  history.replaceState(history.state, "", `${location.pathname}${location.search}#/${q.toString() ? `?${q}` : ""}`);
}

let firstRender = true;
// The view on screen. A view may return { update(params), destroy() }: update is called instead of a full render
// when only the parameters of the same page change (Back and Forward between two cities of the map).
let active = { key: null, ctl: null };
async function render({ keepFocus = false, force = false } = {}) {
  alias();
  const { route, params } = parse();
  const hit = VIEWS.find(([r]) => r === route) || VIEWS[0];
  const key = hit[1];
  const unknown = route !== "" && !VIEWS.some(([r]) => r === route);
  setMenu(false);
  document.querySelectorAll("#nav-list a").forEach((a) =>
    a.dataset.route === hit[0] ? a.setAttribute("aria-current", "page") : a.removeAttribute("aria-current"));
  if (!force && !unknown && active.key === key && active.ctl?.update) { active.ctl.update(params); return; }
  try { active.ctl?.destroy?.(); } catch (e) { console.error(e); }
  active = { key: null, ctl: null };
  const main = document.getElementById("main");
  main.replaceChildren(el("p", { role: "status" }, t("loading")));
  try {
    const mod = await import(`./views/${key}.js`);
    const node = el("div");
    const h1 = el("h1", {}, t(`${key}.title`));
    node.append(h1);
    if (unknown) node.append(el("p", { class: "warn", role: "status" }, t("home.notfound")));
    main.replaceChildren(node);
    const ctl = await mod.default(node, params);
    active = { key, ctl: ctl || null };
    document.title = `${t(`${key}.title`)} | ${t("site.title")}`;
    if (!firstRender && !keepFocus) main.focus();
  } catch (e) {
    console.error(e);
    main.replaceChildren(el("h1", {}, t(`${key}.title`)), el("p", { class: "warn", role: "alert" }, t("error.load")));
  }
  firstRender = false;
}

initLang();
chrome();
document.getElementById("lang").addEventListener("click", () => {
  setLang(lang() === "en" ? "ro" : "en");
  syncLangParam();
  chrome();
  // The focus stays on the language button, so a keyboard user keeps their place.
  render({ keepFocus: true, force: true });
});
toggle.addEventListener("click", () => setMenu(!nav.classList.contains("open")));
nav.addEventListener("keydown", (e) => {
  if (e.key === "Escape" && nav.classList.contains("open")) { setMenu(false); toggle.focus(); }
});
window.addEventListener("hashchange", () => render());
render();
