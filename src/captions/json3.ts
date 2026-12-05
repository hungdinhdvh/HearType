import type { Json3, Json3Event, TimedWord } from './types';

/** Estimated spoken length of a word with real start time: base + per letter. */
export const ASR_WORD_MS_BASE = 150;
export const ASR_WORD_MS_PER_CHAR = 60;

const SPEAKER_CHANGE = />>+/g;
const BRACKETED = /\[[^\]]*\]|\([^)]*\)/g;
const MUSIC_NOTES = /[♪♫♬]/g;
const SPEAKER_LABEL = /^[A-Z][A-Z0-9 .'-]{0,30}:\s+/;
const LEADING_DASH = /^-+\s+/;
const NON_SPEECH = /^(\[[^\]]*\]|\([^)]*\)|[♪♫♬]+)$/;
const LETTER = /[\p{L}\p{N}]/gu;

function stripNoise(s: string): string {
  return s.replace(BRACKETED, ' ').replace(MUSIC_NOTES, ' ').replace(/\s+/g, ' ').trim();
}

/** Removes a leading `NAME:` label or dialogue dash from a noise-free line; `marked` says whether there was one. */
function stripSpeakerPrefix(s: string): { text: string; marked: boolean } {
  const text = s.replace(SPEAKER_LABEL, '').replace(LEADING_DASH, '').trim();
  return { text, marked: text !== s };
}

/** Strips speaker markers/labels, bracketed noise ([Music], (Laughter)), music notes and dialogue dashes. */
export function cleanCaptionLine(line: string): string {
  return stripSpeakerPrefix(stripNoise(line.replace(SPEAKER_CHANGE, ' '))).text;
}

export function isNonSpeechToken(token: string): boolean {
  return NON_SPEECH.test(token.trim());
}

function letterCount(token: string): number {
  return token.match(LETTER)?.length ?? 0;
}

interface Token {
  text: string;
  /** A speaker change comes right before this word. */
  turn: boolean;
}

/**
 * Words of caption text. A speaker change (`>>`, or a line starting with `NAME:` or a dialogue dash) flags the
 * next word; `pending` carries a change that has no word after it yet (e.g. a seg holding only `>>`).
 */
function tokens(text: string, pending: { turn: boolean }): Token[] {
  const out: Token[] = [];
  for (const line of text.split('\n')) {
    line.split(SPEAKER_CHANGE).forEach((part, i) => {
      const { text: clean, marked } = stripSpeakerPrefix(stripNoise(part));
      if (i > 0 || marked) pending.turn = true;
      for (const t of clean.split(' ')) {
        if (t === '' || isNonSpeechToken(t)) continue;
        out.push({ text: t, turn: pending.turn });
        pending.turn = false;
      }
    });
  }
  return out;
}

const turnFlag = (turn: boolean): Pick<TimedWord, 'turnStart'> => (turn ? { turnStart: true } : {});

interface Cue {
  start: number;
  duration: number | undefined;
  /** Word-level event: each word with its tOffsetMs. null for a line-level event (see `plain`). */
  timed: (Token & { offset: number })[] | null;
  plain: Token[];
}

function toCue(ev: Json3Event): Cue | null {
  if (ev.aAppend || !ev.segs?.length) return null;
  const start = ev.tStartMs ?? 0;
  const segs = ev.segs;
  const pending = { turn: false };
  if (segs.some((s) => s.tOffsetMs !== undefined)) {
    const timed = segs.flatMap((s) => tokens(s.utf8 ?? '', pending).map((t) => ({ ...t, offset: s.tOffsetMs ?? 0 })));
    return timed.length ? { start, duration: ev.dDurationMs, timed, plain: [] } : null;
  }
  const plain = tokens(segs.map((s) => s.utf8 ?? '').join(''), pending);
  return plain.length ? { start, duration: ev.dDurationMs, timed: null, plain } : null;
}

/** Interpolates [start, end] across words, weighted by (length + 1). */
function spread(words: Token[], start: number, end: number): TimedWord[] {
  const weights = words.map((w) => w.text.length + 1);
  const total = weights.reduce((a, b) => a + b, 0);
  const span = end - start;
  const out: TimedWord[] = [];
  let acc = 0;
  let prev = start;
  words.forEach(({ text, turn }, i) => {
    acc += weights[i]!;
    const wEnd = i === words.length - 1 ? end : start + Math.round((span * acc) / total);
    out.push({ text, startMs: prev, endMs: wEnd, cueStart: i === 0, precise: false, ...turnFlag(turn) });
    prev = wEnd;
  });
  return out;
}

/**
 * Turns json3 caption data into timed words. Each event is handled by its own shape: events with
 * per-seg `tOffsetMs` give precise word starts; others are split and interpolated by character length.
 */
export function parseJson3(data: Json3): TimedWord[] {
  const cues = (data.events ?? [])
    .map(toCue)
    .filter((c): c is Cue => c !== null)
    .sort((a, b) => a.start - b.start);

  const words: TimedWord[] = [];
  cues.forEach((cue, i) => {
    const nextStart = cues.slice(i + 1).find((c) => c.start > cue.start)?.start;
    const ownEnd = cue.duration !== undefined ? cue.start + cue.duration : (nextStart ?? cue.start);
    const end = Math.max(cue.start, nextStart !== undefined ? Math.min(ownEnd, nextStart) : ownEnd);

    if (cue.timed) {
      cue.timed.forEach(({ text, offset, turn }, j) => {
        const startMs = cue.start + offset;
        const estimate = startMs + ASR_WORD_MS_BASE + ASR_WORD_MS_PER_CHAR * letterCount(text);
        const endMs = Math.max(startMs, Math.min(end, estimate));
        words.push({ text, startMs, endMs, cueStart: j === 0, precise: true, ...turnFlag(turn) });
      });
    } else {
      words.push(...spread(cue.plain, cue.start, end));
    }
  });

  words.sort((a, b) => a.startMs - b.startMs);
  for (let i = 0; i < words.length - 1; i++) {
    const w = words[i]!;
    const nextStart = words[i + 1]!.startMs;
    if (w.precise && nextStart < w.endMs) w.endMs = Math.max(w.startMs, nextStart);
  }
  return words;
}
