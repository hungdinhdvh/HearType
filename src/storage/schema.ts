import type { SegEdit } from '../captions/edits';
import type { TrackRef } from '../captions/types';
import type { SentenceProgress } from '../session/types';

export type Layout = 'side' | 'below';
export const PLAYBACK_RATES = [0.25, 0.5, 0.6, 0.7, 0.8, 0.9, 1, 1.1, 1.2, 1.3, 1.4, 1.5, 1.75, 2] as const;
export type PlaybackRate = (typeof PLAYBACK_RATES)[number];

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
