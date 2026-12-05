import { describe, expect, it } from 'vitest';
import { parseNumberWords } from './numbers';

describe('parseNumberWords', () => {
  it.each([
    [['zero'], 0, 1],
    [['ten'], 10, 1],
    [['nineteen'], 19, 1],
    [['twenty'], 20, 1],
    [['twenty', 'one'], 21, 2],
    [['ninety', 'nine'], 99, 2],
    [['one', 'hundred'], 100, 2],
  ] as const)('%j → %i', (parts, value, length) => {
    expect(parseNumberWords([...parts], 0)).toEqual({ value, length });
  });
  it('reads from the given start', () => {
    expect(parseNumberWords(['i', 'have', 'forty', 'two', 'cats'], 2)).toEqual({ value: 42, length: 2 });
  });
  it('does not join a ten with a following ten or teen', () => {
    expect(parseNumberWords(['twenty', 'twelve'], 0)).toEqual({ value: 20, length: 1 });
  });
  it('returns null for non-numbers', () => {
    expect(parseNumberWords(['hundred'], 0)).toBeNull();
    expect(parseNumberWords(['cats'], 0)).toBeNull();
    expect(parseNumberWords([], 0)).toBeNull();
  });
});
