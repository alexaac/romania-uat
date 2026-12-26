// SPDX-FileCopyrightText: 2026 Alexa Cristina (MapTheClouds)
// SPDX-License-Identifier: MIT
/**
 * The story as an ordered list of its steps: the text alternative to the map, and the elements a scroll
 * story watches. The current step carries `aria-current="step"`.
 */
import { el } from './dom.js';
import { resolveText } from './text.js';
const DEFAULT_TEXT_LABELS = {
    show: 'Show on map',
    showStep: (n, title) => `Show on map: step ${n}${title ? `, ${title}` : ''}`,
    step: (n) => `Step ${n}`,
};
/**
 * Adds the story's steps as an ordered list at the end of `container`: each step's title as a heading and its text
 * as paragraphs. With a player, the list follows the current step and each step gets a button that goes to it.
 */
export function renderStoryText(container, story, options = {}) {
    const doc = container.ownerDocument;
    const player = options.player;
    const lang = options.lang ?? player?.lang;
    const level = options.headingLevel ?? 3;
    const label = options.label ?? resolveText(story.title, lang, story) ?? 'Story steps';
    const L = { ...DEFAULT_TEXT_LABELS, ...options.labels };
    const list = el(doc, 'ol', { class: 'maplibre-story-steps', 'aria-label': label });
    const unsubs = [];
    const items = story.steps.map((step, i) => {
        const li = el(doc, 'li', { class: 'maplibre-story-step', 'data-step': String(i) });
        const title = resolveText(step.title, lang, story);
        const text = resolveText(step.text, lang, story);
        li.append(el(doc, `h${level}`, {}, title ?? L.step(i + 1)));
        if (text !== null) {
            for (const para of text.split(/\n{2,}/))
                li.append(el(doc, 'p', {}, para));
        }
        if (player && options.buttons !== false) {
            const b = el(doc, 'button', { type: 'button', class: 'maplibre-story-goto', 'aria-label': L.showStep(i + 1, title) }, L.show);
            const go = () => player.goTo(i);
            b.addEventListener('click', go);
            unsubs.push(() => b.removeEventListener('click', go));
            li.append(b);
        }
        list.append(li);
        return li;
    });
    const setCurrent = (i) => {
        items.forEach((li, k) => {
            if (k === i)
                li.setAttribute('aria-current', 'step');
            else
                li.removeAttribute('aria-current');
        });
    };
    setCurrent(player?.index ?? 0);
    if (player)
        unsubs.push(player.on('step', (e) => setCurrent(e.index)));
    container.append(list);
    return {
        element: list,
        items,
        setCurrent,
        destroy() {
            for (const u of unsubs)
                u();
            list.remove();
        },
    };
}
