import { fireEvent, render, screen, waitFor } from '@testing-library/preact';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fakeBrowser } from 'wxt/testing/fake-browser';
import { listProgress, saveProgress } from '../storage/progress';
import type { VideoProgress } from '../storage/schema';
import { getSettings, updateSettings } from '../storage/settings';
import { Popup } from './Popup';

const done = { status: 'done' as const, firstCheckCorrect: 4, firstCheckTotal: 5 };

function video(videoId: string, updatedAt: number, doneCount: number, sentenceCount = 4): VideoProgress {
  const sentences: VideoProgress['sentences'] = {};
  for (let i = 0; i < doneCount; i++) sentences[i * 1000] = done;
  return {
    videoId,
    title: `Title ${videoId}`,
    track: { languageCode: 'en', kind: 'manual', vssId: '.en' },
    sentenceCount,
    currentSentenceId: 0,
    sentences,
    segmentationEdits: [],
    updatedAt,
  };
}

beforeEach(async () => {
  fakeBrowser.reset();
  vi.spyOn(navigator, 'language', 'get').mockReturnValue('en-US');
});
afterEach(() => vi.restoreAllMocks());

const renderPopup = (openTab = vi.fn()) => ({ openTab, ...render(<Popup openTab={openTab} now={() => Date.UTC(2026, 11, 5, 12)} />) });

describe('Popup', () => {
  it('lists videos, most recent first, with thumbnails and stats', async () => {
    await saveProgress(video('old', Date.UTC(2026, 10, 1), 1));
    await saveProgress(video('new', Date.UTC(2026, 11, 4), 2));
    renderPopup();
    const rows = await screen.findAllByTestId('video-row');
    expect(rows.map((r) => r.querySelector('.dp-pop-title')?.textContent)).toEqual(['Title new', 'Title old']);
    expect(rows[0]!.querySelector('img')?.getAttribute('src')).toBe('https://i.ytimg.com/vi/new/mqdefault.jpg');
    expect(rows[0]!.textContent).toContain('50% done');
    expect(rows[0]!.textContent).toContain('80% right first time');
  });

  it('marks a finished video', async () => {
    await saveProgress(video('full', 1, 4));
    await saveProgress(video('part', 2, 3));
    renderPopup();
    const rows = await screen.findAllByTestId('video-row');
    expect(rows.find((r) => r.textContent?.includes('Title full'))?.textContent).toContain('✓');
    expect(rows.find((r) => r.textContent?.includes('Title part'))?.textContent).not.toContain('✓');
  });

  it('opens the video in practice mode', async () => {
    await saveProgress(video('abc', 1, 1));
    const { openTab } = renderPopup();
    fireEvent.click(await screen.findByText('Title abc'));
    expect(openTab).toHaveBeenCalledWith('https://www.youtube.com/watch?v=abc&dictation=1');
  });

  it('deletes a video', async () => {
    await saveProgress(video('a', 1, 1));
    await saveProgress(video('b', 2, 1));
    const { openTab } = renderPopup();
    const rows = await screen.findAllByTestId('video-row');
    fireEvent.click(rows[0]!.querySelector('[data-testid="delete"]')!);
    await waitFor(() => expect(screen.getAllByTestId('video-row')).toHaveLength(1));
    expect((await listProgress()).map((p) => p.videoId)).toEqual(['a']);
    expect(openTab).not.toHaveBeenCalled();
  });

  it('switches the interface language at once', async () => {
    await updateSettings({ uiLanguage: 'vi' });
    renderPopup();
    expect(await screen.findByText('Video đang học')).toBeTruthy();
    fireEvent.change(screen.getByRole('combobox'), { target: { value: 'en' } });
    expect(await screen.findByText('Videos in progress')).toBeTruthy();
    await waitFor(async () => expect((await getSettings()).uiLanguage).toBe('en'));
  });

  it('says so when there are no videos, in the browser language', async () => {
    vi.spyOn(navigator, 'language', 'get').mockReturnValue('vi-VN');
    renderPopup();
    expect(await screen.findByText('Chưa có video nào')).toBeTruthy();
  });
});
