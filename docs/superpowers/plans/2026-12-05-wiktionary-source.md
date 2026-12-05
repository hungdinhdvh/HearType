# Wiktionary Lookup Source & Real Audio Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace `dictionaryapi.dev` with detailed `vi.wiktionary.org` / `en.wiktionary.org` entries (all senses, examples with translations, collapsible idioms, 1-hop base-word expansion) and play real UK/US pronunciation audio from Wikimedia Commons with `speechSynthesis` fallback.

**Architecture:**
- `src/lookup/wiktionary.ts` parses detached Wiktionary HTML/JSON into a structured `WordInfo` v2 object (never injecting raw HTML into the live DOM).
- `src/lookup/dictionary.ts` orchestrates `vi.wiktionary.org` primary lookup, 1-hop inflected-lemma expansion (`base`), `en.wiktionary.org` pronunciation supplementation and missing-word fallback, backed by `local:dictionary:v2` (`${lang}:${key}`, LRU 200).
- `src/lookup/speech.ts` plays `https://upload.wikimedia.org/...` audio first and falls back to on-device `speechSynthesis` on missing URL or playback/network failure; `src/ui/WordPopup.tsx` renders a fixed header + scrollable multi-sense dictionary body.

**Tech Stack:** WXT 0.21 MV3, Preact 10, TypeScript strict, Vitest 4 + happy-dom 21, `@testing-library/preact`.

**Spec:** `docs/superpowers/specs/2026-12-05-wiktionary-source-design.md`

## Global Constraints

- No new manifest permissions (`permissions` stays `['storage']` in `wxt.config.ts`). No extra runtime npm dependencies.
- Only the clicked word (stripped of punctuation) is sent to `vi.wiktionary.org` / `en.wiktionary.org` (and its audio fetched from `upload.wikimedia.org` on `🔊` click). Sentences and translations never leave the device.
- Never assign `innerHTML` on live DOM elements; parse Wiktionary HTML via detached `DOMParser` into plain JSON fields and render via Preact JSX.
- Only accept audio URLs starting with `https://upload.wikimedia.org/`. Never copy `base` audio onto the surface `WordInfo.audio`.
- Buttons use existing classes only (`dp-btn`, `dp-btn-primary`, `dp-icon-btn`; clickable words keep `dp-word dp-word-lookup`). `src/ui/panel.css` text `font-size` values stay strictly `14px` and `16px`.
- Every UI string goes through `src/i18n/messages.ts` (`en` and `vi`). Verify with `npx vitest run` and `npx tsc --noEmit`.

## Review Focus

1. Rapidly clicking `🔊 UK` then `🔊 US` (or closing the popup) while an `<audio>` element is still starting: pausing the first `<audio>` rejects its `play()` promise; that stale rejection or `error` event must never trigger `speechSynthesis` fallback over the new playback or after `stop()`.
2. Clicking an inflected word (`walked`, `answered`) whose base lemma (`walk`, `answer`) has Wikimedia audio: `WordInfo.audio` must hold only `walked`'s own audio (or `{}`), never `walk`'s audio, so `🔊` never speaks `"walk"` when the heading says `"walked"`.
3. Switching UI language between `vi` and `en`: looking up `"hard"` under `vi` and then under `en` must not serve the cached Vietnamese entry to the English UI (`vi:hard` vs `en:hard`).
4. Multi-language Wiktionary pages (`water` having both `Tiếng Anh` and `Tiếng Hà Lan`, or `English` and `Dutch`) and non-Wikimedia media URLs (e.g. thumbnail images or foreign hosts): parser must stop at the next `<h2>` language section and accept only `https://upload.wikimedia.org/` audio sources.
5. `panel.css` audit (`DictationPanel.test.tsx` C8): scrollable popup styles (`<details>` idioms, examples, base section) must add zero `font-size` declarations outside `14px` and `16px`.

---

### Task 1: Wiktionary HTML/JSON parsers and `WordInfo` v2 schema

**Files:**
- Create: `src/lookup/wiktionary.ts`
- Create: `src/lookup/wiktionary.test.ts`

