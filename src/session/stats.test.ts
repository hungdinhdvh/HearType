import { describe, expect, it } from 'vitest';
import { computeStats } from './stats';

describe('computeStats', () => {
  it('counts done sentences and first-check accuracy', () => {
    expect(
      computeStats(
        {
          1: { status: 'done', firstCheckCorrect: 8, firstCheckTotal: 10 },
          2: { status: 'revealed', firstCheckCorrect: 0, firstCheckTotal: 5 },
          3: { status: 'attempted', firstCheckCorrect: 0, firstCheckTotal: 0 },
        },
        4,
      ),
    ).toEqual({ completed: 1, total: 4, percent: 25, accuracy: 53 });
  });
  it('has no accuracy before any check', () => {
    expect(computeStats({}, 0)).toEqual({ completed: 0, total: 0, percent: 0, accuracy: null });
  });
  it('never exceeds 100 percent', () => {
    const done = { status: 'done' as const, firstCheckCorrect: 1, firstCheckTotal: 1 };
    expect(computeStats({ 1: done, 2: done, 3: done }, 2).percent).toBe(100);
  });
});
