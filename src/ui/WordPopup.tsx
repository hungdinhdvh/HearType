import type { JSX } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import type { MessageKey, T } from '../i18n';
import { trimToken, type IpaItem, type PosEntry, type WordInfo } from '../lookup/dictionary';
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

const ACCENTS: { accent: Accent; label: MessageKey; text: string }[] = [
  { accent: 'uk', label: 'listenUk', text: 'UK' },
  { accent: 'us', label: 'listenUs', text: 'US' },
];

type Entry =
  | { kind: 'loading' }
  /** `pending`: the meaning is here, the pronunciation or base form is still on its way. */
  | { kind: 'found'; info: WordInfo; pending?: boolean }
  | { kind: 'not-found' }
  | { kind: 'failed' };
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

const formatIpa = (items: IpaItem[]): string =>
  items.map((i) => (i.label ? `${i.label.toUpperCase()} ${i.text}` : i.text)).join(' · ');

function PosEntriesView(p: { entries: PosEntry[]; sourceLang: 'vi' | 'en'; t: T }): JSX.Element | null {
  if (p.entries.length === 0) return null;
  return (
    <>
      {p.entries.map((entry, idx) => (
        <div class="dp-popup-entry" key={`${entry.partOfSpeech}-${idx}`}>
          <div class="dp-popup-pos-head">
            <strong class="dp-popup-pos-title">
              {p.sourceLang === 'en' ? posLabel(entry.partOfSpeech, p.t) : entry.partOfSpeech}
            </strong>
            {entry.headwordNote && <span class="dp-popup-headnote"> ({entry.headwordNote})</span>}
          </div>
          {entry.senses.length > 0 && (
            <ol class="dp-popup-senses">
              {entry.senses.map((s, sIdx) => (
                <li key={sIdx}>
                  {s.qualifier && <span class="dp-popup-qualifier">({s.qualifier}) </span>}
                  {s.text}
                  {s.examples.length > 0 && (
                    <ul class="dp-popup-examples">
                      {s.examples.map((ex, eIdx) => (
                        <li key={eIdx}>
                          <em lang="en">{ex.text}</em>
                          {ex.translation ? ` — ${ex.translation}` : ''}
                        </li>
                      ))}
                    </ul>
                  )}
                </li>
              ))}
            </ol>
          )}
          {entry.idioms.length > 0 && (
            <details class="dp-popup-idioms">
              <summary>{p.t('idiomsCount', { n: entry.idioms.length })}</summary>
              <ul class="dp-popup-idiom-list">
                {entry.idioms.map((id, iIdx) => (
                  <li key={iIdx}>
                    <strong lang="en">{id.phrase}</strong>: {id.meaning}
                  </li>
                ))}
              </ul>
            </details>
          )}
        </div>
      ))}
    </>
  );
}

