/** The Mercator latitude limit MapLibre can show. */
export const MAX_LATITUDE = 85.051129;
/** The highest zoom a step's camera may ask for. */
export const MAX_ZOOM = 24;
/** The highest pitch a step's camera may ask for, in degrees. */
export const MAX_PITCH = 85;
const LANG = /^[A-Za-z]{2,3}(-[A-Za-z0-9]{1,8})*$/;
const isObject = (v) => typeof v === 'object' && v !== null && !Array.isArray(v);
const isNumber = (v) => typeof v === 'number' && Number.isFinite(v);
const isExtension = (k) => k.startsWith('x-');
/**
 * Checks a parsed JSON value against the story format v1. Every problem is reported, not only the first.
 * Fields whose name starts with `x-` are left alone (extensions); any other unknown field is an error.
 */
export function validateStory(input) {
    const errors = [];
    const err = (path, message) => errors.push({ path, message: `${path || 'story'} ${message}` });
    const known = (obj, path, keys) => {
        for (const k of Object.keys(obj)) {
            if (!keys.includes(k) && !isExtension(k))
                err(path ? `${path}.${k}` : k, 'is not a known field (extensions must start with "x-")');
        }
    };
    const text = (v, path) => {
        if (typeof v === 'string')
            return;
        if (isObject(v)) {
            const keys = Object.keys(v);
            if (keys.length === 0)
                return err(path, 'must have at least one language');
            for (const k of keys) {
                if (!LANG.test(k))
                    err(`${path}.${k}`, 'must be keyed by a language code such as "en" or "pt-BR"');
                else if (typeof v[k] !== 'string')
                    err(`${path}.${k}`, 'must be a string');
            }
            return;
        }
        err(path, 'must be a string or an object of strings keyed by language code');
    };
    const range = (v, path, min, max) => {
        if (!isNumber(v) || v < min || v > max)
            err(path, `must be a number between ${min} and ${max}`);
    };
    if (!isObject(input)) {
        err('', 'must be an object');
        return { ok: false, story: null, errors };
    }
    known(input, '', ['$schema', 'version', 'id', 'title', 'lang', 'steps']);
    if (input.$schema !== undefined && typeof input.$schema !== 'string')
        err('$schema', 'must be a string (the URL of the schema)');
    if (input.version !== 1)
        err('version', 'must be 1');
    if (input.id !== undefined && (typeof input.id !== 'string' || input.id === ''))
        err('id', 'must be a non-empty string');
    if (input.title !== undefined)
        text(input.title, 'title');
    if (input.lang !== undefined) {
        if (!Array.isArray(input.lang))
            err('lang', 'must be an array of language codes');
        else
            input.lang.forEach((l, i) => { if (typeof l !== 'string' || !LANG.test(l))
                err(`lang[${i}]`, 'must be a language code such as "en" or "pt-BR"'); });
    }
    if (!Array.isArray(input.steps) || input.steps.length === 0) {
        err('steps', 'must be a non-empty array');
    }
    else {
        input.steps.forEach((step, i) => {
            const p = `steps[${i}]`;
            if (!isObject(step))
                return err(p, 'must be an object');
            known(step, p, ['camera', 'duration', 'flight', 'title', 'text', 'layers']);
            const cam = step.camera;
            if (!isObject(cam))
                err(`${p}.camera`, 'must be an object with center and zoom');
            else {
                known(cam, `${p}.camera`, ['center', 'zoom', 'bearing', 'pitch']);
                const c = cam.center;
                if (!Array.isArray(c) || c.length !== 2)
                    err(`${p}.camera.center`, 'must be [longitude, latitude]');
                else {
                    range(c[0], `${p}.camera.center[0]`, -180, 180);
                    range(c[1], `${p}.camera.center[1]`, -MAX_LATITUDE, MAX_LATITUDE);
                }
                range(cam.zoom, `${p}.camera.zoom`, 0, MAX_ZOOM);
                if (cam.bearing !== undefined)
                    range(cam.bearing, `${p}.camera.bearing`, -360, 360);
                if (cam.pitch !== undefined)
                    range(cam.pitch, `${p}.camera.pitch`, 0, MAX_PITCH);
            }
            const okDuration = isNumber(step.duration) && step.duration > 0;
            if (!okDuration)
                err(`${p}.duration`, 'must be a number of seconds greater than 0');
            if (step.flight !== undefined) {
                if (!isNumber(step.flight) || step.flight < 0)
                    err(`${p}.flight`, 'must be a number of seconds, 0 or more');
                else if (okDuration && step.flight > step.duration)
                    err(`${p}.flight`, `must not be longer than the step duration (${step.duration} s)`);
            }
            if (step.title !== undefined)
                text(step.title, `${p}.title`);
            if (step.text !== undefined)
                text(step.text, `${p}.text`);
            if (step.layers !== undefined) {
                if (!isObject(step.layers))
                    err(`${p}.layers`, 'must be an object keyed by layer id');
                else
                    for (const [id, st] of Object.entries(step.layers)) {
                        const lp = `${p}.layers.${id}`;
                        if (!isObject(st)) {
                            err(lp, 'must be an object with visible, opacity or filter');
                            continue;
                        }
                        known(st, lp, ['visible', 'opacity', 'filter']);
                        if (st.visible !== undefined && typeof st.visible !== 'boolean')
                            err(`${lp}.visible`, 'must be true or false');
                        if (st.opacity !== undefined)
                            range(st.opacity, `${lp}.opacity`, 0, 1);
                        if (st.filter !== undefined && st.filter !== null && !Array.isArray(st.filter) && typeof st.filter !== 'boolean') {
                            err(`${lp}.filter`, 'must be a filter expression (an array), a boolean or null');
                        }
                    }
            }
        });
    }
    return errors.length === 0
        ? { ok: true, story: input, errors: [] }
        : { ok: false, story: null, errors };
}
/** Like `validateStory`, but throws one error listing every problem. Returns the story typed. */
export function parseStory(input) {
    const r = validateStory(input);
    if (!r.ok)
        throw new Error(`Invalid story:\n${r.errors.map((e) => `- ${e.message}`).join('\n')}`);
    return r.story;
}
