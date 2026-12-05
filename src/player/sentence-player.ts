import type { PlayerPort } from './video-port';

/** Start this much before the sentence and stop this much after it (spec 5.6). */
export const LEAD_IN_MS = 100;
export const TAIL_MS = 200;
/** A playhead further than this outside the sentence means the learner seeked. */
export const USER_JUMP_TOLERANCE_MS = 1000;
/** Slack for reading back the cue point (`startMs - LEAD_IN_MS`) through the video's float seconds. */
const CUE_SLACK_MS = 50;

type Range = { startMs: number; endMs: number };

/** Plays one sentence and pauses at its end; steps aside for ads and for the learner's own seeking. */
export class SentencePlayer {
  private range: { startMs: number; endMs: number } | null = null;
  /** Seek (and play or pause) held back until the ad on screen ends: an ad plays in the same <video> (spec 5.6). */
  private pendingStart: (() => void) | null = null;
  private stopFrames: (() => void) | null = null;
  private rate = 1;

  constructor(private readonly port: PlayerPort) {}

  get active(): boolean {
    return this.range !== null;
  }

  /** Applies arbitrary speeds (e.g. 0.6x, 1.3x) directly on <video>, since YouTube's player API may quantize. */
  setRate(rate: number): void {
    this.rate = rate;
    if (!this.port.isAdShowing()) this.port.setPlaybackRate(rate);
  }

  play(range: { startMs: number; endMs: number }): void {
    this.cancel();
    this.range = { startMs: range.startMs, endMs: range.endMs };
    this.begin(() => {
      this.port.seekMs(Math.max(0, range.startMs - LEAD_IN_MS));
      this.port.setPlaybackRate(this.rate);
      this.port.play();
    });
  }

  /** Paused just before the sentence, for the learner to start it (spec 5.1 step 5). */
  cue(range: { startMs: number }): void {
    this.cancel();
    this.begin(() => {
      this.port.seekMs(Math.max(0, range.startMs - LEAD_IN_MS));
      this.port.pause();
    });
  }

  /**
   * The play bar's ▶: goes on from the playhead when it is paused inside the sentence (or at its cue point),
   * otherwise plays the sentence from the start.
   */
  resume(range: Range): void {
    const t = this.port.currentTimeMs();
    const inside = t >= range.startMs - LEAD_IN_MS - CUE_SLACK_MS && t < range.endMs;
    if (!inside || this.port.isAdShowing()) return this.play(range);
    this.cancel();
    this.range = { startMs: range.startMs, endMs: range.endMs };
    this.begin(() => {
      this.port.setPlaybackRate(this.rate);
      this.port.play();
    });
  }

  /** The play bar's ⏸. */
  pause(): void {
    this.cancel();
    this.port.pause();
  }

  /** The play bar's seek: stays inside the sentence; if the video is playing it still stops at the sentence end. */
  seek(range: Range, ms: number): void {
    if (this.port.isAdShowing()) return;
    const playing = !this.port.isPaused();
    this.cancel();
    this.port.seekMs(Math.min(Math.max(ms, range.startMs), range.endMs));
    if (!playing) return;
    this.range = { startMs: range.startMs, endMs: range.endMs };
    this.stopFrames = this.port.onFrame(() => this.onFrame());
  }

  cancel(): void {
    this.stopFrames?.();
    this.stopFrames = null;
    this.range = null;
    this.pendingStart = null;
  }

  dispose(): void {
    this.cancel();
  }

  private begin(start: () => void): void {
    if (this.port.isAdShowing()) this.pendingStart = start;
    else start();
    if (this.range || this.pendingStart) this.stopFrames = this.port.onFrame(() => this.onFrame());
  }

  private onFrame(): void {
    if (this.port.isAdShowing()) return;
    const start = this.pendingStart;
    if (start) {
      this.pendingStart = null;
      start();
      if (!this.range) this.cancel();
      return;
    }
    const r = this.range;
    if (!r) return;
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
