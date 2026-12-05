import { storage } from '#imports';
import type { Json3, Json3Event } from '../captions/types';

export const CAPTION_CACHE_MAX = 50;
/** Leaves most of storage.local's 10 MB quota to progress, which cannot be fetched again (Review Focus #5). */
export const CAPTION_CACHE_MAX_BYTES = 4 * 1024 * 1024;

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

async function cachedEntriesOldestFirst(): Promise<{ key: string; bytes: number }[]> {
  const all = await storage.snapshot('local');
  return Object.entries(all)
    .filter(([k]) => k.startsWith(PREFIX) && !k.endsWith('$'))
    .sort(([, a], [, b]) => (a as CacheEntry).lastUsedAt - (b as CacheEntry).lastUsedAt)
    .map(([k, v]) => ({ key: k, bytes: k.length + JSON.stringify(v).length }));
}

const removeKeys = (keys: string[]) => storage.removeItems(keys.map((k) => `local:${k}` as const));

/** Drops least recently used entries until at most `maxCount` entries and `maxBytes` remain; keeps the newest. */
async function evict(maxCount: number, maxBytes: number): Promise<void> {
  const entries = await cachedEntriesOldestFirst();
  let count = entries.length;
  let bytes = entries.reduce((n, e) => n + e.bytes, 0);
  const drop: string[] = [];
  for (const e of entries) {
    if (count <= 1 || (count <= maxCount && bytes <= maxBytes)) break;
    drop.push(e.key);
    count--;
    bytes -= e.bytes;
  }
  if (drop.length) await removeKeys(drop);
}

/** Removes every cached caption track; returns how many were removed. */
export async function clearCaptionCache(): Promise<number> {
  const keys = (await cachedEntriesOldestFirst()).map((e) => e.key);
  if (keys.length) await removeKeys(keys);
  return keys.length;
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

/** Stores captions within CAPTION_CACHE_MAX entries and CAPTION_CACHE_MAX_BYTES (least recently used dropped). Never throws. */
export async function putCachedCaptions(videoId: string, vssId: string, json3: Json3): Promise<void> {
  const entry: CacheEntry = { json3: compact(json3), lastUsedAt: Date.now() };
  try {
    await storage.setItem(key(videoId, vssId), entry);
  } catch {
    try {
      await evict(Math.floor(CAPTION_CACHE_MAX / 2), Math.floor(CAPTION_CACHE_MAX_BYTES / 2));
      await storage.setItem(key(videoId, vssId), entry);
    } catch {
      return;
    }
  }
  try {
    await evict(CAPTION_CACHE_MAX, CAPTION_CACHE_MAX_BYTES);
  } catch {
    // eviction is best effort
  }
}
