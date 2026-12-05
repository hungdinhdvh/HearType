import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fakeBrowser } from 'wxt/testing/fake-browser';
import { CAPTION_CACHE_MAX, CAPTION_CACHE_MAX_BYTES, clearCaptionCache, getCachedCaptions, putCachedCaptions } from './caption-cache';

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
  const big = (n: number) => ({ events: [{ tStartMs: n, segs: [{ utf8: 'x'.repeat(Math.ceil(CAPTION_CACHE_MAX_BYTES / 3)) }] }] });
  const cacheBytes = async () =>
    Object.entries(await fakeBrowser.storage.local.get())
      .filter(([k]) => k.startsWith('captions:'))
      .reduce((n, [k, v]) => n + k.length + JSON.stringify(v).length, 0);

  it('keeps the cache under CAPTION_CACHE_MAX_BYTES, dropping the least recently used', async () => {
    for (let i = 0; i < 5; i++) {
      await putCachedCaptions(`v${i}`, '.en', big(i));
      tick();
    }
    expect(await cacheBytes()).toBeLessThanOrEqual(CAPTION_CACHE_MAX_BYTES);
    expect(await getCachedCaptions('v0', '.en')).toBeNull();
    expect(await getCachedCaptions('v4', '.en')).toEqual(big(4));
  });
  it('keeps a single entry even when it alone is over the byte budget', async () => {
    const huge = { events: [{ tStartMs: 0, segs: [{ utf8: 'x'.repeat(CAPTION_CACHE_MAX_BYTES + 10) }] }] };
    await putCachedCaptions('long', '.en', huge);
    expect(await getCachedCaptions('long', '.en')).toEqual(huge);
  });
  it('clearCaptionCache removes every caption entry and nothing else', async () => {
    await fakeBrowser.storage.local.set({ 'progress:x': { videoId: 'x' }, settings: { layout: 'below' } });
    await putCachedCaptions('a', '.en', json(1));
    await putCachedCaptions('b', '.en', json(2));
    expect(await clearCaptionCache()).toBe(2);
    expect(Object.keys(await fakeBrowser.storage.local.get()).sort()).toEqual(['progress:x', 'settings']);
    expect(await clearCaptionCache()).toBe(0);
  });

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
