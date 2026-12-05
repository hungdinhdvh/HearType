# Word Lookup and Sentence Translation Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Once a sentence is finished, its words open a popup with UK/US speech, IPA, parts of speech and a meaning, and the sentence gets a Vietnamese translation.

**Architecture:** Three small ports under `src/lookup/`:
- the dictionary, over dictionaryapi.dev plus a `storage.local` cache;
- the translator, over Chrome's built-in `Translator` API;
- speech, over `speechSynthesis`.

`DictationApp` builds one `LookupService` from them and passes it to `DictationPanel`. The panel adds two components, `WordPopup` and `SentenceTranslation`. `ResultLine` makes words clickable once the sentence is finished.

**Tech Stack:** WXT 0.21 MV3, Preact 10, TypeScript strict, Vitest 4 + happy-dom 21, @testing-library/preact.

**Spec:** `docs/superpowers/specs/2026-12-05-word-lookup-design.md`

## Global Constraints

- No new manifest permissions. No `translate.googleapis.com` (gtx) endpoint.
- Only the clicked word (stripped of punctuation) leaves the device, to `https://api.dictionaryapi.dev/api/v2/entries/en/<word>`. Sentences and translations never leave it.
- Dictionary audio URLs are not used (they answer 403/404). Speech uses `speechSynthesis` only.
- Lookup UI appears only when the current sentence is finished: answer shown, or the last check all correct.
- Translator: source `en`, target `vi`, used only when the UI language is `vi`. With an English UI, show English definitions and never touch `Translator`.
- Buttons use the existing kinds (`dp-btn`, `dp-btn-primary`, `dp-icon-btn`; words keep `dp-word`). Text sizes stay 14px and 16px.
- Every UI string goes through i18n with `vi` translated. Test with `npx vitest run` and `npx tsc --noEmit`.
- Do not add flags or techniques that evade YouTube's bot detection.

## Review Focus

1. Tokens like `everyday,`, `don't`, `well-known`, `I`, `1990s`, `—` and `"Hello`. Expected: a clean lookup key; tokens with no letters are not clickable.
2. `Translator.create()` failing (offline during the language-pack download, or no user activation). Expected: "Không dịch được"; the next click tries again.
3. Clicking a second word, or moving to another sentence, while the first lookup is still in flight. Expected: the first result never appears in the new popup.
4. A malformed or foreign value under the cache key. Expected: treated as an empty cache, no crash.
5. English UI. Expected: no `Translator` calls at all; definitions are shown instead.

---

### Task 1: Dictionary entries, lookup keys and base forms

**Files:** Create `src/lookup/dictionary.ts`, `src/lookup/dictionary.test.ts`, and fixtures `tests/fixtures/dictionary/{hard,water,does,tasks}.json`. The fixtures are real responses, saved once with curl.

**Interfaces (produces):**
- `interface WordInfo { word: string; partsOfSpeech: string[]; ipa: { label: 'uk' | 'us' | null; text: string }[]; definitions: { partOfSpeech: string; text: string }[] }`
- `parseEntries(json: unknown): WordInfo | null`
- `lookupKey(token: string): string | null`
- `baseForms(word: string): string[]`

- [ ] **Step 1: Failing tests.**
  - `parseEntries(hard)`:
    - `partsOfSpeech` = `['noun', 'adjective', 'adverb']`;
    - `ipa` = `[{label: null, text: '/hɑːd/'}, {label: 'us', text: '/hɑɹd/'}]`;
    - `definitions[1]` = `{partOfSpeech: 'adjective', text: '(of material or fluid) Having a severe property; presenting difficulty.'}`.
  - `water`: labels `uk` and `us` taken from the `-uk.mp3` / `-us.mp3` audio names; no duplicate IPA texts; at most 2 unlabeled entries.
  - Non-array or empty input → `null`.
  - `lookupKey`:
    - `'everyday,'` → `'everyday'`; `"don't"` → `"don't"`; `'well-known'` → `'well-known'`;
    - `'I'` → `'I'`; `'Hello'` → `'hello'`; `'"Hello'` → `'hello'`;
    - `'1990s'` → `'1990s'`; `'—'` → `null`; `'42'` → `null`.
  - `baseForms`:
    - `'tasks'` → `['task']`; `'studies'` → `['study']`; `'boxes'` → `['box', 'boxe']`;
    - `'answered'` → `['answer', 'answere']`; `'carried'` → `['carry']`;
    - `'making'` → `['mak', 'make']`; `"john's"` → `['john']`; `'go'` → `[]`;
    - every result has at most 2 items.
