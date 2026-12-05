import { buildSentence, capitalizeFirst } from './segment';
import type { Sentence, TimedWord } from './types';

export type SegEdit = { op: 'merge'; sentenceId: number } | { op: 'split'; sentenceId: number; atWordIdx: number };

/** Undoes automatic capitalisation of a word that is no longer first in its sentence. */
function decapitalize(w: TimedWord): TimedWord {
  if (!w.autoCap) return w;
  const { autoCap: _drop, ...rest } = w;
  return { ...rest, text: w.text.charAt(0).toLowerCase() + w.text.slice(1) };
}

function applyOne(sentences: Sentence[], edit: SegEdit): Sentence[] {
  const i = sentences.findIndex((s) => s.id === edit.sentenceId);
  const s = sentences[i];
  if (!s) return sentences;

  if (edit.op === 'merge') {
    const next = sentences[i + 1];
    if (!next) return sentences;
    const [head, ...tail] = next.words;
    const merged = { ...buildSentence([...s.words, decapitalize(head!), ...tail]), id: s.id };
    return [...sentences.slice(0, i), merged, ...sentences.slice(i + 2)];
  }

  const k = edit.atWordIdx;
  if (!Number.isInteger(k) || k <= 0 || k >= s.words.length) return sentences;
  const left = { ...buildSentence(s.words.slice(0, k)), id: s.id };
  const rightWords = s.words.slice(k);
  const right = buildSentence(s.words[0]!.autoCap ? capitalizeFirst(rightWords) : rightWords);
  if (right.id <= left.id) return sentences;
  return [...sentences.slice(0, i), left, right, ...sentences.slice(i + 1)];
}

/** Applies the learner's merge/split edits in order; invalid edits are skipped. Never mutates input. */
export function applyEdits(sentences: Sentence[], edits: SegEdit[]): Sentence[] {
  return edits.reduce(applyOne, sentences);
}
