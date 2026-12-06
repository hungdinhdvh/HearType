import type { Sentence } from '../captions/types';
import type { PlayerPort } from './video-port';

/** Start this much before the sentence and stop this much after it (spec 5.6), never into a neighbouring sentence. */
export const LEAD_IN_MS = 100;
export const TAIL_MS = 200;
/**
 * With the next sentence close, stop this much before it starts. Its first sound often starts a little before its
 * caption does, the stop lands up to a frame late, and the device keeps playing what it has buffered (~20 ms built-in
 * output, more over Bluetooth): stopping right at its start still let "Hi Be…" through.
 */
export const END_GUARD_MS = 150;
/** A playhead further than this outside the sentence means the learner seeked. */
export const USER_JUMP_TOLERANCE_MS = 1000;
/** Step size for keyboard seeking inside the current sentence. */
export const SEEK_STEP_MS = 2000;
/** Slack for reading back the cue point (`startMs - LEAD_IN_MS`) through the video's float seconds. */
const CUE_SLACK_MS = 50;

/**
 * A sentence to play. `notBeforeMs` (the previous sentence's end) and `notAfterMs` (the next one's start) bound the
 * lead-in and tail: back-to-back captions leave no gap, and a fixed tail would play the next sentence's first word.
 */
export interface PlayRange {
  startMs: number;
  endMs: number;
  notBeforeMs?: number;
  notAfterMs?: number;
}

/** A sentence bounded by its neighbours in `sentences`. */
export function rangeAmong(sentences: readonly Sentence[], s: Sentence): PlayRange {
  const i = sentences.indexOf(s);
  const prev = i > 0 ? sentences[i - 1] : undefined;
  const next = i >= 0 ? sentences[i + 1] : undefined;
  return {
    startMs: s.startMs,
    endMs: s.endMs,
    ...(prev ? { notBeforeMs: prev.endMs } : {}),
    ...(next ? { notAfterMs: next.startMs } : {}),
  };
}

/** Where playback starts: LEAD_IN_MS early, but not into the previous sentence, and never after the sentence starts. */
const cuePoint = (r: Pick<PlayRange, 'startMs' | 'notBeforeMs'>): number =>
  Math.max(0, Math.min(r.startMs, Math.max(r.startMs - LEAD_IN_MS, r.notBeforeMs ?? -Infinity)));

/**
 * Where playback stops: TAIL_MS after the sentence, but END_GUARD_MS clear of the next one; never more than
 * END_GUARD_MS before the sentence's own end.
 */
const stopPoint = (r: PlayRange): number =>
  r.notAfterMs === undefined
    ? r.endMs + TAIL_MS
    : Math.max(r.endMs - END_GUARD_MS, Math.min(r.endMs + TAIL_MS, r.notAfterMs - END_GUARD_MS));

/** Where the learner stops hearing the sentence: its end, or earlier when playback stops short of a close next one. */
export const audibleEnd = (r: PlayRange): number => Math.min(r.endMs, stopPoint(r));

const copy = ({ startMs, endMs, notBeforeMs, notAfterMs }: PlayRange): PlayRange => ({
  startMs,
  endMs,
  ...(notBeforeMs !== undefined ? { notBeforeMs } : {}),
  ...(notAfterMs !== undefined ? { notAfterMs } : {}),
});

/** Plays one sentence and pauses at its end; steps aside for ads and for the learner's own seeking. */
export class SentencePlayer {
  private range: PlayRange | null = null;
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

  play(range: PlayRange): void {
    this.cancel();
    this.range = copy(range);
    this.begin(() => {
      this.port.seekMs(cuePoint(range));
      this.port.setPlaybackRate(this.rate);
      this.port.play();
    });
  }

  /** Paused just before the sentence, for the learner to start it (spec 5.1 step 5). */
  cue(range: Pick<PlayRange, 'startMs' | 'notBeforeMs'>): void {
    this.cancel();
    this.begin(() => {
      this.port.seekMs(cuePoint(range));
      this.port.pause();
    });
  }

  /**
   * The play bar's ▶: goes on from the playhead when it is paused inside the sentence (or at its cue point),
   * otherwise plays the sentence from the start.
   */
  resume(range: PlayRange): void {
    const t = this.port.currentTimeMs();
    // At or past audibleEnd the learner has heard the sentence: ▶ plays it again from the start instead of just the tail.
    const inside = t >= cuePoint(range) - CUE_SLACK_MS && t < audibleEnd(range) - CUE_SLACK_MS;
    if (!inside || this.port.isAdShowing()) return this.play(range);
    this.cancel();
    this.range = copy(range);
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
  seek(range: PlayRange, ms: number): void {
    if (this.port.isAdShowing()) return;
    const playing = !this.port.isPaused();
    this.cancel();
    this.port.seekMs(Math.min(Math.max(ms, range.startMs), range.endMs));
    if (!playing) return;
    this.range = copy(range);
    this.stopFrames = this.port.onFrame(() => this.onFrame());
  }

  /** Keyboard ±step seek: clamps inside `[startMs, audibleEnd]` and plays on to the sentence end. */
  stepSeek(range: PlayRange, deltaMs: number): void {
    if (this.port.isAdShowing()) return;
    const end = audibleEnd(range);
    const base = Math.min(Math.max(this.port.currentTimeMs(), range.startMs), end);
    const target = Math.min(Math.max(base + deltaMs, range.startMs), end);
    if (target >= end) {
      this.cancel();
      this.port.seekMs(end);
      this.port.pause();
      return;
    }
    if (target <= range.startMs) {
      this.play(range);
      return;
    }
    this.cancel();
    this.range = copy(range);
    this.port.seekMs(target);
    this.port.setPlaybackRate(this.rate);
    this.port.play();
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
    const stopAt = stopPoint(r);
    if (t < cuePoint(r) - USER_JUMP_TOLERANCE_MS || t > stopAt + USER_JUMP_TOLERANCE_MS) {
      this.cancel();
      return;
    }
    if (t >= stopAt) {
      this.port.pause();
      this.cancel();
    }
  }
}