- [ ] **Step 2:** `npx vitest run src/lookup/dictionary.test.ts` → FAIL (module missing).
- [ ] **Step 3:** Implement. Order rules:
  - `ipa` keeps source order, `phonetics[].text` first, then the top-level `phonetic` if no text was found.
  - `partsOfSpeech` is distinct in source order, max 3.
  - `definitions` is the first definition per part of speech, max 3.
  - `lookupKey`:
    - trim non-letter/digit characters at both ends, keep inner `'` and `-`;
    - lowercase unless the word is `I`;
    - return `null` if no letter remains.
  - `baseForms` applies the suffix rules from the spec in order, drops candidates shorter than 2 letters, and takes the first 2 distinct.
- [ ] **Step 4:** PASS. **Step 5:** Commit `feat(lookup): parse dictionary entries, lookup keys and base forms`.

### Task 2: Dictionary cache and `lookupWord`

**Files:** Create `src/storage/dictionary-cache.ts` + test, and add `lookupWord` to `src/lookup/dictionary.ts` + tests.

**Interfaces (produces):**
- `DICTIONARY_CACHE_MAX = 500`
- `interface DictionaryCache { get(word: string): Promise<WordInfo | 'not-found' | undefined>; put(word: string, value: WordInfo | 'not-found'): Promise<void> }`
- `createDictionaryCache(): DictionaryCache`, stored as one item `local:dictionary:v1` = `Record<string, { v: WordInfo | 'not-found'; t: number }>`
- `lookupWord(token: string, deps: { fetch: typeof fetch; cache: DictionaryCache; now(): number }): Promise<WordInfo | 'not-found'>`. It throws on network or 5xx errors.

