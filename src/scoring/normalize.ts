import { parseNumberWords } from './numbers';

/** A comparable word, and the display tokens it came from. */
export interface CanonToken {
  value: string;
  displayIdx: number[];
}

const APOSTROPHES = /['’‘`]/g;
const DASHES = /[-–—]/g;
const NOT_ALNUM = /[^\p{L}\p{N}]/gu;

/** Normalises display tokens for comparison (spec 5.4): case, apostrophes, hyphens, punctuation, number words. */
export function canonicalize(tokens: string[]): CanonToken[] {
  const parts: CanonToken[] = [];
  tokens.forEach((token, i) => {
    const cleaned = token.normalize('NFC').toLowerCase().replace(APOSTROPHES, '').replace(DASHES, ' ');
    for (const p of cleaned.split(/\s+/)) {
      const value = p.replace(NOT_ALNUM, '');
      if (value) parts.push({ value, displayIdx: [i] });
    }
  });

  const values = parts.map((p) => p.value);
  const out: CanonToken[] = [];
  for (let i = 0; i < parts.length; ) {
    const num = parseNumberWords(values, i);
    if (num) {
      const covered = parts.slice(i, i + num.length).flatMap((p) => p.displayIdx);
      out.push({ value: String(num.value), displayIdx: [...new Set(covered)] });
      i += num.length;
    } else {
      out.push(parts[i]!);
      i += 1;
    }
  }
  return out;
}
