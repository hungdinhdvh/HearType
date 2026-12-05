import { beforeEach, describe, expect, it } from 'vitest';
import { fakeBrowser } from 'wxt/testing/fake-browser';
import { putCachedCaptions } from './caption-cache';
import { deleteProgress, listProgress, loadProgress, saveProgress } from './progress';
import type { VideoProgress } from './schema';
import { updateSettings } from './settings';

beforeEach(() => fakeBrowser.reset());

const progress = (videoId: string, updatedAt: number): VideoProgress => ({
  videoId,
  title: `Video ${videoId}`,
  track: { languageCode: 'en', kind: 'asr', vssId: 'a.en' },
  sentenceCount: 3,
  currentSentenceId: 5000,
  sentences: { 1000: { status: 'done', firstCheckCorrect: 4, firstCheckTotal: 5, ignoredWordIdx: [2] } },
  segmentationEdits: [{ op: 'split', sentenceId: 1000, atWordIdx: 2 }],
  updatedAt,
});

describe('progress', () => {
  it('round-trips a video', async () => {
    await saveProgress(progress('abc', 1));
    expect(await loadProgress('abc')).toEqual(progress('abc', 1));
    expect(await loadProgress('nope')).toBeNull();
  });
  it('stores under progress:<videoId>', async () => {
    await saveProgress(progress('abc', 1));
    expect(Object.keys(await fakeBrowser.storage.local.get())).toEqual(['progress:abc']);
  });
  it('lists videos newest first, ignoring other keys', async () => {
    await saveProgress(progress('old', 1));
    await saveProgress(progress('new', 3));
    await saveProgress(progress('mid', 2));
    await updateSettings({ layout: 'below' });
    await putCachedCaptions('new', 'a.en', { events: [] });
    expect((await listProgress()).map((p) => p.videoId)).toEqual(['new', 'mid', 'old']);
  });
  it('deletes exactly one video', async () => {
    await saveProgress(progress('a', 1));
    await saveProgress(progress('b', 2));
    await deleteProgress('a');
    expect((await listProgress()).map((p) => p.videoId)).toEqual(['b']);
  });
});
