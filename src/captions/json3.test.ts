import { describe, expect, it } from 'vitest';
import { CAPTION_FIXTURES, loadCaptionFixture } from '../../tests/fixtures/captions';
import {
  ASR_WORD_MS_BASE,
  ASR_WORD_MS_PER_CHAR,
  cleanCaptionLine,
  isNonSpeechToken,
  parseJson3,
} from './json3';
import type { Json3, TimedWord } from './types';

const texts = (ws: TimedWord[]) => ws.map((w) => w.text);

describe('cleanCaptionLine', () => {
  it('removes speaker labels, bracketed noise and music notes', () => {
    expect(cleanCaptionLine('>> JOHN: Hello [Music] there (laughs) ♪')).toBe('Hello there');
  });
  it('removes a leading dialogue dash', () => {
    expect(cleanCaptionLine('- I said no.')).toBe('I said no.');
  });
  it('removes a bare speaker-change marker', () => {
    expect(cleanCaptionLine('>> from')).toBe('from');
  });
  it('removes a parenthesised audience note', () => {
    expect(cleanCaptionLine('(Audience) Good.')).toBe('Good.');
  });
  it('returns an empty string for a line of pure noise', () => {
    expect(cleanCaptionLine('(Laughter)')).toBe('');
  });
});

describe('isNonSpeechToken', () => {
  it.each([
    ['[Music]', true],
    ['[music]', true],
    ['♪♪', true],
    ['music', false],
  ])('%s → %s', (token, expected) => {
    expect(isNonSpeechToken(token)).toBe(expected);
  });
});

describe('parseJson3 — line-level events', () => {
  const data: Json3 = { events: [{ tStartMs: 1000, dDurationMs: 2000, segs: [{ utf8: 'Hi there\nfriend.' }] }] };
  const words = parseJson3(data);

  it('splits the event into words', () => {
    expect(texts(words)).toEqual(['Hi', 'there', 'friend.']);
    expect(words.every((w) => w.precise === false)).toBe(true);
  });
  it('marks only the first word of the event as cue start', () => {
    expect(words[0]?.startMs).toBe(1000);
    expect(words[0]?.cueStart).toBe(true);
    expect(words[1]?.cueStart).toBe(false);
  });
  it('ends the last word at the end of the event', () => {
    expect(words[2]?.endMs).toBe(3000);
  });
  it('spreads time by character length', () => {
    const [a, b, c] = words as [TimedWord, TimedWord, TimedWord];
    expect(a.endMs).toBe(b.startMs);
    expect(b.endMs).toBe(c.startMs);
    expect(b.endMs - b.startMs).toBeGreaterThan(a.endMs - a.startMs);
    expect(c.endMs - c.startMs).toBeGreaterThan(b.endMs - b.startMs);
  });
  it('cuts an event short at the start of the next event with text', () => {
    const ws = parseJson3({
      events: [
        { tStartMs: 0, dDurationMs: 5000, segs: [{ utf8: 'one two three' }] },
        { tStartMs: 3000, dDurationMs: 1000, segs: [{ utf8: 'four' }] },
      ],
    });
    expect(ws[2]?.text).toBe('three');
    expect(ws[2]?.endMs).toBeLessThanOrEqual(3000);
  });
});

describe('parseJson3 — word-level events', () => {
  const data: Json3 = {
    events: [
      {
        tStartMs: 500,
        dDurationMs: 3000,
        segs: [{ utf8: 'so' }, { utf8: ' today', tOffsetMs: 300 }, { utf8: ' [music]', tOffsetMs: 900 }],
      },
      { tStartMs: 3490, aAppend: 1, segs: [{ utf8: '\n' }] },
    ],
  };
  const words = parseJson3(data);

  it('makes one precise word per seg and drops noise', () => {
    expect(texts(words)).toEqual(['so', 'today']);
    expect(words.every((w) => w.precise)).toBe(true);
  });
  it('uses tOffsetMs for the start time', () => {
    expect(words[1]?.startMs).toBe(800);
    expect(words[0]?.cueStart).toBe(true);
    expect(words[1]?.cueStart).toBe(false);
  });
  it('caps the word length by the letter-count estimate', () => {
    expect(words[0]?.endMs).toBe(Math.min(800, 500 + ASR_WORD_MS_BASE + ASR_WORD_MS_PER_CHAR * 2));
  });
  it('strips a speaker-change prefix from a seg', () => {
    const ws = parseJson3({
      events: [{ tStartMs: 0, dDurationMs: 2000, segs: [{ utf8: 'yes' }, { utf8: ' >> and', tOffsetMs: 400 }] }],
    });
    expect(texts(ws)).toEqual(['yes', 'and']);
  });
});

