import { describe, expect, it } from 'vitest';
import { canAdvance, createSession, currentSentence, reduce, toVideoProgress } from './reducer';
import { sentences } from './test-helpers';
import type { SessionAction, SessionState } from './types';

const BASE = sentences(
  [1000, 'I went home today.'],
  [5000, 'It changed my life.'],
  [9000, 'We stayed inside all day.'],
  [13000, 'The end.'],
);
const [A, B, C] = BASE.map((s) => s.id) as [number, number, number, number];

function run(s: SessionState, ...actions: SessionAction[]) {
  let state = s;
  let effects: ReturnType<typeof reduce>['effects'] = [];
  for (const a of actions) ({ state, effects } = reduce(state, a));
  return { state, effects };
}
const fresh = () => createSession(BASE, 'manual');
const type = (value: string): SessionAction => ({ type: 'input', value });
const ENTER: SessionAction = { type: 'enter' };

describe('createSession', () => {
  it('starts at the first sentence', () => {
    const s = fresh();
    expect(s.index).toBe(0);
    expect(s.sentences).toEqual(BASE);
    expect(s.answerShown).toBe(false);
  });
  it('resumes at the saved sentence and applies saved edits', () => {
    const s = createSession(BASE, 'manual', {
      progress: { [C]: { status: 'done', firstCheckCorrect: 5, firstCheckTotal: 5 } },
      edits: [{ op: 'merge', sentenceId: A }],
      currentSentenceId: C,
    });
    expect(s.sentences).toHaveLength(3);
    expect(currentSentence(s).id).toBe(C);
    expect(s.answerShown).toBe(true);
  });
  it('falls back to the first sentence for an unknown saved id', () => {
    expect(createSession(BASE, 'asr', { progress: {}, edits: [], currentSentenceId: 42 }).index).toBe(0);
  });
});

describe('enter', () => {
  it('records a wrong first check as attempted', () => {
    const { state, effects } = run(fresh(), type('I want home'), ENTER);
    expect(state.progress[A]).toMatchObject({ status: 'attempted' });
    expect(state.progress[A]!.firstCheckCorrect).toBeLessThan(state.progress[A]!.firstCheckTotal);
    expect(state.lastCheck?.allCorrect).toBe(false);
    expect(effects).toEqual([{ type: 'persist' }]);
  });
  it('marks a correct answer done, then moves on with the next Enter', () => {
    let { state } = run(fresh(), type('i went home today'), ENTER);
    expect(state.progress[A]?.status).toBe('done');
    const r = reduce(state, ENTER);
    expect(r.state.index).toBe(1);
    expect(r.effects).toEqual([{ type: 'play', sentence: BASE[1] }, { type: 'persist' }]);
    expect(r.state).toMatchObject({ input: '', lastCheck: null, checkedInput: null, hints: {}, answerShown: false });
  });
  it('keeps the first check after a later correct answer', () => {
    const { state } = run(fresh(), type('I want home'), ENTER, type('I went home today'), ENTER);
    expect(state.progress[A]).toEqual({ status: 'done', firstCheckCorrect: 2, firstCheckTotal: 4 });
  });
  it('re-checks instead of moving on when the input changed after a correct check', () => {
    const { state } = run(fresh(), type('I went home today'), ENTER, type('I went home today now'), ENTER);
    expect(state.index).toBe(0);
    expect(state.checkedInput).toBe('I went home today now');
  });
  it('does nothing on empty input (Review Focus #1)', () => {
    const s = run(fresh(), type('   ')).state;
    const r = reduce(s, ENTER);
    expect(r.state).toBe(s);
    expect(r.effects).toEqual([]);
    expect(r.state.progress).toEqual({});
  });
  it.each(['.', '!!!', "'", ' - ', '?!'])('treats punctuation-only input %j like empty input (Review Focus #1)', (value) => {
    const s = run(fresh(), type(value)).state;
    const r = reduce(s, ENTER);
    expect(r.state).toBe(s);
    expect(r.effects).toEqual([]);
    expect(r.state.progress).toEqual({});
  });
  it('moves on from a revealed sentence when the box holds only punctuation', () => {
    const { state } = run(fresh(), { type: 'reveal' }, type('.'), ENTER);
    expect(state.index).toBe(1);
    expect(canAdvance(run(fresh(), { type: 'reveal' }, type(' . ')).state)).toBe(true);
  });
  it('moves on from a revealed sentence with an empty box, keeping it revealed', () => {
    const { state, effects } = run(fresh(), { type: 'reveal' }, ENTER);
    expect(state.index).toBe(1);
    expect(state.progress[A]?.status).toBe('revealed');
    expect(effects[0]).toEqual({ type: 'play', sentence: BASE[1] });
  });
  it('stays on the last sentence', () => {
    const s = run(fresh(), { type: 'goto', index: 3 }, type('the end'), ENTER).state;
    const r = reduce(s, ENTER);
    expect(r.state.index).toBe(3);
    expect(r.effects).toEqual([]);
  });
  it('does not record a first check after the answer was revealed', () => {
    const { state } = run(fresh(), { type: 'reveal' }, type('I went home today'), ENTER);
    expect(state.progress[A]).toMatchObject({ status: 'revealed', firstCheckTotal: 0 });
  });
});

