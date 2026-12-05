import type { SegEdit } from '../captions/edits';
import type { TrackRef } from '../captions/types';
import type { SentenceProgress } from '../session/types';

export type Layout = 'side' | 'below';
export type PlaybackRate = 0.5 | 0.75 | 1;

export interface Settings {
  layout: Layout;
  playbackRate: PlaybackRate;
  uiLanguage: 'auto' | 'vi' | 'en';
}

export const DEFAULT_SETTINGS: Settings = { layout: 'side', playbackRate: 1, uiLanguage: 'auto' };

export interface VideoProgress {
  videoId: string;
  title: string;
  track: TrackRef;
  sentenceCount: number;
  currentSentenceId: number | null;
  /** Keyed by sentence id (= startMs). */
  sentences: Record<number, SentenceProgress>;
  segmentationEdits: SegEdit[];
  updatedAt: number;
}