describe('parseJson3 — speaker changes', () => {
  const turns = (ws: TimedWord[]) => ws.filter((w) => w.turnStart).map((w) => w.text);

  it('marks the first word after >> in word-level events, also when >> is a seg of its own', () => {
    const ws = parseJson3({
      events: [
        { tStartMs: 0, dDurationMs: 2000, segs: [{ utf8: "I'm" }, { utf8: ' Judy.', tOffsetMs: 300 }, { utf8: ' >> Hello', tOffsetMs: 900 }] },
        { tStartMs: 2000, dDurationMs: 2000, segs: [{ utf8: 'Judy.' }, { utf8: ' >>', tOffsetMs: 600 }, { utf8: ' Hi.', tOffsetMs: 700 }] },
      ],
    });
    expect(texts(ws)).toEqual(["I'm", 'Judy.', 'Hello', 'Judy.', 'Hi.']);
    expect(turns(ws)).toEqual(['Hello', 'Hi.']);
    expect(ws[0]).not.toHaveProperty('turnStart');
  });

  it('marks the first word after >>, a dialogue dash or a NAME: label in line-level events', () => {
    const ws = parseJson3({
      events: [
        { tStartMs: 0, dDurationMs: 2000, segs: [{ utf8: 'so we went home >> really?' }] },
        { tStartMs: 2000, dDurationMs: 2000, segs: [{ utf8: '- Are you sure?\n- Yes.' }] },
        { tStartMs: 4000, dDurationMs: 2000, segs: [{ utf8: 'JOHN: [laughs] Fine.' }] },
      ],
    });
    expect(turns(ws)).toEqual(['really?', 'Are', 'Yes.', 'Fine.']);
  });

  it('finds the speaker changes of a two-host podcast', () => {
    const ws = parseJson3(loadCaptionFixture('wqoTe3CLV_0.asr.json'));
    expect(turns(ws).length).toBeGreaterThanOrEqual(20);
    expect(ws.some((w) => w.text.includes('>'))).toBe(false);
  });
});

describe('parseJson3 — malformed input (Review Focus #2)', () => {
  it('survives missing fields, empty text and unordered events', () => {
    const data: Json3 = {
      events: [
        { tStartMs: 5000, segs: [{ utf8: 'late words' }] },
        { segs: [{ utf8: 'no start' }] },
        { tStartMs: 1000, dDurationMs: 500 },
        { tStartMs: 2000, dDurationMs: 500, segs: [{ utf8: '' }] },
        { tStartMs: 2500, dDurationMs: 300, segs: [{}] },
        { tStartMs: 3000, dDurationMs: 400, segs: [{ utf8: '[Music]' }] },
      ],
    };
    const ws = parseJson3(data);
    expect(texts(ws)).toEqual(['no', 'start', 'late', 'words']);
    for (const w of ws) expect(w.startMs).toBeLessThanOrEqual(w.endMs);
  });
  it('handles a track that mixes line-level and word-level events', () => {
    const ws = parseJson3({
      events: [
        { tStartMs: 0, dDurationMs: 1000, segs: [{ utf8: 'plain line' }] },
        { tStartMs: 1000, dDurationMs: 1000, segs: [{ utf8: 'timed' }, { utf8: ' words', tOffsetMs: 300 }] },
      ],
    });
    expect(ws.map((w) => [w.text, w.precise])).toEqual([
      ['plain', false],
      ['line', false],
      ['timed', true],
      ['words', true],
    ]);
  });
  it('returns nothing for empty input', () => {
    expect(parseJson3({})).toEqual([]);
    expect(parseJson3({ events: [] })).toEqual([]);
  });
});

describe('parseJson3 — real fixtures', () => {
  const precision = (name: (typeof CAPTION_FIXTURES)[number]) => {
    const ws = parseJson3(loadCaptionFixture(name));
    return ws.filter((w) => w.precise).length / ws.length;
  };

  it.each(['iG9CE55wbtY.asr.json', '68w4SCbKwLo.asr.json'] as const)('%s is mostly word-level', (name) => {
    expect(precision(name)).toBeGreaterThanOrEqual(0.9);
  });
  it.each(['M_RcV4WSc3k.asr.json', 'iG9CE55wbtY.manual.json', 'UF8uR6Z6KLc.manual.json'] as const)(
    '%s is line-level',
    (name) => {
      expect(precision(name)).toBe(0);
    },
  );
  it.each(CAPTION_FIXTURES)('%s parses into ordered speech words', (name) => {
    const ws = parseJson3(loadCaptionFixture(name));
    expect(ws.length).toBeGreaterThan(50);
    expect(ws.filter((w) => isNonSpeechToken(w.text))).toEqual([]);
    for (let i = 0; i < ws.length; i++) {
      const w = ws[i]!;
      expect(w.startMs).toBeLessThanOrEqual(w.endMs);
      if (i > 0) expect(ws[i - 1]!.startMs).toBeLessThanOrEqual(w.startMs);
    }
  });
});
