import { describe, expect, it } from 'vitest';
import { letterCount, maskToken } from './mask';

describe('maskToken', () => {
  it.each([
    ['changed', 0, '*******'],
    ['changed', 2, 'ch*****'],
    ["don't", 0, '****'],
    ["don't", 3, 'don*'],
    ['life.', 0, '****'],
    ['life.', 9, 'life'],
    ['21', 0, '**'],
  ] as const)('%s with %i letters shown → %s', (token, n, out) => {
    expect(maskToken(token, n)).toBe(out);
  });
});

describe('letterCount', () => {
  it('counts letters and digits only', () => {
    expect(letterCount("don't")).toBe(4);
    expect(letterCount('café,')).toBe(4);
    expect(letterCount('—')).toBe(0);
  });
});
