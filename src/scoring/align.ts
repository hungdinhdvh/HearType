export type AlignOp =
  | { type: 'match' | 'sub'; ref: number; hyp: number }
  | { type: 'del'; ref: number }
  | { type: 'ins'; hyp: number };

/**
 * A substitution costs as much as a deletion plus an insertion, so the cheapest alignment keeps the most
 * words matched (word-level LCS, spec 5.4): extra words typed before a right word never cost it its match.
 */
const SUB_COST = 2;

/**
 * Word-level edit alignment keeping the most words matched. A repeated word can be matched to more than one
 * copy at the same cost: of the two extreme choices (latest copies, earliest copies) the one whose matches
 * run together wins, so "I want to" credits the first "to" of "I want to go to the store" and "to the store"
 * the second. On a tie, typing that starts at the sentence start keeps the earliest copies, typing that only
 * reaches the sentence end ("it" in "I know it looks like it") takes the latest, and otherwise the earliest win.
 */
export function alignWords(ref: string[], hyp: string[]): AlignOp[] {
  const late = alignFromEnd(ref, hyp);
  const early = mirror(alignFromEnd([...ref].reverse(), [...hyp].reverse()), ref.length, hyp.length);
  const diff = breaks(late) - breaks(early);
  if (diff !== 0) return diff < 0 ? late : early;
  const matches = (ops: AlignOp[]) => ops.filter((op): op is Extract<AlignOp, { hyp: number; ref: number }> => op.type === 'match');
  const first = matches(early)[0];
  const last = matches(late).at(-1);
  const startsAtStart = first?.ref === 0 && first.hyp === 0;
  const endsAtEnd = last?.ref === ref.length - 1 && last.hyp === hyp.length - 1;
  return !startsAtStart && endsAtEnd ? late : early;
}

/** Places where two matches in a row are not neighbours on both sides. */
function breaks(ops: AlignOp[]): number {
  let count = 0;
  let prev: { ref: number; hyp: number } | null = null;
  for (const op of ops) {
    if (op.type !== 'match') continue;
    if (prev && (op.ref - prev.ref !== 1 || op.hyp - prev.hyp !== 1)) count++;
    prev = op;
  }
  return count;
}

/** Maps an alignment of the reversed sequences back onto the originals. */
function mirror(ops: AlignOp[], n: number, m: number): AlignOp[] {
  return ops
    .map((op): AlignOp => {
      if (op.type === 'del') return { type: 'del', ref: n - 1 - op.ref };
      if (op.type === 'ins') return { type: 'ins', hyp: m - 1 - op.hyp };
      return { type: op.type, ref: n - 1 - op.ref, hyp: m - 1 - op.hyp };
    })
    .reverse();
}

/** The DP and its backtrace from the end; on ties the backtrace prefers match > sub > del > ins. */
function alignFromEnd(ref: string[], hyp: string[]): AlignOp[] {
  const n = ref.length;
  const m = hyp.length;
  const w = m + 1;
  const d = new Uint32Array((n + 1) * w);
  for (let i = 0; i <= n; i++) d[i * w] = i;
  for (let j = 0; j <= m; j++) d[j] = j;
  for (let i = 1; i <= n; i++) {
    for (let j = 1; j <= m; j++) {
      const diag = d[(i - 1) * w + j - 1]! + (ref[i - 1] === hyp[j - 1] ? 0 : SUB_COST);
      d[i * w + j] = Math.min(diag, d[(i - 1) * w + j]! + 1, d[i * w + j - 1]! + 1);
    }
  }

  const ops: AlignOp[] = [];
  let i = n;
  let j = m;
  while (i > 0 || j > 0) {
    const cur = d[i * w + j]!;
    if (i > 0 && j > 0) {
      const diag = d[(i - 1) * w + j - 1]!;
      if (ref[i - 1] === hyp[j - 1] && cur === diag) {
        ops.push({ type: 'match', ref: i - 1, hyp: j - 1 });
        i--, j--;
        continue;
      }
      if (cur === diag + SUB_COST) {
        ops.push({ type: 'sub', ref: i - 1, hyp: j - 1 });
        i--, j--;
        continue;
      }
    }
    if (i > 0 && cur === d[(i - 1) * w + j]! + 1) {
      ops.push({ type: 'del', ref: i - 1 });
      i--;
    } else {
      ops.push({ type: 'ins', hyp: j - 1 });
      j--;
    }
  }
  return ops.reverse();
}
