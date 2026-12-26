/** The opacity paint properties of each layer type. Types not listed (hillshade, custom) have none. */
export const OPACITY_PROPERTIES = {
    background: ['background-opacity'],
    fill: ['fill-opacity'],
    line: ['line-opacity'],
    circle: ['circle-opacity', 'circle-stroke-opacity'],
    symbol: ['icon-opacity', 'text-opacity'],
    raster: ['raster-opacity'],
    'fill-extrusion': ['fill-extrusion-opacity'],
    heatmap: ['heatmap-opacity'],
    'color-relief': ['color-relief-opacity'],
};
/** Remembers each layer as the style had it, applies states, and puts the layers back on `restore`. */
export class LayerStates {
    #map;
    #originals = new Map();
    #applied = new Map();
    #warned = new Set();
    constructor(map) {
        this.#map = map;
    }
    #warn(key, message) {
        if (this.#warned.has(key))
            return;
        this.#warned.add(key);
        console.warn(`[maplibre-story] ${message}`);
    }
    #original(id, type) {
        let o = this.#originals.get(id);
        if (!o) {
            const m = this.#map;
            const opacity = {};
            for (const p of OPACITY_PROPERTIES[type] ?? [])
                opacity[p] = m.getPaintProperty(id, p);
            o = { visibility: m.getLayoutProperty(id, 'visibility'), opacity, filter: m.getFilter(id) };
            this.#originals.set(id, o);
        }
        return o;
    }
    /** Applies a layer's state again next time, even if unchanged (a motion has changed one of its properties). */
    forget(id) {
        this.#applied.delete(id);
    }
    /**
     * Sets every layer in `ids` to its state in `states`; a layer of `ids` absent from `states` goes back to
     * how the style had it. A layer missing from the style is a console warning, not an error.
     */
    apply(ids, states) {
        const m = this.#map;
        for (const id of ids) {
            const layer = m.getLayer(id);
            if (!layer) {
                this.#warn(`missing:${id}`, `layer "${id}" is not in the map style; its state is skipped.`);
                continue;
            }
            const o = this.#original(id, layer.type);
            const st = states[id] ?? {};
            const key = JSON.stringify(st);
            if (this.#applied.get(id) === key)
                continue;
            this.#applied.set(id, key);
            const visibility = st.visible === undefined ? o.visibility : st.visible ? 'visible' : 'none';
            if (m.getLayoutProperty(id, 'visibility') !== visibility)
                m.setLayoutProperty(id, 'visibility', visibility);
            const props = OPACITY_PROPERTIES[layer.type] ?? [];
            if (st.opacity !== undefined && props.length === 0) {
                this.#warn(`opacity:${id}`, `layer "${id}" (type ${layer.type}) has no opacity property; opacity is skipped.`);
            }
            for (const p of props)
                m.setPaintProperty(id, p, st.opacity === undefined ? o.opacity[p] : st.opacity);
            if ('filter' in st)
                m.setFilter(id, st.filter ?? null);
            else
                m.setFilter(id, o.filter ?? null);
        }
    }
    /** Puts every touched layer back as the style had it. */
    restore() {
        const m = this.#map;
        for (const [id, o] of this.#originals) {
            if (!m.getLayer(id))
                continue;
            m.setLayoutProperty(id, 'visibility', o.visibility);
            for (const [p, v] of Object.entries(o.opacity))
                m.setPaintProperty(id, p, v);
            m.setFilter(id, o.filter ?? null);
        }
        this.#originals.clear();
        this.#applied.clear();
    }
}
