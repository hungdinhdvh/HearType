import { applyEdits, type SegEdit } from '../captions/edits';
import type { Sentence, TrackKind, TrackRef } from '../captions/types';
import { checkAnswer } from '../scoring/check';
import { letterCount } from '../scoring/mask';
import { canonicalize } from '../scoring/normalize';
import type { VideoProgress } from '../storage/schema';
import type { SentenceProgress, SessionAction, SessionEffect, SessionState } from './types';

type Result = { state: SessionState; effects: SessionEffect[] };

const PERSIST: SessionEffect = { type: 'persist' };
const unchanged = (state: SessionState): Result => ({ state, effects: [] });
const isFinished = (p: SentenceProgress | undefined) => p?.status === 'done' || p?.status === 'revealed';
const isRevealedOrRight = (s: SessionState) => s.answerShown || s.lastCheck?.allCorrect === true;
const tokensOf = (s: Sentence) => s.words.map((w) => w.text);

export function currentSentence(s: SessionState): Sentence {
  return s.sentences[s.index]!;
}

/** The words as scoring compares them: spacing, case and punctuation do not count. */
const scoredWords = (input: string) =>
  canonicalize(input.trim().split(/\s+/))
    .map((c) => c.value)
    .join(' ');

/** Nothing to score: empty, spaces or punctuation only (Review Focus #1). */
function isBlank(input: string): boolean {
  return scoredWords(input) === '';
}

/**
 * Enter moves on when the box's words were already checked and came out all correct, or once the answer is
 * shown: with a blank box, or with words already checked (the second Enter; 2026-12-07 amendment).
 */
export function canAdvance(s: SessionState): boolean {
  const unchanged = s.checkedInput !== null && scoredWords(s.checkedInput) === scoredWords(s.input);
  const checked = s.lastCheck !== null && unchanged;
  return (checked && s.lastCheck?.allCorrect === true) || (s.answerShown && (isBlank(s.input) || checked));
}

/** Moves to sentence `index` and resets the per-sentence UI state. */
function enter(s: SessionState, index: number): SessionState {
  const sentence = s.sentences[index]!;
  return {
    ...s,
    index,
    input: '',
    lastCheck: null,
    checkedInput: null,
    hints: {},
    answerShown: isFinished(s.progress[sentence.id]),
  };
}

function moveTo(s: SessionState, index: number): Result {
  const state = enter(s, index);
  return { state, effects: [{ type: 'play', sentence: currentSentence(state) }, PERSIST] };
}

function withProgress(s: SessionState, id: number, p: SentenceProgress): SessionState {
  return { ...s, progress: { ...s.progress, [id]: p } };
}

export function createSession(
  base: Sentence[],
  kind: TrackKind,
  saved?: { progress: Record<number, SentenceProgress>; edits: SegEdit[]; currentSentenceId: number | null },
): SessionState {
  const edits = saved?.edits ?? [];
  const sentences = applyEdits(base, edits);
  const found = sentences.findIndex((x) => x.id === saved?.currentSentenceId);
  const s: SessionState = {
    kind,
    baseSentences: base,
    edits,
    sentences,
    index: 0,
    input: '',
    lastCheck: null,
    checkedInput: null,
    answerShown: false,
    hints: {},
    progress: saved?.progress ?? {},
  };
  return sentences.length ? enter(s, found === -1 ? 0 : found) : s;
}

function check(s: SessionState): Result {
  const sentence = currentSentence(s);
  const prev = s.progress[sentence.id];
  const result = checkAnswer(tokensOf(sentence), s.input, prev?.ignoredWordIdx ?? []);

  let p: SentenceProgress = prev ?? { status: 'attempted', firstCheckCorrect: 0, firstCheckTotal: 0 };
  const firstCheck = !isFinished(prev) && p.firstCheckTotal === 0;
  if (firstCheck) p = { ...p, firstCheckCorrect: result.correctCount, firstCheckTotal: result.totalCount };
  if (result.allCorrect) p = { ...p, status: p.status === 'revealed' ? 'revealed' : 'done' };

  // The first wrong word shows in full, so the learner sees where they stumbled (panel-tabs design).
  const firstWrong = result.statuses.indexOf('wrong');
  const word = sentence.words[firstWrong];
  const hints = word ? { ...s.hints, [firstWrong]: letterCount(word.text) } : s.hints;

  const state = { ...withProgress(s, sentence.id, p), lastCheck: result, checkedInput: s.input, hints };
  return { state, effects: [PERSIST] };
}

/** The first word (the first wrong one, after a check) that still has letters to show; -1 if none. */
function hintTarget(s: SessionState): number {
  const words = currentSentence(s).words;
  const statuses = s.lastCheck?.statuses;
  return words.findIndex(
    (w, i) => (!statuses || statuses[i] === 'wrong') && (s.hints[i] ?? 0) < letterCount(w.text),
  );
}

/** Hint would show something: some word (a wrong one, after a check) still has hidden letters. */
export function canHint(s: SessionState): boolean {
  return s.sentences.length > 0 && !isRevealedOrRight(s) && hintTarget(s) !== -1;
}

function rebuild(s: SessionState, edit: SegEdit): SessionState | null {
  const edits = [...s.edits, edit];
  const sentences = applyEdits(s.baseSentences, edits);
  return sentences.length === s.sentences.length ? null : { ...s, edits, sentences };
}

