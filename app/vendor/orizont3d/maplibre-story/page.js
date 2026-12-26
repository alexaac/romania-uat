// SPDX-FileCopyrightText: 2026 Alexa Cristina (MapTheClouds)
// SPDX-License-Identifier: MIT
/**
 * A full-page story: the map fills the window, and a panel on the left holds the head (title, a line of dots, the
 * play controls) and one card per step that scrolls with the story. Under 600 px the panel becomes a sheet at the
 * bottom. Scrolling the cards, or the wheel over the map, moves the story; the keyboard works anywhere on the page
 * (arrows change the step, Space plays or pauses). Style it with `@orizont3d/maplibre-story/page.css`.
 *
 * Each card shows the step number, the title, the step's `x-overlay` zones in big type (a `count` motion's final
 * number in place of `{n}`), the text (paragraphs split on blank lines) and the zone of kind `source` in small type.
 */
import { reducedMotionSetting } from './player.js';
import { formatCount } from './motion.js';
import { resolveText } from './text.js';
import { attachVideo, VIDEO_EN } from './video.js';
const EN = {
    story: 'Map story', back: 'Stories', cards: 'Story steps', hint: 'Scroll for the next step',
    keys: 'Arrows change the step, Space starts or pauses the tour.', made: 'Made with Map Stories',
    prev: 'Previous step', next: 'Next step', play: 'Tour', pause: 'Pause', taller: 'Show more of the story', shorter: 'Show less of the story',
    step: (n, t) => `Step ${n} of ${t}`, dot: (n, t, title) => `${n} of ${t}: ${title}`,
    skip: (title) => `Skip intro, go to ${title}`, choices: 'Show on the map',
};
const ICON = {
    back: 'M19 12H5M11 6l-6 6 6 6', prev: 'M15 6l-6 6 6 6', next: 'M9 6l6 6-6 6', play: 'M8 5v14l11-7z', tour: 'M7 5l5 5 5-5M7 13l5 5 5-5', pause: 'M7 5h4v14H7zM13 5h4v14h-4z',
};
const svg = (d, fill = false) => `<svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true" focusable="false" fill="${fill ? 'currentColor' : 'none'}" stroke="${fill ? 'none' : 'currentColor'}" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="${d}"/></svg>`;
const pad = (n) => String(n).padStart(2, '0');
/**
 * Lays out a full-page story for `player` at the end of `container`: the panel with its head and one card per step,
 * the keyboard and wheel handling, and the video view unless `video` is false or `onVideo` is given.
 */