describe('hint', () => {
  it('reveals letters of the first wrong word, up to its length', () => {
    let { state, effects } = run(fresh(), { type: 'goto', index: 1 }, type('it change my life'), ENTER, { type: 'hint' }, { type: 'hint' });
    expect(state.hints).toEqual({ 1: 2 });
    expect(effects).toEqual([]);
    for (let i = 0; i < 10; i++) state = reduce(state, { type: 'hint' }).state;
    expect(state.hints).toEqual({ 1: 7 });
  });
  it('targets the first word before any check', () => {
    expect(run(fresh(), { type: 'hint' }).state.hints).toEqual({ 0: 1 });
  });
  it('moves to the next word once the first is fully shown, before any check', () => {
    expect(run(fresh(), { type: 'hint' }, { type: 'hint' }, { type: 'hint' }).state.hints).toEqual({ 0: 1, 1: 2 });
  });
  it('moves to the next wrong word once the first wrong word is fully shown', () => {
    const hints = Array.from({ length: 5 }, (): SessionAction => ({ type: 'hint' }));
    const { state } = run(fresh(), type('I want hme today'), ENTER, ...hints);
    expect(state.hints).toEqual({ 1: 4, 2: 1 });
  });
});

describe('reveal, next, prev, goto', () => {
  it('reveal shows the answer and marks the sentence revealed', () => {
    const { state, effects } = run(fresh(), { type: 'reveal' });
    expect(state.answerShown).toBe(true);
    expect(state.progress[A]?.status).toBe('revealed');
    expect(effects).toEqual([{ type: 'persist' }]);
  });
  it('reveal keeps a done sentence done', () => {
    const { state } = run(fresh(), type('I went home today'), ENTER, { type: 'reveal' });
    expect(state.progress[A]?.status).toBe('done');
  });
  it('next moves on and plays, leaving the status untouched', () => {
    const before = run(fresh(), type('I want'), ENTER).state;
    const { state, effects } = reduce(before, { type: 'next' });
    expect(state.progress[A]).toEqual(before.progress[A]);
    expect(state.progress[A]?.status).toBe('attempted');
    expect(state.index).toBe(1);
    expect(effects).toEqual([{ type: 'play', sentence: BASE[1] }, { type: 'persist' }]);
  });
  it('next leaves an untouched sentence without progress', () => {
    expect(run(fresh(), { type: 'next' }).state.progress).toEqual({});
  });
  it('next on the last sentence does nothing', () => {
    const s = run(fresh(), { type: 'goto', index: 3 }).state;
    expect(reduce(s, { type: 'next' })).toEqual({ state: s, effects: [] });
  });
  it('prev goes back and plays', () => {
    const { state, effects } = run(fresh(), { type: 'goto', index: 2 }, { type: 'prev' });
    expect(state.index).toBe(1);
    expect(effects).toEqual([{ type: 'play', sentence: BASE[1] }, { type: 'persist' }]);
  });
  it('prev on the first sentence does nothing', () => {
    const s = fresh();
    expect(reduce(s, { type: 'prev' })).toEqual({ state: s, effects: [] });
  });
  it('goto shows the answer of a finished sentence', () => {
    const { state } = run(fresh(), type('I went home today'), ENTER, { type: 'goto', index: 2 }, { type: 'goto', index: 0 });
    expect(state.answerShown).toBe(true);
    expect(state.input).toBe('');
  });
  it('goto ignores an out-of-range index', () => {
    const s = fresh();
    expect(reduce(s, { type: 'goto', index: 9 }).state).toBe(s);
  });
});