export function reduce(s: SessionState, a: SessionAction): Result {
  if (!s.sentences.length) return unchanged(s);
  const sentence = currentSentence(s);
  const p = s.progress[sentence.id];
  const isLast = s.index === s.sentences.length - 1;

  switch (a.type) {
    case 'input':
      return unchanged({ ...s, input: a.value });

    case 'enter': {
      if (canAdvance(s) && !isLast) return moveTo(s, s.index + 1);
      // On the last sentence there is nowhere to go: words not yet all right are checked again, so Enter
      // still answers (the result pulses) instead of doing nothing.
      if (isBlank(s.input) || (canAdvance(s) && s.lastCheck?.allCorrect === true)) return unchanged(s);
      return check(s);
    }

    case 'hint': {
      if (isRevealedOrRight(s)) return unchanged(s);
      const idx = hintTarget(s);
      const word = sentence.words[idx];
      if (!word) return unchanged(s);
      const n = Math.min((s.hints[idx] ?? 0) + 1, letterCount(word.text));
      return unchanged({ ...s, hints: { ...s.hints, [idx]: n } });
    }

    case 'reveal': {
      if (isRevealedOrRight(s)) return unchanged(s);
      const next: SentenceProgress =
        p?.status === 'done' ? p : { firstCheckCorrect: 0, firstCheckTotal: 0, ...p, status: 'revealed' };
      return { state: { ...withProgress(s, sentence.id, next), answerShown: true }, effects: [PERSIST] };
    }

    case 'next':
      return isLast ? unchanged(s) : moveTo(s, s.index + 1);

    case 'prev':
      return s.index > 0 ? moveTo(s, s.index - 1) : unchanged(s);

    case 'goto':
      return Number.isInteger(a.index) && a.index >= 0 && a.index < s.sentences.length
        ? moveTo(s, a.index)
        : unchanged(s);

    case 'ignoreWord': {
      if (s.lastCheck?.statuses[a.wordIdx] !== 'wrong' || s.checkedInput === null) return unchanged(s);
      const base = p ?? { status: 'attempted' as const, firstCheckCorrect: 0, firstCheckTotal: 0 };
      const ignoredWordIdx = [...(base.ignoredWordIdx ?? []), a.wordIdx].sort((x, y) => x - y);
      const result = checkAnswer(tokensOf(sentence), s.checkedInput, ignoredWordIdx);
      let next: SentenceProgress = { ...base, ignoredWordIdx };
      if (result.allCorrect && next.status !== 'revealed') next = { ...next, status: 'done' };
      return { state: { ...withProgress(s, sentence.id, next), lastCheck: result }, effects: [PERSIST] };
    }

    case 'unignoreWord': {
      // Undoes a skip while the sentence is unfinished; the last checked text is scored again, as ignoreWord does.
      const skipped = p?.ignoredWordIdx ?? [];
      if (isRevealedOrRight(s) || s.checkedInput === null || !p || !skipped.includes(a.wordIdx)) return unchanged(s);
      const rest = skipped.filter((i) => i !== a.wordIdx);
      const { ignoredWordIdx: _dropped, ...base } = p;
      const next: SentenceProgress = rest.length > 0 ? { ...base, ignoredWordIdx: rest } : base;
      const lastCheck = checkAnswer(tokensOf(sentence), s.checkedInput, rest);
      return { state: { ...withProgress(s, sentence.id, next), lastCheck }, effects: [PERSIST] };
    }

    case 'merge': {
      if (isLast) return unchanged(s);
      const rebuilt = rebuild(s, { op: 'merge', sentenceId: sentence.id });
      if (!rebuilt) return unchanged(s);
      const progress = { ...s.progress };
      delete progress[sentence.id];
      delete progress[s.sentences[s.index + 1]!.id];
      return { state: enter({ ...rebuilt, progress }, s.index), effects: [PERSIST] };
    }

    case 'split': {
      if (!isFinished(p) || !Number.isInteger(a.atWordIdx) || a.atWordIdx < 1 || a.atWordIdx >= sentence.words.length) {
        return unchanged(s);
      }
      const rebuilt = rebuild(s, { op: 'split', sentenceId: sentence.id, atWordIdx: a.atWordIdx });
      if (!rebuilt) return unchanged(s);
      const half: SentenceProgress = { status: p!.status, firstCheckCorrect: 0, firstCheckTotal: 0 };
      const rightId = rebuilt.sentences[s.index + 1]!.id;
      const progress = { ...s.progress, [sentence.id]: half, [rightId]: { ...half } };
      return { state: enter({ ...rebuilt, progress }, s.index), effects: [PERSIST] };
    }
  }
}

export function toVideoProgress(
  s: SessionState,
  meta: { videoId: string; title: string; track: TrackRef },
  now: number,
): VideoProgress {
  return {
    videoId: meta.videoId,
    title: meta.title,
    track: { languageCode: meta.track.languageCode, kind: meta.track.kind, vssId: meta.track.vssId },
    sentenceCount: s.sentences.length,
    currentSentenceId: s.sentences[s.index]?.id ?? null,
    sentences: s.progress,
    segmentationEdits: s.edits,
    updatedAt: now,
  };
}
