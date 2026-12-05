import { fireEvent, render, screen, waitFor } from '@testing-library/preact';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { createT, type Lang } from '../i18n';
import { parseEntries, type WordInfo } from '../lookup/dictionary';
import type { LookupService } from '../lookup/service';
import type { Accent } from '../lookup/speech';
import type { TranslatorState } from '../lookup/translator';
import { WordPopup } from './WordPopup';

const HARD = parseEntries(JSON.parse(readFileSync(resolve(process.cwd(), 'tests/fixtures/dictionary/hard.json'), 'utf8')))!;

function deferred<V>() {
  let resolve!: (v: V) => void;
  let reject!: (e: unknown) => void;
  const promise = new Promise<V>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

function fakeService(
  o: {
    lang?: Lang;
    lookup?: (token: string) => Promise<WordInfo | 'not-found'>;
    availability?: TranslatorState;
    translate?: (text: string) => Promise<string>;
    canSpeak?: (accent: Accent) => boolean;
  } = {},
) {
  const service = {
    lang: o.lang ?? 'vi',
    lookup: vi.fn(o.lookup ?? (async () => HARD)),
    translator: {
      availability: vi.fn(async () => o.availability ?? 'available'),
      translate: vi.fn(o.translate ?? (async (text: string) => (text === 'hard' ? 'cứng' : `vi:${text}`))),
    },
    speech: { canSpeak: vi.fn(o.canSpeak ?? (() => true)), speak: vi.fn(), stop: vi.fn() },
  } satisfies LookupService;
  return service;
}

const vi_ = createT('vi');
const popup = () => screen.getByTestId('word-popup');
const text = (el: Element) => (el.textContent ?? '').replace(/\s+/g, ' ').trim();

describe('WordPopup', () => {
  it('heads with the token without edge punctuation, case kept', () => {
    render(<WordPopup token="London," t={vi_} service={fakeService()} onClose={vi.fn()} />);
    expect(text(screen.getByTestId('popup-word'))).toBe('London');
  });

  it('shows "looking up", then the parts of speech and the IPA line', async () => {
    const pending = deferred<WordInfo | 'not-found'>();
    const service = fakeService({ lookup: () => pending.promise });
    render(<WordPopup token="hard," t={vi_} service={service} onClose={vi.fn()} />);
    expect(service.lookup).toHaveBeenCalledWith('hard,');
    expect(text(popup())).toContain('Đang tra…');
    expect(screen.queryByTestId('popup-ipa')).toBeNull();

    pending.resolve(HARD);
    await waitFor(() => expect(screen.getByTestId('popup-ipa')).toBeTruthy());
    expect(text(popup())).not.toContain('Đang tra…');
    expect(text(screen.getByTestId('popup-word'))).toBe('hard');
    expect(text(screen.getByTestId('popup-pos'))).toBe('danh từ, tính từ, trạng từ');
    expect(text(screen.getByTestId('popup-ipa'))).toBe('IPA /hɑːd/ · US /hɑɹd/');
  });

  it('names the base form when the dictionary only had that one (review)', async () => {
    render(<WordPopup token="Harder," t={vi_} service={fakeService()} onClose={vi.fn()} />);
    await waitFor(() => expect(screen.getByTestId('popup-ipa')).toBeTruthy());
    expect(text(screen.getByTestId('popup-word'))).toBe('Harder');
    expect(text(screen.getByTestId('popup-base'))).toBe('→ hard');
  });

  it('shows no base form when the dictionary had the word itself', async () => {
    render(<WordPopup token="Hard," t={vi_} service={fakeService()} onClose={vi.fn()} />);
    await waitFor(() => expect(screen.getByTestId('popup-ipa')).toBeTruthy());
    expect(screen.queryByTestId('popup-base')).toBeNull();
  });

  it('shows the Vietnamese meaning from the translator', async () => {
    const service = fakeService();
    render(<WordPopup token="hard" t={vi_} service={service} onClose={vi.fn()} />);
    await waitFor(() => expect(text(screen.getByTestId('popup-meaning'))).toBe('Nghĩa: cứng'));
    expect(service.translator.translate).toHaveBeenCalledWith('hard');
  });

  it('speaks the word in a UK or US voice, and disables an accent without a voice', () => {
    const service = fakeService({ canSpeak: (a) => a === 'uk' });
    render(<WordPopup token="hard." t={vi_} service={service} onClose={vi.fn()} />);
    const uk = screen.getByRole('button', { name: 'Nghe giọng Anh-Anh' }) as HTMLButtonElement;
    const us = screen.getByRole('button', { name: 'Nghe giọng Anh-Mỹ' }) as HTMLButtonElement;
    expect(text(uk)).toBe('🔊 UK');
    expect(text(us)).toBe('🔊 US');
    fireEvent.click(uk);
    expect(service.speech.speak).toHaveBeenCalledWith('hard', 'uk');
    expect(uk.disabled).toBe(false);
    expect(us.disabled).toBe(true);
  });

  it('says the word is not in the dictionary but still offers speech and the meaning', async () => {
    render(<WordPopup token="hard" t={vi_} service={fakeService({ lookup: async () => 'not-found' })} onClose={vi.fn()} />);
    await waitFor(() => expect(text(popup())).toContain('Không có trong từ điển'));
    expect(screen.getByRole('button', { name: 'Nghe giọng Anh-Anh' })).toBeTruthy();
    await waitFor(() => expect(text(screen.getByTestId('popup-meaning'))).toBe('Nghĩa: cứng'));
    expect(screen.queryByTestId('popup-ipa')).toBeNull();
  });

  it('says the lookup failed when the dictionary cannot be reached', async () => {
    const lookup = async (): Promise<WordInfo> => Promise.reject(new TypeError('Failed to fetch'));
    render(<WordPopup token="hard" t={vi_} service={fakeService({ lookup })} onClose={vi.fn()} />);
    await waitFor(() => expect(text(popup())).toContain('Không tra được, kiểm tra kết nối mạng'));
  });

  it('falls back to the English definitions when Chrome cannot translate (review)', async () => {
    const service = fakeService({ availability: 'unavailable' });
    render(<WordPopup token="hard" t={vi_} service={service} onClose={vi.fn()} />);
    await waitFor(() => expect(screen.getByTestId('popup-meaning').querySelectorAll('li')).toHaveLength(3));
    const items = [...screen.getByTestId('popup-meaning').querySelectorAll('li')].map(text);
    expect(items[1]).toBe('tính từ — (of material or fluid) Having a severe property; presenting difficulty.');
    expect(text(screen.getByTestId('popup-meaning'))).not.toContain('Không dịch được');
    expect(service.translator.translate).not.toHaveBeenCalled();
  });

  it('shows "downloading the language pack" until the first translation arrives', async () => {
    const pending = deferred<string>();
    const service = fakeService({ availability: 'downloadable', translate: () => pending.promise });
    render(<WordPopup token="hard" t={vi_} service={service} onClose={vi.fn()} />);
    await waitFor(() => expect(text(screen.getByTestId('popup-meaning'))).toBe('Nghĩa: Đang tải gói tiếng Việt…'));
    pending.resolve('cứng');
    await waitFor(() => expect(text(screen.getByTestId('popup-meaning'))).toBe('Nghĩa: cứng'));
  });

  it('says the translation failed when the translator rejects', async () => {
    const service = fakeService({ translate: async () => Promise.reject(new Error('NotAllowedError')) });
    render(<WordPopup token="hard" t={vi_} service={service} onClose={vi.fn()} />);
    await waitFor(() => expect(text(screen.getByTestId('popup-meaning'))).toBe('Nghĩa: Không dịch được'));
  });

  it('lists English definitions in an English UI and never touches the translator', async () => {
    const service = fakeService({ lang: 'en' });
    render(<WordPopup token="hard" t={createT('en')} service={service} onClose={vi.fn()} />);
    await waitFor(() => expect(screen.getByTestId('popup-ipa')).toBeTruthy());
    expect(text(screen.getByTestId('popup-pos'))).toBe('noun, adjective, adverb');
    const items = [...screen.getByTestId('popup-meaning').querySelectorAll('li')].map(text);
    expect(items).toEqual([
      'noun — A firm or paved beach or slope convenient for hauling vessels out of the water.',
      'adjective — (of material or fluid) Having a severe property; presenting difficulty.',
      'adverb — (manner) With much force or effort.',
    ]);
    expect(service.translator.availability).not.toHaveBeenCalled();
    expect(service.translator.translate).not.toHaveBeenCalled();
  });

  it('never shows the result of a word that is no longer open', async () => {
    const first = deferred<WordInfo | 'not-found'>();
    const firstMeaning = deferred<string>();
    const service = fakeService({
      lookup: (token) => (token === 'water' ? first.promise : Promise.resolve(HARD)),
      translate: (word) => (word === 'water' ? firstMeaning.promise : Promise.resolve('cứng')),
    });
    const { rerender } = render(<WordPopup token="water" t={vi_} service={service} onClose={vi.fn()} />);
    await waitFor(() => expect(service.translator.translate).toHaveBeenCalledWith('water'));
    rerender(<WordPopup token="hard" t={vi_} service={service} onClose={vi.fn()} />);
    await waitFor(() => expect(text(screen.getByTestId('popup-meaning'))).toBe('Nghĩa: cứng'));

    first.resolve({ ...HARD, word: 'water', partsOfSpeech: ['verb'] });
    firstMeaning.resolve('nước');
    await new Promise((r) => setTimeout(r, 0));
    expect(text(screen.getByTestId('popup-word'))).toBe('hard');
    expect(text(screen.getByTestId('popup-pos'))).toBe('danh từ, tính từ, trạng từ');
    expect(text(screen.getByTestId('popup-meaning'))).toBe('Nghĩa: cứng');
  });

  it('credits Wiktionary under CC BY-SA, linking to the word and the license', async () => {
    render(<WordPopup token="hard," t={vi_} service={fakeService()} onClose={vi.fn()} />);
    await waitFor(() => expect(screen.getByTestId('popup-source')).toBeTruthy());
    const source = screen.getByTestId('popup-source');
    expect(text(source)).toBe('Nguồn: Wiktionary · CC BY-SA 3.0');
    const [wiki, license] = [...source.querySelectorAll('a')];
    expect(wiki?.getAttribute('href')).toBe('https://en.wiktionary.org/wiki/hard');
    expect(license?.getAttribute('href')).toBe('https://creativecommons.org/licenses/by-sa/3.0/');
    for (const a of [wiki!, license!]) {
      expect(a.getAttribute('target')).toBe('_blank');
      expect(a.getAttribute('rel')).toBe('noopener noreferrer');
    }
  });

  it('links to the base form the dictionary answered with, and credits in English', async () => {
    render(<WordPopup token="Harder" t={createT('en')} service={fakeService({ lang: 'en' })} onClose={vi.fn()} />);
    await waitFor(() => expect(screen.getByTestId('popup-source')).toBeTruthy());
    expect(text(screen.getByTestId('popup-source'))).toBe('Source: Wiktionary · CC BY-SA 3.0');
    expect(screen.getByTestId('popup-source').querySelector('a')?.getAttribute('href')).toBe('https://en.wiktionary.org/wiki/hard');
  });

  it('credits no source when the dictionary has nothing', async () => {
    render(<WordPopup token="hard" t={vi_} service={fakeService({ lookup: async () => 'not-found' })} onClose={vi.fn()} />);
    await waitFor(() => expect(text(popup())).toContain('Không có trong từ điển'));
    expect(screen.queryByTestId('popup-source')).toBeNull();
  });

  it('closes from its close button', () => {
    const onClose = vi.fn();
    render(<WordPopup token="hard" t={vi_} service={fakeService()} onClose={onClose} />);
    fireEvent.click(screen.getByRole('button', { name: 'Đóng' }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
