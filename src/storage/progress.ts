import { storage } from '#imports';
import type { VideoProgress } from './schema';

const PREFIX = 'progress:';
const key = (videoId: string) => `local:${PREFIX}${videoId}` as const;

export async function loadProgress(videoId: string): Promise<VideoProgress | null> {
  return storage.getItem<VideoProgress>(key(videoId));
}

export async function saveProgress(p: VideoProgress): Promise<void> {
  await storage.setItem(key(p.videoId), p);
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
