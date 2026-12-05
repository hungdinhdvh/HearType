import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { baseForms, DICTIONARY_URL, lookupKey, lookupWord, parseEntries, trimToken, type WordInfo } from './dictionary';

const fixture = (word: string): unknown =>
  JSON.parse(readFileSync(resolve(process.cwd(), `tests/fixtures/dictionary/${word}.json`), 'utf8'));

describe('parseEntries', () => {
  it('keeps the parts of speech, IPA and first definition per part of speech of "hard"', () => {
    expect(parseEntries(fixture('hard'))).toEqual({
      word: 'hard',
      partsOfSpeech: ['noun', 'adjective', 'adverb'],
      ipa: [
        { label: null, text: '/hɑːd/' },
        { label: 'us', text: '/hɑɹd/' },
      ],
      definitions: [
        { partOfSpeech: 'noun', text: 'A firm or paved beach or slope convenient for hauling vessels out of the water.' },
        { partOfSpeech: 'adjective', text: '(of material or fluid) Having a severe property; presenting difficulty.' },
        { partOfSpeech: 'adverb', text: '(manner) With much force or effort.' },
      ],
    });
  });

  it('labels UK and US from the audio file names and drops unlabeled ones when both exist', () => {
    expect(parseEntries(fixture('water'))?.ipa).toEqual([
      { label: 'uk', text: '/ˈwɔːtə/' },
      { label: 'us', text: '/ˈwɔtəɹ/' },
    ]);
  });

  it('skips phonetics without text and keeps one unlabeled IPA beside a single label', () => {
    const json = [{ word: 'x', phonetics: [{ audio: 'x-us.mp3' }, { text: '/a/' }, { text: '/b/', audio: 'x-us.mp3' }], meanings: [] }];
    expect(parseEntries(json)?.ipa).toEqual([
      { label: null, text: '/a/' },
      { label: 'us', text: '/b/' },
    ]);
    expect(parseEntries(fixture('tasks'))?.ipa).toEqual([{ label: 'uk', text: '/tæsks/' }]);
  });

  it('ignores a later entry that is another word spelled the same ("does" of "doe")', () => {
    const info = parseEntries(fixture('does'))!;
    expect(info.ipa).toEqual([]);
    expect(info.partsOfSpeech).toEqual(['verb']);
    expect(info.definitions.map((d) => d.partOfSpeech)).toEqual(['verb']);
  });

  it('ignores a later entry pronounced differently, and keeps one pronounced the same', () => {
    const m = (pos: string) => ({ partOfSpeech: pos, definitions: [{ definition: `${pos} def` }] });
    const lead = [
      { word: 'lead', phonetics: [{ text: '/liːd/' }], meanings: [m('verb')] },
      { word: 'lead', phonetics: [{ text: '/lɛd/' }], meanings: [m('noun')] },
    ];
    expect(parseEntries(lead)).toMatchObject({ partsOfSpeech: ['verb'], ipa: [{ label: null, text: '/liːd/' }] });
    expect(parseEntries(fixture('water'))?.partsOfSpeech).toEqual(['noun', 'verb']);
  });

  it('keeps at most two unlabeled IPA when nothing is labeled, without duplicates', () => {
    const json = [
      {
        word: 'x',
        phonetic: '/c/',
        phonetics: [{ text: '/a/' }, { text: '/a/' }, { text: '/b/' }, { text: '/c/' }],
        meanings: [],
      },
    ];
    expect(parseEntries(json)?.ipa).toEqual([
      { label: null, text: '/a/' },
      { label: null, text: '/b/' },
    ]);
  });

  it('falls back to the top-level phonetic', () => {
    const json = [{ word: 'x', phonetic: '/z/', phonetics: [], meanings: [{ partOfSpeech: 'noun', definitions: [{ definition: 'A thing.' }] }] }];
    expect(parseEntries(json)?.ipa).toEqual([{ label: null, text: '/z/' }]);
  });

  it('keeps at most three distinct parts of speech across entries', () => {
    const m = (pos: string) => ({ partOfSpeech: pos, definitions: [{ definition: `${pos} def` }] });
    const json = [
      { word: 'x', phonetic: '/x/', phonetics: [], meanings: [m('verb'), m('noun')] },
      { word: 'x', phonetic: '/x/', phonetics: [], meanings: [m('noun'), m('adjective'), m('adverb')] },
    ];
    const info = parseEntries(json)!;
    expect(info.partsOfSpeech).toEqual(['verb', 'noun', 'adjective']);
    expect(info.definitions.map((d) => d.text)).toEqual(['verb def', 'noun def', 'adjective def']);
  });

  it.each([[{ title: 'No Definitions Found' }], [[]], [null], ['nope']])('returns null for %j', (json) => {
    expect(parseEntries(json)).toBeNull();
  });
});