- [ ] **Step 1: Failing tests.**
  - Cache:
    - a put/get round trip;
    - after 501 puts the oldest `t` is gone;
    - a non-object value under the key → `get` returns `undefined` (Review Focus #4).
  - `lookupWord('Tasks,')`:
    - fetches `https://api.dictionaryapi.dev/api/v2/entries/en/tasks` once;
    - caches under `tasks`;
    - a second call makes no fetch.
  - On a 404 for `answered` it tries `answer`, caches the `answer` result under `answered`, and makes at most 3 fetches in all.
  - All 404 → `'not-found'`, which is cached.
  - A 500 or a thrown fetch → rejects, nothing cached.
  - A token with no letters → `'not-found'` without fetching.
- [ ] **Step 2–4:** FAIL → implement → PASS. **Step 5:** Commit `feat(lookup): cached word lookup with base-form fallback`.

### Task 3: Translator port

**Files:** Create `src/lookup/translator.ts` + test.

**Interfaces (produces):**
- `type TranslatorState = 'unavailable' | 'downloadable' | 'downloading' | 'available'`
- `interface TranslatorPort { availability(): Promise<TranslatorState>; translate(text: string): Promise<string> }`
- `createTranslatorPort(scope: { Translator?: unknown }): TranslatorPort`

- [ ] **Step 1: Failing tests** (fake `Translator` with `availability` and `create` returning `{ translate }`):
  - no `Translator` → `availability()` is `'unavailable'` and `translate` rejects;
  - unknown strings or a throwing `availability` → `'unavailable'`;
  - `create` is called once, with `{ sourceLanguage: 'en', targetLanguage: 'vi' }`, across many translations;
  - the same text is translated once (memo);
  - when `create` rejects, `translate` rejects, and the next call calls `create` again (Review Focus #2).
- [ ] **Step 2–4:** FAIL → implement → PASS. **Step 5:** Commit `feat(lookup): translator port over Chrome's built-in Translator`.

### Task 4: Speech port

**Files:** Create `src/lookup/speech.ts` + test.

**Interfaces (produces):**
- `type Accent = 'uk' | 'us'`
- `interface VoiceLike { name: string; lang: string; default?: boolean }`
- `pickVoice<V extends VoiceLike>(voices: V[], accent: Accent): V | null`
- `interface SpeechPort { canSpeak(accent: Accent): boolean; speak(text: string, accent: Accent): void; stop(): void }`
- `createSpeechPort(win: { speechSynthesis?: SpeechSynthesis; SpeechSynthesisUtterance?: typeof SpeechSynthesisUtterance }): SpeechPort`

- [ ] **Step 1: Failing tests.**
  - With the voice list seen on the user's Mac, `pickVoice(…, 'uk')` is `Daniel`; novelty voices (`Bubbles`, `Bells`, `Zarvox`, `Bad News`, `Albert`) are never picked.
  - A `Google UK English Female` voice beats `Daniel`.
  - `en_GB` with an underscore matches.
  - No en-US voice → `null`.
  - `speak` cancels before speaking and sets the utterance `lang` and `voice`; `canSpeak` follows `pickVoice`.
  - No `speechSynthesis` → `canSpeak` is false and `speak` does nothing.
- [ ] **Step 2–4:** FAIL → implement (ranking: Google → Microsoft → known natural Apple names → any other non-novelty voice) → PASS. **Step 5:** Commit `feat(lookup): pick a natural en-GB / en-US voice and speak words`.

### Task 5: Word popup

**Files:** Create `src/ui/WordPopup.tsx` + test, and `src/lookup/service.ts` (type only). Modify `src/i18n/messages.ts` and `src/ui/panel.css`.

**Interfaces:**
- Consumes the outputs of Tasks 2–4.
- Produces `interface LookupService { lang: Lang; lookup(token: string): Promise<WordInfo | 'not-found'>; translator: TranslatorPort; speech: SpeechPort }` and `WordPopup(p: { token: string; t: T; service: LookupService; onClose(): void })`.
- New i18n keys: `listenUk`, `listenUs`, `ipa`, `meaning`, `lookupLoading`, `lookupNotFound`, `lookupFailed`, `translateSentence`, `translatedByChrome`, `translationDownloading`, `translationFailed`, `closePopup`, and `posNoun` … `posNumeral` for noun, verb, adjective, adverb, pronoun, preposition, conjunction, interjection, determiner, article, numeral.

- [ ] **Step 1: Failing tests** (fake service):
  - The heading is the token without edge punctuation and with its case kept: token `London,` → `London`.
  - Shows `Đang tra…`, then the heading `hard`, `danh từ, tính từ, trạng từ`, and the IPA line `/hɑːd/ · US /hɑɹd/`.
  - Meaning `Nghĩa: cứng` comes from `translator.translate('hard')`.
  - The `🔊 UK` and `🔊 US` buttons call `speech.speak('hard', 'uk' | 'us')`; a button is disabled when `canSpeak` is false.
  - `'not-found'` → `Không có trong từ điển`, with speech and meaning still shown.
  - A rejected lookup → `Không tra được, kiểm tra kết nối mạng`.
  - Translator `unavailable` → no meaning row.
  - English `t` and `lang: 'en'` → definitions listed as `adjective — …`, and `translator.availability` and `translate` are never called (Review Focus #5).
  - When the `token` prop changes before the first lookup resolves, the first result is never shown (Review Focus #3).
  - Translator `downloadable` → meaning shows `Đang tải gói tiếng Việt…` until `translate` resolves.
- [ ] **Step 2–4:** FAIL → implement → PASS. **Step 5:** Commit `feat(ui): word popup with UK/US speech, IPA and meaning`.

### Task 6: Sentence translation

**Files:** Create `src/ui/SentenceTranslation.tsx` + test.

**Interfaces (produces):** `SentenceTranslation(p: { text: string; t: T; translator: TranslatorPort })`.

- [ ] **Step 1: Failing tests.**
  - `available` → translates on mount and shows the text plus `Dịch bằng Chrome (trên máy)`.
  - `downloadable` → a `dp-btn` `Dịch câu`; clicking it shows `Đang tải gói tiếng Việt…`, then the text.
  - `unavailable` → renders nothing.
  - A rejected `translate` → `Không dịch được`, and the button is offered again.
  - A changed `text` re-translates and never shows the old result.
- [ ] **Step 2–4:** FAIL → implement → PASS. **Step 5:** Commit `feat(ui): translate the finished sentence on the device`.

### Task 7: Clickable words in the panel

**Files:** Modify `src/ui/ResultLine.tsx`, `src/ui/DictationPanel.tsx`, `src/ui/panel.css`. Test in `src/ui/DictationPanel.test.tsx`.

**Interfaces:**
- Consumes `LookupService`, `WordPopup` and `SentenceTranslation`.
- Produces `DictationPanelProps.lookup: LookupService | null`, and on `ResultLine` the props `onLookup?(wordIdx: number): void` and `lookupIdx?: number | null`.

- [ ] **Step 1: Failing tests.**
  - Before finishing, no `dp-word-lookup` button exists.
  - After an all-correct check, and after reveal, every word with letters is a `button.dp-word.dp-word-lookup`.
  - Clicking `something` opens `[data-testid=word-popup]` with that word; clicking another word switches the popup.
  - Escape, a mousedown outside and moving to another sentence each close the popup.
  - In split mode, gaps still dispatch `split`.
  - `lookup: null` → words are not clickable and there is no translation row.
  - With `lang: 'vi'` and a finished sentence, `SentenceTranslation` is shown; with `'en'` it is not.
  - Update the class-audit test so `dp-word-lookup` counts as `dp-word`.
- [ ] **Step 2–4:** FAIL → implement → PASS.
  - The popup is placed inside a `position: relative` wrapper around the result line, under the word.
  - A layout effect clamps its left edge so it stays inside the wrapper.
- [ ] **Step 5:** Commit `feat(ui): look up words of a finished sentence`.

### Task 8: Wire the service into the app

**Files:** Modify `src/app/dictation-app.tsx`. Test in `src/app/dictation-app.test.tsx`.

- [ ] **Step 1: Failing test.**
  - `DictationAppDeps` gains an optional `lookup?: LookupService`; the fake records calls.
  - After an all-correct check, clicking a word in the panel shows the popup and calls `lookup('one')`.
  - `stop()` calls `speech.stop()`.
- [ ] **Step 2–4:** FAIL → implement → PASS. The default service is built in `start()` with:
  - `lang` from the resolved UI language;
  - `lookupWord` over `window.fetch` and `createDictionaryCache()`;
  - `createTranslatorPort(globalThis)` and `createSpeechPort(window)`.
- [ ] **Step 5:** Commit `feat(app): word lookup and sentence translation in practice`.

### Task 9: Checklist and build

- [ ] Update the README checklist:
  - popup contents;
  - UK/US voices;
  - first-use "Dịch câu" download;
  - English UI shows definitions;
  - offline lookup error;
  - nothing clickable before finishing.
- [ ] `npx vitest run`, `npx tsc --noEmit`, `npm run zip`.
- [ ] Commit `docs: manual checklist for word lookup`.
