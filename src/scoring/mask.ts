const LETTER = /[\p{L}\p{N}]/gu;

export function letterCount(token: string): number {
  return token.match(LETTER)?.length ?? 0;
}

/** Shows the first `revealedLetters` letters/digits and a `*` for each remaining one; punctuation is dropped. */
export function maskToken(token: string, revealedLetters: number): string {
  const letters = token.normalize('NFC').match(LETTER) ?? [];
  const shown = Math.max(0, Math.min(revealedLetters, letters.length));
  return letters.slice(0, shown).join('') + '*'.repeat(letters.length - shown);
}
