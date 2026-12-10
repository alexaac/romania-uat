// Unit check of the SIRUTA normalizer used by the CSV match page. No dependencies: node app/tests/normalize.mjs
import { normalizeSiruta, guessDelimiter } from "../js/siruta-normalize.js";

const cases = [
  ["54975", "54975", ""], [" 54975 ", "54975", ""], ["54 975", "54975", "space"], ["RO_179132", "179132", "gisco"],
  ["1017.0", "1017", "decimal"], ["01017.0", "1017", "decimal,zeros"], ["001017", "1017", "zeros"],
  ["1.79132E+05", "179132", "sci"], ["4.11676E+11", null, "sci_lossy"], ["1.2345E+02", null, "notdigits"], ["1.79E+05", null, "sci_lossy"],
  ["", null, "empty"], ["Cluj", null, "notdigits"], ["\"54975\"", "54975", ""],
];
let fails = 0;
for (const [input, code, note] of cases) {
  const r = normalizeSiruta(input);
  const ok = r.code === code && r.note === note;
  if (!ok) fails++;
  console.log(ok ? "OK  " : "FAIL", JSON.stringify(input), "->", JSON.stringify(r));
}
for (const [text, d] of [["siruta,value\n1,2", ","], ["siruta;value\n1;2", ";"], ["siruta\tvalue\n1\t2", "\t"]]) {
  const ok = guessDelimiter(text) === d;
  if (!ok) fails++;
  console.log(ok ? "OK  " : "FAIL", "delimiter", JSON.stringify(d));
}
console.log(`${cases.length + 3} checks, ${fails} failed`);
process.exit(fails ? 1 : 0);