describe('ignoreWord', () => {
  it('drops a wrong word from scoring and completes the sentence', () => {
    const { state, effects } = run(fresh(), { type: 'goto', index: 1 }, type('it my life'), ENTER, { type: 'ignoreWord', wordIdx: 1 });
    expect(state.progress[B]).toMatchObject({ status: 'done', ignoredWordIdx: [1] });
    expect(state.lastCheck?.statuses[1]).toBe('ignored');
    expect(effects).toEqual([{ type: 'persist' }]);
  });
  it('only applies to a word marked wrong', () => {
    const s = run(fresh(), type('I want home'), ENTER).state;
    expect(reduce(s, { type: 'ignoreWord', wordIdx: 0 }).state).toBe(s);
  });
});

describe('merge and split', () => {
  it('merges with the next sentence and clears both progress entries', () => {
    const s = run(fresh(), type('I went home today'), ENTER).state;
    const { state, effects } = reduce(s, { type: 'merge' });
    expect(state.sentences).toHaveLength(3);
    expect(state.sentences[0]!.text).toBe('I went home today. It changed my life.');
    expect(state.edits).toEqual([{ op: 'merge', sentenceId: A }]);
    expect(state.progress[A]).toBeUndefined();
    expect(state.progress[B]).toBeUndefined();
    expect(effects).toEqual([{ type: 'persist' }]);
  });
  it('does not merge the last sentence', () => {
    const s = run(fresh(), { type: 'goto', index: 3 }).state;
    expect(reduce(s, { type: 'merge' }).state).toBe(s);
  });
  it('splits a done sentence into two done halves without first checks', () => {
    const merged = run(fresh(), { type: 'merge' }).state;
    const done = run(merged, type('I went home today. It changed my life.'), ENTER).state;
    expect(done.progress[A]?.status).toBe('done');
    const { state } = reduce(done, { type: 'split', atWordIdx: 4 });
    expect(state.sentences).toHaveLength(4);
    expect(state.progress[A]).toEqual({ status: 'done', firstCheckCorrect: 0, firstCheckTotal: 0 });
    expect(state.progress[B]).toEqual({ status: 'done', firstCheckCorrect: 0, firstCheckTotal: 0 });
    expect(state.answerShown).toBe(true);
  });
  it('does not split an unfinished sentence or at an invalid word', () => {
    const s = fresh();
    expect(reduce(s, { type: 'split', atWordIdx: 2 }).state).toBe(s);
    const done = run(s, type('I went home today'), ENTER).state;
    expect(reduce(done, { type: 'split', atWordIdx: 0 }).state).toBe(done);
    expect(reduce(done, { type: 'split', atWordIdx: 4 }).state).toBe(done);
  });
});

describe('toVideoProgress', () => {
  it('captures position, progress and edits', () => {
    const s = run(fresh(), { type: 'merge' }, { type: 'goto', index: 2 }).state;
    const track = { languageCode: 'en', kind: 'manual' as const, vssId: '.en' };
    expect(toVideoProgress(s, { videoId: 'v1', title: 'T', track }, 123)).toEqual({
      videoId: 'v1',
      title: 'T',
      track,
      sentenceCount: 3,
      currentSentenceId: s.sentences[2]!.id,
      sentences: s.progress,
      segmentationEdits: [{ op: 'merge', sentenceId: A }],
      updatedAt: 123,
    });
  });
});
