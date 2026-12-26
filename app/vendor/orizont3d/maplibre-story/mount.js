// SPDX-FileCopyrightText: 2026 Alexa Cristina (MapTheClouds)
// SPDX-License-Identifier: MIT
import { parseStory } from './validate.js';
import { StoryPlayer } from './player.js';
import { renderStoryPage } from './page.js';
/** The map style used when neither the options nor the story name one (MapLibre's own demo tiles). */
export const DEFAULT_STYLE = 'https://demotiles.maplibre.org/style.json';
function maplibre(given) {
    const ml = given ?? globalThis.maplibregl;
    if (!ml)
        throw new Error('MapLibre GL JS is needed: load it on the page, or pass it as options.maplibregl');
    return ml;
}
/** One call from a story file to a story on screen: reads the story (a URL or an object), checks it, makes the map in
 *  `container` and lays out the page (the text, the steps, the controls, the video). */
export async function mountStory(container, source, options = {}) {
    const raw = typeof source === 'string' || source instanceof URL
        ? await fetch(source).then((r) => { if (!r.ok)
            throw new Error(`the story could not be read (${r.status})`); return r.json(); })
        : source;
    const story = parseStory(raw);
    const ml = maplibre(options.maplibregl);
    const first = story.steps[0].camera;
    const style = options.style ?? raw['x-style'] ?? DEFAULT_STYLE;
    const stage = document.createElement('div');
    stage.className = 'map-stage';
    container.append(stage);
    const map = new ml.Map({ container: stage, style, center: first.center, zoom: first.zoom, bearing: first.bearing ?? 0, pitch: first.pitch ?? 0 });
    if (!map.loaded())
        await new Promise((done) => { map.once('load', () => done()); });
    const player = new StoryPlayer(map, story, { lang: options.lang, mode: 'timed', reducedMotion: 'auto' });
    const page = renderStoryPage(container, story, player, options);
    if (options.autoplay)
        player.play();
    return { story, map, player, page };
}
