/**
 * Picks a text in the best language: the requested languages in order, then the story's `lang` order,
 * then the first language the text has. A language without its region matches too (`pt` for `pt-BR`).
 * Returns null when there is no text.
 */
export function resolveText(text, lang, story) {
    if (text === undefined)
        return null;
    if (typeof text === 'string')
        return text;
    const wanted = [...(typeof lang === 'string' ? [lang] : lang ?? []), ...(story?.lang ?? [])];
    const keys = Object.keys(text);
    for (const w of wanted) {
        const exact = keys.find((k) => k.toLowerCase() === w.toLowerCase());
        if (exact !== undefined)
            return text[exact];
        const base = w.split('-')[0].toLowerCase();
        const near = keys.find((k) => k.split('-')[0].toLowerCase() === base);
        if (near !== undefined)
            return text[near];
    }
    const first = keys[0];
    return first === undefined ? null : text[first];
}
