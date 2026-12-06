import { storage } from '#imports';
import { DEFAULT_SETTINGS, PLAYBACK_RATES, type PlaybackRate, type Settings } from './schema';

const KEY = 'local:settings';

const isPlaybackRate = (v: unknown): v is PlaybackRate =>
  typeof v === 'number' && (PLAYBACK_RATES as readonly number[]).includes(v);

const withDefaults = (s: Partial<Settings> | null): Settings => ({
  ...DEFAULT_SETTINGS,
  ...s,
  playbackRate: isPlaybackRate(s?.playbackRate) ? s.playbackRate : DEFAULT_SETTINGS.playbackRate,
});

export async function getSettings(): Promise<Settings> {
  return withDefaults(await storage.getItem<Partial<Settings>>(KEY));
}

let pendingWrite: Promise<unknown> = Promise.resolve();

export function updateSettings(patch: Partial<Settings>): Promise<Settings> {
  const run = pendingWrite.then(async () => {
    const next = { ...(await getSettings()), ...patch };
    await storage.setItem(KEY, next);
    return next;
  });
  pendingWrite = run.catch(() => {});
  return run;
}

export function watchSettings(cb: (s: Settings) => void): () => void {
  return storage.watch<Partial<Settings>>(KEY, (v) => cb(withDefaults(v)));
}