/** Detailed Wiktionary popup: UK/US audio (with device TTS fallback), IPA, all senses, examples, idioms and base entry. */
export function WordPopup(p: WordPopupProps): JSX.Element {
  const { t, service, token } = p;
  const word = trimToken(token);
  const [entry, setEntry] = useState<Tagged<Entry> | null>(null);
  const [meaning, setMeaning] = useState<Tagged<Meaning> | null>(null);

  useEffect(() => () => service.speech.stop(), [token, service]);

  useEffect(() => {
    let live = true;
    let early: WordInfo | null = null;
    service
      .lookup(token, (info) => {
        if (!live) return;
        early = info;
        setEntry({ token, value: { kind: 'found', info, pending: true } });
      })
      .then(
        (r) => live && setEntry({ token, value: r === 'not-found' ? { kind: 'not-found' } : { kind: 'found', info: r } }),
        // A meaning already on screen stays: only its pronunciation or base form could not be fetched.
        () => live && setEntry({ token, value: early ? { kind: 'found', info: early } : { kind: 'failed' } }),
      );
    return () => {
      live = false;
    };
  }, [token, service]);

  const e: Entry = entry?.token === token ? entry.value : { kind: 'loading' };
  const needsTranslator =
    service.lang === 'vi' &&
    Boolean(word) &&
    e.kind !== 'loading' &&
    (e.kind !== 'found' || e.info.sourceLang === 'en');

  useEffect(() => {
    if (!needsTranslator) return;
    let live = true;
    const { translator } = service;
    void translator.availability().then((state) => {
      if (!live) return;
      if (state === 'unavailable') return setMeaning({ token, value: { kind: 'unavailable' } });
      if (state !== 'available') setMeaning({ token, value: { kind: 'downloading' } });
      translator.translate(word).then(
        (text) => live && setMeaning({ token, value: { kind: 'text', text } }),
        () => live && setMeaning({ token, value: { kind: 'failed' } }),
      );
    });
    return () => {
      live = false;
    };
  }, [token, service, needsTranslator, word]);

  const m: Meaning = meaning?.token === token ? meaning.value : { kind: 'none' };
  const info = e.kind === 'found' ? e.info : null;
  const pronPending = e.kind === 'found' && e.pending === true;
  const status: MessageKey | null =
    e.kind === 'loading' ? 'lookupLoading' : e.kind === 'not-found' ? 'lookupNotFound' : e.kind === 'failed' ? 'lookupFailed' : null;

  return (
    <div class="dp-word-popup" data-testid="word-popup" role="dialog" aria-label={word}>
      <div class="dp-popup-head">
        <strong class="dp-popup-word" data-testid="popup-word">
          {word}
        </strong>
        <div class="dp-popup-listen">
          {ACCENTS.map(({ accent, label, text }) => {
            const audioUrl = info?.audio[accent];
            return (
              <button
                type="button"
                key={accent}
                class="dp-btn"
                aria-label={t(label)}
                title={t(label)}
                disabled={!audioUrl && !service.speech.canSpeak(accent)}
                onClick={() => service.speech.speak(word, accent, audioUrl)}
              >
                🔊 {text}
              </button>
            );
          })}
        </div>
        <button type="button" class="dp-icon-btn dp-popup-close" aria-label={t('closePopup')} title={t('closePopup')} onClick={p.onClose}>
          ✕
        </button>
      </div>
      {info && (info.ipa.length > 0 || pronPending) && (
        <div class="dp-popup-row" data-testid="popup-ipa" aria-busy={pronPending}>
          <span class="dp-popup-label">{t('ipa')}</span> {info.ipa.length > 0 ? formatIpa(info.ipa) : '…'}
        </div>
      )}
      <div key={token} class="dp-popup-body" data-testid="popup-body" tabIndex={0}>
        {status && (
          <div class="dp-popup-status" role="status">
            {t(status)}
          </div>
        )}
        {needsTranslator && m.kind !== 'none' && m.kind !== 'unavailable' && (
          <div class="dp-popup-row" data-testid="popup-meaning">
            <span class="dp-popup-label">{t('meaning')}:</span>{' '}
            {m.kind === 'text' ? m.text : t(m.kind === 'downloading' ? 'translationDownloading' : 'translationFailed')}
          </div>
        )}
        {info && <PosEntriesView entries={info.entries} sourceLang={info.sourceLang} t={t} />}
        {info?.base && (
          <div class="dp-popup-base-section" data-testid="popup-base">
            <div class="dp-popup-base-head">
              → <strong>{info.base.word}</strong>
              {info.base.ipa.length > 0 && <span class="dp-popup-base-ipa"> {formatIpa(info.base.ipa)}</span>}
            </div>
            <PosEntriesView
              entries={info.base.entries}
              sourceLang={info.base.sourceUrl.includes('vi.wiktionary.org') ? 'vi' : 'en'}
              t={t}
            />
          </div>
        )}
      </div>
    </div>
  );
}
