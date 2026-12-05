const UNITS = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine'];
const TEENS = ['ten', 'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen'];
const TENS = ['twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety'];

/**
 * Reads an integer 0–100 written in words starting at `parts[start]` (already lower-cased, one word per part).
 * Longest match wins: "twenty one" → 21 (length 2), "one hundred" → 100 (length 2).
 */
export function parseNumberWords(parts: string[], start: number): { value: number; length: number } | null {
  const w = parts[start];
  if (w === undefined) return null;
  const next = parts[start + 1];

  if (w === 'one' && next === 'hundred') return { value: 100, length: 2 };
  const tens = TENS.indexOf(w);
  if (tens !== -1) {
    const unit = next === undefined ? -1 : UNITS.indexOf(next);
    const base = (tens + 2) * 10;
    return unit > 0 ? { value: base + unit, length: 2 } : { value: base, length: 1 };
  }
  const teen = TEENS.indexOf(w);
  if (teen !== -1) return { value: 10 + teen, length: 1 };
  const unit = UNITS.indexOf(w);
  if (unit !== -1) return { value: unit, length: 1 };
  return null;
}
