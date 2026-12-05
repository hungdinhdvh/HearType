import type { JSX } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import type { T } from '../i18n';
import type { TranslatorPort } from '../lookup/translator';

export interface SentenceTranslationProps {
  /** The finished sentence, in English. */
  text: string;
  t: T;
  translator: TranslatorPort;
}

type View =
  | { kind: 'checking' }
  | { kind: 'unavailable' }
  | { kind: 'offer' }
  | { kind: 'pending' }
  | { kind: 'downloading' }
  | { kind: 'done'; translation: string }
  | { kind: 'failed' };

/**
 * The Vietnamese translation of the finished sentence, made on the device by Chrome's Translator.
 * The first time, Chrome needs a click to fetch the language pack, so the sentence waits for "Dịch câu".
 */
export function SentenceTranslation(p: SentenceTranslationProps): JSX.Element | null {
  const { text, t, translator } = p;
  const [view, setView] = useState<{ text: string; view: View } | null>(null);
  const current = useRef(text);
  current.current = text;
  const needsDownload = useRef(false);

  // A late answer for a sentence that is no longer shown is dropped.
  const show = (forText: string, v: View) => {
    if (current.current === forText) setView({ text: forText, view: v });
  };

  const translate = (forText: string) => {
    show(forText, needsDownload.current ? { kind: 'downloading' } : { kind: 'pending' });
    translator.translate(forText).then(
      (translation) => show(forText, { kind: 'done', translation }),
      () => show(forText, { kind: 'failed' }),
    );
  };

  useEffect(() => {
    void translator.availability().then((state) => {
      needsDownload.current = state === 'downloadable' || state === 'downloading';
      if (state === 'unavailable') show(text, { kind: 'unavailable' });
      else if (state === 'available') translate(text);
      else show(text, { kind: 'offer' });
    });
  }, [text, translator]);

  const v: View = view?.text === text ? view.view : { kind: 'checking' };
  if (v.kind === 'checking' || v.kind === 'unavailable' || v.kind === 'pending') return null;

  return (
    <div class="dp-translation" data-testid="sentence-translation">
      {v.kind === 'done' && (
        <>
          <p class="dp-translation-text" lang="vi">
            {v.translation}
          </p>
          <span class="dp-translation-note">{t('translatedByChrome')}</span>
        </>
      )}
      {v.kind === 'downloading' && (
        <span class="dp-translation-status" role="status">
          {t('translationDownloading')}
        </span>
      )}
      {v.kind === 'failed' && <span class="dp-translation-status">{t('translationFailed')}</span>}
      {(v.kind === 'offer' || v.kind === 'failed') && (
        // translate() runs inside the click so Chrome sees the user activation it needs for the download.
        <button type="button" class="dp-btn" onClick={() => translate(text)}>
          {t('translateSentence')}
        </button>
      )}
    </div>
  );
}
