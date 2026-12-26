# app/vendor/orizont3d

`maplibre-story/` is the published npm package [`@orizont3d/maplibre-story`](https://www.npmjs.com/package/@orizont3d/maplibre-story)
0.1.0 (MIT, its `LICENSE` and `THIRD_PARTY.md` inside), copied unchanged: the files of its `dist/` at the folder's root
(as the Map Stories examples vendor them) and its `layout/`, `schema/`, `page.css`, `LICENSE`, `package.json` and
`THIRD_PARTY.md` with their own paths. Nothing in it is edited; the app's own code is in `app/js/stories/`.

`PROVENANCE.json` names the package, its version, the tarball's integrity on the npm registry and the SHA-256 of every
file. `node app/tests/vendor-parity.mjs` fails if a file differs, is missing or was added; with `FETCH=1` it also
compares every file with the package downloaded from the registry (`npm pack @orizont3d/maplibre-story@0.1.0`).

To update: unpack the new version's tarball, copy its files the same way, write the new version, integrity and hashes
in `PROVENANCE.json`, and run the check with `FETCH=1`.
