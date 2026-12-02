// Minimal event bus (no dependencies, no timers).
export class Bus {
  #h = new Map();
  on(evt, fn) { (this.#h.get(evt) ?? this.#h.set(evt, new Set()).get(evt)).add(fn); return () => this.#h.get(evt)?.delete(fn); }
  emit(evt, data) { for (const fn of [...(this.#h.get(evt) ?? [])]) { try { fn(data); } catch (e) { console.error(`bus ${evt}:`, e); } } }
}
