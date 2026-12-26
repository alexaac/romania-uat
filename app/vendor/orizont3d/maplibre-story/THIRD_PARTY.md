# Third-party material

No third-party code is included.

## Fonts and images in `vendor/engine/`

The fonts and images the scene engine reads, copied unchanged.

Fonts, under the SIL Open Font License 1.1; each folder in `vendor/engine/fonts/` keeps its `OFL.txt` with the copyright
line:

- Inter: Copyright 2016, 2020 The Inter Project Authors (https://github.com/rsms/inter)
- Cormorant, Cormorant SC: Copyright 2015 The Cormorant Project Authors (https://github.com/CatharsisFonts/Cormorant)
- EB Garamond: Copyright 2017 The EB Garamond Project Authors (https://github.com/octaviopardo/EBGaramond12)
- Libre Caslon Text: Copyright 2018 The Libre Caslon Text Project Authors (https://github.com/thundernixon/Libre-Caslon)
- Old Standard TT: Copyright 2011 The Old Standard Project Authors
- Gelasio: Copyright 2022 The Gelasio Project Authors (https://github.com/SorkinType/Gelasio)
- Caveat: Copyright 2014 The Caveat Project Authors (https://github.com/googlefonts/caveat)

The folders named after a font and its weight (`Inter Regular`, `Old Standard TT Bold` and the others) hold the map
label glyphs (PBF) made from those fonts, under the same license.

Images in `vendor/engine/textures/`:

- `earth-day.jpg`, `earth-clouds.jpg`, `day.jpg`, `night.jpg`, `earth-night.jpg`, `earth-night-glow.jpg`: NASA Visible
  Earth and NASA Earth Observatory (Blue Marble, Black Marble 2016), under the NASA imagery use guidelines.
- `starmap_4k.jpg`: NASA/Goddard Space Flight Center, SVS (Deep Star Maps, 2014).
- `earth-water.png`: Made with Natural Earth (public domain).

## Algorithms (no code taken)

- Flight between two cameras: J. J. van Wijk and W. A. A. Nuij, "Smooth and efficient zooming and panning", IEEE Symposium on Information Visualization (InfoVis) 2003, pp. 15-23. The path (equations for u(s), w(s) and the path length S, with rho = 1.42 as recommended in the paper) is written here from the published formulas, in `src/flight.ts`.
- `cubicBezier`: the CSS Easing Functions Level 1 definition of `cubic-bezier()` (W3C), solved with Newton's method.
- Web Mercator projection formulas (EPSG:3857), public.
