import { frameText, OVERLAY_CSS } from './frame-text.js';
import { stepStart, totalSeconds } from './timeline.js';
/** The English texts of the video view. */
export const VIDEO_EN = {
    open: 'Play', close: 'Back to the story', region: 'The story as a video', controls: 'Video controls', prev: 'Previous step',
    next: 'Next step', play: 'Play', pause: 'Pause', mute: 'Sound off', unmute: 'Sound on', replay: 'Watch again', progress: 'Video progress',
    step: (n, t) => `Step ${n} of ${t}`,
};
const mmss = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
const x = (st, k) => st[k];
/**
 * Builds the video view of a story at the end of `container`, hidden until `open()`. `lang` picks the texts on the
 * frame, `L` gives the texts of the controls (`VIDEO_EN` in English), and `onClose` is called each time it closes.
 */
export function attachVideo(container, story, player, lang, L, onClose) {
    const doc = container.ownerDocument;
    const h = (tag, attrs = {}, ...kids) => {
        const e = doc.createElement(tag);
        for (const [k, v] of Object.entries(attrs))
            e.setAttribute(k, v);
        e.append(...kids);
        return e;
    };
    if (!doc.getElementById('msv-style')) {
        const css = h('style', { id: 'msv-style' });
        css.textContent = OVERLAY_CSS;
        doc.head.append(css);
    }
    const n = story.steps.length, total = totalSeconds(story);
    const shown = story.steps.map((st) => x(st, 'x-video') !== false);
    const root = h('div', { class: 'msv', role: 'region', 'aria-label': L.region, hidden: '' });
    const overlay = h('div', { class: 'msr-overlay', 'aria-hidden': 'true' });
    const live = h('p', { class: 'msv-live', 'aria-live': 'polite' });
    const btn = (cls, label, text) => { const b = h('button', { type: 'button', class: cls, 'aria-label': label, title: label }, text); return b; };
    const prev = btn('msv-prev', L.prev, '⏮'), toggle = btn('msv-toggle', L.play, '▶'), next = btn('msv-next', L.next, '⏭');
    const mute = btn('msv-mute', L.mute, '🔊'), close = btn('msv-close', L.close, '✕'), replay = h('button', { type: 'button', class: 'msv-replay', hidden: '' }, L.replay);
    const fill = h('span', { class: 'msv-fill' });
    const bar = h('div', { class: 'msv-progress', role: 'slider', tabindex: '0', 'aria-label': L.progress, 'aria-valuemin': '1', 'aria-valuemax': String(n) }, fill);
    story.steps.forEach((_, i) => { if (shown[i]) {
        const m = h('span', { class: 'msv-mark', 'data-step': String(i) });
        m.style.left = `${(stepStart(story, i) / total) * 100}%`;
        bar.append(m);
    } });
    const time = h('span', { class: 'msv-time', 'aria-hidden': 'true' });
    const controls = h('div', { class: 'msv-controls', role: 'group', 'aria-label': L.controls }, replay, prev, toggle);
    const audioSrc = x(story, 'x-audio');
    const audio = audioSrc?.src ? h('audio', { src: audioSrc.src, preload: 'auto' }) : null;
    if (audio)
        controls.append(mute);
    controls.append(next, bar, time);
    if (audio && audioSrc?.credit)
        controls.append(h('span', { class: 'msv-credit' }, audioSrc.credit));
    controls.append(close);
    root.append(overlay, controls, live);
    container.append(root);
    const land = () => { const w = doc.defaultView; root.classList.toggle('msr-land', w.innerWidth > w.innerHeight); root.classList.toggle('msr-port', w.innerWidth <= w.innerHeight); };
    let on = false, lastStep = -1;
    const paint = () => {
        if (!on)
            return;
        const t = player.time, ft = frameText(story, t, lang);
        overlay.innerHTML = ft.html;
        overlay.dataset.end = String(ft.end);
        fill.style.width = `${Math.min(100, (t / total) * 100)}%`;
        time.textContent = `${mmss(t)} / ${mmss(total)}`;
        bar.setAttribute('aria-valuenow', String(player.index + 1));
        bar.setAttribute('aria-valuetext', `${L.step(player.index + 1, n)}, ${mmss(t)}`);
        for (const m of bar.querySelectorAll('.msv-mark'))
            m.classList.toggle('is-current', Number(m.dataset.step) === player.index);
        const playing = player.playing;
        toggle.textContent = playing ? '⏸' : '▶';
        toggle.setAttribute('aria-label', playing ? L.pause : L.play);
        toggle.title = playing ? L.pause : L.play;
        if (player.index !== lastStep) {
            lastStep = player.index;
            const info = player.stepInfo(player.index);
            live.textContent = `${L.step(player.index + 1, n)}: ${info.title ?? ''}. ${info.text ?? ''}`;
        }
    };
    // a step left out of the video is passed over while it plays
    const skip = () => {
        if (!on || shown[player.index])
            return;
        let k = player.index;
        while (k < n && !shown[k])
            k++;
        if (k < n)
            player.seek(stepStart(story, k));
        else
            player.pause();
    };
    const sync = () => { if (!audio)
        return; if (Math.abs(audio.currentTime - player.time) > 0.3)
        audio.currentTime = player.time; };
    const offs = [
        player.on('progress', () => { skip(); paint(); }),
        player.on('step', () => { skip(); paint(); }),
        player.on('play', () => { replay.hidden = true; if (audio && on) {
            sync();
            void audio.play().catch(() => { });
        } paint(); }),
        player.on('pause', () => { audio?.pause(); paint(); }),
        player.on('end', () => { audio?.pause(); replay.hidden = false; paint(); }),
    ];
    const seekAt = (e) => {
        const r = bar.getBoundingClientRect(), share = Math.min(1, Math.max(0, (e.clientX - r.left) / r.width));
        player.seek(share * total);
        sync();
        paint();
    };
    const go = (i) => { let k = Math.max(0, Math.min(n - 1, i)); const d = i < player.index ? -1 : 1; while (k > 0 && k < n - 1 && !shown[k])
        k += d; player.goTo(k); };
    prev.addEventListener('click', () => go(player.index - 1));
    next.addEventListener('click', () => go(player.index + 1));
    toggle.addEventListener('click', () => { if (player.playing)
        player.pause();
    else
        player.play(); });
    replay.addEventListener('click', () => { player.seek(0); player.play(); });
    mute.addEventListener('click', () => { if (!audio)
        return; audio.muted = !audio.muted; mute.textContent = audio.muted ? '🔇' : '🔊'; mute.setAttribute('aria-label', audio.muted ? L.unmute : L.mute); mute.setAttribute('aria-pressed', String(audio.muted)); });
    close.addEventListener('click', () => api.close());
    bar.addEventListener('pointerdown', (e) => { bar.setPointerCapture(e.pointerId); seekAt(e); });
    bar.addEventListener('pointermove', (e) => { if (bar.hasPointerCapture(e.pointerId))
        seekAt(e); });
    bar.addEventListener('keydown', (e) => {
        const k = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
        if (k !== undefined) {
            e.preventDefault();
            go(player.index + k);
        }
        if (e.key === 'Home') {
            e.preventDefault();
            go(0);
        }
        if (e.key === 'End') {
            e.preventDefault();
            go(n - 1);
        }
    });
    const onKey = (e) => {
        if (!on)
            return;
        const t = e.target;
        // the page's own keys wait while the video is open
        if (e.key === 'Escape') {
            e.preventDefault();
            e.stopPropagation();
            api.close();
            return;
        }
        if (t?.closest?.('.msv-progress')) {
            e.stopPropagation();
            return;
        }
        const onButton = !!t?.closest?.('button');
        if (e.key === ' ' && !onButton) {
            e.preventDefault();
            e.stopPropagation();
            toggle.click();
        }
        else if (e.key === 'ArrowRight' && !onButton) {
            e.preventDefault();
            e.stopPropagation();
            go(player.index + 1);
        }
        else if (e.key === 'ArrowLeft' && !onButton) {
            e.preventDefault();
            e.stopPropagation();
            go(player.index - 1);
        }
        else if (e.key === ' ' || e.key.startsWith('Arrow'))
            e.stopPropagation();
    };
    doc.addEventListener('keydown', onKey, true);
    const onResize = () => land();
    doc.defaultView?.addEventListener('resize', onResize);
    let back = null, pad = null;
    const shut = () => {
        on = false;
        player.pause();
        audio?.pause();
        root.hidden = true;
        doc.documentElement.classList.remove('is-story-video');
        if (pad)
            player.map.setPadding?.(pad);
    };
    const api = {
        element: root,
        open() {
            if (on)
                return;
            on = true;
            back = doc.activeElement;
            // the clip's cameras fill the whole screen: the room kept for the page's panel is given back while it plays
            const m = player.map;
            pad = m.getPadding?.() ?? null;
            m.setPadding?.({ top: 0, bottom: 0, left: 0, right: 0 });
            land();
            root.hidden = false;
            doc.documentElement.classList.add('is-story-video');
            replay.hidden = true;
            lastStep = -1;
            let k = 0;
            while (k < n - 1 && !shown[k])
                k++;
            player.seek(stepStart(story, k));
            paint();
            player.play();
            toggle.focus();
        },
        close() {
            if (!on)
                return;
            shut();
            onClose?.();
            back?.focus?.();
        },
        destroy() {
            if (on)
                shut(); // open: the page gets its class, padding and paused player back, without the close callback
            for (const off of offs)
                off();
            doc.removeEventListener('keydown', onKey, true);
            doc.defaultView?.removeEventListener('resize', onResize);
            root.remove();
        },
    };
    return api;
}
