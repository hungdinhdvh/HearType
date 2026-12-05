import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fakeBrowser } from 'wxt/testing/fake-browser';
import type { WordInfo } from '../lookup/dictionary';
import { createDictionaryCache, DICTIONARY_CACHE_MAX } from './dictionary-cache';

beforeEach(() => {
  fakeBrowser.reset();
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(1_000_000);
});
afterEach(() => vi.useRealTimers());

const info = (word: string): WordInfo => ({ word, partsOfSpeech: ['noun'], ipa: [], definitions: [] });
const tick = () => vi.setSystemTime(Date.now() + 1000);

describe('dictionary cache', () => {
  it('stores entries and "not-found" under one storage item and reads them back in a new cache', async () => {
    const cache = createDictionaryCache();
    await cache.put('hard', info('hard'));
    await cache.put('your', 'not-found');
    expect(Object.keys(await fakeBrowser.storage.local.get())).toEqual(['dictionary:v1']);

    const again = createDictionaryCache();
    expect(await again.get('hard')).toEqual(info('hard'));
    expect(await again.get('your')).toBe('not-found');
    expect(await again.get('soft')).toBeUndefined();
  });

  it(`keeps at most ${DICTIONARY_CACHE_MAX} words, dropping the least recently used`, async () => {
    const cache = createDictionaryCache();
    for (let i = 0; i < DICTIONARY_CACHE_MAX; i++) {
      await cache.put(`w${i}`, info(`w${i}`));
      tick();
    }
    expect(await cache.get('w0')).toBeDefined();
    tick();
    await cache.put('new', info('new'));
    const stored = (await fakeBrowser.storage.local.get('dictionary:v1'))['dictionary:v1'] as Record<string, unknown>;
    expect(Object.keys(stored)).toHaveLength(DICTIONARY_CACHE_MAX);
    expect(stored).toHaveProperty('w0');
    expect(stored).not.toHaveProperty('w1');
    expect(stored).toHaveProperty('new');
  });

  it.each([['garbage'], [[1, 2]], [{ hard: 'x', soft: { v: info('soft') } }], [null]])(
    'treats a malformed stored value as empty (Review Focus #4): %j',
    async (value) => {
      await fakeBrowser.storage.local.set({ 'dictionary:v1': value });
      const cache = createDictionaryCache();
      expect(await cache.get('hard')).toBeUndefined();
      await cache.put('hard', info('hard'));
      expect(await cache.get('hard')).toEqual(info('hard'));
    },
  );

  it('ignores entries whose word info is not in the shape the popup reads (review: Review Focus #4)', async () => {
    await fakeBrowser.storage.local.set({
      'dictionary:v1': {
        empty: { v: {}, t: 1 },
        list: { v: [], t: 1 },
        badIpa: { v: { ...info('badIpa'), ipa: 'x' }, t: 1 },
        badDefs: { v: { ...info('badDefs'), definitions: [{ partOfSpeech: 'noun' }] }, t: 1 },
        good: { v: info('good'), t: 1 },
        gone: { v: 'not-found', t: 1 },
      },
    });
    const cache = createDictionaryCache();
    for (const word of ['empty', 'list', 'badIpa', 'badDefs']) expect(await cache.get(word), word).toBeUndefined();
    expect(await cache.get('good')).toEqual(info('good'));
    expect(await cache.get('gone')).toBe('not-found');
  });

  it('never throws when storage fails', async () => {
    vi.spyOn(fakeBrowser.storage.local, 'get').mockRejectedValue(new Error('broken'));
    vi.spyOn(fakeBrowser.storage.local, 'set').mockRejectedValue(new Error('QUOTA_BYTES'));
    const cache = createDictionaryCache();
    await expect(cache.put('hard', info('hard'))).resolves.toBeUndefined();
    await expect(cache.get('hard')).resolves.toEqual(info('hard'));
  });
});
