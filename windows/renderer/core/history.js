// "Go back if I scrolled too far". Port of recordJump / noteSettled / goBack / goForward from Sources/FinallyPDF/AppModel.swift.
// A position is { page, x?, y?, frac? } (page 0-based). The module is pure: callers pass the current position in.

export const MAX = 40;

export class NavHistory {
  constructor() { this.back = []; this.forward = []; this.settled = null; }

  clear() { this.back = []; this.forward = []; this.settled = null; }
  dismiss() { this.back = []; this.forward = []; }

  /** Call BEFORE a programmatic jump: remembers where you were. */
  recordJump(here) {
    if (!here) return;
    if (this.back.length === 0 || this.back[this.back.length - 1].page !== here.page) {
      this.back.push(here);
      if (this.back.length > MAX) this.back.shift();
    }
    this.forward = [];
    this.settled = null;
  }

  /** Called ~0.7 s after scrolling stops. Ending up 2+ pages from where you last rested turns the old spot into a way back. */
  noteSettled(here) {
    if (!here) return;
    const s = this.settled;
    if (s && Math.abs(here.page - s.page) >= 2) {
      if (this.back.length === 0 || this.back[this.back.length - 1].page !== s.page) {
        this.back.push(s);
        if (this.back.length > MAX) this.back.shift();
      }
      this.forward = [];
    }
    this.settled = here;
  }

  /** Returns the position to move to (or null). `here` is the current exact position. */
  goBack(here) {
    const t = this.back.pop();
    if (!t) return null;
    if (here) this.forward.push(here);
    this.settled = null;
    return t;
  }

  goForward(here) {
    const t = this.forward.pop();
    if (!t) return null;
    if (here) this.back.push(here);
    this.settled = null;
    return t;
  }

  get lastBack() { return this.back[this.back.length - 1] ?? null; }
  get lastForward() { return this.forward[this.forward.length - 1] ?? null; }
}
