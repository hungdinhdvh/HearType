import { describe, expect, it, vi } from 'vitest';
import type { WordInfo } from './dictionary';
import { shareLookups } from './service';

const info = (word: string, sense: string): WordInfo => ({
  word,
  sourceLang: 'vi',
  sourceUrl: `https://vi.wiktionary.org/wiki/${word}`,
  ipa: [],
  audio: {},
  entries: [{ partOfSpeech: 'Danh từ', senses: [{ text: sense, examples: [] }], idioms: [] }],
});

describe('shareLookups', () => {
  it('runs one lookup for a token asked for again while it runs, and the later caller still gets its partial results', async () => {
    let handOver!: (i: WordInfo) => void;
    let finish!: (r: WordInfo) => void;
    const run = vi.fn((_token: string, onPartial?: (i: WordInfo) => void) => {
      handOver = onPartial!;
      return new Promise<WordInfo>((r) => (finish = r));
    });
    const lookup = shareLookups(run);

    const prefetched = lookup('hard');
    handOver(info('hard', 'first'));
    const seen: string[] = [];
    const opened = lookup('hard', (i) => seen.push(i.entries[0]!.senses[0]!.text));
    handOver(info('hard', 'second'));
    finish(info('hard', 'full'));

    expect(run).toHaveBeenCalledTimes(1);
    expect(seen).toEqual(['first', 'second']);
    expect(await opened).toEqual(info('hard', 'full'));
    expect(await prefetched).toEqual(info('hard', 'full'));
  });

  it('runs again once the earlier lookup has finished, so a failed lookup can be retried', async () => {
    const run = vi
      .fn<(token: string) => Promise<WordInfo | 'not-found'>>()
      .mockRejectedValueOnce(new TypeError('offline'))
      .mockResolvedValueOnce(info('hard', 'back online'));
    const lookup = shareLookups(run);

    await expect(lookup('hard')).rejects.toThrow('offline');
    expect(await lookup('hard')).toEqual(info('hard', 'back online'));
    expect(run).toHaveBeenCalledTimes(2);
  });

  it('keeps lookups of different tokens apart', async () => {
    const run = vi.fn(async (token: string) => info(token, token));
    const lookup = shareLookups(run);
    const [a, b] = await Promise.all([lookup('hard'), lookup('soft')]);
    expect([a, b].map((r) => (r as WordInfo).word)).toEqual(['hard', 'soft']);
    expect(run).toHaveBeenCalledTimes(2);
  });
});
