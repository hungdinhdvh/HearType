import { alignWords } from './align';
import { canonicalize, type CanonToken } from './normalize';

export type WordStatus = 'correct' | 'wrong' | 'ignored';

export interface CheckResult {
  statuses: WordStatus[];
  allCorrect: boolean;
  correctCount: number;
  totalCount: number;
}

/**
 * Scores the learner's input against the sentence's display tokens (spec 5.4). A display token is correct
 * when every canonical word covering it is matched. Tokens with no canonical word (e.g. "—") are shown but
 * not counted; ignored tokens are excluded from scoring.
 */
export function checkAnswer(displayTokens: string[], input: string, ignoredIdx: readonly number[]): CheckResult {
  const ignored = new Set(ignoredIdx);
  const all = canonicalize(displayTokens);
  const isIgnored = (c: CanonToken) => c.displayIdx.every((i) => ignored.has(i));
  const ref = all.filter((c) => !isIgnored(c));
  const hyp = canonicalize(input.trim().split(/\s+/));

  const matched = new Set<number>();
  /** Matched ref token (by its index in `all`) → the hyp word it matched. */
  const hypOf = new Map<number, number>();
  const refAt = all.flatMap((c, k) => (isIgnored(c) ? [] : [k]));
  for (const op of alignWords(
    ref.map((c) => c.value),
    hyp.map((c) => c.value),
  )) {
    if (op.type === 'match') {
      matched.add(op.ref);
      hypOf.set(refAt[op.ref]!, op.hyp);
    }
  }

  const covering = displayTokens.map(() => [] as number[]);
  ref.forEach((c, k) => c.displayIdx.forEach((i) => covering[i]!.push(k)));
  const typedIgnored = ignoredTypedInPlace(all, isIgnored, hyp, hypOf);

  let correctCount = 0;
  let totalCount = 0;
  const statuses = displayTokens.map((_, i): WordStatus => {
    if (ignored.has(i)) {
      const own = all.flatMap((c, k) => (c.displayIdx.includes(i) ? [k] : []));
      return own.length > 0 && own.every((k) => typedIgnored.has(k)) ? 'correct' : 'ignored';
    }
    const ks = covering[i]!;
    if (ks.length === 0) return 'correct';
    totalCount++;
    const ok = ks.every((k) => matched.has(k));
    if (ok) correctCount++;
    return ok ? 'correct' : 'wrong';
  });
  return { statuses, allCorrect: correctCount === totalCount, correctCount, totalCount };
}

/**
 * Display only: which ignored tokens (indices into `all`) the learner typed in their place. A run of ignored
 * tokens may only match hyp words left over between the matches of the required tokens around it, so an
 * ignored word never takes a match from a required one.
 */
function ignoredTypedInPlace(
  all: CanonToken[],
  isIgnored: (c: CanonToken) => boolean,
  hyp: CanonToken[],
  hypOf: ReadonlyMap<number, number>,
): Set<number> {
  const used = new Set(hypOf.values());
  const typed = new Set<number>();
  for (let start = 0; start < all.length; ) {
    if (!isIgnored(all[start]!)) {
      start++;
      continue;
    }
    let end = start;
    while (end < all.length && isIgnored(all[end]!)) end++;

    let lo = -1;
    for (let k = start - 1; k >= 0 && lo === -1; k--) lo = hypOf.get(k) ?? -1;
    let hi = hyp.length;
    for (let k = end; k < all.length && hi === hyp.length; k++) hi = hypOf.get(k) ?? hyp.length;

    const window: number[] = [];
    for (let j = lo + 1; j < hi; j++) if (!used.has(j)) window.push(j);
    const run = all.slice(start, end);
    for (const op of alignWords(
      run.map((c) => c.value),
      window.map((j) => hyp[j]!.value),
    )) {
      if (op.type === 'match') typed.add(start + op.ref);
    }
    start = end;
  }
  return typed;
}
