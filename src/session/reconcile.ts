import { applyEdits } from '../captions/edits';
import type { CaptionTrack, Sentence } from '../captions/types';
import type { VideoProgress } from '../storage/schema';
import type { SentenceProgress } from './types';

export const RECONCILE_TOLERANCE_MS = 500;

function nearest(ids: number[], target: number): number | null {
  let best: number | null = null;
  for (const id of ids) if (best === null || Math.abs(id - target) < Math.abs(best - target)) best = id;
  return best;
}

/**
 * Keeps saved progress usable when the captions changed (spec 5.8): a different track, or the same track
 * segmented differently (auto-caption format varies between loads). Progress then moves by start time
 * (±500 ms), segmentation edits are dropped and word-level ignores are cleared.
 */
export function reconcileProgress(
  saved: VideoProgress,
  base: Sentence[],
  track: CaptionTrack,
): { progress: VideoProgress; trackChanged: boolean } {
  const savedIds = Object.keys(saved.sentences).map(Number);
  if (saved.track.vssId === track.vssId) {
    const ids = new Set(applyEdits(base, saved.segmentationEdits).map((s) => s.id));
    const consistent = savedIds.every((id) => ids.has(id)) && (saved.currentSentenceId === null || ids.has(saved.currentSentenceId));
    if (consistent) return { progress: saved, trackChanged: false };
  }

  const sentences: Record<number, SentenceProgress> = {};
  for (const s of base) {
    const old = nearest(savedIds, s.id);
    if (old === null || Math.abs(old - s.id) > RECONCILE_TOLERANCE_MS) continue;
    const { ignoredWordIdx: _dropped, ...rest } = saved.sentences[old]!;
    sentences[s.id] = rest;
  }
  const baseIds = base.map((s) => s.id);
  return {
    progress: {
      ...saved,
      track: { languageCode: track.languageCode, kind: track.kind, vssId: track.vssId },
      sentenceCount: base.length,
      currentSentenceId: saved.currentSentenceId === null ? null : nearest(baseIds, saved.currentSentenceId),
      sentences,
      segmentationEdits: [],
    },
    trackChanged: true,
  };
}
