import { describe, expect, it } from 'vitest';
import type { CaptionTrack } from '../captions/types';
import type { VideoProgress } from '../storage/schema';
import { reconcileProgress } from './reconcile';
import { sentences } from './test-helpers';

const track = (vssId: string): CaptionTrack => ({ languageCode: 'en', kind: 'manual', vssId, baseUrl: '', name: '' });
const done = { status: 'done' as const, firstCheckCorrect: 4, firstCheckTotal: 4, ignoredWordIdx: [1] };

const saved: VideoProgress = {
  videoId: 'v',
  title: 't',
  track: { languageCode: 'en', kind: 'asr', vssId: 'a.en' },
  sentenceCount: 3,
  currentSentenceId: 9000,
  sentences: { 1000: done, 5000: done },
  segmentationEdits: [{ op: 'merge', sentenceId: 9000 }],
  updatedAt: 1,
};

describe('reconcileProgress', () => {
  const sameBase = sentences([1000, 'a b c d'], [5000, 'e f g h'], [9000, 'i j k l'], [13000, 'm n o p']);

  it('keeps progress for the same track', () => {
    expect(reconcileProgress(saved, sameBase, track('a.en'))).toEqual({ progress: saved, trackChanged: false });
  });

  it('maps progress by time when the track changed', () => {
    const base = sentences([1400, 'a b c d'], [5600, 'e f g h'], [9100, 'i j k l']);
    const { progress, trackChanged } = reconcileProgress(saved, base, track('.en'));
    expect(trackChanged).toBe(true);
    expect(progress.sentences).toEqual({ 1400: { status: 'done', firstCheckCorrect: 4, firstCheckTotal: 4 } });
    expect(progress.segmentationEdits).toEqual([]);
    expect(progress.track).toEqual({ languageCode: 'en', kind: 'manual', vssId: '.en' });
    expect(progress.sentenceCount).toBe(3);
    expect(progress.currentSentenceId).toBe(9100);
  });

  it('remaps by time when the same track was segmented differently', () => {
    const base = sentences([1200, 'a b c d'], [5000, 'e f g h'], [9000, 'i j k l']);
    const { progress, trackChanged } = reconcileProgress(saved, base, track('a.en'));
    expect(trackChanged).toBe(true);
    expect(Object.keys(progress.sentences).map(Number)).toEqual([1200, 5000]);
  });
});