describe('trimToken and lookupKey', () => {
  it.each([
    ['everyday,', 'everyday'],
    ["don't", "don't"],
    ['don’t', "don't"],
    ['well-known', 'well-known'],
    ['I', 'I'],
    ['Hello', 'hello'],
    ['"Hello', 'hello'],
    ['(tasks?)', 'tasks'],
    ['1990s', '1990s'],
  ])('%s → %s', (token, key) => {
    expect(lookupKey(token)).toBe(key);
  });

  it.each(['—', '42', '...', ''])('%j has no lookup key', (token) => {
    expect(lookupKey(token)).toBeNull();
  });

  it('trims edge punctuation but keeps the case for display', () => {
    expect(trimToken('London,')).toBe('London');
    expect(trimToken('“Hello!”')).toBe('Hello');
  });
});

describe('baseForms', () => {
  it.each([
    ['tasks', ['task']],
    ['studies', ['study']],
    ['boxes', ['box', 'boxe']],
    ['answered', ['answer', 'answere']],
    ['carried', ['carry']],
    ['making', ['mak', 'make']],
    ["john's", ['john']],
    ['class', []],
    ['is', []],
    ['go', []],
  ])('%s → %j', (word, forms) => {
    expect(baseForms(word)).toEqual(forms);
  });
});

describe('lookupWord', () => {
  const memoryCache = () => {
    const map = new Map<string, WordInfo | 'not-found'>();
    return { map, get: async (w: string) => map.get(w), put: async (w: string, v: WordInfo | 'not-found') => void map.set(w, v) };
  };
  const response = (status: number, body: unknown) => new Response(JSON.stringify(body), { status });
  const fakeFetch = (routes: Record<string, unknown>) =>
    vi.fn(async (input: RequestInfo | URL) => {
      const word = decodeURIComponent(String(input).slice(DICTIONARY_URL.length));
      return word in routes ? response(200, routes[word]) : response(404, { title: 'No Definitions Found' });
    });

  it('fetches the trimmed lowercase word once and serves it from the cache afterwards', async () => {
    const cache = memoryCache();
    const fetch = fakeFetch({ tasks: fixture('tasks') });
    const first = await lookupWord('Tasks,', { fetch, cache });
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(String(fetch.mock.calls[0]![0])).toBe('https://api.dictionaryapi.dev/api/v2/entries/en/tasks');
    expect(first).toMatchObject({ word: 'tasks', partsOfSpeech: ['noun', 'verb'] });
    expect(cache.map.get('tasks')).toEqual(first);
    expect(await lookupWord('tasks', { fetch, cache })).toEqual(first);
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it('tries base forms after a 404 and caches the result under the word looked up', async () => {
    const cache = memoryCache();
    const fetch = fakeFetch({ answer: fixture('hard') });
    const result = await lookupWord('answered', { fetch, cache });
    expect(fetch.mock.calls.map((c) => String(c[0]).slice(DICTIONARY_URL.length))).toEqual(['answered', 'answer']);
    expect(result).toMatchObject({ word: 'hard' });
    expect(cache.map.get('answered')).toEqual(result);
  });

  it('gives up after three requests and caches "not-found"', async () => {
    const cache = memoryCache();
    const fetch = fakeFetch({});
    expect(await lookupWord('making', { fetch, cache })).toBe('not-found');
    expect(fetch).toHaveBeenCalledTimes(3);
    expect(cache.map.get('making')).toBe('not-found');
  });

  it('rejects on a server error or a network failure without caching', async () => {
    const cache = memoryCache();
    await expect(lookupWord('hard', { fetch: vi.fn(async () => response(500, {})), cache })).rejects.toThrow();
    await expect(
      lookupWord('hard', {
        fetch: vi.fn(async () => {
          throw new TypeError('Failed to fetch');
        }),
        cache,
      }),
    ).rejects.toThrow();
    expect(cache.map.size).toBe(0);
  });

  it('does not fetch tokens without letters', async () => {
    const fetch = fakeFetch({});
    expect(await lookupWord('42', { fetch, cache: memoryCache() })).toBe('not-found');
    expect(fetch).not.toHaveBeenCalled();
  });
});
