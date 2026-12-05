import { describe, expect, it } from 'vitest';
import { resolveLayout } from './layout';

const normal = { theater: false, twoColumns: true, fullscreen: false };

describe('resolveLayout', () => {
  it('keeps the saved layout on the normal watch page', () => {
    expect(resolveLayout('side', normal)).toBe('side');
    expect(resolveLayout('below', normal)).toBe('below');
  });
  it('uses the below layout in theater mode or a one-column page', () => {
    expect(resolveLayout('side', { ...normal, theater: true })).toBe('below');
    expect(resolveLayout('side', { ...normal, twoColumns: false })).toBe('below');
  });
  it('hides the panel in fullscreen', () => {
    expect(resolveLayout('side', { ...normal, fullscreen: true })).toBe('hidden');
    expect(resolveLayout('below', { ...normal, fullscreen: true })).toBe('hidden');
  });
});
