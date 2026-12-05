import { storage } from '#imports';
import { isWordInfo, type WordInfo } from '../lookup/wiktionary';

export const DICTIONARY_CACHE_MAX = 200;

const LEGACY_KEY = 'local:dictionary:v1' as const;
const KEY = 'local:dictionary:v2' as const;

type Cached = WordInfo | 'not-found';
interface Entry {
  v: Cached;
  /** Last used, for dropping the least recently used word. */
  t: number;
}

export interface DictionaryCache {
  get(key: string): Promise<Cached | undefined>;
  put(key: string, value: Cached): Promise<void>;
}

const isEntry = (e: unknown): e is Entry =>
  typeof e === 'object' &&
  e !== null &&
  typeof (e as Entry).t === 'number' &&
  ((e as Entry).v === 'not-found' || isWordInfo((e as Entry).v));

/** Whatever is stored, as a clean map: anything malformed or from v1 is ignored. */
function sanitize(raw: unknown): Map<string, Entry> {
  const out = new Map<string, Entry>();
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return out;
  for (const [key, e] of Object.entries(raw)) if (isEntry(e)) out.set(key, e);
  return out;
}

/**
 * Looked-up words in one storage item (`local:dictionary:v2`), keyed by `${lang}:${word}`,
 * at most DICTIONARY_CACHE_MAX (least recently used dropped). Cleans up `local:dictionary:v1` once on load.
 */
export function createDictionaryCache(): DictionaryCache {
  let entries: Promise<Map<string, Entry>> | null = null;
  const load = () =>
    (entries ??= Promise.all([
      storage.getItem<unknown>(KEY).then(sanitize, () => new Map<string, Entry>()),
      storage.removeItem(LEGACY_KEY).catch(() => {}),
    ]).then(([map]) => map));

  return {
    async get(key) {
      const e = (await load()).get(key);
      if (!e) return undefined;
      e.t = Date.now();
      return e.v;
    },
    async put(key, v) {
      const map = await load();
      map.set(key, { v, t: Date.now() });
      if (map.size > DICTIONARY_CACHE_MAX) {
        const oldest = [...map.entries()].sort(([, a], [, b]) => a.t - b.t).slice(0, map.size - DICTIONARY_CACHE_MAX);
        for (const [k] of oldest) map.delete(k);
      }
      try {
        await storage.setItem(KEY, Object.fromEntries(map));
      } catch {
        // full or unavailable storage: the word is still cached for this page
      }
    },
  };
}
