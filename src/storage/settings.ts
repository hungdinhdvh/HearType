import { storage } from '#imports';
import { DEFAULT_SETTINGS, type Settings } from './schema';

const KEY = 'local:settings';

const withDefaults = (s: Partial<Settings> | null): Settings => ({ ...DEFAULT_SETTINGS, ...s });

export async function getSettings(): Promise<Settings> {
  return withDefaults(await storage.getItem<Partial<Settings>>(KEY));
}

export async function updateSettings(patch: Partial<Settings>): Promise<Settings> {
  const next = { ...(await getSettings()), ...patch };
  await storage.setItem(KEY, next);
  return next;
}

export function watchSettings(cb: (s: Settings) => void): () => void {
  return storage.watch<Partial<Settings>>(KEY, (v) => cb(withDefaults(v)));
}
