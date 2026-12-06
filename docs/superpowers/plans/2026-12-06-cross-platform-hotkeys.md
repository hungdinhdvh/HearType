# Cross-Platform Keyboard Shortcuts Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Expand the dictation keyboard shortcuts across macOS, Windows, and Linux so learners can replay, play/pause mid-sentence, seek ±2s, hint, reveal, step playback speed, check, and switch sentences hands-free, with OS-appropriate shortcut labels (`⌥` / `⌃` on Mac, `Alt` / `Ctrl` on Windows and Linux).

**Architecture:** `src/session/hotkeys.ts` stays a pure state machine + DOM capture installer, extended with `detectPlatform`, `shortcutLabels`, 10 `Alt + KeyboardEvent.code` chords, `e.repeat` filtering, and hardened lone-`Control` cancellation. `SentencePlayer` gains `stepSeek`, `reducer` guards `hint` and `reveal` when nothing is hidden, `DictationApp` wires the new commands, and `DictationPanel` / `SentenceBar` / `MenuButton` render OS-aware tooltips plus an inline expandable shortcut reference.

**Tech Stack:** WXT 0.21 MV3, Preact 10, TypeScript strict, Vitest 4 + happy-dom 21, `@testing-library/preact`.

**Spec:** `docs/superpowers/specs/2026-12-06-cross-platform-hotkeys-design.md`

## Global Constraints

- Two text sizes only in `src/ui/panel.css`: `14px` for UI text and `16px` for learner text (input and result line); icon-only sizes must keep `/* icon */`.
- Every `<button>` inside `DictationPanel` must use one of the allowed C7 classes (`dp-btn`, `dp-icon-btn`, `dp-tab`, `dp-word`, `dp-gap`, `dp-menu-item`).
- Do not render capitalized `Nghe lại` or `Bỏ qua` (existing `DictationPanel.test.tsx` asserts the legacy Replay/Skip UI is absent; action descriptions in shortcut help stay lowercase like `nghe lại`).
- Every UI string goes through `src/i18n/messages.ts` with matching keys and `{placeholders}` in `en` and `vi`.
- Verification commands: `npx vitest run` and `npx tsc --noEmit`.

## Review Focus

1. Holding a non-repeating `Option` chord on macOS (e.g. `⌥+K` with `e.key: '˚'`, `e.code: 'KeyK'`, `repeat: true`) inside `<textarea>`. Expected: first `keydown` emits `'togglePlay'`; repeated `keydown` events emit `command: null` with `preventDefault: true` so `˚` never enters `<textarea>`.
2. Pressing `⌥+J` / `Alt+J` (`seekBack`) right after a sentence auto-paused at `stopPoint` (`endMs + TAIL_MS`). Expected: base clamps to `audibleEnd` (`endMs`) before subtracting `2000ms`, seeks to `endMs - 2000`, plays immediately at the active rate, and stops again at `stopPoint`.
3. Switching input source via `⌃+Space` on macOS/Linux where the OS consumes `Space` and triggers `compositionstart` or `visibilitychange` before `Control` `keyup`. Expected: `ctrlPending` resets and releasing `Control` does not replay.
4. Pressing `Alt+Shift+…` (Windows layout switch) or `⌘+⌥+J` (macOS Chrome DevTools) during practice. Expected: `command: null` and `preventDefault: false` so browser/OS shortcuts work unimpeded.
5. Clicking the `Phím tắt ▾` (`Shortcuts ▾`) button at the bottom of the Dictation tab and then pressing `Enter`. Expected: the button uses `dp-btn`, opens the 2-column shortcut list, and returns focus to `<textarea>` so `Enter` checks the answer instead of re-toggling the list.

---

### Task 1: Platform detection, shortcut formatting, and expanded hotkey machine

**Files:**
- Modify: `src/session/hotkeys.ts`
- Test: `src/session/hotkeys.test.ts`

**Interfaces:**
- Produces:
  - `export type Platform = 'mac' | 'other'`
  - `export interface PlatformNav { userAgentData?: { platform?: string }; platform?: string; userAgent?: string }`
  - `export type HotkeyCommand = 'enter' | 'replay' | 'togglePlay' | 'seekBack' | 'seekForward' | 'prev' | 'next' | 'hint' | 'reveal' | 'rateDown' | 'rateUp'`
  - `export interface ShortcutLabels { ctrl: string; replay: string; replayCombo: string; togglePlay: string; seekBack: string; seekForward: string; prev: string; next: string; hint: string; reveal: string; rateDown: string; rateUp: string; enter: string }`
  - `export function detectPlatform(nav?: PlatformNav): Platform`
  - `export function shortcutLabels(platform: Platform): ShortcutLabels`

