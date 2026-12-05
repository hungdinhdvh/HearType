import { fireEvent, render, screen, waitFor } from '@testing-library/preact';
import { describe, expect, it, vi } from 'vitest';
import { createT, type Lang } from '../i18n';
import type { WordInfo } from '../lookup/dictionary';
import type { LookupService } from '../lookup/service';
import type { Accent } from '../lookup/speech';
import type { TranslatorState } from '../lookup/translator';
import { WordPopup } from './WordPopup';

const HARD_VI: WordInfo = {
  word: 'hard',
  sourceLang: 'vi',
  sourceUrl: 'https://vi.wiktionary.org/wiki/hard#Tiếng_Anh',
  ipa: [
    { label: 'uk', text: '/hɑːd/' },
    { label: 'us', text: '/hɑɹd/' },
  ],
  audio: {
    uk: 'https://upload.wikimedia.org/wikipedia/commons/transcoded/a/ad/En-uk-hard.ogg/En-uk-hard.ogg.mp3',
  },
  entries: [
    {
      partOfSpeech: 'Tính từ',
      headwordNote: 'so sánh hơn harder, so sánh nhất hardest',
      senses: [
        {
          text: 'Cứng, rắn.',
          examples: [{ text: 'hard as steel', translation: 'rắn như thép' }],
        },
        {
          qualifier: 'Từ Mỹ, nghĩa Mỹ',
          text: 'Rắn chắc, cứng cáp.',
          examples: [],
        },
      ],
      idioms: [{ phrase: 'hard and fast', meaning: 'Cứng rắn, chặt chẽ.' }],
    },
    {
      partOfSpeech: 'Phó từ',
      senses: [{ text: 'Hết sức, cố gắng.', examples: [] }],
      idioms: [],
    },
  ],
};

const PODCAST_EN: WordInfo = {
  word: 'podcast',
  sourceLang: 'en',
  sourceUrl: 'https://en.wiktionary.org/wiki/podcast#English',
  ipa: [{ label: 'us', text: '/ˈpɑd.kæst/' }],
  audio: {},
  entries: [
    {
      partOfSpeech: 'noun',
      senses: [
        {
          text: 'An audio program delivered over the Internet.',
          examples: [{ text: 'I listen to a daily podcast.' }],
        },
      ],
      idioms: [{ phrase: 'podcast feed', meaning: 'Syndicated audio stream.' }],
    },
  ],
};

