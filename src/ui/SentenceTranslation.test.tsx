import { fireEvent, render, screen, waitFor } from '@testing-library/preact';
import { describe, expect, it, vi } from 'vitest';
import { createT } from '../i18n';
import type { TranslatorPort, TranslatorState } from '../lookup/translator';
import { SentenceTranslation } from './SentenceTranslation';

const t = createT('vi');
const flush = () => new Promise((r) => setTimeout(r, 0));

function deferred<V>() {
  let resolve!: (v: V) => void;
  const promise = new Promise<V>((res) => {
    resolve = res;
  });
  return { promise, resolve };
}

function fakeTranslator(state: TranslatorState, translate?: (text: string) => Promise<string>) {
  return {
    availability: vi.fn(async () => state),
    translate: vi.fn(translate ?? (async (text: string) => `vi:${text}`)),
  } satisfies TranslatorPort;
}

describe('SentenceTranslation', () => {
  it('translates on its own when the language pack is on the device', async () => {
    const translator = fakeTranslator('available');
    render(<SentenceTranslation text="It was hard." t={t} translator={translator} />);
    await waitFor(() => expect(screen.getByText('vi:It was hard.')).toBeTruthy());
    expect(screen.getByText('Dịch bằng Chrome (trên máy)')).toBeTruthy();
    expect(translator.translate).toHaveBeenCalledWith('It was hard.');
    expect(screen.queryByRole('button')).toBeNull();
  });

  it('offers a button when the pack must be downloaded, then shows the download and the text', async () => {
    const pending = deferred<string>();
    const translator = fakeTranslator('downloadable', () => pending.promise);
    render(<SentenceTranslation text="It was hard." t={t} translator={translator} />);
    const button = await screen.findByRole('button', { name: 'Dịch câu' });
    expect(button.classList.contains('dp-btn')).toBe(true);
    expect(translator.translate).not.toHaveBeenCalled();

    fireEvent.click(button);
    expect(translator.translate).toHaveBeenCalledWith('It was hard.');
    expect(screen.getByText('Đang tải gói tiếng Việt…')).toBeTruthy();
    expect(screen.queryByRole('button')).toBeNull();

    pending.resolve('Nó thật khó.');
    await waitFor(() => expect(screen.getByText('Nó thật khó.')).toBeTruthy());
    expect(screen.queryByText('Đang tải gói tiếng Việt…')).toBeNull();
  });

  it('renders nothing when Chrome cannot translate', async () => {
    const translator = fakeTranslator('unavailable');
    const { container } = render(<SentenceTranslation text="It was hard." t={t} translator={translator} />);
    await flush();
    expect(container.innerHTML).toBe('');
    expect(translator.translate).not.toHaveBeenCalled();
  });

  it('says it could not translate and offers the button again', async () => {
    const translator = fakeTranslator('available', async () => Promise.reject(new Error('NotAllowedError')));
    render(<SentenceTranslation text="It was hard." t={t} translator={translator} />);
    await waitFor(() => expect(screen.getByText('Không dịch được')).toBeTruthy());

    translator.translate.mockImplementation(async () => 'Nó thật khó.');
    fireEvent.click(screen.getByRole('button', { name: 'Dịch câu' }));
    await waitFor(() => expect(screen.getByText('Nó thật khó.')).toBeTruthy());
    expect(screen.queryByText('Không dịch được')).toBeNull();
  });

  it('translates a new sentence and never shows the old result', async () => {
    const first = deferred<string>();
    const translator = fakeTranslator('available', (text) => (text === 'One.' ? first.promise : Promise.resolve(`vi:${text}`)));
    const { rerender } = render(<SentenceTranslation text="One." t={t} translator={translator} />);
    await waitFor(() => expect(translator.translate).toHaveBeenCalledWith('One.'));

    rerender(<SentenceTranslation text="Two." t={t} translator={translator} />);
    await waitFor(() => expect(screen.getByText('vi:Two.')).toBeTruthy());
    first.resolve('vi:One.');
    await flush();
    expect(screen.queryByText('vi:One.')).toBeNull();
    expect(screen.getByText('vi:Two.')).toBeTruthy();
  });
});
