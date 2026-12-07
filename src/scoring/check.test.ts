import { describe, expect, it } from 'vitest';
import { checkAnswer } from './check';

describe('checkAnswer', () => {
  it('marks only the misheard words wrong', () => {
    const ref = ['So', 'today', 'I', 'want', 'to', 'talk', 'to', 'you', 'about', 'something', 'that', 'changed', 'my', 'life.'];
    const r = checkAnswer(ref, 'so today i want to talk to you about some thing that change my life', []);
    expect(r.statuses[9]).toBe('wrong');
    expect(r.statuses[11]).toBe('wrong');
    expect(r.statuses.filter((s) => s === 'correct')).toHaveLength(12);
    expect(r).toMatchObject({ correctCount: 12, totalCount: 14, allCorrect: false });
  });
  it('treats digits and number words alike', () => {
    expect(checkAnswer(['I', 'have', '10', 'apples.'], 'I have ten apples', []).allCorrect).toBe(true);
    expect(checkAnswer(['twenty-one', 'pilots'], '21 pilots', []).allCorrect).toBe(true);
  });
  it('does not accept an expanded contraction', () => {
    expect(checkAnswer(["I'm", 'here.'], 'I am here', []).allCorrect).toBe(false);
  });
  it('ignores case, curly quotes, punctuation and extra whitespace (Review Focus #1)', () => {
    expect(checkAnswer(["Don't", 'stop.'], '  DON’T\n stop. ', []).allCorrect).toBe(true);
  });
  it('scores empty input as all wrong (Review Focus #1)', () => {
    const empty = checkAnswer(['Hi.'], '', []);
    expect(empty).toEqual({ statuses: ['wrong'], allCorrect: false, correctCount: 0, totalCount: 1 });
    expect(checkAnswer(['Hi.'], '!!!', [])).toEqual(empty);
  });
  it('excludes ignored words from scoring', () => {
    const r = checkAnswer(['a', 'b'], 'a', [1]);
    expect(r.statuses).toEqual(['correct', 'ignored']);
    expect(r).toMatchObject({ totalCount: 1, correctCount: 1, allCorrect: true });
  });
  it('does not count punctuation-only tokens', () => {
    const r = checkAnswer(['wait', '—', 'what?'], 'wait what', []);
    expect(r).toMatchObject({ allCorrect: true, totalCount: 2, correctCount: 2 });
    expect(r.statuses[1]).toBe('correct');
  });
  it('keeps later words right after a missing word', () => {
    const r = checkAnswer(['the', 'big', 'red', 'dog', 'ran'], 'the red dog ran', []);
    expect(r.statuses).toEqual(['correct', 'wrong', 'correct', 'correct', 'correct']);
  });
  it('credits a sentence typed from the start to the first copy of a repeated word', () => {
    const r = checkAnswer('I want to go to the store.'.split(' '), 'I want to', []);
    expect(r.statuses).toEqual(['correct', 'correct', 'correct', 'wrong', 'wrong', 'wrong', 'wrong']);
  });
  it('credits a typed sentence ending to the last copy of a repeated word', () => {
    const r = checkAnswer('I want to go to the store.'.split(' '), 'to the store', []);
    expect(r.statuses).toEqual(['wrong', 'wrong', 'wrong', 'wrong', 'correct', 'correct', 'correct']);
  });
  it('credits a lone last word to the end of the sentence when it also appears earlier', () => {
    expect(checkAnswer(['I', 'know', 'it', 'looks', 'like', 'it,'], 'it', []).statuses).toEqual([
      'wrong', 'wrong', 'wrong', 'wrong', 'wrong', 'correct',
    ]);
    expect(checkAnswer(['I', 'know', 'it', 'looks', 'like', 'it,'], 'I know it', []).statuses).toEqual([
      'correct', 'correct', 'correct', 'wrong', 'wrong', 'wrong',
    ]);
  });
  it('keeps a right word right after extra words, even when a word after it is missing', () => {
    const r = checkAnswer(['being', 'ghosted.'], 'so much being', []);
    expect(r.statuses).toEqual(['correct', 'wrong']);
  });
  it('still credits the next word when ignored words are typed anyway (f2FlKi3GNvQ #32)', () => {
    const ref = ['Listener', 'Steph', 'shared', 'her', 'experience', 'of', 'being', 'ghosted.'];
    const r = checkAnswer(ref, 'Listener Steph shared her experience of being', [4, 5]);
    expect(r.statuses).toEqual(['correct', 'correct', 'correct', 'correct', 'correct', 'correct', 'correct', 'wrong']);
  });
  it('shows an ignored word typed in its place as correct, without counting it', () => {
    const ref = ['Listener', 'Steph', 'shared', 'her', 'experience', 'of', 'being', 'ghosted.'];
    const r = checkAnswer(ref, 'Listener Steph shared her experience of being', [4, 5]);
    expect(r.statuses).toEqual(['correct', 'correct', 'correct', 'correct', 'correct', 'correct', 'correct', 'wrong']);
    expect(r).toMatchObject({ correctCount: 5, totalCount: 6, allCorrect: false });
  });
  it('never lets an ignored copy of a repeated word take the right word’s match', () => {
    const r = checkAnswer(['the', 'the', 'cat'], 'the cat', [1]);
    expect(r.statuses).toEqual(['correct', 'ignored', 'correct']);
    expect(r.allCorrect).toBe(true);
  });
  it('keeps an ignored word ignored when it is typed out of its place', () => {
    expect(checkAnswer(['a', 'b', 'c'], 'a c b', [1]).statuses).toEqual(['correct', 'ignored', 'correct']);
  });
});
