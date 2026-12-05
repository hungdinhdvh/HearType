# Panel Tabs (Dictation / Full transcript) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the panel's sentence list / replay buttons with two tabs (Dictation, Full transcript), a `← n / N →` navigator and a per-sentence play bar.

**Architecture:** The session reducer loses the "skipped" status and gains a plain `next` action. `SentencePlayer` learns to resume, pause and seek inside a sentence; the panel reads the video clock every animation frame through a small `PlaybackClock` port. `DictationPanel` keeps the open tab in local state (never persisted) and renders `SentenceBar` and `Transcript` as new components.

**Tech Stack:** Preact, TypeScript, WXT, Vitest + @testing-library/preact (happy-dom).

**Spec:** [2026-12-05-panel-tabs-design.md](../specs/2026-12-05-panel-tabs-design.md) (amends [2026-12-05-youtube-dictation-extension-design.md](../specs/2026-12-05-youtube-dictation-extension-design.md) 5.5–5.7).

## Global Constraints

- Sentence playback keeps spec 5.6: start `LEAD_IN_MS` = 100 ms early, stop at `endMs + TAIL_MS` (200 ms), wait out ads, step aside on a user seek (`USER_JUMP_TOLERANCE_MS`).
- Speeds: exactly 0.5×, 0.75×, 1× (`PlaybackRate`), via a native `<select>`.
- Tab labels via i18n — en: "Dictation" / "Full transcript"; vi: "Luyện chép" / "Toàn bộ lời thoại".
- The open tab is not saved; every practice opens on Dictation.
- Opening Full transcript scrolls only the transcript box, never the page (no `scrollIntoView`).
- Statuses after this change: `attempted | done | revealed` (no migration: unreleased).
- No commits during this work (user instruction).

## Review Focus

1. A 3000-sentence video: Full transcript renders every row; switching tabs must not freeze → test renders 3000 rows (Task 3).
2. ▶ after the sentence finished replays from the start, ▶ mid-sentence continues → player tests (Task 2).
3. Seeking while playing keeps the end-of-sentence stop; seeking while paused does not start playback → player tests (Task 2).
4. Video outside the sentence (learner used YouTube's seek bar) → bar clamps to 0 or full (Task 3, `barPosition`).
5. Picking a line while the resume question is pending must not bypass it → panel just returns to the Dictation tab (Task 3).

---

### Task 1: Plain "next" instead of "skip"

**Files:** Modify `src/session/types.ts`, `src/session/reducer.ts`, `src/app/dictation-app.tsx` (hotkey `next` → `{ type: 'next' }`); tests `src/session/reducer.test.ts`, `src/session/stats.test.ts`.

**Interfaces — Produces:** `SessionAction` `{ type: 'next' }` replaces `{ type: 'skip' }`; `SentenceStatus = 'attempted' | 'done' | 'revealed'`.

- [x] Tests: `next moves on and plays, leaving the status untouched` (after a wrong check, `progress[A].status === 'attempted'`, `index === 1`, effects `[play B, persist]`); `next on the last sentence does nothing` (`reduce(s, next)` → `{ state: s, effects: [] }`). Replace the `skipped` entry in stats test with `attempted`.
- [x] Run `npx vitest run src/session` → FAIL, implement, → PASS.

### Task 2: In-sentence playback (resume / pause / seek)

**Files:** Modify `src/player/video-port.ts`, `src/player/sentence-player.ts`; test `src/player/sentence-player.test.ts`; fake ports in `src/app/dictation-app.test.tsx`.

**Interfaces — Produces:**
- `PlayerPort.isPaused(): boolean` (`video?.paused ?? true`).
- `SentencePlayer.resume(range)`: playhead in `[startMs - LEAD_IN_MS, endMs)` → `play()` from there and stop at the end; otherwise same as `play(range)`. Waits out ads like `play`.
- `SentencePlayer.pause()`: pauses the video and stops watching.
- `SentencePlayer.seek(range, ms)`: seeks to `clamp(ms, startMs, endMs)`; if the video is playing, watches for the end-of-sentence stop. Ignored while an ad shows.

- [x] Tests: `resume continues mid-sentence without seeking`; `resume after the end replays from the start`; `resume from outside the sentence starts it`; `pause pauses and stops watching`; `seek while playing clamps and still stops at the end`; `seek while paused only moves the playhead`; `seek is ignored during an ad`.
- [x] Run `npx vitest run src/player` → FAIL, implement, → PASS.

### Task 3: Two-tab panel

**Files:** Create `src/ui/SentenceBar.tsx` (+ test), `src/ui/Transcript.tsx` (+ test); modify `src/ui/DictationPanel.tsx`, `src/ui/ProgressBar.tsx` (drop `onClick`/`expanded`), `src/ui/panel.css`, `src/i18n/messages.ts`, `src/i18n/i18n.test.ts`; delete `src/ui/SentenceList.tsx` (+ test).

**Interfaces — Produces:**
- `interface PlaybackClock { read(): { timeMs: number; playing: boolean }; onFrame(cb: () => void): () => void }` (in `SentenceBar.tsx`).
- `barPosition(range, timeMs): { elapsedMs, durationMs }` (clamped), `formatClock(ms): string` (`m:ss`).
- `SentenceBar` props `{ range, clock, rate, t, onToggle(), onSeek(ms), onRate(r) }`; seek bar is `<input type="range">`.
- `Transcript` props `{ sentences, index, onPick(i) }`; `centerScrollTop(rowTop, rowHeight, viewHeight)`.
- `DictationPanelProps`: remove `onReplay`; add `clock: PlaybackClock`, `onTogglePlay()`, `onSeek(ms)`.
- i18n: add `tabDictation`, `tabTranscript`, `play`, `pause`, `seek`; remove `skip`, `replay`, `sentenceCounter`, `showList`, `hideList`, `earlier`, `later`.

- [x] Tests (panel): tabs render, Dictation selected first; `← 3 / 5 →` with ← disabled on the first and → on the last sentence; ← / → dispatch `prev` / `next`; no Skip / Replay / list / "Câu x / N"; picking a speed calls `onRate` and refocuses the box; Full transcript shows every sentence's text (unfinished too), marks the current row, clicking row 3 dispatches `goto 3` and returns to Dictation; notices show in both tabs; resume prompt replaces the Dictation body.
- [x] Tests (bar): time `0:01 / 0:03` from the clock; ▶/⏸ follows `playing`; input on the range calls `onSeek(startMs + value)`; clamps outside the sentence.
- [x] Tests (transcript): 3000 rows render; `centerScrollTop` math.
- [x] Run `npx vitest run src/ui src/i18n` → FAIL, implement, → PASS.

### Task 4: App wiring + README

**Files:** Modify `src/app/dictation-app.tsx`, `src/app/dictation-app.test.tsx`, `README.md` (manual checklist).

- [x] App passes `clock` (from the port), `onTogglePlay` (playing → `player.pause()`, else `player.resume(current)`), `onSeek` (`player.seek(current, ms)`); test that the panel opens at `1 / 3` and → plays sentence 2.
- [x] README checklist: tabs, play bar, speed select, transcript scroll; drop list / Skip items.
- [x] Run `npm test && npm run typecheck && npm run build` → all green.
