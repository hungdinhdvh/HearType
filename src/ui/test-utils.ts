import { act } from '@testing-library/preact';
import { createSession, reduce } from '../session/reducer';
import { sentences } from '../session/test-helpers';
import type { SessionAction, SessionState } from '../session/types';
import type { PlaybackClock } from './SentenceBar';

export const EXAMPLE = 'So today I want to talk to you about something that changed my life.';

export function sessionOf(texts: string[], ...actions: SessionAction[]): SessionState {
  let s = createSession(sentences(...texts.map((t, i): [number, string] => [i * 10000 + 1000, t])), 'manual');
  for (const a of actions) s = reduce(s, a).state;
  return s;
}

export function manySentences(n: number): string[] {
  return Array.from({ length: n }, (_, i) => `Sentence number ${i} here.`);
}

/** A video clock driven by hand: `tick` moves the playhead and runs one animation frame. */
export class FakeClock implements PlaybackClock {
  timeMs = 0;
  playing = false;
  frames = new Set<() => void>();
  read = () => ({ timeMs: this.timeMs, playing: this.playing });
  onFrame(cb: () => void) {
    this.frames.add(cb);
    return () => void this.frames.delete(cb);
  }
  tick(timeMs: number, playing = this.playing) {
    this.timeMs = timeMs;
    this.playing = playing;
    act(() => [...this.frames].forEach((cb) => cb()));
  }
}
