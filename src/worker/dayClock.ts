/**
 * The time the map is drawn at, in game days. The simulation answers in whole days at uneven moments
 * (the day's own work, the message, a busy screen), so drawing straight from the last answer makes
 * units stop and jump. This clock runs on at the pace the days really arrive, a little behind them,
 * and only speeds up or slows down to stay there. It never goes backwards.
 */
export class DayClock {
  private shown = 0;
  private read = 0;
  private tick = 0;
  private tickAt = 0;
  /** Milliseconds a day has really been taking. */
  private ms = 0;
  private speed = 0;
  private nominal = 0;

  /** A new answer from the simulation. `nominal` is the set length of a day at this speed. */
  update(tick: number, speed: number, nominal: number, now: number) {
    this.at(now);
    if (speed !== this.speed) {
      // Paused or a new pace: the day under way starts over, as it does in the worker.
      this.speed = speed;
      this.nominal = this.ms = nominal;
      this.tickAt = now;
    } else if (tick !== this.tick) {
      const took = (now - this.tickAt) / Math.max(1, tick - this.tick);
      // A held clock (a battle waiting, a hidden tab) says nothing about the pace.
      if (speed && took < this.nominal * 3) this.ms += (took - this.ms) * 0.2;
      this.tickAt = now;
    }
    // Another game loaded, or days run all at once: go straight there.
    if (tick < this.tick || tick - this.shown > 3) this.shown = tick;
    this.tick = tick;
  }

  /** The day drawn at `now` (milliseconds), with its fraction. */
  at(now: number): number {
    const dt = Math.max(0, now - this.read);
    this.read = now;
    if (!this.speed || !this.ms) return this.shown;
    // A fifth of a day behind, so that a late answer does not stop the march.
    const target = this.tick + Math.min(1.2, (now - this.tickAt) / this.ms) - 0.2;
    const rate = Math.min(1.6, Math.max(0.4, 1 + (target - this.shown)));
    this.shown = Math.max(this.shown, Math.min(this.tick + 1, this.shown + (Math.min(dt, 250) / this.ms) * rate));
    return this.shown;
  }
}
