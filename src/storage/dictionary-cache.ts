import { storage } from '#imports';
import type { WordInfo } from '../lookup/dictionary';

export const DICTIONARY_CACHE_MAX = 500;

const KEY = 'local:dictionary:v1' as const;

type Cached = WordInfo | 'not-found';
interface Entry {
  v: Cached;
  /** Last used, for dropping the least recently used word. */
  t: number;
}

export interface DictionaryCache {
  get(word: string): Promise<Cached | undefined>;
  put(word: string, value: Cached): Promise<void>;
}

const isEntry = (e: unknown): e is Entry =>
  typeof e === 'object' &&
  e !== null &&
  typeof (e as Entry).t === 'number' &&
  ((e as Entry).v === 'not-found' || (typeof (e as Entry).v === 'object' && (e as Entry).v !== null));

/** Whatever is stored, as a clean map: anything malformed is ignored (Review Focus #4). */
function sanitize(raw: unknown): Map<string, Entry> {
  const out = new Map<string, Entry>();
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return out;
  for (const [word, e] of Object.entries(raw)) if (isEntry(e)) out.set(word, e);
  return out;
}

/**
 * Looked-up words in one storage item, at most DICTIONARY_CACHE_MAX (least recently used dropped).
 * Loaded once per cache; never throws, since a cache miss only costs a request.
 */
export function createDictionaryCache(): DictionaryCache {
  let entries: Promise<Map<string, Entry>> | null = null;
  const load = () => (entries ??= storage.getItem<unknown>(KEY).then(sanitize, () => new Map<string, Entry>()));

  return {
    async get(word) {
      const e = (await load()).get(word);
      if (!e) return undefined;
      e.t = Date.now();
      return e.v;
    },
    async put(word, v) {
      const map = await load();
      map.set(word, { v, t: Date.now() });
      if (map.size > DICTIONARY_CACHE_MAX) {
        const oldest = [...map.entries()].sort(([, a], [, b]) => a.t - b.t).slice(0, map.size - DICTIONARY_CACHE_MAX);
        for (const [w] of oldest) map.delete(w);
      }
      try {
        await storage.setItem(KEY, Object.fromEntries(map));
      } catch {
        // full or unavailable storage: the word is still cached for this page
      }
    },
  };
}
