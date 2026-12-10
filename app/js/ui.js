// Small DOM helpers shared by all views.
import { t, lang } from "./i18n.js";

export function el(tag, attrs = {}, ...children) {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v === undefined || v === null || v === false) continue;
    if (k === "class") n.className = v;
    else if (k === "text") n.textContent = v;
    else if (k === "html") n.innerHTML = v;
    else if (k.startsWith("on") && typeof v === "function") n.addEventListener(k.slice(2), v);
    else n.setAttribute(k, v === true ? "" : v);
  }
  for (const c of children.flat()) {
    if (c === undefined || c === null || c === false) continue;
    n.append(c instanceof Node ? c : document.createTextNode(String(c)));
  }
  return n;
}

const nf = () => new Intl.NumberFormat(lang() === "ro" ? "ro-RO" : "en-US", { maximumFractionDigits: 3 });
export const fmt = (x, digits) => {
  if (x === "" || x === null || x === undefined || Number.isNaN(+x)) return "";
  if (digits === undefined) return nf().format(+x);
  return new Intl.NumberFormat(lang() === "ro" ? "ro-RO" : "en-US", {
    minimumFractionDigits: digits, maximumFractionDigits: digits }).format(+x);
};

// Accessible data table. columns: [{key, label, num, format}], rows: array of objects.
export function table(caption, columns, rows, opts = {}) {
  const sortable = opts.sortable !== false;
  const limit = opts.limit || Infinity;
  const wrap = el("div", { class: "table-wrap", tabindex: "0", role: "region", "aria-label": caption });
  const tbl = el("table");
  tbl.append(el("caption", {}, caption));
  const thead = el("thead");
  const tr = el("tr");
  const tbody = el("tbody");
  let sortKey = null, asc = true;
  const render = () => {
    let r = rows.slice();
    if (sortKey) {
      const c = columns.find((c) => c.key === sortKey);
      r.sort((a, b) => {
        const x = a[sortKey], y = b[sortKey];
        const d = c.num ? (+x || 0) - (+y || 0) : String(x ?? "").localeCompare(String(y ?? ""), lang());
        return asc ? d : -d;
      });
    }
    tbody.replaceChildren(...r.slice(0, limit).map((row) => el("tr", {}, columns.map((c, i) => {
      const v = c.format ? c.format(row[c.key], row) : row[c.key];
      const cell = el(i === 0 ? "th" : "td", { scope: i === 0 ? "row" : undefined, class: c.num ? "num" : undefined });
      if (v instanceof Node) cell.append(v); else cell.textContent = v ?? "";
      return cell;
    }))));
  };
  for (const c of columns) {
    const th = el("th", { scope: "col", class: c.num ? "num" : undefined });
    if (sortable) {
      const b = el("button", { type: "button", class: "sort" }, c.label);
      b.addEventListener("click", () => {
        asc = sortKey === c.key ? !asc : true;
        sortKey = c.key;
        thead.querySelectorAll("th").forEach((h) => h.removeAttribute("aria-sort"));
        th.setAttribute("aria-sort", asc ? "ascending" : "descending");
        render();
      });
      th.append(b);
    } else th.textContent = c.label;
    tr.append(th);
  }
  thead.append(tr);
  tbl.append(thead, tbody);
  render();
  wrap.append(tbl);
  if (rows.length > limit) wrap.append(el("p", { class: "note" }, t("table.limited", { n: fmt(limit), total: fmt(rows.length) })));
  return wrap;
}

// "What can you do..." box: the Overview asks about the app, every other page about itself.
export function useBox(key) {
  return el("aside", { class: "use", "aria-labelledby": `use-${key}` },
    el("h2", { id: `use-${key}`, class: "use-title" }, t(key === "home" ? "use.title" : "use.title.page")),
    el("p", {}, t(`${key}.use`)));
}

// Live region for status messages
export function announce(msg) {
  const r = document.getElementById("live");
  if (!r) return;
  r.textContent = "";
  setTimeout(() => (r.textContent = msg), 30);
}

export const reducedMotion = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

