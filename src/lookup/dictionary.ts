/** What the word popup shows from the dictionary (dictionaryapi.dev), already trimmed for caching. */
export interface WordInfo {
  word: string;
  /** Distinct, in dictionary order, at most 3. */
  partsOfSpeech: string[];
  /** UK first, then unlabeled, then US. */
  ipa: { label: 'uk' | 'us' | null; text: string }[];
  /** The first definition of each part of speech, at most 3. */
  definitions: { partOfSpeech: string; text: string }[];
}

const MAX_PARTS = 3;

const isText = (v: unknown): v is string => typeof v === 'string';
const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null;

/** True when `v` has the shape the popup reads (for values read back from storage). */
export function isWordInfo(v: unknown): v is WordInfo {
  return (
    isObj(v) &&
    isText(v.word) &&
    Array.isArray(v.partsOfSpeech) &&
    v.partsOfSpeech.every(isText) &&
    Array.isArray(v.ipa) &&
    v.ipa.every((i) => isObj(i) && isText(i.text) && (i.label === null || i.label === 'uk' || i.label === 'us')) &&
    Array.isArray(v.definitions) &&
    v.definitions.every((d) => isObj(d) && isText(d.partOfSpeech) && isText(d.text))
  );
}

interface RawPhonetic {
  text?: unknown;
  audio?: unknown;
}
interface RawMeaning {
  partOfSpeech?: unknown;
  definitions?: { definition?: unknown }[];
}
interface RawEntry {
  word?: unknown;
  phonetic?: unknown;
  phonetics?: RawPhonetic[];
  meanings?: RawMeaning[];
}

const str = (v: unknown): string | null => (typeof v === 'string' && v.trim() ? v.trim() : null);

/** The region of a phonetic, from its audio file name (`…-uk.mp3`, `…-us.mp3`); the files themselves are not used. */
function regionOf(audio: unknown): 'uk' | 'us' | null {
  const m = typeof audio === 'string' ? /-(uk|us)\.mp3$/i.exec(audio) : null;
  return m ? (m[1]!.toLowerCase() as 'uk' | 'us') : null;
}

function pickIpa(entries: RawEntry[]): WordInfo['ipa'] {
  let uk: string | null = null;
  let us: string | null = null;
  const unlabeled: string[] = [];
  for (const e of entries) {
    for (const p of e.phonetics ?? []) {
      const text = str(p.text);
      if (!text) continue;
      const region = regionOf(p.audio);
      if (region === 'uk') uk ??= text;
      else if (region === 'us') us ??= text;
      else unlabeled.push(text);
    }
  }
  if (!uk && !us && unlabeled.length === 0) {
    for (const e of entries) {
      const text = str(e.phonetic);
      if (text) unlabeled.push(text);
    }
  }
  // Labels are what learners want; unlabeled ones only fill in when a region is missing.
  const room = 2 - (uk ? 1 : 0) - (us ? 1 : 0);
  const extra = [...new Set(unlabeled)].filter((t) => t !== uk && t !== us).slice(0, room);
  return [
    ...(uk ? [{ label: 'uk' as const, text: uk }] : []),
    ...extra.map((text) => ({ label: null, text })),
    ...(us ? [{ label: 'us' as const, text: us }] : []),
  ];
}

/** Every IPA text an entry gives, labeled or not. */
function ipaTexts(e: RawEntry): Set<string> {
  const texts = (e.phonetics ?? []).map((p) => str(p.text));
  return new Set([...texts, str(e.phonetic)].filter((t): t is string => t !== null));
}

/**
 * The entries that describe the first one's word: the first, and later ones pronounced the same.
 * The dictionary gives homographs separate entries ("does" the verb, "does" the plural of "doe");
 * mixing their IPA or parts of speech would show a learner the wrong pronunciation.
 */