const WALKED_WITH_BASE: WordInfo = {
  word: 'walked',
  sourceLang: 'vi',
  sourceUrl: 'https://vi.wiktionary.org/wiki/walked#Tiếng_Anh',
  ipa: [{ label: 'uk', text: '/wɔːkt/' }],
  audio: {},
  entries: [
    {
      partOfSpeech: 'Động từ',
      senses: [{ text: 'Quá khứ và phân từ quá khứ của walk.', examples: [] }],
      idioms: [],
    },
  ],
  base: {
    word: 'walk',
    sourceUrl: 'https://vi.wiktionary.org/wiki/walk#Tiếng_Anh',
    ipa: [{ label: 'uk', text: '/wɔːk/' }],
    entries: [
      {
        partOfSpeech: 'Động từ',
        senses: [{ text: 'Đi bộ.', examples: [] }],
        idioms: [],
      },
    ],
  },
};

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
    lookup: vi.fn(o.lookup ?? (async () => HARD_VI)),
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

  it('shows "looking up", then renders detailed Vietnamese POS entries, senses, examples, collapsed idioms and IPA without touching Translator', async () => {
    const pending = deferred<WordInfo | 'not-found'>();
    const service = fakeService({ lookup: () => pending.promise });
    render(<WordPopup token="hard," t={vi_} service={service} onClose={vi.fn()} />);
    expect(service.lookup).toHaveBeenCalledWith('hard,');
    expect(text(popup())).toContain('Đang tra…');
    expect(screen.queryByTestId('popup-ipa')).toBeNull();

    pending.resolve(HARD_VI);
    await waitFor(() => expect(screen.getByTestId('popup-ipa')).toBeTruthy());
    expect(text(popup())).not.toContain('Đang tra…');
    expect(text(screen.getByTestId('popup-word'))).toBe('hard');
    expect(text(screen.getByTestId('popup-ipa'))).toBe('IPA UK /hɑːd/ · US /hɑɹd/');

    const body = screen.getByTestId('popup-body');
    expect(text(body)).toContain('Tính từ');
    expect(text(body)).toContain('(so sánh hơn harder, so sánh nhất hardest)');
    expect(text(body)).toContain('Cứng, rắn.');
    expect(text(body)).toContain('hard as steel — rắn như thép');
    expect(text(body)).toContain('(Từ Mỹ, nghĩa Mỹ) Rắn chắc, cứng cáp.');
    expect(text(body)).toContain('Phó từ');
    expect(text(body)).toContain('Hết sức, cố gắng.');

    const details = body.querySelector('details') as HTMLDetailsElement;
    expect(details).toBeTruthy();
    expect(details.open).toBe(false);
    expect(text(details.querySelector('summary')!)).toBe('Thành ngữ (1)');
    expect(text(details)).toContain('hard and fast: Cứng rắn, chặt chẽ.');

    expect(screen.queryByTestId('popup-meaning')).toBeNull();
    expect(service.translator.availability).not.toHaveBeenCalled();
    expect(service.translator.translate).not.toHaveBeenCalled();
  });

  it('enables an accent button when Wikimedia audio exists even if device TTS lacks that voice, and passes audioUrl to speech.speak', async () => {
    const service = fakeService({ canSpeak: () => false });
    render(<WordPopup token="hard." t={vi_} service={service} onClose={vi.fn()} />);
    await waitFor(() => expect(screen.getByTestId('popup-ipa')).toBeTruthy());

    const uk = screen.getByRole('button', { name: 'Nghe giọng Anh-Anh' }) as HTMLButtonElement;
    const us = screen.getByRole('button', { name: 'Nghe giọng Anh-Mỹ' }) as HTMLButtonElement;
    expect(uk.disabled).toBe(false);
    expect(us.disabled).toBe(true);

    fireEvent.click(uk);
    expect(service.speech.speak).toHaveBeenCalledWith('hard', 'uk', HARD_VI.audio.uk);
  });

  it('shows both Chrome Translator meaning and English senses when a word falls back to en.wiktionary.org in Vietnamese UI', async () => {
    const service = fakeService({
      lookup: async () => PODCAST_EN,
      translate: async () => 'chương trình phát thanh số',
    });
    render(<WordPopup token="podcast" t={vi_} service={service} onClose={vi.fn()} />);
    await waitFor(() => expect(text(screen.getByTestId('popup-meaning'))).toBe('Nghĩa: chương trình phát thanh số'));
    expect(text(screen.getByTestId('popup-body'))).toContain('danh từ');
    expect(text(screen.getByTestId('popup-body'))).toContain('An audio program delivered over the Internet.');
  });

  it('renders the expanded base entry below inflected words', async () => {
    render(<WordPopup token="walked" t={vi_} service={fakeService({ lookup: async () => WALKED_WITH_BASE })} onClose={vi.fn()} />);
    await waitFor(() => expect(screen.getByTestId('popup-base')).toBeTruthy());
    const base = screen.getByTestId('popup-base');
    expect(text(base)).toContain('→ walk');
    expect(text(base)).toContain('UK /wɔːk/');
    expect(text(base)).toContain('Đi bộ.');
  });

  it('says the word is not in the dictionary but still offers speech and Chrome Translator meaning', async () => {
    render(<WordPopup token="hard" t={vi_} service={fakeService({ lookup: async () => 'not-found' })} onClose={vi.fn()} />);
    await waitFor(() => expect(text(popup())).toContain('Không có trong từ điển'));
    expect(screen.getByRole('button', { name: 'Nghe giọng Anh-Anh' })).toBeTruthy();
    await waitFor(() => expect(text(screen.getByTestId('popup-meaning'))).toBe('Nghĩa: cứng'));
    expect(screen.queryByTestId('popup-ipa')).toBeNull();
  });

  it('says the lookup failed on network error and shows downloading/failure states for Translator', async () => {
    const pendingTrans = deferred<string>();
    const service = fakeService({
      lookup: async () => Promise.reject(new TypeError('Failed to fetch')),
      availability: 'downloadable',
      translate: () => pendingTrans.promise,
    });
    render(<WordPopup token="hard" t={vi_} service={service} onClose={vi.fn()} />);
    await waitFor(() => expect(text(popup())).toContain('Không tra được, kiểm tra kết nối mạng'));
    await waitFor(() => expect(text(screen.getByTestId('popup-meaning'))).toBe('Nghĩa: Đang tải gói tiếng Việt…'));
    pendingTrans.reject(new Error('NotAllowedError'));
    await waitFor(() => expect(text(screen.getByTestId('popup-meaning'))).toBe('Nghĩa: Không dịch được'));
  });

  it('renders English entries and Idioms (N) in an English UI without touching Translator', async () => {
    const service = fakeService({ lang: 'en', lookup: async () => PODCAST_EN });
    render(<WordPopup token="podcast" t={createT('en')} service={service} onClose={vi.fn()} />);
    await waitFor(() => expect(screen.getByTestId('popup-ipa')).toBeTruthy());
    const body = screen.getByTestId('popup-body');
    expect(text(body)).toContain('noun');
    expect(text(body)).toContain('An audio program delivered over the Internet.');
    expect(text(body.querySelector('summary')!)).toBe('Idioms (1)');
    expect(service.translator.availability).not.toHaveBeenCalled();
    expect(service.translator.translate).not.toHaveBeenCalled();
  });

  it('never shows the result of a word that is no longer open', async () => {
    const first = deferred<WordInfo | 'not-found'>();
    const service = fakeService({
      lookup: (token) => (token === 'water' ? first.promise : Promise.resolve(HARD_VI)),
    });
    const { rerender } = render(<WordPopup token="water" t={vi_} service={service} onClose={vi.fn()} />);
    rerender(<WordPopup token="hard" t={vi_} service={service} onClose={vi.fn()} />);
    await waitFor(() => expect(text(screen.getByTestId('popup-body'))).toContain('Cứng, rắn.'));

    first.resolve({ ...PODCAST_EN, word: 'water' });
    await new Promise((r) => setTimeout(r, 0));
    expect(text(screen.getByTestId('popup-word'))).toBe('hard');
    expect(text(screen.getByTestId('popup-body'))).toContain('Cứng, rắn.');
  });

  it('credits Wiktionary under CC BY-SA using info.sourceUrl (or base.sourceUrl when surface entries are empty), and omits credit on not-found', async () => {
    const { rerender, unmount } = render(<WordPopup token="hard," t={vi_} service={fakeService()} onClose={vi.fn()} />);
    await waitFor(() => expect(screen.getByTestId('popup-source')).toBeTruthy());
    const source = screen.getByTestId('popup-source');
    expect(text(source)).toBe('Nguồn: Wiktionary · CC BY-SA 3.0');
    const [wiki, license] = [...source.querySelectorAll('a')];
    expect(wiki?.getAttribute('href')).toBe('https://vi.wiktionary.org/wiki/hard#Tiếng_Anh');
    expect(license?.getAttribute('href')).toBe('https://creativecommons.org/licenses/by-sa/3.0/');

    const baseOnly: WordInfo = {
      word: 'tasks',
      sourceLang: 'vi',
      sourceUrl: 'https://vi.wiktionary.org/wiki/task#Tiếng_Anh',
      ipa: [],
      audio: {},
      entries: [],
      base: {
        word: 'task',
        sourceUrl: 'https://vi.wiktionary.org/wiki/task#Tiếng_Anh',
        ipa: [],
        entries: [{ partOfSpeech: 'Danh từ', senses: [{ text: 'Nhiệm vụ.', examples: [] }], idioms: [] }],
      },
    };
    rerender(<WordPopup token="tasks" t={createT('en')} service={fakeService({ lang: 'en', lookup: async () => baseOnly })} onClose={vi.fn()} />);
    await waitFor(() => expect(text(screen.getByTestId('popup-source'))).toBe('Source: Wiktionary · CC BY-SA 3.0'));
    expect(screen.getByTestId('popup-source').querySelector('a')?.getAttribute('href')).toBe('https://vi.wiktionary.org/wiki/task#Tiếng_Anh');

    rerender(<WordPopup token="zzzz" t={vi_} service={fakeService({ lookup: async () => 'not-found' })} onClose={vi.fn()} />);
    await waitFor(() => expect(text(popup())).toContain('Không có trong từ điển'));
    expect(screen.queryByTestId('popup-source')).toBeNull();
    unmount();
  });

  it('stops speech playback on unmount and calls onClose from the close button', () => {
    const onClose = vi.fn();
    const service = fakeService();
    const { unmount } = render(<WordPopup token="hard" t={vi_} service={service} onClose={onClose} />);
    fireEvent.click(screen.getByRole('button', { name: 'Đóng' }));
    expect(onClose).toHaveBeenCalledTimes(1);
    unmount();
    expect(service.speech.stop).toHaveBeenCalled();
  });

  it('resets scroll position and collapsed <details> state when switching directly to another word', async () => {
    const secondWord: WordInfo = {
      ...HARD_VI,
      word: 'soft',
      entries: [
        {
          partOfSpeech: 'Tính từ',
          senses: [{ text: 'Mềm.', examples: [] }],
          idioms: [{ phrase: 'soft spot', meaning: 'Điểm yếu mềm.' }],
        },
      ],
    };
    const service = fakeService({
      lookup: async (token) => (token === 'soft' ? secondWord : HARD_VI),
    });
    const { rerender } = render(<WordPopup token="hard" t={vi_} service={service} onClose={vi.fn()} />);
    await waitFor(() => expect(screen.getByTestId('popup-body').querySelector('details')).toBeTruthy());

    const body1 = screen.getByTestId('popup-body');
    body1.scrollTop = 180;
    const details1 = body1.querySelector('details') as HTMLDetailsElement;
    details1.open = true;
    expect(details1.open).toBe(true);

    rerender(<WordPopup token="soft" t={vi_} service={service} onClose={vi.fn()} />);
    await waitFor(() => expect(text(screen.getByTestId('popup-body'))).toContain('Mềm.'));

    const body2 = screen.getByTestId('popup-body');
    expect(body2.scrollTop).toBe(0);
    expect((body2.querySelector('details') as HTMLDetailsElement).open).toBe(false);
  });
});
