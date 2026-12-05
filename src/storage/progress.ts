import { storage } from '#imports';
import { clearCaptionCache } from './caption-cache';
import type { VideoProgress } from './schema';

const PREFIX = 'progress:';
const key = (videoId: string) => `local:${PREFIX}${videoId}` as const;

export async function loadProgress(videoId: string): Promise<VideoProgress | null> {
  return storage.getItem<VideoProgress>(key(videoId));
}

/** On a failed write (usually the quota) frees the caption cache and retries once: captions can be fetched again. */
export async function saveProgress(p: VideoProgress): Promise<void> {
  try {
    await storage.setItem(key(p.videoId), p);
  } catch (err) {
    const freed = await clearCaptionCache().catch(() => 0);
    if (!freed) throw err;
    await storage.setItem(key(p.videoId), p);
  }
}

/** All saved videos, most recently practised first. */
export async function listProgress(): Promise<VideoProgress[]> {
  const all = await storage.snapshot('local');
  return Object.entries(all)
    .filter(([k]) => k.startsWith(PREFIX) && !k.endsWith('$'))
    .map(([, v]) => v as VideoProgress)
    .sort((a, b) => b.updatedAt - a.updatedAt);
}

export async function deleteProgress(videoId: string): Promise<void> {
  await storage.removeItem(key(videoId));
}
