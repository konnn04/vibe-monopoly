/** Timers that slow down, speed up and pause together. */
export class Clock {
  private waits = new Set<{ left: number; since: number; timer?: ReturnType<typeof setTimeout>; done: () => void }>();
  private rate = 1;
  private dead = false;

  setRate(rate: number): void {
    if (rate === this.rate) return;
    const now = performance.now();
    for (const w of this.waits) {
      w.left -= (now - w.since) * this.rate;
      w.since = now;
    }
    this.rate = rate;
    this.waits.forEach((w) => this.arm(w));
  }

  wait(ms: number): Promise<void> {
    return new Promise((resolve) => {
      if (this.dead) return;
      const w = { left: ms, since: performance.now(), done: resolve };
      this.waits.add(w);
      this.arm(w);
    });
  }

  /** Pending waits never finish, which ends every sequence built on them. */
  dispose(): void {
    this.dead = true;
    this.waits.forEach((w) => clearTimeout(w.timer));
    this.waits.clear();
  }

  private arm(w: { left: number; since: number; timer?: ReturnType<typeof setTimeout>; done: () => void }): void {
    clearTimeout(w.timer);
    if (this.rate <= 0) return;
    const finish = () => {
      if (this.waits.delete(w)) w.done();
    };
    const ms = w.left / this.rate;
    // Near-zero waits only happen in tests, where real timers would add up to minutes.
    if (ms < 0.05) queueMicrotask(finish);
    else w.timer = setTimeout(finish, ms);
  }
}
