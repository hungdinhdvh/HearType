import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fakeBrowser } from 'wxt/testing/fake-browser';
import type { WordInfo } from '../lookup/wiktionary';
import { createDictionaryCache, DICTIONARY_CACHE_MAX } from './dictionary-cache';

beforeEach(() => {
  fakeBrowser.reset();
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(1_000_000);
});
afterEach(() => vi.useRealTimers());

const info = (word: string, sourceLang: 'vi' | 'en' = 'vi'): WordInfo => ({
  word,
  sourceLang,
  sourceUrl: `https://${sourceLang}.wiktionary.org/wiki/${word}`,
  ipa: [],
  audio: {},
  entries: [{ partOfSpeech: 'Danh từ', senses: [{ text: 'Nghĩa.', examples: [] }], idioms: [] }],
});
const tick = () => vi.setSystemTime(Date.now() + 1000);

describe('dictionary cache (v2)', () => {
  it('stores entries under dictionary:v2 and removes legacy dictionary:v1 on initial load', async () => {
    await fakeBrowser.storage.local.set({ 'dictionary:v1': { old: { v: 'not-found', t: 1 } } });
    expect(DICTIONARY_CACHE_MAX).toBe(200);

    const cache = createDictionaryCache();
    await cache.put('vi:hard', info('hard', 'vi'));
    await cache.put('en:your', 'not-found');
    expect(Object.keys(await fakeBrowser.storage.local.get())).toEqual(['dictionary:v2']);

    const again = createDictionaryCache();
    expect(await again.get('vi:hard')).toEqual(info('hard', 'vi'));
    expect(await again.get('en:your')).toBe('not-found');
    expect(await again.get('vi:soft')).toBeUndefined();
  });

  it('keeps at most 200 entries, dropping the least recently used', async () => {
    const cache = createDictionaryCache();
    for (let i = 0; i < DICTIONARY_CACHE_MAX; i++) {
      await cache.put(`vi:w${i}`, info(`w${i}`));
      tick();
    }
    expect(await cache.get('vi:w0')).toBeDefined();
    tick();
    await cache.put('vi:new', info('new'));
    const stored = (await fakeBrowser.storage.local.get('dictionary:v2'))['dictionary:v2'] as Record<string, unknown>;
    expect(Object.keys(stored)).toHaveLength(DICTIONARY_CACHE_MAX);
    expect(stored).toHaveProperty('vi:w0');
    expect(stored).not.toHaveProperty('vi:w1');
    expect(stored).toHaveProperty('vi:new');
  });

  it.each([['garbage'], [[1, 2]], [{ 'vi:hard': 'x', 'vi:soft': { v: info('soft') } }], [null]])(
    'treats a malformed stored value as empty: %j',
    async (value) => {
      await fakeBrowser.storage.local.set({ 'dictionary:v2': value });
      const cache = createDictionaryCache();
      expect(await cache.get('vi:hard')).toBeUndefined();
      await cache.put('vi:hard', info('hard'));
      expect(await cache.get('vi:hard')).toEqual(info('hard'));
    },
  );

  it('ignores legacy v1 or malformed entries inside dictionary:v2', async () => {
    await fakeBrowser.storage.local.set({
      'dictionary:v2': {
        empty: { v: {}, t: 1 },
        legacyV1: { v: { word: 'hard', partsOfSpeech: ['noun'], ipa: [], definitions: [] }, t: 1 },
        badAudio: { v: { ...info('badAudio'), audio: { uk: 'https://evil.example/a.mp3' } }, t: 1 },
        good: { v: info('good'), t: 1 },
        gone: { v: 'not-found', t: 1 },
      },
    });
    const cache = createDictionaryCache();
    for (const k of ['empty', 'legacyV1', 'badAudio']) expect(await cache.get(k), k).toBeUndefined();
    expect(await cache.get('good')).toEqual(info('good'));
    expect(await cache.get('gone')).toBe('not-found');
  });

  it('never throws when storage fails', async () => {
    vi.spyOn(fakeBrowser.storage.local, 'get').mockRejectedValue(new Error('broken'));
    vi.spyOn(fakeBrowser.storage.local, 'set').mockRejectedValue(new Error('QUOTA_BYTES'));
    const cache = createDictionaryCache();
    await expect(cache.put('vi:hard', info('hard'))).resolves.toBeUndefined();
    await expect(cache.get('vi:hard')).resolves.toEqual(info('hard'));
  });
});
