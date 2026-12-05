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

/** Strips speaker markers/labels, bracketed noise ([Music], (Laughter)), music notes and dialogue dashes. */
export function cleanCaptionLine(line: string): string {
  let s = line.replace(SPEAKER_CHANGE, ' ').replace(BRACKETED, ' ').replace(MUSIC_NOTES, ' ');
  s = s.replace(/\s+/g, ' ').trim();
  s = s.replace(SPEAKER_LABEL, '').replace(LEADING_DASH, '');
  return s.trim();
}

export function isNonSpeechToken(token: string): boolean {
  return NON_SPEECH.test(token.trim());
}

function letterCount(token: string): number {
  return token.match(LETTER)?.length ?? 0;
}

function tokens(text: string): string[] {
  return text
    .split('\n')
    .map(cleanCaptionLine)
    .flatMap((line) => line.split(' '))
    .filter((t) => t !== '' && !isNonSpeechToken(t));
}

interface Cue {
  start: number;
  duration: number | undefined;
  /** Word-level event: each word with its tOffsetMs. null for a line-level event (see `plain`). */
  timed: { text: string; offset: number }[] | null;
  plain: string[];
}

function toCue(ev: Json3Event): Cue | null {
  if (ev.aAppend || !ev.segs?.length) return null;
  const start = ev.tStartMs ?? 0;
  const segs = ev.segs;
  if (segs.some((s) => s.tOffsetMs !== undefined)) {
    const timed = segs.flatMap((s) => tokens(s.utf8 ?? '').map((text) => ({ text, offset: s.tOffsetMs ?? 0 })));
    return timed.length ? { start, duration: ev.dDurationMs, timed, plain: [] } : null;
  }
  const plain = tokens(segs.map((s) => s.utf8 ?? '').join(''));
  return plain.length ? { start, duration: ev.dDurationMs, timed: null, plain } : null;
}

/** Interpolates [start, end] across words, weighted by (length + 1). */
function spread(words: string[], start: number, end: number): TimedWord[] {
  const weights = words.map((w) => w.length + 1);
  const total = weights.reduce((a, b) => a + b, 0);
  const span = end - start;
  const out: TimedWord[] = [];
  let acc = 0;
  let prev = start;
  words.forEach((text, i) => {
    acc += weights[i]!;
    const wEnd = i === words.length - 1 ? end : start + Math.round((span * acc) / total);
    out.push({ text, startMs: prev, endMs: wEnd, cueStart: i === 0, precise: false });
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
      cue.timed.forEach(({ text, offset }, j) => {
        const startMs = cue.start + offset;
        const estimate = startMs + ASR_WORD_MS_BASE + ASR_WORD_MS_PER_CHAR * letterCount(text);
        words.push({ text, startMs, endMs: Math.max(startMs, Math.min(end, estimate)), cueStart: j === 0, precise: true });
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
