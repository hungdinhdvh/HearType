import { describe, expect, it } from 'vitest';
import { CAPTION_FIXTURES, loadCaptionFixture } from '../../tests/fixtures/captions';
import { parseJson3 } from './json3';
import { chooseStrategy, isSentenceEnd, segment } from './segment';
import type { TimedWord } from './types';

/** Words spaced `stepMs` apart, each lasting `stepMs - 50`. */
function words(text: string, opts: { startMs?: number; stepMs?: number; precise?: boolean; cue?: boolean } = {}): TimedWord[] {
  const { startMs = 0, stepMs = 300, precise = false, cue = true } = opts;
  return text.split(' ').map((t, i) => ({
    text: t,
    startMs: startMs + i * stepMs,
    endMs: startMs + i * stepMs + stepMs - 50,
    cueStart: cue && i === 0,
    precise,
  }));
}

const lastEnd = (ws: TimedWord[]) => ws[ws.length - 1]!.endMs;

describe('isSentenceEnd', () => {
  it.each(['life.', 'why?', 'no!"', 'end.)', 'said.”'])('%s ends a sentence', (t) => {
    expect(isSentenceEnd(t)).toBe(true);
  });
  it.each(['Mr.', 'Dr.', 'Mrs.', 'U.S.', 'e.g.', 'i.e.', 'vs.', 'St.', '3.5', 'well...', 'so…', 'word'])(
    '%s does not end a sentence',
    (t) => {
      expect(isSentenceEnd(t)).toBe(false);
    },
  );
});

describe('chooseStrategy', () => {
  it.each(['iG9CE55wbtY.manual.json', 'UF8uR6Z6KLc.manual.json', 'M_RcV4WSc3k.asr.json', '68w4SCbKwLo.asr.json'] as const)(
    '%s → punctuation',
    (name) => {
      expect(chooseStrategy(parseJson3(loadCaptionFixture(name)))).toBe('punctuation');
    },
  );
  it('unpunctuated word-level fixture → pause', () => {
    expect(chooseStrategy(parseJson3(loadCaptionFixture('iG9CE55wbtY.asr.json')))).toBe('pause');
  });
  it('unpunctuated line-level words → cue', () => {
    expect(chooseStrategy(words(Array.from({ length: 40 }, (_, i) => `w${i}`).join(' ')))).toBe('cue');
  });
});