- [ ] **Step 1: Write failing tests in `src/session/hotkeys.test.ts`**

Add unit tests covering:
- `detectPlatform`: returns `'mac'` for `{ userAgentData: { platform: 'macOS' } }`, `{ platform: 'MacIntel' }`, `{ userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0)' }`; returns `'other'` for `{ platform: 'Win32' }`, `{ platform: 'Linux x86_64' }`, and `{}`.
- `shortcutLabels('mac')` vs `shortcutLabels('other')`:
  - `'mac'`: `ctrl: '⌃'`, `replayCombo: '⌃ / ⌥+R'`, `replay: '⌥+R'`, `togglePlay: '⌥+K'`, `seekBack: '⌥+J'`, `seekForward: '⌥+L'`, `prev: '⌥+,'`, `next: '⌥+.'`, `hint: '⌥+H'`, `reveal: '⌥+S'`, `rateDown: '⌥+['`, `rateUp: '⌥+]'`, `enter: 'Enter'`.
  - `'other'`: `ctrl: 'Ctrl'`, `replayCombo: 'Ctrl / Alt+R'`, `replay: 'Alt+R'`, `togglePlay: 'Alt+K'`, `seekBack: 'Alt+J'`, `seekForward: 'Alt+L'`, `prev: 'Alt+,'`, `next: 'Alt+.'`, `hint: 'Alt+H'`, `reveal: 'Alt+S'`, `rateDown: 'Alt+['`, `rateUp: 'Alt+]'`, `enter: 'Enter'`.
