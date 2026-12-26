// SPDX-FileCopyrightText: 2026 Alexa Cristina (MapTheClouds)
// SPDX-License-Identifier: MIT
/** A small typed event emitter: `on` returns a function that removes the listener. */
export class Emitter {
    #listeners = new Map();
    on(type, listener) {
        let set = this.#listeners.get(type);
        if (!set)
            this.#listeners.set(type, (set = new Set()));
        set.add(listener);
        return () => this.off(type, listener);
    }
    off(type, listener) {
        this.#listeners.get(type)?.delete(listener);
    }
    emit(type, event) {
        for (const l of [...(this.#listeners.get(type) ?? [])])
            l(event);
    }
    clearListeners() {
        this.#listeners.clear();
    }
}
