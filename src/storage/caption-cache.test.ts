import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fakeBrowser } from 'wxt/testing/fake-browser';
import { CAPTION_CACHE_MAX, getCachedCaptions, putCachedCaptions } from './caption-cache';

beforeEach(() => {
  fakeBrowser.reset();
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(1_000_000);
});
afterEach(() => vi.useRealTimers());

const json = (n: number) => ({ events: [{ tStartMs: n, segs: [{ utf8: `w${n}` }] }] });
const tick = () => vi.setSystemTime(Date.now() + 1000);

describe('caption cache', () => {
  it('stores under captions:<videoId>:<vssId> and reads back', async () => {
    await putCachedCaptions('v1', 'a.en', json(1));
    expect(await getCachedCaptions('v1', 'a.en')).toEqual(json(1));
    expect(await getCachedCaptions('v1', '.en')).toBeNull();
    expect(Object.keys(await fakeBrowser.storage.local.get())).toEqual(['captions:v1:a.en']);
  });

  it('keeps at most 50 entries, dropping the least recently used (Review Focus #5)', async () => {
    for (let i = 0; i <= CAPTION_CACHE_MAX; i++) {
      await putCachedCaptions(`v${i}`, '.en', json(i));
      tick();
    }
    const keys = Object.keys(await fakeBrowser.storage.local.get());
    expect(keys).toHaveLength(50);
    expect(keys).not.toContain('captions:v0:.en');
    expect(await getCachedCaptions('v1', '.en')).toEqual(json(1));
  });

  it('refreshes an entry when it is read (Review Focus #5)', async () => {
    for (let i = 0; i < CAPTION_CACHE_MAX; i++) {
      await putCachedCaptions(`v${i}`, '.en', json(i));
      tick();
    }
    await getCachedCaptions('v0', '.en');
    tick();
    await putCachedCaptions('new', '.en', json(99));
    expect(await getCachedCaptions('v0', '.en')).toEqual(json(0));
    expect(await getCachedCaptions('v1', '.en')).toBeNull();
  });

  it('does not touch progress or settings when evicting', async () => {
    await fakeBrowser.storage.local.set({ 'progress:x': { videoId: 'x' }, settings: { layout: 'below' } });
    for (let i = 0; i <= CAPTION_CACHE_MAX; i++) {
      await putCachedCaptions(`v${i}`, '.en', json(i));
      tick();
    }
    const stored = await fakeBrowser.storage.local.get();
    expect(stored['progress:x']).toEqual({ videoId: 'x' });
    expect(stored.settings).toEqual({ layout: 'below' });
  });
});

describe('caption cache under storage pressure (Review Focus #5)', () => {
  it('never throws when the write fails', async () => {
    const set = vi.spyOn(fakeBrowser.storage.local, 'set').mockRejectedValue(new Error('QUOTA_BYTES quota exceeded'));
    await expect(putCachedCaptions('v', '.en', json(1))).resolves.toBeUndefined();
    set.mockRestore();
  });
  it('stores only the fields it needs', async () => {
    await putCachedCaptions('v', '.en', {
      events: [{ tStartMs: 1, dDurationMs: 2, wWinId: 1, segs: [{ utf8: 'a', tOffsetMs: 0, acAsrConf: 0 }] }],
      wireMagic: 'pb3',
    } as never);
    expect(await getCachedCaptions('v', '.en')).toEqual({
      events: [{ tStartMs: 1, dDurationMs: 2, segs: [{ utf8: 'a', tOffsetMs: 0 }] }],
    });
  });
});
