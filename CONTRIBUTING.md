# Contributing to HearType

Thank you for helping improve **HearType**! Below are the development workflow, caption fixture capture guide, and manual QA checklist used before cutting a release.

## Development Workflow

1. Requires **Node.js 20+** and **npm**.
2. Run `npm install` (automatically runs `wxt prepare`).
3. Run `npm test` and `npm run typecheck` before opening a pull request — all unit and UI tests must pass with zero TypeScript errors.
4. Run `npm run build` and load `.output/chrome-mv3` via `chrome://extensions` → **Load unpacked** to verify changes on live YouTube pages.

Debugging caption interception: the page-world request wrapper runs silently. To verify interception on YouTube, open Chrome DevTools → **Network** tab and filter by `timedtext`.

---

## Updating Caption Fixtures (`tests/fixtures/captions/`)

Sentence-segmentation tests run against real YouTube caption payloads stored in `tests/fixtures/captions/`. See `tests/fixtures/captions/README.md` for source videos and segmentation notes.

If YouTube changes its `json3` caption format and fixtures need refreshing:

1. Open the target video in a normal Chrome window (not automated Playwright Chromium, as YouTube may return empty caption responses to automated browsers).
2. Open DevTools → **Network** tab, filter by `timedtext`, and toggle **CC** on the YouTube player.
3. Locate the request containing `fmt=json3` (ignore requests with `tlang=`), copy the JSON response, and save it to `tests/fixtures/captions/<videoId>.<manual|asr>.json`.
4. Trim events down to `tStartMs`, `dDurationMs`, `aAppend`, and `segs[].{utf8, tOffsetMs}` to keep fixtures compact, register the file in `tests/fixtures/captions/index.ts`, and run `npm test`.

---

## Manual QA Checklist (Pre-Release)

Verify against a fresh `npm run build` in Chrome before tagging a release:

### Video Types
- [ ] Manual English captions (e.g., TED talk): splits cleanly at sentence punctuation, shows "Manual captions" badge.
- [ ] Auto-generated captions only: shows "Auto-generated captions ⓘ" tooltip warning; sentences have natural length and capitalized starts.
- [ ] Two-speaker conversations (both ASR and manual captions without speaker markers): no sentence merges lines from two different speakers; short replies ("Great.", "Hi Becca.") stand as separate sentences.
- [ ] Long sentences with commas (>12 words or >6s): split cleanly at commas (≥3 words per clause); long sentences without commas stay intact.
- [ ] Videos without English captions: panel shows "This video has no English captions" without an answer input.
- [ ] Pre-roll / mid-roll ads: clicking "Dictation" during an ad does not skip or pause the ad; once the ad finishes, captions load and playback pauses at the start of sentence 1.
- [ ] Videos with original English audio and auto-dubbed tracks: no false "not spoken in English" warning.

### Practice Flow
- [ ] "✎ Dictation" button sits first in YouTube's action row (before 👍), aligned cleanly across narrow window widths and SPA navigation (recommended videos, Back/Forward).
- [ ] Opening the panel opens the Dictation tab, pauses at sentence `1 / N`, and hides YouTube's on-video CC overlay.
- [ ] Sentence play bar: ▶ plays and auto-pauses at sentence end; ⏸ pauses mid-sentence and resumes; scrubbing stays bounded and auto-stops at sentence end.
- [ ] Replay (`Ctrl` / `Alt+R`) replays from sentence start; `Enter` grades word-by-word (green = right, first mistake = red with punctuation, subsequent mistakes = `***`).
- [ ] Navigation (`←` / `→`, `Alt+,` / `Alt+.`, and `[ n ] / N` jump input) moves accurately and auto-plays the target sentence.
- [ ] 1-letter Hint (`Alt+H`), Show Answer (`Alt+S`), click-to-skip word, and `⋯` Merge / Split sentence actions behave cleanly.
- [ ] "Full transcript" tab scrolls independently without scrolling the YouTube page, highlights the active sentence, shows green/grey ✓ status, and jumps to any clicked row.
- [ ] Playback speed menu (`0.25×`–`2×`, including `0.6×`–`1.4×`) persists across videos and restores YouTube's original speed upon exiting dictation.
- [ ] Typing `k`, `f`, `m`, `j`, `l`, `Space` inside the answer box never triggers YouTube player hotkeys; typing in YouTube's search/comments never triggers HearType hotkeys.
- [ ] Vietnamese IME (Telex/VNI) composition displays a helpful notice and ignores `Enter` while composing diacritics.

### Word Lookup & Sentence Translation
- [ ] Words become clickable (dotted underline) only after completing or revealing the sentence; numbers and dashes (`42`, `—`) are not clickable.
- [ ] Word popup stays bounded inside the panel, displays IPA, `🔊 UK` / `🔊 US` audio buttons (Wikimedia Commons human audio with natural local TTS fallback), parts of speech, definitions, examples, collapsible Idioms, and root-word resolution for inflected forms.
- [ ] On-device Chrome Translator translates sentences locally when UI language is Vietnamese, and makes zero translation calls when UI language is English.
- [ ] Network tab confirms zero requests contain full subtitle sentences; requests only go to `wiktionary.org` / `upload.wikimedia.org` upon word/audio clicks.

### Layout, Progress & Toolbar Popup
- [ ] Side-column / Below-video toggle (`⇄`), Theater Mode, single-column narrow viewport, Fullscreen hide/restore, and YouTube Light/Dark theme switching all adapt smoothly.
- [ ] Reloading a partially completed video offers "Resume from sentence N?" vs "Start over", restores original CC off/on state on exit or tab close, and lists practiced videos in the toolbar popup with completion %, first-try accuracy, one-click resume, and delete.
