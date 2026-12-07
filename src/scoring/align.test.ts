import { describe, expect, it } from 'vitest';
import { alignWords } from './align';

describe('alignWords', () => {
  it('marks a missing word as a deletion', () => {
    expect(alignWords(['a', 'b', 'c', 'd'], ['a', 'c', 'd'])).toEqual([
      { type: 'match', ref: 0, hyp: 0 },
      { type: 'del', ref: 1 },
      { type: 'match', ref: 2, hyp: 1 },
      { type: 'match', ref: 3, hyp: 2 },
    ]);
  });
  it('marks an extra word as an insertion', () => {
    expect(alignWords(['a', 'b'], ['a', 'x', 'b'])).toEqual([
      { type: 'match', ref: 0, hyp: 0 },
      { type: 'ins', hyp: 1 },
      { type: 'match', ref: 1, hyp: 2 },
    ]);
  });
  it('prefers substitution over delete+insert', () => {
    expect(alignWords(['a', 'b', 'c'], ['a', 'x', 'c'])).toEqual([
      { type: 'match', ref: 0, hyp: 0 },
      { type: 'sub', ref: 1, hyp: 1 },
      { type: 'match', ref: 2, hyp: 2 },
    ]);
  });
  it('keeps a match over substitutions that cost the same edits', () => {
    expect(alignWords(['being', 'ghosted'], ['experience', 'of', 'being'])).toEqual([
      { type: 'ins', hyp: 0 },
      { type: 'ins', hyp: 1 },
      { type: 'match', ref: 0, hyp: 2 },
      { type: 'del', ref: 1 },
    ]);
  });
  it('handles empty sides', () => {
    expect(alignWords(['a'], [])).toEqual([{ type: 'del', ref: 0 }]);
    expect(alignWords([], ['a'])).toEqual([{ type: 'ins', hyp: 0 }]);
    expect(alignWords([], [])).toEqual([]);
  });
  it('aligns 60-word sentences quickly', () => {
    const ref = Array.from({ length: 60 }, (_, i) => `w${i}`);
    const hyp = ref.filter((_, i) => i % 7 !== 0);
    const t0 = performance.now();
    alignWords(ref, hyp);
    expect(performance.now() - t0).toBeLessThan(50);
  });
});
