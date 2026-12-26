// Gate for the vendored story library (app/vendor/orizont3d/maplibre-story/): every file there is the published
// package's own file, byte for byte, and nothing else is there. The package, its version, the tarball's integrity and
// each file's SHA-256 are in app/vendor/orizont3d/PROVENANCE.json. The package's dist/ files sit at the folder's root (as
// the map stories examples vendor them); its layout/, schema/, page.css, LICENSE, package.json and THIRD_PARTY.md keep
// their own paths.
// Usage: node app/tests/vendor-parity.mjs                  (offline: the files against PROVENANCE.json)
//        TARBALL=/path/to/orizont3d-maplibre-story-0.1.0.tgz node app/tests/vendor-parity.mjs
//                                                          (also: the tarball's integrity, each file against the tarball)
//        FETCH=1 node app/tests/vendor-parity.mjs          (the same with the tarball from the npm registry, `npm pack`)
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, relative } from "node:path";
import { fileURLToPath } from "node:url";

const HERE = fileURLToPath(new URL(".", import.meta.url));
const VENDOR = join(HERE, "../vendor/orizont3d");
const LIB = join(VENDOR, "maplibre-story");
let ok = 0, fail = 0;
const check = (c, m) => { if (c) { ok++; console.log("OK  ", m); } else { fail++; console.log("FAIL", m); } };
const sha256 = (b) => createHash("sha256").update(b).digest("hex");
const walk = (d) => readdirSync(d).flatMap((f) => { const p = join(d, f); return statSync(p).isDirectory() ? walk(p) : [p]; });

const PROV = join(VENDOR, "PROVENANCE.json");
if (!existsSync(PROV)) { console.log("FAIL", "app/vendor/orizont3d/PROVENANCE.json is missing"); process.exit(1); }
const prov = JSON.parse(readFileSync(PROV, "utf8"));
const listed = prov.files ?? {};
check(prov.package === "@orizont3d/maplibre-story" && /^\d+\.\d+\.\d+$/.test(prov.version ?? "") && /^sha512-/.test(prov.integrity ?? ""), `PROVENANCE.json names the package, its version and the tarball's integrity (${prov.package}@${prov.version})`);
check(Object.keys(listed).length > 0, `PROVENANCE.json lists ${Object.keys(listed).length} files`);
const pkg = JSON.parse(readFileSync(join(LIB, "package.json"), "utf8"));
check(pkg.name === prov.package && pkg.version === prov.version, `the vendored package.json is ${pkg.name}@${pkg.version}, as PROVENANCE.json says`);

// offline: the folder holds exactly the listed files, each with its listed hash
const here = walk(LIB).map((p) => relative(LIB, p).split("\\").join("/")).sort();
const extra = here.filter((p) => !(p in listed)), missing = Object.keys(listed).filter((p) => !here.includes(p));
check(extra.length === 0, `no file in the vendor folder that is not in PROVENANCE.json${extra.length ? ": " + extra.join(", ") : ""}`);
check(missing.length === 0, `every file of PROVENANCE.json is in the vendor folder${missing.length ? ": missing " + missing.join(", ") : ""}`);
const changed = here.filter((p) => p in listed && sha256(readFileSync(join(LIB, p))) !== listed[p]);
check(changed.length === 0, `every vendored file has its published SHA-256${changed.length ? ": changed " + changed.join(", ") : ""}`);

// with the tarball: its integrity, and every vendored file against the tarball's own file
let tgz = process.env.TARBALL, tmp = null;
if (!tgz && process.env.FETCH === "1") {
  tmp = mkdtempSync(join(tmpdir(), "vendor-parity-"));
  execFileSync("npm", ["pack", `${prov.package}@${prov.version}`, "--pack-destination", tmp, "--silent"], { stdio: ["ignore", "ignore", "inherit"] });
  tgz = join(tmp, readdirSync(tmp).find((f) => f.endsWith(".tgz")));
}
if (tgz) {
  const bytes = readFileSync(tgz);
  check(`sha512-${createHash("sha512").update(bytes).digest("base64")}` === prov.integrity, `the tarball's integrity is the one in PROVENANCE.json (${prov.integrity.slice(0, 20)}...)`);
  const out = mkdtempSync(join(tmpdir(), "vendor-parity-x-"));
  execFileSync("tar", ["-xzf", tgz, "-C", out]);
  const OWN = new Set(["page.css", "LICENSE", "package.json", "THIRD_PARTY.md", "README.md", "viewer.html"]);
  const from = (p) => join(out, "package", OWN.has(p) || /^(layout|schema)\//.test(p) ? p : `dist/${p}`);
  const differ = here.filter((p) => !existsSync(from(p)) || sha256(readFileSync(from(p))) !== sha256(readFileSync(join(LIB, p))));
  check(differ.length === 0, `every vendored file is the published package's file, byte for byte${differ.length ? ": differ " + differ.join(", ") : ""}`);
  rmSync(out, { recursive: true, force: true });
  if (tmp) rmSync(tmp, { recursive: true, force: true });
}
console.log(`vendor parity: ${ok} OK, ${fail} FAIL`);
process.exit(fail ? 1 : 0);