**Interfaces:**
- Produces:
  - Types: `IpaItem`, `WordAudio`, `SenseExample`, `WordSense`, `WordIdiom`, `PosEntry`, `BaseWordInfo`, `WordInfo` (exact fields per Spec §2)
  - `isWordInfo(v: unknown): v is WordInfo`
  - `interface ParsedWiktionaryPage { ipa: IpaItem[]; audio: WordAudio; entries: PosEntry[]; inflectionOf: string | null }`
  - `parseViWiktionary(html: string): ParsedWiktionaryPage | null` (returns `null` when the page has no `Tiếng Anh` `<h2>` section)
  - `findEnPronunciationSection(tocJson: unknown): string | null` (returns the section `index` of the first `Pronunciation` subsection inside `English`, or `null`)
  - `parseEnPronunciation(html: string): { ipa: IpaItem[]; audio: WordAudio }`
  - `parseEnDefinitions(json: unknown): { entries: PosEntry[]; inflectionOf: string | null } | null`

- [ ] **Step 1: Write the failing tests in `src/lookup/wiktionary.test.ts`**
  - `parseViWiktionary`:
    - Parses a multi-section `Tiếng Anh` page (`hard`-shaped HTML with Gutenberg `#rank` table, `Cách phát âm` US audio `//upload.wikimedia.org/.../En-us-hard.ogg.mp3` + `/ˈhɑːrd/`, `Tính từ` with comparative `headwordNote`, numbered senses with `<dl><dd><i>hard as steel</i> — rắn như thép</dd></dl>`, `<h4>Thành ngữ</h4>` list, `Phó từ`, and `Tham khảo`):
      - drops `#rank` and `Tham khảo`;
      - normalizes `audio.us` to `'https://upload.wikimedia.org/.../En-us-hard.ogg.mp3'`, `audio.uk` is `undefined`;
      - extracts `headwordNote` `'so sánh hơn harder, so sánh nhất hardest'`;
      - extracts sense qualifier `(Từ Mỹ, nghĩa Mỹ)` when `.qualifier-content` is present, clean sense `text` (no `[sửa]` or HTML tags), `examples: [{ text: 'hard as steel', translation: 'rắn như thép' }]`, and `idioms: [{ phrase, meaning }]`.
    - Stops strictly before `<h2 id="Tiếng_Hà_Lan">` on multi-language pages (`water`-shaped HTML) and ignores `<figure>` image URLs on `thumb.wikimedia.org` / `.jpg` and any audio outside `upload.wikimedia.org` (Review Focus #4).
    - Labels UK vs US IPA & audio from `phát âm giọng Anh chuẩn` (`uk`) and `Anh Mỹ thông dụng` / `Hoa Kỳ` / `Mỹ` (`us`), while `Anh, Mỹ` on a single IPA becomes `label: null`.
    - Extracts `inflectionOf: 'answer'` from `.form-of-definition-link a` (`answered`) and `'walk'` from `.use-with-mention .mention a` (`walked`) when all senses are inflectional references; `inflectionOf` is `null` on normal lemma entries.
    - Returns `null` when there is no `Tiếng Anh` section.
  - `findEnPronunciationSection`:
    - Given `tocdata` with `Translingual` (1), `English` (2) → `Etymology 1` (2.1) → `Pronunciation` (index `'4'`), and `Dutch` (3) → `Pronunciation` (index `'9'`), returns `'4'`; returns `null` when `English` has no `Pronunciation`.
  - `parseEnPronunciation`:
    - Extracts `uk` IPA (`/hɑːd/` under `Received Pronunciation`), `us` IPA (`/hɑɹd/` under `General American`), `audio.uk` (under `Southern England` or `En-uk-…mp3`), and `audio.us` (`En-us-…mp3`), preferring `.mp3` `<source>` URLs.
  - `parseEnDefinitions`:
    - Parses `/api/rest_v1/page/definition/podcast` shape (`{ en: [{ partOfSpeech: 'Noun', definitions: [{ definition: '...', parsedExamples: [{ example: '...' }] }] }] }`), stripping HTML links into clean text, keeping English `partOfSpeech` lowercased (`'noun'`, `'verb'`), and detecting `form-of-definition-link` for `inflectionOf`.
  - `isWordInfo`:
    - Accepts valid v2 `WordInfo` (with and without `base`), rejects legacy v1 `{ partsOfSpeech, definitions }` objects and entries with non-`https://upload.wikimedia.org/` audio URLs.

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run src/lookup/wiktionary.test.ts`
Expected: FAIL with module `./wiktionary` not found.

- [ ] **Step 3: Implement `src/lookup/wiktionary.ts`**
  - Parse HTML using `new DOMParser().parseFromString(html, 'text/html')` (detached inert document).
  - Recognized Vietnamese POS headings (case-insensitive prefix/exact match): `Danh từ`, `Động từ`, `Ngoại động từ`, `Nội động từ`, `Trợ động từ`, `Tính từ`, `Phó từ`, `Trạng từ`, `Đại từ`, `Giới từ`, `Liên từ`, `Thán từ`, `Mạo từ`, `Từ hạn định`, `Số từ`, `Danh từ riêng`, `Cụm từ`, `Viết tắt` (skipping `Từ nguyên`, `Tham khảo`, `Từ đảo chữ`, `Từ liên hệ`, `Từ dẫn xuất`, `Từ đồng nghĩa`, `Từ trái nghĩa`, `Xem thêm`, `Chia động từ`).
  - Inside a POS section, `<ol> > <li>` items become `senses` (extracting nested `<dl><dd>` or `<ul><li>` examples before reading the sense's own text; splitting example text on ` — ` or ` - ` when `<i>`/`<b>` marks the English phrase); `<h4>Thành ngữ</h4>` (or `Cụm từ`) followed by `<ul>`/`<ol>`/`<dl>` becomes `idioms`.

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run src/lookup/wiktionary.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/lookup/wiktionary.ts src/lookup/wiktionary.test.ts
git commit -m "feat(lookup): parse vi/en Wiktionary sections, IPA, audio and idioms"
```

---

### Task 2: Wiktionary lookup orchestrator and `dictionary:v2` cache

**Files:**
- Modify: `src/storage/dictionary-cache.ts`
- Modify: `src/storage/dictionary-cache.test.ts`
- Modify: `src/lookup/dictionary.ts`
- Modify: `src/lookup/dictionary.test.ts`
- Modify: `src/app/dictation-app.tsx:306-312`
- Delete: `tests/fixtures/dictionary/does.json`, `tests/fixtures/dictionary/hard.json`, `tests/fixtures/dictionary/tasks.json`, `tests/fixtures/dictionary/water.json`

**Interfaces:**
- Consumes: Task 1 exports from `src/lookup/wiktionary.ts`, `Lang` from `src/i18n`.
- Produces:
  - Re-exports `WordInfo`, `BaseWordInfo`, `PosEntry`, `WordSense`, `SenseExample`, `WordIdiom`, `IpaItem`, `WordAudio`, `isWordInfo` from `src/lookup/dictionary.ts`
  - `DICTIONARY_CACHE_MAX = 200` in `src/storage/dictionary-cache.ts` (stored under `'local:dictionary:v2'`, removing `'local:dictionary:v1'` once on initial load)
  - `trimToken(token: string): string`
  - `lookupKey(token: string): string | null`
  - `lookupCandidates(token: string): string[]`
  - `baseForms(word: string): string[]`
  - `interface LookupDeps { lang: Lang; fetch: (input: string) => Promise<Response>; cache: DictionaryCache }`
  - `lookupWord(token: string, deps: LookupDeps): Promise<WordInfo | 'not-found'>`

- [ ] **Step 1: Write the failing tests in `src/storage/dictionary-cache.test.ts` and `src/lookup/dictionary.test.ts`**
  - `dictionary-cache.test.ts`:
    - Stores under `'local:dictionary:v2'`, removes `'local:dictionary:v1'` on first load, evicts LRU past `DICTIONARY_CACHE_MAX = 200`, and ignores legacy v1 or malformed entries.
  - `dictionary.test.ts`:
    - `lookupCandidates`: `'Hard,'` → `['hard', 'Hard']`; `'Monday'` → `['monday', 'Monday']`; `'I'` → `['I']`; `'water'` → `['water']`; `'—'` → `[]`.
    - `lang: 'vi'` happy path + `en` pronunciation supplement: `vi.wiktionary.org` has `hard` with US audio only → fetches `en.wiktionary.org` `tocdata` + `Pronunciation` section → merges missing `uk` IPA & `audio.uk` without overwriting `vi`'s existing `audio.us`, caches under `'vi:hard'`.
    - `lang: 'vi'` inflected word (`walked` with `inflectionOf: 'walk'`): fetches `walk` on `vi.wiktionary.org`, sets `info.base = { word: 'walk', ... }`, and keeps `info.audio` strictly from `walked` — never copying `walk`'s audio (Review Focus #2).
    - `lang: 'vi'` missing on `vi.wiktionary.org` (`podcast`): falls back to `en.wiktionary.org` (`definition` + `Pronunciation`), returns `sourceLang: 'en'`, `sourceUrl: 'https://en.wiktionary.org/wiki/podcast#English'`.
    - Proper noun retry (`Monday`): `'monday'` has no English entry → retries `'Monday'` and succeeds.
    - Base-form fallback on 404 (`'tasks'` missing on both wikis in fixture → tries `'task'` via `baseForms`, returns `word: 'tasks'`, `entries: []`, `audio: {}`, `base: { word: 'task', ... }`).
    - Language-isolated cache: looking up `'hard'` with `lang: 'vi'` then `lang: 'en'` fetches `en.wiktionary.org` for `'en:hard'` instead of returning `'vi:hard'` (Review Focus #3).
    - Partial failure: `vi.wiktionary.org` succeeds for `'hard'` (missing UK audio), `en.wiktionary.org` throws a network error → resolves with the `vi` `WordInfo` and does **not** call `cache.put`. Primary `vi.wiktionary.org` 500/network error → rejects and does **not** cache.

- [ ] **Step 2: Run tests to verify they fail**

Run: `npx vitest run src/storage/dictionary-cache.test.ts src/lookup/dictionary.test.ts`
Expected: FAIL.

- [ ] **Step 3: Implement `src/storage/dictionary-cache.ts`, `src/lookup/dictionary.ts`, and update `src/app/dictation-app.tsx`**
  - Endpoints:
    - `vi` parse: `https://vi.wiktionary.org/w/api.php?action=parse&page=${encodeURIComponent(w)}&prop=text&redirects=1&format=json&formatversion=2&origin=*`
    - `en` tocdata: `https://en.wiktionary.org/w/api.php?action=parse&page=${encodeURIComponent(w)}&prop=tocdata&redirects=1&format=json&formatversion=2&origin=*`
    - `en` pronunciation section: `https://en.wiktionary.org/w/api.php?action=parse&page=${encodeURIComponent(w)}&section=${idx}&prop=text&redirects=1&format=json&formatversion=2&origin=*`
    - `en` definitions: `https://en.wiktionary.org/api/rest_v1/page/definition/${encodeURIComponent(w)}`
  - MediaWiki `parse` JSON with `{ error: { code: 'missingtitle' | 'invalidtitle' } }` is treated as not-found (like HTTP 404), whereas HTTP 5xx / 429 or network throw rejects.
  - Update `DictationApp.lookupService(lang)` in `src/app/dictation-app.tsx` to pass `lang` into `lookupWord(token, { lang, fetch: (url) => window.fetch(url), cache: parts.cache })`.

- [ ] **Step 4: Run tests to verify they pass**

Run: `npx vitest run src/storage/dictionary-cache.test.ts src/lookup/dictionary.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git rm tests/fixtures/dictionary/*.json
git add src/storage/dictionary-cache.ts src/storage/dictionary-cache.test.ts src/lookup/dictionary.ts src/lookup/dictionary.test.ts src/app/dictation-app.tsx
git commit -m "feat(lookup): look up words on vi/en Wiktionary with v2 cache"
```

---

### Task 3: Real Wikimedia audio playback with `speechSynthesis` fallback

**Files:**
- Modify: `src/lookup/speech.ts`
- Modify: `src/lookup/speech.test.ts`

**Interfaces:**
- Produces:
  - `interface AudioLike { play(): Promise<void>; pause(): void; currentTime: number; addEventListener(type: 'error', cb: () => void, opts?: { once?: boolean }): void }`
  - `interface SpeechPort { canSpeak(accent: Accent): boolean; speak(text: string, accent: Accent, audioUrl?: string): void; stop(): void }`
  - `createSpeechPort(win: { speechSynthesis?: SpeechSynthesis; SpeechSynthesisUtterance?: typeof SpeechSynthesisUtterance; Audio?: new (src?: string) => AudioLike }): SpeechPort`

- [ ] **Step 1: Write the failing tests in `src/lookup/speech.test.ts`**
  - When `audioUrl` (`'https://upload.wikimedia.org/wikipedia/commons/transcoded/7/78/En-us-hard.ogg/En-us-hard.ogg.mp3'`) is passed, `speak('hard', 'us', audioUrl)` constructs `Audio(audioUrl)`, calls `play()`, cancels any prior `speechSynthesis`, and does **not** call `speechSynthesis.speak`.
  - When `audio.play()` rejects (e.g. `NotSupportedError` / network failure) while still the active playback, it falls back to `speechSynthesis.speak` with the selected accent voice.
  - When the `<audio>` element fires `'error'` while still active, it falls back to `speechSynthesis.speak`.
  - `stop()` pauses the active `Audio` (`pause()`, `currentTime = 0`) and cancels `speechSynthesis`.
  - Starting a second `speak` (or calling `stop()`) before the first `audio.play()` promise rejects with `AbortError` does **not** trigger `speechSynthesis` fallback for the cancelled first call (Review Focus #1).
  - Non-`https://upload.wikimedia.org/` `audioUrl` is ignored and falls straight back to `speechSynthesis`.

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run src/lookup/speech.test.ts`
Expected: FAIL.

- [ ] **Step 3: Implement `src/lookup/speech.ts`**
  - Track `let activeAudio: AudioLike | null = null` so `stop()` clears `activeAudio` before calling `pause()`, and both the `'error'` listener and `play().catch(...)` check `if (activeAudio !== audio) return;` before invoking TTS fallback.

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run src/lookup/speech.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/lookup/speech.ts src/lookup/speech.test.ts
git commit -m "feat(lookup): play Wikimedia audio with speechSynthesis fallback"
```

---

### Task 4: Detailed scrollable `WordPopup` UI, i18n and styles

**Files:**
- Modify: `src/i18n/messages.ts`
- Modify: `src/ui/test-utils.ts`
- Modify: `src/ui/WordPopup.tsx`
- Modify: `src/ui/WordPopup.test.tsx`
- Modify: `src/ui/panel.css`
- Test: `src/ui/DictationPanel.test.tsx`, `src/app/dictation-app.test.tsx`

**Interfaces:**
- Consumes: `WordInfo`, `PosEntry` from `src/lookup/dictionary.ts`, `SpeechPort` from `src/lookup/speech.ts`.
- Produces:
  - New i18n key `idiomsCount`: `'Idioms ({n})'` (`en`) / `'Thành ngữ ({n})'` (`vi`).
  - Updated `WordPopup(p: WordPopupProps)` rendering fixed header + scrollable `.dp-popup-body` + attribution footer.

- [ ] **Step 1: Update and add failing tests in `src/ui/WordPopup.test.tsx`**
  - Renders Vietnamese Wiktionary entry (`sourceLang: 'vi'`):
    - Header shows trimmed word, `🔊 UK` / `🔊 US` buttons, `✕` close button, and IPA row `UK /hɑːd/ · US /hɑɹd/`.
    - Enables `🔊 UK` when `info.audio.uk` exists even if `speech.canSpeak('uk')` is `false`; clicking `🔊 UK` calls `speech.speak('hard', 'uk', info.audio.uk)`.
    - Renders all POS blocks (`Tính từ`, `Phó từ`), `headwordNote`, numbered senses, italicized example + translation (`hard as steel — rắn như thép`), and a collapsed `<details>` with summary `'Thành ngữ (1)'` whose body contains the idiom.
    - Does **not** call `translator.availability()` or `translator.translate()` when `sourceLang === 'vi'`.
  - When `lang === 'vi'` and lookup falls back to `sourceLang: 'en'` (`podcast`), shows both Chrome Translator quick meaning (`Nghĩa: …`) AND the English senses below.
  - When `info.base` is present (`walked` → `walk`), renders `[data-testid="popup-base"]` with `→ walk`, `walk`'s IPA, and `walk`'s POS entries.
  - Source link (`[data-testid="popup-source"]`) points to `info.sourceUrl` (or `info.base.sourceUrl` when `info.entries` is empty) and `https://creativecommons.org/licenses/by-sa/3.0/`.
  - Unmounting `WordPopup` calls `service.speech.stop()`.

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run src/ui/WordPopup.test.tsx`
Expected: FAIL.

- [ ] **Step 3: Consult `modern-web-guidance` for scrollable popover/disclosure patterns, then implement `src/i18n/messages.ts`, `src/ui/test-utils.ts`, `src/ui/WordPopup.tsx`, and `src/ui/panel.css`**
  - Update `fakeLookupService` in `src/ui/test-utils.ts` to return a valid v2 `WordInfo`.
  - Keep `.dp-popup-anchor` clamped inside `.dp-result-wrap` (`width: min(360px, 100%)`), `.dp-popup-body` with `max-height: min(320px, 55vh); overflow-y: auto; overscroll-behavior: contain`.
  - Keep every `font-size` in `src/ui/panel.css` strictly `14px` or `16px` (Review Focus #5).

- [ ] **Step 4: Run UI and full test suites to verify they pass**

Run: `npx vitest run && npx tsc --noEmit`
Expected: PASS (all unit/UI/app tests including C8 font-size audit, 0 TypeScript errors).

- [ ] **Step 5: Commit**

```bash
git add src/i18n/messages.ts src/ui/test-utils.ts src/ui/WordPopup.tsx src/ui/WordPopup.test.tsx src/ui/panel.css
git commit -m "feat(ui): render detailed Wiktionary senses, examples, idioms and base entry"
```

---

### Task 5: Documentation update and release verification

**Files:**
- Modify: `README.md`

- [ ] **Step 1: Update `README.md`**
  - Replace mentions of `dictionaryapi.dev` with `vi.wiktionary.org` / `en.wiktionary.org` and Wikimedia Commons audio (keeping CC BY-SA 3.0 attribution note).
  - Update the manual verification checklist for word lookup:
    - detailed Vietnamese senses, examples and collapsible `Thành ngữ` from `vi.wiktionary.org`;
    - real UK/US audio playback with fallback to device voice;
    - inflected word (`walked` / `answered`) showing `→` base entry while speaking the clicked word;
    - modern word missing on `vi.wiktionary.org` (`podcast`) falling back to `en.wiktionary.org` + Chrome Translator meaning;
    - English UI showing `en.wiktionary.org` entries without calling Translator.

- [ ] **Step 2: Run full verification**

Run: `npx vitest run && npx tsc --noEmit && npm run zip`
Expected: All unit/UI tests PASS, 0 TypeScript errors, `.output/dictation-practice-0.1.0-chrome.zip` built cleanly, `.output/chrome-mv3/manifest.json` `permissions` is `["storage"]` with no extra `host_permissions`.

- [ ] **Step 3: Commit**

```bash
git add README.md
git commit -m "docs: update README and manual checklist for Wiktionary lookup"
```
