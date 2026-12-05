import type { JSX } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import type { MessageKey, T } from '../i18n';
import { lookupKey, trimToken, type WordInfo } from '../lookup/dictionary';
import type { LookupService } from '../lookup/service';
import type { Accent } from '../lookup/speech';

export interface WordPopupProps {
  /** The word as it appears in the sentence, punctuation included. */
  token: string;
  t: T;
  service: LookupService;
  onClose(): void;
}

const POS_KEYS: Record<string, MessageKey> = {
  noun: 'posNoun',
  verb: 'posVerb',
  adjective: 'posAdjective',
  adverb: 'posAdverb',
  pronoun: 'posPronoun',
  preposition: 'posPreposition',
  conjunction: 'posConjunction',
  interjection: 'posInterjection',
  determiner: 'posDeterminer',
  article: 'posArticle',
  numeral: 'posNumeral',
};
const posLabel = (pos: string, t: T) => (POS_KEYS[pos] ? t(POS_KEYS[pos]) : pos);

/** dictionaryapi.dev serves Wiktionary's data, licensed CC BY-SA 3.0, which asks for this credit. */
const WIKTIONARY_URL = 'https://en.wiktionary.org/wiki/';
const LICENSE_URL = 'https://creativecommons.org/licenses/by-sa/3.0/';

const ACCENTS: { accent: Accent; label: MessageKey; text: string }[] = [
  { accent: 'uk', label: 'listenUk', text: 'UK' },
  { accent: 'us', label: 'listenUs', text: 'US' },
];

type Entry = { kind: 'loading' } | { kind: 'found'; info: WordInfo } | { kind: 'not-found' } | { kind: 'failed' };
type Meaning =
  | { kind: 'none' }
  | { kind: 'unavailable' }
  | { kind: 'downloading' }
  | { kind: 'text'; text: string }
  | { kind: 'failed' };

/** A result tagged with the token it belongs to, so a late answer for a word no longer open is never shown. */
interface Tagged<V> {
  token: string;
  value: V;
}

/** What a word of a finished sentence sounds like (UK/US), its IPA, parts of speech and meaning. */
export function WordPopup(p: WordPopupProps): JSX.Element {
  const { t, service, token } = p;
  const word = trimToken(token);
  const [entry, setEntry] = useState<Tagged<Entry> | null>(null);
  const [meaning, setMeaning] = useState<Tagged<Meaning> | null>(null);

  useEffect(() => {
    let live = true;
    service.lookup(token).then(
      (r) => live && setEntry({ token, value: r === 'not-found' ? { kind: 'not-found' } : { kind: 'found', info: r } }),
      () => live && setEntry({ token, value: { kind: 'failed' } }),
    );
    return () => {
      live = false;
    };
  }, [token, service]);

  useEffect(() => {
    // An English UI shows the dictionary's definitions and never touches the Translator.
    if (service.lang !== 'vi' || !word) return;
    let live = true;
    const { translator } = service;
    void translator.availability().then((state) => {
      if (!live) return;
      // No Translator here (older Chrome, or none in this world): the English definitions stand in.
      if (state === 'unavailable') return setMeaning({ token, value: { kind: 'unavailable' } });
      // The click that opened the popup lets Chrome fetch the language pack the first time.
      if (state !== 'available') setMeaning({ token, value: { kind: 'downloading' } });
      translator.translate(word).then(
        (text) => live && setMeaning({ token, value: { kind: 'text', text } }),
        () => live && setMeaning({ token, value: { kind: 'failed' } }),
      );
    });
    return () => {
      live = false;
    };
  }, [token, service]);

  const e: Entry = entry?.token === token ? entry.value : { kind: 'loading' };
  const m: Meaning = meaning?.token === token ? meaning.value : { kind: 'none' };
  const info = e.kind === 'found' ? e.info : null;
  /** The dictionary only knew a base form ("answered" → "answer"): its IPA is that word's, so name it. */
  const base = info && info.word.toLowerCase() !== lookupKey(token)?.toLowerCase() ? info.word : null;
  const status: MessageKey | null =
    e.kind === 'loading' ? 'lookupLoading' : e.kind === 'not-found' ? 'lookupNotFound' : e.kind === 'failed' ? 'lookupFailed' : null;

  return (
    <div class="dp-word-popup" data-testid="word-popup" role="dialog" aria-label={word}>
      <div class="dp-popup-head">
        <strong class="dp-popup-word" data-testid="popup-word">
          {word}
        </strong>
        {base && (
          <span class="dp-popup-base" data-testid="popup-base">
            → {base}
          </span>
        )}
        {info && info.partsOfSpeech.length > 0 && (
          <span class="dp-popup-pos" data-testid="popup-pos">
            {info.partsOfSpeech.map((pos) => posLabel(pos, t)).join(', ')}
          </span>
        )}
        <button type="button" class="dp-icon-btn dp-popup-close" aria-label={t('closePopup')} title={t('closePopup')} onClick={p.onClose}>
          ✕
        </button>
      </div>
      <div class="dp-popup-listen">
        {ACCENTS.map(({ accent, label, text }) => (
          <button
            type="button"
            key={accent}
            class="dp-btn"
            aria-label={t(label)}
            title={t(label)}
            disabled={!service.speech.canSpeak(accent)}
            onClick={() => service.speech.speak(word, accent)}
          >
            🔊 {text}
          </button>
        ))}
      </div>
      {status && (
        <div class="dp-popup-status" role="status">
          {t(status)}
        </div>
      )}
      {info && info.ipa.length > 0 && (
        <div class="dp-popup-row" data-testid="popup-ipa">
          <span class="dp-popup-label">{t('ipa')}</span>{' '}
          {info.ipa.map((i) => (i.label ? `${i.label.toUpperCase()} ${i.text}` : i.text)).join(' · ')}
        </div>
      )}
      {service.lang === 'vi' && m.kind !== 'none' && m.kind !== 'unavailable' && (
        <div class="dp-popup-row" data-testid="popup-meaning">
          <span class="dp-popup-label">{t('meaning')}:</span>{' '}
          {m.kind === 'text' ? m.text : t(m.kind === 'downloading' ? 'translationDownloading' : 'translationFailed')}
        </div>
      )}
      {(service.lang === 'en' || m.kind === 'unavailable') && info && info.definitions.length > 0 && (
        <div class="dp-popup-row" data-testid="popup-meaning">
          <span class="dp-popup-label">{t('meaning')}</span>
          <ul class="dp-popup-defs">
            {info.definitions.map((d) => (
              <li key={d.partOfSpeech}>
                <em>{posLabel(d.partOfSpeech, t)}</em> — {d.text}
              </li>
            ))}
          </ul>
        </div>
      )}
      {info && (
        <div class="dp-popup-source" data-testid="popup-source">
          {t('dictionarySource')}:{' '}
          <a href={WIKTIONARY_URL + encodeURIComponent(info.word)} target="_blank" rel="noopener noreferrer">
            Wiktionary
          </a>
          {' · '}
          <a href={LICENSE_URL} target="_blank" rel="noopener noreferrer">
            CC BY-SA 3.0
          </a>
        </div>
      )}
    </div>
  );
}