export function renderStoryPage(container, story, player, options = {}) {
    const doc = container.ownerDocument, win = doc.defaultView ?? window;
    const L = { ...EN, ...options.labels };
    const lang = options.lang ?? player.lang[0];
    const txt = (x) => resolveText(x, lang ?? [], story) ?? '';
    const steps = story.steps, n = steps.length;
    const reduce = win.matchMedia('(prefers-reduced-motion: reduce)');
    const narrowQ = win.matchMedia('(max-width: 599px)');
    const h = (tag, attrs = {}, ...kids) => {
        const e = doc.createElement(tag);
        for (const [k, v] of Object.entries(attrs))
            e.setAttribute(k, v);
        e.append(...kids.filter((k) => k != null));
        return e;
    };
    const layout = options.layout ?? 'panel';
    const aside = h('aside', { class: `maplibre-story-page play-story layout-${layout}`, 'aria-label': txt(story.title) || L.story });
    const grip = h('button', { type: 'button', class: 'play-grip', 'aria-expanded': 'false', 'aria-label': L.taller }, h('span'));
    const head = h('header', { class: 'play-head' }, grip);
    if (options.backHref) {
        const a = h('a', { class: 'play-back', href: options.backHref });
        a.innerHTML = `${svg(ICON.back)}<span></span>`;
        a.lastElementChild.textContent = L.back;
        head.append(a);
    }
    head.append(options.kicker ? h('p', { class: 'play-kicker' }, options.kicker) : h('span', { class: 'eyebrow' }, L.story), h('h1', {}, txt(story.title)));
    if (options.head)
        head.append(...options.head);
    const choose = (i) => player.goTo(Math.max(0, Math.min(n - 1, i)));
    const dots = h('ol', { class: 'play-dots' });
    const dotBtns = steps.map((st, i) => {
        // the step's name shows at once on hover and on keyboard focus (data-tip, drawn by page.css), not after the browser's delay
        const b = h('button', { type: 'button', 'aria-label': L.dot(i + 1, n, txt(st.title)), 'data-tip': `${i + 1}. ${txt(st.title)}` });
        b.addEventListener('click', () => choose(i));
        dots.append(h('li', {}, b));
        return b;
    });
    head.append(dots);
    const icon = (cls, label, d) => { const b = h('button', { type: 'button', class: cls, 'aria-label': label, title: label }); b.innerHTML = svg(d); return b; };
    const prev = icon('icon-button', L.prev, ICON.prev), next = icon('icon-button', L.next, ICON.next);
    const toggle = h('button', { type: 'button', class: 'play-toggle', 'aria-pressed': 'false' });
    const count = h('span', { class: 'play-count', 'aria-live': 'polite' });
    prev.addEventListener('click', () => choose(player.index - 1));
    next.addEventListener('click', () => choose(player.index + 1));
    toggle.addEventListener('click', () => flip());
    if (options.controls !== false || layout === 'caption')
        head.append(h('div', { class: 'play-controls' }, prev, toggle, next, count));
    head.append(h('p', { class: 'visually-hidden' }, L.keys));
    const made = options.madeWith === undefined ? 'https://github.com/orizont3d/maplibre-story' : options.madeWith;
    if (made)
        head.append(h('p', { class: 'play-made' }, h('a', { href: made }, L.made)));
    // x-choices: buttons in a card that set some layers on that step (the reader's own view); reset when the step is reached again
    const choiceSets = [];
    let pending = null;
    const press = (set, k) => set.btns.forEach((b, j) => b.setAttribute('aria-pressed', String(j === k)));
    function choiceGroup(i, items) {
        if (!items.length)
            return null;
        const set = { i, items, btns: [] };
        const g = h('div', { class: 'play-choices', role: 'group', 'aria-label': L.choices });
        items.forEach((c, k) => {
            const b = h('button', { type: 'button', 'aria-pressed': String(!!c.default) }, txt(c.label));
            b.addEventListener('click', () => {
                press(set, k);
                if (player.index === i)
                    player.setLayers(c.layers ?? {});
                else {
                    pending = { i, c };
                    choose(i);
                }
            });
            set.btns.push(b);
            g.append(b);
        });
        choiceSets.push(set);
        return g;
    }
    // x-actions: links at the end of a card (to another page, another story)
    function actionList(items) {
        const ok = items.filter((a) => a.href && txt(a.label));
        if (!ok.length)
            return null;
        return h('p', { class: 'play-actions' }, ...ok.map((a) => h('a', { href: a.href, class: a.kind === 'button' ? 'play-action is-button' : 'play-action' }, txt(a.label))));
    }
    const list = h('div', { class: 'play-list', tabindex: '0', role: 'region', 'aria-label': L.cards });
    list.append(h('div', { class: 'play-pad', 'aria-hidden': 'true' }));
    const cards = steps.map((st, i) => {
        const x = st;
        const zones = x['x-overlay'] ?? [];
        const counts = (x['x-motion'] ?? []).filter((m) => m.type === 'count');
        const fill = (s, z) => { const c = counts.find((m) => (m.zone ?? 0) === z); return c && c.to !== undefined ? s.replace('{n}', formatCount(c.to, c.locale, lang)) : s; };
        // the zones as one sentence: a zone that repeats the title is left out; a zone that starts with a capital starts a new sentence
        const title = txt(st.title);
        const parts = zones.map((z, k) => ({ z, k })).filter(({ z }) => z.kind !== 'source').map(({ z, k }) => fill(txt(z.text), k)).filter((t) => t && t !== title);
        const big = parts.reduce((a, t) => (!a ? t : /^\p{Lu}/u.test(t) && !/[.!?:]$/.test(a) ? `${a}. ${t}` : `${a} ${t}`), '');
        const src = zones.filter((z) => z.kind === 'source').map((z) => txt(z.text)).join(' · ');
        const card = h('section', { class: 'play-card', id: `step-${i + 1}`, 'data-step': String(i) }, h('div', { class: 'play-card-inner' }, h('span', { class: 'step-no' }, L.step(i + 1, n)), h('h2', {}, txt(st.title) || String(i + 1)), big ? h('p', { class: 'play-big' }, big) : null, choiceGroup(i, x['x-choices'] ?? []), ...txt(st.text).split(/\n{2,}/).filter(Boolean).map((p) => h('p', {}, p)), actionList(x['x-actions'] ?? []), src ? h('p', { class: 'play-source' }, src) : null));
        list.append(card);
        return card;
    });
    list.append(h('div', { class: 'play-pad', 'aria-hidden': 'true' }));
    const hint = h('p', { class: 'play-hint', 'aria-hidden': 'true' }, L.hint);
    aside.append(head, list, hint);
    container.append(aside);
    // the panel's shape: a column on the left, or a sheet at the bottom on a narrow window
    let tall = false;
    const shape = () => {
        aside.classList.toggle('is-sheet', narrowQ.matches);
        aside.classList.toggle('is-tall', narrowQ.matches && tall);
        aside.classList.toggle('is-compact', narrowQ.matches && !tall);
        grip.setAttribute('aria-expanded', String(tall));
        grip.setAttribute('aria-label', tall ? L.shorter : L.taller);
    };
    grip.addEventListener('click', () => { tall = !tall; shape(); });
    narrowQ.addEventListener('change', shape);
    shape();
    // one step: the dots, the count, the cards; the list brings the step's card to its middle (ours: the observer ignores it)
    let ours = 0;
    const now = () => win.performance.now();
    // a card in the middle of the list; a page that maps the scroll itself (holds on long steps) gives the scroll top for
    // a card with `scrollTarget`
    const center = (c) => options.scrollTarget?.(c) ?? c.offsetTop - (list.clientHeight - c.clientHeight) / 2;
    const mark = (i) => {
        dotBtns.forEach((b, k) => { b.className = k < i ? 'done' : k === i ? 'current' : ''; if (k === i)
            b.setAttribute('aria-current', 'step');
        else
            b.removeAttribute('aria-current'); });
        cards.forEach((c, k) => { c.classList.toggle('is-active', k === i); if (k === i)
            c.setAttribute('aria-current', 'step');
        else
            c.removeAttribute('aria-current'); });
        count.textContent = `${pad(i + 1)} / ${pad(n)}`;
        prev.disabled = i === 0;
        next.disabled = i === n - 1;
    };
    const scrollTo = (i) => {
        ours = now() + (reduce.matches ? 80 : 900);
        list.scrollTo({ top: center(cards[i]), behavior: reduce.matches ? 'auto' : 'smooth' });
    };
    // the Play button shows the reader's choice, not the player's state: a jump to a step also runs the player for its
    // flight, and that does not flip the button; the story ending, or a jump while it plays, sets it back to Play
    let reading = false;
    const playing = () => {
        toggle.classList.toggle('is-playing', reading);
        toggle.setAttribute('aria-pressed', String(reading));
        toggle.innerHTML = `${reading ? svg(ICON.pause, true) : svg(ICON.tour)}<span></span>`;
        toggle.lastElementChild.textContent = reading ? L.pause : L.play;
        // for a Play button of the page's own (with controls: false): 'story-reading' on the container, { detail: { reading } }
        container.dispatchEvent(new CustomEvent('story-reading', { detail: { reading } }));
    };
    function flip() {
        reading = !reading;
        if (reading)
            player.play();
        else
            player.pause();
        playing();
    }
    // a Play button of the page's own (with controls: false) sends 'story-toggle' to the container
    const onToggle = () => flip();
    container.addEventListener('story-toggle', onToggle);
    const stopped = () => { if (reading && !player.playing) {
        reading = false;
        playing();
    } };
    // the step in the address: replaced, not pushed, so the back button leaves the page and does not walk the steps
    const remember = options.remember !== false;
    const keep = (i) => {
        if (!remember)
            return;
        const url = new URL(win.location.href);
        url.hash = `step-${i + 1}`;
        win.history.replaceState(win.history.state, '', url);
    };
    // a step's choices start from their default each time its layers are set; a choice made from another step is applied on arrival
    const onLayers = (i) => {
        for (const set of choiceSets)
            if (set.i === i)
                press(set, set.items.findIndex((c) => c.default));
        if (pending && pending.i === i) {
            const c = pending.c;
            pending = null;
            const set = choiceSets.find((x) => x.i === i);
            if (set)
                press(set, set.items.indexOf(c));
            player.setLayers(c.layers ?? {});
        }
    };
    // x-intro: { steps: [1, 2, ...] }, numbered from 1: steps that a reader may skip; the button shows on them only
    const intro = (story['x-intro']?.steps ?? [])
        .map(Number).filter((k) => Number.isInteger(k) && k >= 1 && k <= n);
    const after = intro.length ? Math.max(...intro) : 0;
    const skip = after > 0 && after < n ? h('button', { type: 'button', class: 'play-skip' }, L.skip(txt(steps[after].title) || String(after + 1))) : null;
    if (skip) {
        skip.addEventListener('click', () => choose(after));
        dots.after(skip);
    }
    // the Play button: the story as its clip (a video), over the page; closing it comes back to the step it was on
    const video = options.video !== false && !options.onVideo ? attachVideo(container, story, player, lang ?? 'en', { ...VIDEO_EN, ...options.videoLabels }, () => { mark(player.index); scrollTo(player.index); }) : null;
    if (video || (options.video !== false && options.onVideo)) {
        const vb = h('button', { type: 'button', class: 'play-video' });
        vb.innerHTML = `${svg(ICON.play, true)}<span></span>`;
        vb.lastElementChild.textContent = ({ ...VIDEO_EN, ...options.videoLabels }).open;
        vb.addEventListener('click', () => (options.onVideo ? options.onVideo(player.index) : video.open()));
        // next to play, pause and the arrows when the page has them; else under the steps
        if (next.isConnected)
            next.after(vb);
        else
            (skip ?? dots).after(vb);
    }
    const skipFor = (i) => { if (skip)
        skip.hidden = !intro.includes(i + 1); };
    const unsubs = [
        player.on('step', (e) => { mark(e.index); scrollTo(e.index); keep(e.index); skipFor(e.index); }),
        player.on('layers', (e) => onLayers(e.index)),
        player.on('pause', stopped),
        player.on('end', stopped),
    ];
    // only a scroll by hand moves the story (wheel, touch, keys, the scrollbar), never a layout change: the card that
    // reaches the middle of the list becomes the step, and the story pauses
    let hand = 0;
    const byHand = () => { hand = now() + 1500; };
    for (const ev of ['wheel', 'touchmove', 'keydown', 'pointerdown'])
        list.addEventListener(ev, byHand, { passive: true });
    const io = new IntersectionObserver((entries) => {
        if (now() < ours || now() > hand)
            return;
        for (const en of entries) {
            if (!en.isIntersecting)
                continue;
            const i = Number(en.target.dataset.step);
            if (i !== player.index) {
                if (player.playing)
                    player.pause();
                player.goTo(i);
            }
        }
    }, { root: list, rootMargin: '-45% 0px -45% 0px', threshold: 0 });
    cards.forEach((c) => io.observe(c));
    list.addEventListener('scroll', () => { if (now() >= ours)
        hint.hidden = true; }, { passive: true });
    // the wheel over the map: zoom around the center (the default), or scroll the story (wheel: 'story')
    const mapEl = player.map.getContainer();
    const split = () => {
        mapEl.classList.toggle('maplibre-story-split-map', layout === 'split' && !narrowQ.matches);
        player.map.resize?.();
    };
    if (layout === 'split') {
        narrowQ.addEventListener('change', split);
        split();
    }
    const zoom = player.map.scrollZoom;
    const toStory = options.wheel === 'story';
    const onWheel = (e) => { if (e.ctrlKey)
        return; e.preventDefault(); byHand(); list.scrollBy({ top: e.deltaY * (e.deltaMode === 1 ? 32 : 1), behavior: 'auto' }); };
    // the map's own wheel zoom, as it was, is given back on destroy
    const zoomWas = zoom?.isEnabled?.() ?? true;
    if (toStory) {
        zoom?.disable();
        mapEl.addEventListener('wheel', onWheel, { passive: false });
    }
    else
        zoom?.enable({ around: 'center' });
    // the keyboard anywhere but in a form field: arrows change the step, Space plays or pauses
    const onKey = (e) => {
        const t = e.target;
        if (t?.closest?.('input, textarea, select, [contenteditable]') || e.altKey || e.ctrlKey || e.metaKey)
            return;
        if (e.key === 'ArrowRight' || (e.key === 'ArrowDown' && t === list)) {
            e.preventDefault();
            choose(player.index + 1);
        }
        else if (e.key === 'ArrowLeft' || (e.key === 'ArrowUp' && t === list)) {
            e.preventDefault();
            choose(player.index - 1);
        }
        else if (e.key === ' ' && !t?.closest?.('button, a')) {
            e.preventDefault();
            flip();
        }
    };
    doc.addEventListener('keydown', onKey);
    // a refresh or a link with #step-N opens at that step, without the flight from the first one
    const asked = remember ? /^#step-(\d+)$/.exec(win.location.hash) : null;
    if (asked) {
        const i = Math.min(n, Math.max(1, Number(asked[1]))) - 1;
        if (i !== player.index) {
            const rm = reducedMotionSetting(player);
            player.reducedMotion = true;
            player.goTo(i);
            player.reducedMotion = rm;
        }
    }
    mark(player.index);
    playing();
    skipFor(player.index);
    onLayers(player.index);
    win.requestAnimationFrame(() => { ours = now() + 200; list.scrollTop = center(cards[player.index]); });
    // The map's own attribution folds into its (i) button on a story page, so a long list of sources never covers the
    // panel, the hints or the scale; a click opens it.
    const fold = () => {
        const a = player.map.getContainer().querySelector('.maplibregl-ctrl-attrib');
        if (!a)
            return false;
        a.classList.add('maplibregl-compact');
        a.classList.remove('maplibregl-compact-show');
        return true;
    };
    let watch = null;
    if (!fold() && typeof MutationObserver === 'function') {
        watch = new MutationObserver(() => { if (fold()) {
            watch?.disconnect();
            watch = null;
        } });
        watch.observe(player.map.getContainer(), { childList: true, subtree: true });
    }
    // MapLibre unfolds it again on a wide resize; fold it back after its own handler
    let refold;
    const onResize = () => { refold = setTimeout(fold, 0); };
    win.addEventListener('resize', onResize);
    return {
        element: aside, cards,
        destroy() {
            video?.destroy();
            io.disconnect();
            doc.removeEventListener('keydown', onKey);
            if (toStory)
                mapEl.removeEventListener('wheel', onWheel);
            narrowQ.removeEventListener('change', shape);
            narrowQ.removeEventListener('change', split);
            mapEl.classList.remove('maplibre-story-split-map');
            unsubs.forEach((u) => u());
            aside.remove();
            container.removeEventListener('story-toggle', onToggle);
            win.removeEventListener('resize', onResize);
            clearTimeout(refold);
            watch?.disconnect();
            watch = null;
            if (toStory && zoomWas)
                zoom?.enable();
        },
    };
}
