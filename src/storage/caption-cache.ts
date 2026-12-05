import { storage } from '#imports';
import type { Json3, Json3Event } from '../captions/types';

export const CAPTION_CACHE_MAX = 50;

const PREFIX = 'captions:';
const key = (videoId: string, vssId: string) => `local:${PREFIX}${videoId}:${vssId}` as const;

interface CacheEntry {
  json3: Json3;
  lastUsedAt: number;
}

/** Keeps only the fields parseJson3 reads, to save storage quota. */
function compact(data: Json3): Json3 {
  return {
    events: (data.events ?? []).map((e): Json3Event => {
      const out: Json3Event = {};
      if (e.tStartMs !== undefined) out.tStartMs = e.tStartMs;
      if (e.dDurationMs !== undefined) out.dDurationMs = e.dDurationMs;
      if (e.aAppend !== undefined) out.aAppend = e.aAppend;
      if (e.segs) {
        out.segs = e.segs.map((s) => (s.tOffsetMs !== undefined ? { utf8: s.utf8, tOffsetMs: s.tOffsetMs } : { utf8: s.utf8 }));
      }
      return out;
    }),
  };
}

async function cachedKeysOldestFirst(): Promise<string[]> {
  const all = await storage.snapshot('local');
  return Object.entries(all)
    .filter(([k]) => k.startsWith(PREFIX) && !k.endsWith('$'))
    .sort(([, a], [, b]) => (a as CacheEntry).lastUsedAt - (b as CacheEntry).lastUsedAt)
    .map(([k]) => k);
}

async function evict(keep: number): Promise<void> {
  const keys = await cachedKeysOldestFirst();
  const drop = keys.slice(0, Math.max(0, keys.length - keep));
  if (drop.length) await storage.removeItems(drop.map((k) => `local:${k}` as const));
}

/** Cached captions, or null. A hit refreshes the entry's last-used time. Never throws. */
export async function getCachedCaptions(videoId: string, vssId: string): Promise<Json3 | null> {
  try {
    const entry = await storage.getItem<CacheEntry>(key(videoId, vssId));
    if (!entry) return null;
    await storage.setItem(key(videoId, vssId), { ...entry, lastUsedAt: Date.now() });
    return entry.json3;
  } catch {
    return null;
  }
}

/** Stores captions, keeping at most CAPTION_CACHE_MAX entries (least recently used dropped). Never throws. */
export async function putCachedCaptions(videoId: string, vssId: string, json3: Json3): Promise<void> {
  const entry: CacheEntry = { json3: compact(json3), lastUsedAt: Date.now() };
  try {
    await storage.setItem(key(videoId, vssId), entry);
  } catch {
    try {
      await evict(Math.floor(CAPTION_CACHE_MAX / 2));
      await storage.setItem(key(videoId, vssId), entry);
    } catch {
      return;
    }
  }
  try {
    await evict(CAPTION_CACHE_MAX);
  } catch {
    // eviction is best effort
  }
}
