import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fakeBrowser } from 'wxt/testing/fake-browser';
import { DEFAULT_SETTINGS } from './schema';
import { getSettings, updateSettings, watchSettings } from './settings';

beforeEach(() => fakeBrowser.reset());

describe('settings', () => {
  it('returns defaults when nothing is stored', async () => {
    expect(await getSettings()).toEqual(DEFAULT_SETTINGS);
  });
  it('updates one field and keeps the others', async () => {
    await updateSettings({ playbackRate: 0.8 });
    expect(await updateSettings({ layout: 'below' })).toEqual({ ...DEFAULT_SETTINGS, layout: 'below', playbackRate: 0.8 });
    expect(await getSettings()).toEqual({ ...DEFAULT_SETTINGS, layout: 'below', playbackRate: 0.8 });
  });
  it('falls back to 1x when a stored playbackRate is not in the supported list', async () => {
    await fakeBrowser.storage.local.set({ settings: { playbackRate: 0.75 } });
    expect(await getSettings()).toEqual({ ...DEFAULT_SETTINGS, playbackRate: 1 });
  });
  it('fills in fields missing from older stored settings', async () => {
    await fakeBrowser.storage.local.set({ settings: { layout: 'below' } });
    expect(await getSettings()).toEqual({ ...DEFAULT_SETTINGS, layout: 'below' });
  });
  it('notifies watchers on update', async () => {
    const cb = vi.fn();
    const unwatch = watchSettings(cb);
    await updateSettings({ uiLanguage: 'vi' });
    await vi.waitFor(() => expect(cb).toHaveBeenCalledWith({ ...DEFAULT_SETTINGS, uiLanguage: 'vi' }));
    unwatch();
  });
  it('serializes concurrent updates so rapid rate steps and layout changes never clobber each other', async () => {
    await Promise.all([
      updateSettings({ playbackRate: 0.9 }),
      updateSettings({ playbackRate: 0.8 }),
      updateSettings({ layout: 'below' }),
    ]);
    expect(await getSettings()).toEqual({ ...DEFAULT_SETTINGS, playbackRate: 0.8, layout: 'below' });
  });
});