// Accessible combobox (ARIA 1.2 pattern, list autocomplete).
// items: [{id, label, hint, alias}], onSelect(item). alias: other names that count as the start of the label.
// onNoMatch(text) runs when Enter is pressed and nothing in the list matches.
export function combobox({ id, label, placeholder, items, onSelect, onNoMatch, max = 30 }) {
  const box = el("div", { class: "combo" });
  const lab = el("label", { for: id }, label);
  const input = el("input", { id, type: "text", role: "combobox", autocomplete: "off", spellcheck: "false",
    "aria-autocomplete": "list", "aria-expanded": "false", "aria-controls": `${id}-list`, placeholder });
  const list = el("ul", { id: `${id}-list`, role: "listbox", class: "combo-list", hidden: true, "aria-label": label });
  let current = [], active = -1;
  const fold = (s) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
  const indexed = items.map((it) => ({ ...it, k: fold(`${it.label} ${it.alias || ""} ${it.hint || ""} ${it.id}`), a: fold(it.alias || "").split(" ").filter(Boolean) }));
  const close = () => { list.hidden = true; input.setAttribute("aria-expanded", "false"); input.removeAttribute("aria-activedescendant"); active = -1; };
  const setActive = (i) => {
    active = i;
    list.querySelectorAll("li").forEach((li, j) => li.setAttribute("aria-selected", j === i ? "true" : "false"));
    if (i >= 0) { input.setAttribute("aria-activedescendant", `${id}-opt-${i}`); list.children[i]?.scrollIntoView({ block: "nearest" }); }
  };
  const choose = (i) => { const it = current[i]; if (!it) return; input.value = it.label; close(); onSelect(it); };
  const update = () => {
    const q = fold(input.value.trim());
    if (!q) { current = []; close(); return; }
    const starts = [], contains = [];
    for (const it of indexed) {
      if (it.id === q || fold(it.label).startsWith(q) || it.a.some((w) => w.startsWith(q))) starts.push(it);
      else if (it.k.includes(q)) contains.push(it);
      if (starts.length >= max) break;
    }
    current = starts.concat(contains).slice(0, max);
    list.replaceChildren(...current.map((it, i) => el("li", { id: `${id}-opt-${i}`, role: "option", "aria-selected": "false",
      onmousedown: (e) => { e.preventDefault(); choose(i); } }, it.label, it.hint ? el("span", { class: "hint" }, ` ${it.hint}`) : null)));
    list.hidden = current.length === 0;
    input.setAttribute("aria-expanded", current.length ? "true" : "false");
    announce(t("combo.results", { n: current.length }));
    active = -1;
  };
  input.addEventListener("input", update);
  input.addEventListener("keydown", (e) => {
    if (e.key === "ArrowDown") { e.preventDefault(); if (list.hidden) update(); setActive(Math.min(active + 1, current.length - 1)); }
    else if (e.key === "ArrowUp") { e.preventDefault(); setActive(Math.max(active - 1, 0)); }
    else if (e.key === "Enter") {
      e.preventDefault();
      if (input.value.trim() && list.hidden && !current.length) update();
      if (active >= 0) choose(active);
      else if (current.length) choose(0);
      else if (onNoMatch && input.value.trim()) onNoMatch(input.value.trim());
    }
    else if (e.key === "Escape") { close(); }
  });
  input.addEventListener("blur", () => setTimeout(close, 150));
  box.append(lab, input, list);
  box.setValue = (v) => (input.value = v);
  return box;
}

// Chart frame: figure with caption, chart area and an always available data table.
// The heading above the frame names the chart, so the caption only describes it (title is kept for callers).
// openOnSmall: on narrow screens the table opens by default, because the chart is too dense to read there.
export function chartFrame({ title, desc, chart, tableNode, credit, openOnSmall = false }) {
  const fig = el("figure", { class: "chart", "data-title": title });
  fig.append(el("figcaption", {}, desc));
  fig.append(chart);
  const open = openOnSmall && window.matchMedia("(max-width: 599px)").matches;
  const det = el("details", { class: "alt", open }, el("summary", {}, t("chart.table")), tableNode);
  fig.append(det);
  if (credit) fig.append(el("p", { class: "note" }, credit));
  return fig;
}

export function downloadCsv(name, columns, rows) {
  const esc = (v) => { const s = String(v ?? ""); return /[",\n;]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
  const csv = [columns.join(","), ...rows.map((r) => columns.map((c) => esc(r[c])).join(","))].join("\n");
  const a = el("a", { href: URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" })), download: name });
  document.body.append(a); a.click(); a.remove();
}

// SVG text that would render smaller than minPx is hidden (its content stays in the title, the aria-label and the
// table), so no visible chart label is below 11 px. Text marked data-legible="scale" is scaled up instead, which suits
// sparse labels such as axis ticks. vbWidth is the viewBox width; zoomK() returns the current zoom factor, if any.
export function keepTextLegible(svg, vbWidth, { minPx = 11, zoomK = () => 1 } = {}) {
  const update = () => {
    const w = svg.getBoundingClientRect().width;
    if (!w) return;
    const s = (w / vbWidth) * zoomK();
    for (const tx of svg.querySelectorAll("text")) {
      if (!tx.dataset.fs) tx.dataset.fs = parseFloat(getComputedStyle(tx).fontSize) || 12;
      const fs = +tx.dataset.fs;
      if (tx.dataset.legible === "scale") tx.style.fontSize = `${fs * s < minPx ? minPx / s : fs}px`;
      else tx.style.visibility = fs * s < minPx - 0.01 ? "hidden" : "";
    }
  };
  if (window.ResizeObserver) new ResizeObserver(update).observe(svg);
  requestAnimationFrame(update);
  return update;
}
