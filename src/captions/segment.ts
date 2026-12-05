import type { Sentence, TimedWord } from './types';

export interface SegmentOptions {
  maxWords: number;
  maxDurationMs: number;
  minWords: number;
  longPauseMs: number;
  pauseMs: number;
  punctuatedEveryWords: number;
  /** Over this many words or this long, a sentence is also cut at a comma (`,` `;` `:`), if it has one. */
  softMaxWords: number;
  softMaxDurationMs: number;
}

export const DEFAULT_SEGMENT_OPTIONS: SegmentOptions = {
  maxWords: 25,
  maxDurationMs: 12000,
  minWords: 3,
  longPauseMs: 1500,
  pauseMs: 600,
  punctuatedEveryWords: 30,
  softMaxWords: 12,
  softMaxDurationMs: 6000,
};

export type SegmentStrategy = 'punctuation' | 'pause' | 'cue';

const ABBREVIATIONS = new Set(['mr', 'mrs', 'ms', 'dr', 'st', 'vs', 'prof', 'sr', 'jr', 'mt']);
const TRAILING_CLOSERS = /["'”’)\]]+$/;
const INITIALISM = /^(\p{L}\.){2,}$/u;
const CLAUSE_END = /[,;:]["'”’)\]]*$/;

export function isSentenceEnd(token: string): boolean {
  const t = token.replace(TRAILING_CLOSERS, '');
  if (t.endsWith('?') || t.endsWith('!')) return true;
  if (!t.endsWith('.') || t.endsWith('..')) return false;
  const body = t.replace(/^["'“‘(\[]+/, '');
  if (INITIALISM.test(body)) return false;
  return !ABBREVIATIONS.has(body.slice(0, -1).toLowerCase());
}

/** Word-level (auto) captions: most words have a real start time. Their one-word events have none (no `tOffsetMs`). */
function isWordLevel(words: TimedWord[]): boolean {
  return words.length > 0 && words.filter((w) => w.precise).length >= 0.8 * words.length;
}

export function chooseStrategy(words: TimedWord[], opts: Partial<SegmentOptions> = {}): SegmentStrategy {
  const o = { ...DEFAULT_SEGMENT_OPTIONS, ...opts };
  const ends = words.filter((w) => isSentenceEnd(w.text)).length;
  if (ends > 0 && ends * o.punctuatedEveryWords >= words.length) return 'punctuation';
  return isWordLevel(words) ? 'pause' : 'cue';
}

export function buildSentence(words: TimedWord[]): Sentence {
  const first = words[0]!;
  return {
    id: first.startMs,
    startMs: first.startMs,
    endMs: Math.max(...words.map((w) => w.endMs)),
    text: words.map((w) => w.text).join(' '),
    words,
  };
}

const gapBefore = (ws: TimedWord[], k: number) => ws[k]!.startMs - ws[k - 1]!.endMs;
const duration = (ws: TimedWord[]) => ws[ws.length - 1]!.endMs - ws[0]!.startMs;

function primarySplit(words: TimedWord[], strategy: SegmentStrategy, o: SegmentOptions): TimedWord[][] {
  const groups: TimedWord[][] = [];
  let cur: TimedWord[] = [];
  words.forEach((w, i) => {
    const cutBefore =
      cur.length > 0 &&
      (w.turnStart ||
        (strategy === 'pause' && gapBefore(words, i) > o.pauseMs) ||
        (strategy === 'cue' && w.cueStart));
    if (cutBefore) {
      groups.push(cur);
      cur = [];
    }
    cur.push(w);
    if (strategy === 'punctuation' && isSentenceEnd(w.text)) {
      groups.push(cur);
      cur = [];
    }
  });
  if (cur.length) groups.push(cur);
  return groups;
}

/** Index k to cut before (1..n-1), by priority: comma, largest pause (precise), cue start, middle. */
function bestCut(ws: TimedWord[], o: SegmentOptions): number {
  const n = ws.length;
  const all = Array.from({ length: n - 1 }, (_, i) => i + 1);
  const balanced = all.filter((k) => k >= o.minWords && n - k >= o.minWords);
  const candidates = balanced.length ? balanced : all;
  const mid = n / 2;
  const nearestMid = (ks: number[]) => ks.reduce((a, b) => (Math.abs(b - mid) < Math.abs(a - mid) ? b : a));

  const commas = candidates.filter((k) => CLAUSE_END.test(ws[k - 1]!.text));
  if (commas.length) return nearestMid(commas);

  const precise = candidates.filter((k) => ws[k - 1]!.precise && ws[k]!.precise);
  if (precise.length) {
    const maxGap = Math.max(...precise.map((k) => gapBefore(ws, k)));
    if (maxGap > 0) return nearestMid(precise.filter((k) => gapBefore(ws, k) === maxGap));
  }

  const cues = candidates.filter((k) => ws[k]!.cueStart);
  if (cues.length) return nearestMid(cues);

  return nearestMid(candidates);
}

function enforceMax(group: TimedWord[], o: SegmentOptions, out: TimedWord[][]): void {
  const stack = [group];
  const done: TimedWord[][] = [];
  while (stack.length) {
    const g = stack.pop()!;
    if (g.length > 1 && (g.length > o.maxWords || duration(g) > o.maxDurationMs)) {
      const k = bestCut(g, o);
      stack.push(g.slice(k), g.slice(0, k));
    } else {
      done.push(g);
    }
  }
  out.push(...done);
}

/** Cut before index k at the clause end nearest the middle, leaving at least `minWords` on each side; -1 if none. */
function commaCut(ws: TimedWord[], o: SegmentOptions): number {
  const mid = ws.length / 2;
  let best = -1;
  for (let k = o.minWords; k <= ws.length - o.minWords; k++) {
    if (CLAUSE_END.test(ws[k - 1]!.text) && (best === -1 || Math.abs(k - mid) < Math.abs(best - mid))) best = k;
  }
  return best;
}

/** Long sentences become shorter chunks at commas, which are easier to write down (D14). Never cuts elsewhere. */
function softSplit(group: TimedWord[], o: SegmentOptions, out: TimedWord[][]): void {
  const stack = [group];
  while (stack.length) {
    const g = stack.pop()!;
    const long = g.length > o.softMaxWords || duration(g) > o.softMaxDurationMs;
    const k = long ? commaCut(g, o) : -1;
    if (k > 0) stack.push(g.slice(k), g.slice(0, k));
    else out.push(g);
  }
}

function fits(ws: TimedWord[], o: SegmentOptions): boolean {
  return ws.length <= o.maxWords && duration(ws) <= o.maxDurationMs;
}

/**
 * The speaker may change between two neighbouring groups: a marked turn (`>>`, `- `, `NAME:`), or, in line-level
 * captions, a caption that ends a sentence followed by a new caption. Human captions often carry no speaker marks,
 * but captioners start a new caption for each new speaker. Word-level (auto) captions start new lines anywhere and
 * mark speakers with `>>`, so their line starts do not count.
 */
function mayChangeSpeaker(left: TimedWord[], right: TimedWord[], wordLevel: boolean): boolean {
  const first = right[0]!;
  if (first.turnStart) return true;
  return !wordLevel && first.cueStart && isSentenceEnd(left[left.length - 1]!.text);
}

function mergeShort(groups: TimedWord[][], o: SegmentOptions, wordLevel: boolean): TimedWord[][] {
  const gs = groups.slice();
  let i = 0;
  while (i < gs.length) {
    const g = gs[i]!;
    if (g.length >= o.minWords || gs.length === 1) {
      i++;
      continue;
    }
    const prev = gs[i - 1];
    const next = gs[i + 1];
    const prevGap = prev ? g[0]!.startMs - prev[prev.length - 1]!.endMs : Infinity;
    const nextGap = next ? next[0]!.startMs - g[g.length - 1]!.endMs : Infinity;
    const options: ('prev' | 'next')[] = prevGap <= nextGap ? ['prev', 'next'] : ['next', 'prev'];
    let merged = false;
    for (const side of options) {
      const gap = side === 'prev' ? prevGap : nextGap;
      const other = side === 'prev' ? prev : next;
      if (!other || gap > o.longPauseMs) continue;
      // Never join two speakers: a short reply stays on its own.
      if (side === 'prev' ? mayChangeSpeaker(other, g, wordLevel) : mayChangeSpeaker(g, other, wordLevel)) continue;
      const joined = side === 'prev' ? [...other, ...g] : [...g, ...other];
      if (!fits(joined, o)) continue;
      if (side === 'prev') {
        gs.splice(i - 1, 2, joined);
        i -= 1;
      } else {
        gs.splice(i, 2, joined);
      }
      merged = true;
      break;
    }
    if (!merged) i++;
  }
  return gs;
}

export function capitalizeFirst(ws: TimedWord[]): TimedWord[] {
  const [first, ...rest] = ws;
  if (!first) return ws;
  const up = first.text.charAt(0).toUpperCase() + first.text.slice(1);
  if (up === first.text) return ws;
  return [{ ...first, text: up, autoCap: true }, ...rest];
}

export function segment(words: TimedWord[], opts: Partial<SegmentOptions> = {}): Sentence[] {
  if (!words.length) return [];
  const o = { ...DEFAULT_SEGMENT_OPTIONS, ...opts };
  const strategy = chooseStrategy(words, o);

  const bounded: TimedWord[][] = [];
  for (const g of primarySplit(words, strategy, o)) enforceMax(g, o, bounded);
  const chunks: TimedWord[][] = [];
  for (const g of bounded) softSplit(g, o, chunks);

  const sentences = mergeShort(chunks, o, isWordLevel(words)).map((g) =>
    buildSentence(strategy === 'punctuation' ? g : capitalizeFirst(g)),
  );
  return ensureIncreasingIds(sentences);
}

export function ensureIncreasingIds(sentences: Sentence[]): Sentence[] {
  let prev = -Infinity;
  return sentences.map((s) => {
    const id = s.id > prev ? s.id : prev + 1;
    prev = id;
    return id === s.id ? s : { ...s, id };
  });
}