describe('segment', () => {
  it('cuts at sentence ends when punctuated', () => {
    const ws = words('Hello Mr. Smith. How are you? I am fine.');
    const out = segment(ws);
    expect(out.map((s) => s.text)).toEqual(['Hello Mr. Smith.', 'How are you?', 'I am fine.']);
    expect(out.map((s) => s.id)).toEqual([ws[0]!.startMs, ws[3]!.startMs, ws[6]!.startMs]);
  });

  it('splits an over-long sentence at its comma', () => {
    const tokens = Array.from({ length: 40 }, (_, i) => (i === 17 ? `w${i},` : `w${i}`));
    tokens[39] = 'end.';
    const out = segment(words(tokens.join(' '), { stepMs: 250 }));
    expect(out).toHaveLength(2);
    expect(out[0]!.words).toHaveLength(18);
    expect(out[0]!.words[17]!.text).toBe('w17,');
  });

  describe('shorter chunks at commas (D14)', () => {
    const texts = (ws: TimedWord[]) => segment(ws).map((x) => x.text);

    it('splits a 16-word sentence at its comma', () => {
      const ws = words('If you answered yes to these questions, the therapists at Wilton Clinic are here to help.');
      const out = segment(ws);
      expect(out.map((x) => x.text)).toEqual(['If you answered yes to these questions,', 'the therapists at Wilton Clinic are here to help.']);
      expect(out.map((x) => x.id)).toEqual([ws[0]!.startMs, ws[7]!.startMs]);
    });

    it('splits a slow sentence at its comma once it lasts over 6 s', () => {
      expect(texts(words('One two three four five, six seven eight nine ten.', { stepMs: 700 }))).toEqual([
        'One two three four five,',
        'six seven eight nine ten.',
      ]);
    });

    it('keeps a long sentence without commas whole', () => {
      const ws = words(`${Array.from({ length: 19 }, (_, i) => `w${i}`).join(' ')} end.`);
      expect(segment(ws)).toHaveLength(1);
    });

    it('keeps a short sentence with a comma whole', () => {
      expect(texts(words('Well, I think that is right.'))).toEqual(['Well, I think that is right.']);
    });

    it('does not leave a part shorter than 3 words (Review Focus #2)', () => {
      const ws = words('Well yes, a b c d e f g h i j end.');
      expect(ws).toHaveLength(13);
      expect(segment(ws)).toHaveLength(1);
    });

    it('splits again while a part is still long', () => {
      const tokens = Array.from({ length: 22 }, (_, i) => `w${i}`);
      tokens[4] = 'w4,';
      tokens[15] = 'w15,';
      tokens[21] = 'end.';
      expect(segment(words(tokens.join(' '))).map((x) => x.words.length)).toEqual([5, 11, 6]);
    });
  });

  it('cuts at pauses for unpunctuated word-level captions and capitalises', () => {
    const a = words('so today i want', { precise: true });
    const b = words('to talk about it', { precise: true, startMs: lastEnd(a) + 900 });
    const out = segment([...a, ...b]);
    expect(out.map((s) => s.text)).toEqual(['So today i want', 'To talk about it']);
  });

  it('cuts at cue boundaries for unpunctuated line-level captions', () => {
    const a = words('one two three four five');
    const b = words('six seven eight nine ten', { startMs: lastEnd(a) });
    const c = words('eleven twelve thirteen fourteen fifteen', { startMs: lastEnd(b) });
    const out = segment([...a, ...b, ...c]);
    expect(out.map((s) => s.text)).toEqual([
      'One two three four five',
      'Six seven eight nine ten',
      'Eleven twelve thirteen fourteen fifteen',
    ]);
  });

  it('merges a short sentence into the closer neighbour', () => {
    const a = words('I went home.');
    const b = words('Oh no.', { startMs: lastEnd(a) + 200 });
    const c = words('Then it rained hard.', { startMs: lastEnd(b) + 2000 });
    const out = segment([...a, ...b, ...c]);
    expect(out.map((s) => s.text)).toEqual(['I went home. Oh no.', 'Then it rained hard.']);
  });

  it('keeps a short sentence isolated by long pauses on both sides', () => {
    const a = words('I went home.');
    const b = words('Oh no.', { startMs: lastEnd(a) + 2000 });
    const c = words('Then it rained hard.', { startMs: lastEnd(b) + 2000 });
    expect(segment([...a, ...b, ...c])).toHaveLength(3);
  });

  it('returns nothing for no words', () => {
    expect(segment([])).toEqual([]);
  });

  it('segments 3 hours of word-level captions quickly and within limits (Review Focus #3)', () => {
    const ws: TimedWord[] = [];
    let t = 0;
    for (let i = 0; i < 30000; i++) {
      if (i > 0 && i % 12 === 0) t += 700;
      ws.push({ text: `w${i}`, startMs: t, endMs: t + 300, cueStart: i % 6 === 0, precise: true });
      t += 300;
    }
    const t0 = performance.now();
    const out = segment(ws);
    expect(performance.now() - t0).toBeLessThan(1000);
    for (const s of out) {
      expect(s.words.length).toBeLessThanOrEqual(25);
      expect(s.endMs - s.startMs).toBeLessThanOrEqual(12000);
    }
  });

  it('splits a long run without any pause into sentences of at most 25 words', () => {
    const ws = words(Array.from({ length: 100 }, (_, i) => `w${i}`).join(' '), { precise: true, stepMs: 100 });
    const out = segment(ws);
    expect(out.reduce((n, s) => n + s.words.length, 0)).toBe(100);
    for (const s of out) expect(s.words.length).toBeLessThanOrEqual(25);
  });
});

describe('segment — real fixtures', () => {
  it.each(CAPTION_FIXTURES)('%s yields non-empty sentences with increasing ids', (name) => {
    const out = segment(parseJson3(loadCaptionFixture(name)));
    expect(out.length).toBeGreaterThan(3);
    for (let i = 0; i < out.length; i++) {
      const s = out[i]!;
      expect(s.words.length).toBeGreaterThan(0);
      expect(s.text.trim()).not.toBe('');
      expect(s.endMs - s.startMs).toBeLessThanOrEqual(12000);
      if (i > 0) expect(s.id).toBeGreaterThan(out[i - 1]!.id);
    }
  });

  it.each(['iG9CE55wbtY.manual.json', 'UF8uR6Z6KLc.manual.json', 'M_RcV4WSc3k.asr.json', '68w4SCbKwLo.asr.json'] as const)(
    '%s: most sentences end at sentence or clause punctuation (commas since D14)',
    (name) => {
      const out = segment(parseJson3(loadCaptionFixture(name)));
      const last = (x: (typeof out)[number]) => x.words[x.words.length - 1]!.text;
      const ended = out.filter((x) => isSentenceEnd(last(x)) || /[,;:]["'”’)\]]*$/.test(last(x))).length;
      expect(ended / out.length).toBeGreaterThanOrEqual(0.8);
    },
  );
});
