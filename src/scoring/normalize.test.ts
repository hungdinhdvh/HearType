import { describe, expect, it } from 'vitest';
import { canonicalize } from './normalize';

describe('canonicalize', () => {
  it('lower-cases, drops apostrophes, splits hyphens and converts numbers', () => {
    const out = canonicalize(['Don’t', 'well-known', 'Twenty-one', '10.']);
    expect(out.map((c) => c.value)).toEqual(['dont', 'well', 'known', '21', '10']);
    expect(out.map((c) => c.displayIdx)).toEqual([[0], [1], [1], [2], [3]]);
  });
  it('joins number words spread over display tokens', () => {
    const out = canonicalize(['twenty', 'one', 'ten']);
    expect(out.map((c) => c.value)).toEqual(['21', '10']);
    expect(out.map((c) => c.displayIdx)).toEqual([[0, 1], [2]]);
  });
  it('drops tokens that are only punctuation', () => {
    expect(canonicalize(['—', '!!!', '"Hi,"'])).toEqual([{ value: 'hi', displayIdx: [2] }]);
  });
});
