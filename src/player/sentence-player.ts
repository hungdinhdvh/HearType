import type { PlayerPort } from './video-port';

/** Start this much before the sentence and stop this much after it (spec 5.6). */
export const LEAD_IN_MS = 100;
export const TAIL_MS = 200;
/** A playhead further than this outside the sentence means the learner seeked. */
export const USER_JUMP_TOLERANCE_MS = 1000;

/** Plays one sentence and pauses at its end; steps aside for ads and for the learner's own seeking. */
export class SentencePlayer {
  private range: { startMs: number; endMs: number } | null = null;
  private stopFrames: (() => void) | null = null;

  constructor(private readonly port: PlayerPort) {}

  get active(): boolean {
    return this.range !== null;
  }

  play(range: { startMs: number; endMs: number }): void {
    this.cancel();
    this.range = { startMs: range.startMs, endMs: range.endMs };
    this.port.seekMs(Math.max(0, range.startMs - LEAD_IN_MS));
    this.port.play();
    this.stopFrames = this.port.onFrame(() => this.onFrame());
  }

  cancel(): void {
    this.stopFrames?.();
    this.stopFrames = null;
    this.range = null;
  }

  dispose(): void {
    this.cancel();
  }

  private onFrame(): void {
    const r = this.range;
    if (!r || this.port.isAdShowing()) return;
    const t = this.port.currentTimeMs();
    const stopAt = r.endMs + TAIL_MS;
    if (t < r.startMs - LEAD_IN_MS - USER_JUMP_TOLERANCE_MS || t > stopAt + USER_JUMP_TOLERANCE_MS) {
      this.cancel();
      return;
    }
    if (t >= stopAt) {
      this.port.pause();
      this.cancel();
    }
  }
}
