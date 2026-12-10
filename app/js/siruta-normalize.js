// Normalize a SIRUTA code typed or exported by a spreadsheet. Pure function, no DOM (tested by app/tests/normalize.mjs).
// Returns {code, note}: code is a digit string without leading zeros, or null when it cannot be recovered.
// note is one of: "", "space", "gisco", "decimal", "sci", "sci_lossy", "zeros", "empty", "notdigits".
export function normalizeSiruta(raw) {
  let v = String(raw ?? "").trim().replace(/^["']|["']$/g, "").trim();
  if (!v) return { code: null, note: "empty" };
  const notes = [];
  if (/[\s  ]/.test(v)) { v = v.replace(/[\s  ]/g, ""); notes.push("space"); }
  let m = v.match(/^RO_?(\d+)$/i);
  if (m) { v = m[1]; notes.push("gisco"); }
  m = v.match(/^(\d+)[.,]0+$/);
  if (m) { v = m[1]; notes.push("decimal"); }
  m = v.match(/^(\d)(?:[.,](\d+))?E\+?(\d+)$/i);
  if (m) {
    const frac = m[2] || "", e = +m[3];
    if (frac.length > e) return { code: null, note: "notdigits" };
    if (frac.length < e) return { code: null, note: "sci_lossy" };
    v = m[1] + frac;
    notes.push("sci");
  }
  if (!/^\d+$/.test(v)) return { code: null, note: "notdigits" };
  if (/^0+\d/.test(v)) { v = v.replace(/^0+/, ""); notes.push("zeros"); }
  return { code: v, note: notes.join(",") };
}

export function guessDelimiter(text) {
  const first = text.split(/\r?\n/, 1)[0] || "";
  const count = (c) => first.split(c).length - 1;
  return [",", ";", "\t", "|"].sort((a, b) => count(b) - count(a))[0];
}