- All 10 `Alt + code` chords with macOS-transformed `e.key` values (`®`/`KeyR` → `'replay'`, `˚`/`KeyK` → `'togglePlay'`, `∆`/`KeyJ` → `'seekBack'`, `¬`/`KeyL` → `'seekForward'`, `≤`/`Comma` → `'prev'`, `≥`/`Period` → `'next'`, `˙`/`KeyH` → `'hint'`, `ß`/`KeyS` → `'reveal'`, `“`/`BracketLeft` → `'rateDown'`, `‘`/`BracketRight` → `'rateUp'`), all with `preventDefault: true`.
- Rejects `Alt` chords when `shiftKey`, `ctrlKey`, or `metaKey` is set (`preventDefault: false`, `command: null` — Review Focus #4), or while `isComposing` / `keyCode === 229`.
- `e.repeat` handling (Review Focus #1):
  - Non-repeating (`Enter`, `KeyR`, `KeyK`, `KeyS`, `BracketLeft`, `BracketRight`): with `repeat: true`, returns `{ command: null, preventDefault: true, stopPropagation: ... }`.
  - Repeating (`KeyJ`, `KeyL`, `Comma`, `Period`, `KeyH`): with `repeat: true`, still emits the command with `preventDefault: true`.
- `Enter` in `PANEL` rejects `ctrlKey`, `altKey`, `metaKey`, `shiftKey` (`command: null`).
- Lone `Control` rejects `Control` `keydown` when `altKey`, `metaKey`, or `shiftKey` is already held; in `installHotkeys`, dispatching `compositionstart` on `input` or `visibilitychange` on `document` between `Control` `keydown` and `keyup` cancels replay (Review Focus #3), and uninstalling removes those listeners.

- [ ] **Step 2: Run tests to verify they fail**

Run: `npx vitest run src/session/hotkeys.test.ts`
Expected: FAIL (`detectPlatform` / `shortcutLabels` missing and new chord assertions failing).

- [ ] **Step 3: Implement platform helpers, expanded chords, repeat rules, and reset listeners in `src/session/hotkeys.ts`**

- Implement `detectPlatform(nav = typeof navigator !== 'undefined' ? (navigator as PlatformNav) : undefined): Platform` checking `nav?.userAgentData?.platform || nav?.platform || nav?.userAgent || ''` against `/mac|iphone|ipad|ipod/i`.
- Implement `shortcutLabels(platform: Platform): ShortcutLabels` using prefix `⌥+` / `⌃` for `'mac'` and `Alt+` / `Ctrl` for `'other'`.
- Map `Alt` `e.code` table (`ALT_CHORDS: Record<string, { command: HotkeyCommand; allowRepeat: boolean }>`), checking `e.altKey && !e.ctrlKey && !e.metaKey && !e.shiftKey && !e.isComposing && e.keyCode !== 229`. Always return `preventDefault: true` on match; set `command: null` when `e.repeat && !entry.allowRepeat`.
- Update `Enter` check in `inPanelInput` to require `!e.shiftKey && !e.ctrlKey && !e.altKey && !e.metaKey && !e.isComposing && e.keyCode !== 229`, returning `preventDefault: true` and `command: e.repeat ? null : 'enter'`.
- Guard `Control` `keydown` with `!e.altKey && !e.metaKey && !e.shiftKey`.
- In `installHotkeys`, register `onReset` on `win.addEventListener('compositionstart', onReset, true)` and `win.document.addEventListener('visibilitychange', onReset)`, and remove both in the cleanup function.

- [ ] **Step 4: Run tests to verify they pass**

Run: `npx vitest run src/session/hotkeys.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/session/hotkeys.ts src/session/hotkeys.test.ts
git commit -m "feat(hotkeys): add cross-platform chords, repeat guards and OS labels"
```

---

### Task 2: Guard `hint`/`reveal`, add `SentencePlayer.stepSeek`, and wire commands in `DictationApp`

**Files:**
- Modify: `src/session/reducer.ts:132-145`
- Modify: `src/player/sentence-player.ts:127-140`
- Modify: `src/app/dictation-app.tsx:13-23,448-470`
- Test: `src/session/reducer.test.ts`, `src/player/sentence-player.test.ts`, `src/app/dictation-app.test.tsx`

**Interfaces:**
- Consumes: `HotkeyCommand` from `src/session/hotkeys.ts`, `PLAYBACK_RATES` from `src/storage/schema.ts`.
- Produces:
  - `export const SEEK_STEP_MS = 2000` in `src/player/sentence-player.ts`
  - `SentencePlayer.stepSeek(range: PlayRange, deltaMs: number): void` in `src/player/sentence-player.ts`

- [ ] **Step 1: Write failing tests across `reducer.test.ts`, `sentence-player.test.ts`, and `dictation-app.test.tsx`**

- In `src/session/reducer.test.ts`:
  - `hint does nothing once the answer is shown or all words are right`: after `{ type: 'reveal' }`, `reduce(state, { type: 'hint' })` returns `{ state, effects: [] }` with `state.hints` still `{}`; after an all-correct check, `{ type: 'hint' }` returns unchanged `state`.
  - `reveal does nothing once already revealed or all words are right`: after `{ type: 'reveal' }`, a second `{ type: 'reveal' }` returns `{ state, effects: [] }` (`r.state === s`); after an all-correct check, `{ type: 'reveal' }` returns `{ state: s, effects: [] }` with `answerShown: false` and `status: 'done'`.
- In `src/player/sentence-player.test.ts` (`describe('SentencePlayer: stepSeek', ...)`):
  - `rewinds 2s from audibleEnd and plays to stopPoint when paused after finishing the sentence (Review Focus #2)`: for `S = { startMs: 1000, endMs: 5000 }`, set `port.t = 5000 + TAIL_MS`, `port.paused = true`, `player.setRate(0.8)`, call `player.stepSeek(S, -2000)` → `port.seekMs` called with `3000`, `port.setPlaybackRate` called with `0.8`, `port.play` called, and `port.frameAt(5000 + TAIL_MS)` calls `port.pause`.
  - `steps forward mid-sentence and still stops before a back-to-back neighbour`: for `B = { startMs: 1000, endMs: 6000, notAfterMs: 6000 }`, `port.t = 1500`, `player.stepSeek(B, 2000)` → `port.seekMs(3500)`, `port.play()`, stops at `6000 - END_GUARD_MS`.
  - `replays from cuePoint when rewinding reaches or passes startMs`: `port.t = 2200`, `player.stepSeek({ startMs: 1000, endMs: 5000 }, -2000)` → `port.seekMs(1000 - LEAD_IN_MS)` and `port.play()`.
  - `seeks to audibleEnd and pauses without watching frames when stepping forward reaches the end`: `port.t = 4000`, `player.stepSeek({ startMs: 1000, endMs: 5000 }, 2000)` → `port.seekMs(5000)`, `port.pause()`, `player.active === false`.
  - `does nothing while an ad is showing`: `port.ad = true`, `player.stepSeek({ startMs: 1000, endMs: 5000 }, -2000)` → neither `seekMs` nor `play` nor `pause` called.
- In `src/app/dictation-app.test.tsx`:
  - `drives play/pause, ±2s seek, hint, reveal, replay and speed stepping from keyboard shortcuts`: start app on `JSON3` (sentence 1 is `1000–3000ms`), dispatch `Alt+K` (`togglePlay` → `port.play`), `Alt+K` again (`port.pause`), `Alt+L` (`seekForward` → seeks to `3000` and pauses at end of 2s sentence, or on a 5s sentence seeks `+2000` and plays), `Alt+J` (`seekBack`), `Alt+R` (`replay` → seeks `900` and plays), `Alt+H` (`hint` → reveals `'O***'` in result line), `Alt+S` (`reveal` → shows `'One two three.'`), `Alt+[` (`rateDown` from `1` → `0.9`, updates `port.setPlaybackRate(0.9)` and `bridge.setRate(0.9)`), `Alt+]` (`rateUp` → `1`), and clamps `Alt+[` at `0.25` and `Alt+]` at `2`.
  - `ignores new hotkeys while the resume prompt is open`: with saved progress at sentence 2 (`resume` visible), pressing `Alt+K`, `Alt+S`, `Alt+[` does not play, reveal, or change rate.

- [ ] **Step 2: Run tests to verify they fail**

Run: `npx vitest run src/session/reducer.test.ts src/player/sentence-player.test.ts src/app/dictation-app.test.tsx`
Expected: FAIL (`stepSeek` missing and new hotkey commands unhandled).

- [ ] **Step 3: Implement reducer guards, `stepSeek`, and `DictationApp.onCommand` wiring**

- In `src/session/reducer.ts`: add `const isRevealedOrRight = (s: SessionState) => s.answerShown || s.lastCheck?.allCorrect === true;` and return `unchanged(s)` at the top of both `case 'hint':` and `case 'reveal':` when true.
- In `src/player/sentence-player.ts`: export `SEEK_STEP_MS = 2000` and add `stepSeek(range: PlayRange, deltaMs: number): void`:
  - Return immediately if `this.port.isAdShowing()`.
  - Compute `end = audibleEnd(range)`, `base = Math.min(Math.max(this.port.currentTimeMs(), range.startMs), end)`, `target = Math.min(Math.max(base + deltaMs, range.startMs), end)`.
  - If `target >= end`: `this.cancel()`, `this.port.seekMs(end)`, `this.port.pause()`, return.
  - If `target <= range.startMs`: `this.play(range)`, return.
  - Otherwise: `this.cancel()`, `this.range = copy(range)`, `this.port.seekMs(target)`, `this.port.setPlaybackRate(this.rate)`, `this.port.play()`, `this.stopFrames = this.port.onFrame(() => this.onFrame())`.
- In `src/app/dictation-app.tsx`:
  - Import `SEEK_STEP_MS` from `../player/sentence-player` and `PLAYBACK_RATES` from `../storage/schema`.
  - Add `stepRate(p: Practice, delta: -1 | 1): void` guarded by `if (!p.state || p.resume) return;`: locate `PLAYBACK_RATES.indexOf(p.settings.playbackRate)`, clamp `idx + delta` to `[0, PLAYBACK_RATES.length - 1]`, and if `next !== p.settings.playbackRate` call `void this.setRate(p, next)`.
  - Extend `onCommand(p, c)` (guarded by `if (!p.state || p.resume) return;`):
    - `'replay'` → `this.replay(p)`
    - `'togglePlay'` → `this.togglePlay(p)`
    - `'seekBack'` → `this.player.stepSeek(currentRange(p.state), -SEEK_STEP_MS)`
    - `'seekForward'` → `this.player.stepSeek(currentRange(p.state), SEEK_STEP_MS)`
    - `'rateDown'` → `this.stepRate(p, -1)`
    - `'rateUp'` → `this.stepRate(p, 1)`
    - `'enter' | 'prev' | 'next' | 'hint' | 'reveal'` → `this.dispatch(p, { type: c })`

- [ ] **Step 4: Run tests to verify they pass**

Run: `npx vitest run src/session/reducer.test.ts src/player/sentence-player.test.ts src/app/dictation-app.test.tsx`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/session/reducer.ts src/session/reducer.test.ts src/player/sentence-player.ts src/player/sentence-player.test.ts src/app/dictation-app.tsx src/app/dictation-app.test.tsx
git commit -m "feat(player,session): wire seek step, speed step and guarded hint/reveal hotkeys"
```

---

### Task 3: OS-aware tooltips and expandable shortcut cheat sheet in UI

**Files:**
- Modify: `src/i18n/messages.ts`
- Modify: `src/ui/MenuButton.tsx`
- Modify: `src/ui/SentenceBar.tsx`
- Modify: `src/ui/DictationPanel.tsx`
- Modify: `src/ui/panel.css`
- Test: `src/ui/MenuButton.test.tsx`, `src/ui/SentenceBar.test.tsx`, `src/ui/DictationPanel.test.tsx`, `src/i18n/i18n.test.ts`

**Interfaces:**
- Consumes: `Platform`, `detectPlatform`, `shortcutLabels` from `src/session/hotkeys.ts`.
- Produces:
  - `MenuButtonProps.title?: string` in `src/ui/MenuButton.tsx` (defaults to `p.label`)
  - `SentenceBarProps.shortcuts?: { togglePlay: string; rateDown: string; rateUp: string }` in `src/ui/SentenceBar.tsx`
  - `DictationPanelProps.platform?: Platform` in `src/ui/DictationPanel.tsx` (defaults to `detectPlatform()`)

- [ ] **Step 1: Write failing tests in `MenuButton.test.tsx`, `SentenceBar.test.tsx`, and `DictationPanel.test.tsx`**

- In `src/ui/MenuButton.test.tsx`:
  - `uses a custom title when given while keeping label as aria-label`: `<MenuButton label="Speed" title="Speed (⌥+[ / ⌥+])" ... />` → `getByLabelText('Speed').getAttribute('title') === 'Speed (⌥+[ / ⌥+])'`.
- In `src/ui/SentenceBar.test.tsx`:
  - `includes play/pause and speed shortcuts in button titles when provided`: render with `shortcuts={{ togglePlay: '⌥+K', rateDown: '⌥+[', rateUp: '⌥+]' }}` → play button `title` is `'Play the sentence (⌥+K)'`, after `clock.tick(6000, true)` pause button `title` is `'Pause (⌥+K)'`, speed button `title` is `'Speed (⌥+[ / ⌥+])'` while `aria-label` stays `'Speed'`.
- In `src/ui/DictationPanel.test.tsx`:
  - `renders macOS shortcut symbols (⌥ / ⌃) in tooltips, summary line and expandable list`: render with `platform: 'mac'` → verify `title` on `←` (`'Câu trước (⌥+,)'`), `→` (`'Câu sau (⌥+.)'`), `▶` (`'Phát câu (⌥+K)'`), `1x ▾` (`'Tốc độ (⌥+[ / ⌥+])'`), `Kiểm tra` (`'Enter'`), `Gợi ý 1 chữ` (`'⌥+H'`), `Xem đáp án` (`'⌥+S'`); summary contains `'⌃ / ⌥+R: nghe lại · ⌥+K: phát/dừng · Enter: kiểm tra'`; `queryByTestId('shortcuts-list')` is `null`.
  - `renders Windows/Linux shortcut labels (Alt / Ctrl) when platform is other`: render with `platform: 'other'` → verify `title` on `←` (`'Câu trước (Alt+,)'`), `▶` (`'Phát câu (Alt+K)'`), `1x ▾` (`'Tốc độ (Alt+[ / Alt+])'`), `Gợi ý 1 chữ` (`'Alt+H'`), `Xem đáp án` (`'Alt+S'`), and summary `'Ctrl / Alt+R: nghe lại · Alt+K: phát/dừng · Enter: kiểm tra'`.
  - `toggles the full 8-item shortcut list and returns focus to the answer box (Review Focus #5)`: render with `platform: 'mac'`, click `getByTestId('shortcuts-toggle')` → `shortcuts-toggle` has `aria-expanded="true"` and `classList.contains('dp-btn')`, `getByTestId('shortcuts-list').querySelectorAll('dt')` has length `8` (`⌃ / ⌥+R`, `⌥+K`, `⌥+J / ⌥+L`, `Enter`, `⌥+H`, `⌥+S`, `⌥+, / ⌥+.`, `⌥+[ / ⌥+]`), `document.activeElement` is the `<textarea>`, and C7 allowed-button check still passes while open; clicking `shortcuts-toggle` again closes the list.

- [ ] **Step 2: Run tests to verify they fail**

Run: `npx vitest run src/ui/MenuButton.test.tsx src/ui/SentenceBar.test.tsx src/ui/DictationPanel.test.tsx src/i18n/i18n.test.ts`
Expected: FAIL.

- [ ] **Step 3: Implement i18n copy, `MenuButton.title`, `SentenceBar.shortcuts`, `DictationPanel` shortcut UI, and CSS**

- In `src/i18n/messages.ts`: replace `hotkeyHelp` with:
  - `hotkeySummary`: EN `'{replay}: replay · {togglePlay}: play/pause · Enter: check'` | VI `'{replay}: nghe lại · {togglePlay}: phát/dừng · Enter: kiểm tra'`
  - `shortcutsButton`: EN `'Shortcuts'` | VI `'Phím tắt'`
  - `hkReplay`: EN `'replay sentence'` | VI `'nghe lại câu'`
  - `hkTogglePlay`: EN `'play / pause'` | VI `'phát / tạm dừng'`
  - `hkSeek`: EN `'back / forward 2s'` | VI `'tua lùi / tiến 2 giây'`
  - `hkEnter`: EN `'check / next sentence'` | VI `'kiểm tra / câu sau'`
  - `hkHint`: EN `'hint 1 letter'` | VI `'gợi ý 1 chữ'`
  - `hkReveal`: EN `'show answer'` | VI `'xem đáp án'`
  - `hkPrevNext`: EN `'previous / next sentence'` | VI `'câu trước / câu sau'`
  - `hkRate`: EN `'slower / faster'` | VI `'giảm / tăng tốc độ'`
- In `src/ui/MenuButton.tsx`: add optional `title?: string` to `MenuButtonProps` and set `title={p.title ?? p.label}` on the trigger `<button>`.
- In `src/ui/SentenceBar.tsx`: add optional `shortcuts?: { togglePlay: string; rateDown: string; rateUp: string }`; set play button `title={p.shortcuts ? `${label} (${p.shortcuts.togglePlay})` : label}` and pass `title={p.shortcuts ? `${p.t('speed')} (${p.shortcuts.rateDown} / ${p.shortcuts.rateUp})` : p.t('speed')}` to `MenuButton`.
- In `src/ui/DictationPanel.tsx`:
  - Add `platform?: Platform` to `DictationPanelProps` and `[shortcutsOpen, setShortcutsOpen] = useState(false)`.
  - Compute `keys = shortcutLabels(p.platform ?? detectPlatform())`.
  - Set `title` on `←` (`${t('previous')} (${keys.prev})`), `→` (`${t('next')} (${keys.next})`), `Hint` (`keys.hint`), `Reveal` (`keys.reveal`), and pass `shortcuts={{ togglePlay: keys.togglePlay, rateDown: keys.rateDown, rateUp: keys.rateUp }}` to `SentenceBar`.
  - Render `<div class="dp-help-row">` containing `<p class="dp-help">{t('hotkeySummary', { replay: keys.replayCombo, togglePlay: keys.togglePlay })}</p>` and `<button type="button" class="dp-btn" data-testid="shortcuts-toggle" aria-expanded={shortcutsOpen} onClick={() => setShortcutsOpen((o) => !o)}>{t('shortcutsButton')}<span class="dp-caret" aria-hidden="true">{shortcutsOpen ? '▴' : '▾'}</span></button>`.
  - When `shortcutsOpen` is `true`, render `<dl class="dp-shortcuts" data-testid="shortcuts-list">` with the 8 `<div class="dp-shortcut-item"><dt>…</dt><dd>…</dd></div>` pairs in spec order.
- In `src/ui/panel.css`: style `.dp-help-row` (flex wrap, space-between, align-items center, gap `8px`, `margin-top: 8px`; reset `.dp-help-row .dp-help { margin: 0; }`), `.dp-shortcuts` (2-column CSS grid `grid-template-columns: repeat(auto-fit, minmax(210px, 1fr))`, gap `4px 16px`, `margin: 8px 0 0`, `padding: 8px 10px`, `border-radius: 8px`, `background: var(--dp-surface)`), and `.dp-shortcut-item` (flex baseline gap `6px`, `<dt>` `font-weight: 500`, `<dd>` `margin: 0; color: var(--dp-text-2)`), without introducing any font size outside `14px` / `16px`.

- [ ] **Step 4: Run full test suite and typecheck**

Run: `npx vitest run && npx tsc --noEmit`
Expected: All test files PASS and `tsc --noEmit` exits 0.

- [ ] **Step 5: Commit**

```bash
git add src/i18n/messages.ts src/ui/MenuButton.tsx src/ui/MenuButton.test.tsx src/ui/SentenceBar.tsx src/ui/SentenceBar.test.tsx src/ui/DictationPanel.tsx src/ui/DictationPanel.test.tsx src/ui/panel.css
git commit -m "feat(ui): display OS-aware shortcut tooltips and expandable cheat sheet"
```
