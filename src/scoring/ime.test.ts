import { describe, expect, it } from 'vitest';
import { hasVietnameseDiacritics } from './ime';

describe('hasVietnameseDiacritics', () => {
  it.each([
    ['wá', true],
    ['đi', true],
    ['Ơ', true],
    ['thuyê', true],
    ['want', false],
    ["don't stop", false],
  ])('%s → %s', (s, expected) => {
    expect(hasVietnameseDiacritics(s)).toBe(expected);
  });
  it('detects decomposed input', () => {
    expect(hasVietnameseDiacritics('wá')).toBe(true);
  });
});
