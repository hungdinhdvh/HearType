import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { baseForms, lookupKey, parseEntries, trimToken } from './dictionary';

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
    expect(parseEntries(fixture('does'))?.ipa).toEqual([
      { label: null, text: '/dəʊz/' },
      { label: 'us', text: '/doʊz/' },
    ]);
    expect(parseEntries(fixture('tasks'))?.ipa).toEqual([{ label: 'uk', text: '/tæsks/' }]);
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
      { word: 'x', phonetics: [], meanings: [m('verb'), m('noun')] },
      { word: 'x', phonetics: [], meanings: [m('noun'), m('adjective'), m('adverb')] },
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
