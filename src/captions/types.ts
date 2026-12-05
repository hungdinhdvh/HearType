export type TrackKind = 'manual' | 'asr';

export interface TrackRef {
  languageCode: string;
  kind: TrackKind;
  vssId: string;
}

export interface CaptionTrack extends TrackRef {
  baseUrl: string;
  name: string;
}

export interface TimedWord {
  text: string;
  startMs: number;
  endMs: number;
  /** First word of a caption event (a cue). */
  cueStart: boolean;
  /** Timing comes from a real per-word offset (`tOffsetMs`), not interpolation. */
  precise: boolean;
  /** First letter was upper-cased by segmentation (unpunctuated captions); edits keep this consistent. */
  autoCap?: boolean;
  /** First word after a speaker change (`>>`, a dialogue dash or a `NAME:` label). Segmentation never joins across it. */
  turnStart?: true;
}

export interface Sentence {
  /** = startMs; stable across re-segmentation, used as the progress key. */
  id: number;
  startMs: number;
  endMs: number;
  text: string;
  words: TimedWord[];
}

export interface Json3Seg {
  utf8?: string;
  tOffsetMs?: number;
}

export interface Json3Event {
  tStartMs?: number;
  dDurationMs?: number;
  aAppend?: number;
  segs?: Json3Seg[];
}

export interface Json3 {
  events?: Json3Event[];
}
