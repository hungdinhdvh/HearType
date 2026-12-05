import { describe, expect, it } from 'vitest';
import { applyEdits } from './edits';
import { segment } from './segment';
import type { TimedWord } from './types';

function words(text: string, startMs: number, precise = false): TimedWord[] {
  return text.split(' ').map((t, i) => ({
    text: t,
    startMs: startMs + i * 300,
    endMs: startMs + i * 300 + 250,
    cueStart: i === 0,
    precise,
  }));
}

const base = segment([
  ...words('I went home today.', 0),
  ...words('It was raining hard.', 3000),
  ...words('We stayed inside all day.', 6000),
]);
const [A, B, C] = base.map((s) => s.id) as [number, number, number];

describe('applyEdits', () => {
  it('merges a sentence with the next one and keeps its id', () => {
    const out = applyEdits(base, [{ op: 'merge', sentenceId: A }]);
    expect(out).toHaveLength(2);
    expect(out[0]!.id).toBe(A);
    expect(out[0]!.text).toBe('I went home today. It was raining hard.');
    expect(out[0]!.endMs).toBe(base[1]!.endMs);
  });

  it('splits a sentence before the given word', () => {
    const out = applyEdits(base, [{ op: 'split', sentenceId: B, atWordIdx: 2 }]);
    expect(out).toHaveLength(4);
    expect(out[1]!.text).toBe('It was');
    expect(out[2]!.text).toBe('raining hard.');
    expect(out[2]!.id).toBe(base[1]!.words[2]!.startMs);
  });

  it('applies edits in order', () => {
    const out = applyEdits(base, [
      { op: 'merge', sentenceId: B },
      { op: 'split', sentenceId: B, atWordIdx: 4 },
    ]);
    expect(out.map((s) => s.text)).toEqual([
      'I went home today.',
      'It was raining hard.',
      'We stayed inside all day.',
    ]);
  });

  it('ignores invalid edits', () => {
    const out = applyEdits(base, [
      { op: 'merge', sentenceId: 123456 },
      { op: 'merge', sentenceId: C },
      { op: 'split', sentenceId: A, atWordIdx: 0 },
      { op: 'split', sentenceId: A, atWordIdx: 4 },
      { op: 'split', sentenceId: 999, atWordIdx: 1 },
    ]);
    expect(out).toEqual(base);
  });

  it('does not mutate its input', () => {
    const copy = structuredClone(base);
    applyEdits(base, [{ op: 'merge', sentenceId: A }, { op: 'split', sentenceId: B, atWordIdx: 1 }]);
    expect(base).toEqual(copy);
  });

  it('keeps automatic capitalisation consistent on unpunctuated captions', () => {
    const auto = segment([...words('so today i want', 0, true), ...words('to talk about it', 2100, true)]);
    expect(auto.map((s) => s.text)).toEqual(['So today i want', 'To talk about it']);
    const merged = applyEdits(auto, [{ op: 'merge', sentenceId: auto[0]!.id }]);
    expect(merged[0]!.text).toBe('So today i want to talk about it');
    const split = applyEdits(merged, [{ op: 'split', sentenceId: auto[0]!.id, atWordIdx: 4 }]);
    expect(split.map((s) => s.text)).toEqual(['So today i want', 'To talk about it']);
  });
});