function sameWord(entries: RawEntry[]): RawEntry[] {
  const [first, ...rest] = entries;
  if (!first) return [];
  const sounds = ipaTexts(first);
  return [first, ...rest.filter((e) => [...ipaTexts(e)].some((t) => sounds.has(t)))];
}

/** The dictionary's answer for one word, or null when it has none (a 404 body, an empty list, anything else). */
export function parseEntries(json: unknown): WordInfo | null {
  if (!Array.isArray(json) || json.length === 0) return null;
  const all = json.filter((e): e is RawEntry => typeof e === 'object' && e !== null && str((e as RawEntry).word) !== null);
  const entries = sameWord(all);
  const word = entries[0] ? str(entries[0].word) : null;
  if (!word) return null;

  const definitions: WordInfo['definitions'] = [];
  for (const e of entries) {
    for (const m of e.meanings ?? []) {
      const pos = str(m.partOfSpeech);
      const text = str(m.definitions?.[0]?.definition);
      if (!pos || !text || definitions.some((d) => d.partOfSpeech === pos)) continue;
      if (definitions.length < MAX_PARTS) definitions.push({ partOfSpeech: pos, text });
    }
  }
  return { word, partsOfSpeech: definitions.map((d) => d.partOfSpeech), ipa: pickIpa(entries), definitions };
}

const EDGE = /^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu;

/** The token without punctuation at either end, case kept: what the popup shows as its heading. */
export function trimToken(token: string): string {
  return token.normalize('NFC').replace(/[’‘]/g, "'").replace(EDGE, '');
}

/** The form sent to the dictionary: trimmed, lowercase (except "I"); null when there is no letter to look up. */
export function lookupKey(token: string): string | null {
  const word = trimToken(token);
  if (!/\p{L}/u.test(word)) return null;
  return word === 'I' ? word : word.toLowerCase();
}

/** Likely base forms to try when the dictionary has no entry for an inflected word; the first matching rule wins. */
export function baseForms(word: string): string[] {
  const cut = (n: number) => word.slice(0, word.length - n);
  let forms: string[] = [];
  if (word.endsWith("'s")) forms = [cut(2)];
  else if (word.endsWith('ies')) forms = [`${cut(3)}y`];
  else if (word.endsWith('es')) forms = [cut(2), cut(1)];
  else if (word.endsWith('s') && !word.endsWith('ss')) forms = [cut(1)];
  else if (word.endsWith('ied')) forms = [`${cut(3)}y`];
  else if (word.endsWith('ed')) forms = [cut(2), cut(1)];
  else if (word.endsWith('ing')) forms = [cut(3), `${cut(3)}e`];
  return [...new Set(forms)].filter((f) => f.length >= 2).slice(0, 2);
}

export const DICTIONARY_URL = 'https://api.dictionaryapi.dev/api/v2/entries/en/';

export interface LookupDeps {
  fetch: (input: string) => Promise<Response>;
  cache: { get(word: string): Promise<WordInfo | 'not-found' | undefined>; put(word: string, value: WordInfo | 'not-found'): Promise<void> };
}

/**
 * The dictionary entry for a token of the sentence, from the cache or dictionaryapi.dev (only the word is sent).
 * On a 404 it tries up to two base forms; "not-found" is cached too. Rejects on network and server errors,
 * which are not cached.
 */
export async function lookupWord(token: string, deps: LookupDeps): Promise<WordInfo | 'not-found'> {
  const key = lookupKey(token);
  if (!key) return 'not-found';
  const cached = await deps.cache.get(key);
  if (cached !== undefined) return cached;

  for (const candidate of [key, ...baseForms(key)]) {
    const res = await deps.fetch(DICTIONARY_URL + encodeURIComponent(candidate));
    if (res.status === 404) continue;
    if (!res.ok) throw new Error(`Dictionary answered ${res.status}`);
    const info = parseEntries(await res.json());
    if (info) {
      await deps.cache.put(key, info);
      return info;
    }
  }
  await deps.cache.put(key, 'not-found');
  return 'not-found';
}
