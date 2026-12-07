import type { SegEdit } from '../captions/edits';
import type { Sentence, TrackKind } from '../captions/types';
import type { CheckResult } from '../scoring/check';

export type SentenceStatus = 'attempted' | 'done' | 'revealed';

export interface SentenceProgress {
  status: SentenceStatus;
  firstCheckCorrect: number;
  firstCheckTotal: number;
  ignoredWordIdx?: number[];
}

export interface SessionState {
  kind: TrackKind;
  baseSentences: Sentence[];
  edits: SegEdit[];
  /** = applyEdits(baseSentences, edits) */
  sentences: Sentence[];
  index: number;
  input: string;
  lastCheck: CheckResult | null;
  checkedInput: string | null;
  answerShown: boolean;
  /** Letters revealed per word index of the current sentence. */
  hints: Record<number, number>;
  /** Keyed by sentence id. */
  progress: Record<number, SentenceProgress>;
}

export type SessionAction =
  | { type: 'input'; value: string }
  | { type: 'enter' }
  | { type: 'hint' }
  | { type: 'reveal' }
  | { type: 'next' }
  | { type: 'prev' }
  | { type: 'goto'; index: number }
  | { type: 'ignoreWord'; wordIdx: number }
  | { type: 'unignoreWord'; wordIdx: number }
  | { type: 'merge' }
  | { type: 'split'; atWordIdx: number };

export type SessionEffect = { type: 'play'; sentence: Sentence } | { type: 'persist' };
