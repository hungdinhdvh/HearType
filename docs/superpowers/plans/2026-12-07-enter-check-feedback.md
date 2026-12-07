# Enter Check Feedback Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Every Enter visibly confirms a check. A skipped word can be un-skipped, and it shows green when typed. After "Xem đáp án", a second Enter moves on.

**Architecture:** The work touches four parts:
- **Pure scoring** (`checkAnswer`) learns to show an ignored word as typed. It never takes a match from a required word.
- **The session reducer** gets an `unignoreWord` action and a wider `canAdvance`.
- **The panel** shows a live "words still wrong" line and replays a CSS pulse on the result area whenever `lastCheck` is replaced.
- **`ResultLine`** renders an ignored word as an un-skip button while the sentence is unfinished.

**Tech Stack:** Preact 10, TypeScript 5.9, Vitest 4, happy-dom 21, WXT.

**Spec:** [docs/superpowers/specs/2026-12-07-enter-check-feedback-design.md](../specs/2026-12-07-enter-check-feedback-design.md)

## Global Constraints

- Versions are pinned on purpose: Preact 10, TS 5.9, Vitest 4. Add no dependencies.
- Scoring counts do not change: ignored words never count in `correctCount`/`totalCount`, and the first check is recorded as before.
- No sound. No auto-advance without Enter. A required word must never lose its match to an ignored word.
- Vietnamese copy is fixed by the spec:
  - "Còn N từ chưa đúng"
  - the existing `ignoreWordTip`, joined with ` · `
  - "Bấm để chấm lại từ này"
- No commit steps. The user reviews and commits. Already in the working tree, and to be kept: the LCS aligner (`SUB_COST = 2`), `canAdvance` comparing scored words, and refocus-on-click in `DictationPanel`.
- Verify with `npm test` and `npm run typecheck`. The user loads `.output/chrome-mv3`, so finish with `npm run build`.

## Review Focus

1. **Repeated word, one copy ignored** (`the the cat`, the second `the` ignored, typed `the cat`): the required `the` stays correct and the ignored one stays ignored. Task 1 test.
2. **Ignored word typed out of order** (`a c b` for `a b c` with `b` ignored): `b` stays ignored, because it is not in its place. Task 1 test.
3. **Revealed after a check, text unchanged:** the first Enter after reveal moves on, because the text was already checked. Task 3 test.
4. **Panel remount** (layout swap or leaving fullscreen) with an existing `lastCheck`: no pulse on mount. Task 4 test.
5. **Un-skip after editing the box:** the rescore uses `checkedInput`, the last checked text, exactly as `ignoreWord` does, not the current box. Task 2 test.

---

### Task 1: Ignored words typed in place show as correct

**Files:**
- Modify: `src/scoring/check.ts` (`checkAnswer`)
- Test: `src/scoring/check.test.ts`

**Interfaces:**
- Produces: `checkAnswer(displayTokens: string[], input: string, ignoredIdx: readonly number[]): CheckResult`. The signature is unchanged. An ignored display token whose canonical words were all typed in its place now gets status `'correct'`. It is still excluded from `correctCount`/`totalCount` and from `allCorrect`.

- [ ] **Step 1: Write the failing tests** in `describe('checkAnswer')`:

```ts
it('shows an ignored word typed in its place as correct, without counting it', () => {
  const ref = ['Listener', 'Steph', 'shared', 'her', 'experience', 'of', 'being', 'ghosted.'];
  const r = checkAnswer(ref, 'Listener Steph shared her experience of being', [4, 5]);
  expect(r.statuses).toEqual(['correct', 'correct', 'correct', 'correct', 'correct', 'correct', 'correct', 'wrong']);
  expect(r).toMatchObject({ correctCount: 5, totalCount: 6, allCorrect: false });
});
it('never lets an ignored copy of a repeated word take the right word’s match', () => {
  const r = checkAnswer(['the', 'the', 'cat'], 'the cat', [1]);
  expect(r.statuses).toEqual(['correct', 'ignored', 'correct']);
  expect(r.allCorrect).toBe(true);
});
it('keeps an ignored word ignored when it is typed out of its place', () => {
  expect(checkAnswer(['a', 'b', 'c'], 'a c b', [1]).statuses).toEqual(['correct', 'ignored', 'correct']);
});
```

Also update the existing test `still credits the next word when ignored words are typed anyway (f2FlKi3GNvQ #32)`: indices 4 and 5 become `'correct'` (the same expectation as the first new test).

- [ ] **Step 2: Run** `npx vitest run src/scoring/check.test.ts`. Expected: the new and updated tests FAIL (ignored words come back as `'ignored'`).

- [ ] **Step 3: Implement in `checkAnswer`.** Keep the current scoring pass as it is. Then add a display-only pass:
  1. Record `refHyp: Map<refIndex, hypIndex>` from the `match` ops, and the set of hyp indices they use.
  2. Over `all = canonicalize(displayTokens)`, a canonical token is ignored when every one of its `displayIdx` is ignored. Walk the runs of consecutive ignored canonical tokens.
  3. For each run, the hyp window is the open interval between two bounds, minus hyp indices already used:
     - `lo`: the hyp index of the nearest matched required token before the run, or `-1`;
     - `hi`: the hyp index of the nearest matched required token after the run, or `hyp.length`.
  4. Run `alignWords(runValues, windowValues)` and collect the matched run tokens.
  5. An ignored display token is `'correct'` when every `all` token covering it was matched in step 4; otherwise it stays `'ignored'`.

  Counts are computed exactly as today.

- [ ] **Step 4: Run** `npx vitest run src/scoring`. Expected: PASS, all scoring tests.

### Task 2: `unignoreWord` action

**Files:**
- Modify: `src/session/types.ts` (`SessionAction`), `src/session/reducer.ts` (`reduce`)
- Test: `src/session/reducer.test.ts`

**Interfaces:**
- Consumes: `checkAnswer` (Task 1).
- Produces: the `SessionAction` member `{ type: 'unignoreWord'; wordIdx: number }`. Task 4 dispatches it.

- [ ] **Step 1: Write the failing tests** in a new `describe('unignoreWord')`. They reuse `run`, `fresh`, `type`, `ENTER`, `A` and `B`. Sentence A is "I went home today.".

```ts
it('puts a skipped word back into scoring and saves', () => {
  const skipped = run(fresh(), type('I want home'), ENTER, { type: 'ignoreWord', wordIdx: 1 }).state;
  const { state, effects } = reduce(skipped, { type: 'unignoreWord', wordIdx: 1 });
  expect(state.progress[A]?.ignoredWordIdx ?? []).toEqual([]);
  expect(state.lastCheck?.statuses[1]).toBe('wrong');
  expect(effects).toEqual([{ type: 'persist' }]);
});
it('rescores the last checked text, not the box', () => {
  const skipped = run(fresh(), type('I want home'), ENTER, { type: 'ignoreWord', wordIdx: 1 }, type('I went home today')).state;
  const { state } = reduce(skipped, { type: 'unignoreWord', wordIdx: 1 });
  expect(state.lastCheck?.statuses[1]).toBe('wrong');
  expect(state.input).toBe('I went home today');
});
it('does nothing for a word not skipped, or once the sentence is finished', () => {
  const s = run(fresh(), type('I want home'), ENTER).state;
  expect(reduce(s, { type: 'unignoreWord', wordIdx: 1 }).state).toBe(s);
  const done = run(fresh(), { type: 'goto', index: 1 }, type('it my life'), ENTER, { type: 'ignoreWord', wordIdx: 1 }).state;
  expect(reduce(done, { type: 'unignoreWord', wordIdx: 1 }).state).toBe(done);
});
```

- [ ] **Step 2: Run** `npx vitest run src/session/reducer.test.ts`. Expected: FAIL. TypeScript may reject the unknown action type, which also counts as the expected failure.

- [ ] **Step 3: Implement** the new `case 'unignoreWord'` in `reduce`:
  - Return `unchanged(s)` when any of these holds: `isRevealedOrRight(s)`, `s.checkedInput === null`, or `wordIdx` is not in `p?.ignoredWordIdx`.
  - Otherwise, remove `wordIdx` from the list; omit the key when the list becomes empty.
  - Set `lastCheck` to `checkAnswer(tokensOf(sentence), s.checkedInput, rest)` and emit `[PERSIST]`.
  - Leave `status` and `hints` unchanged.

- [ ] **Step 4: Run** `npx vitest run src/session`. Expected: PASS.

### Task 3: A second Enter moves on after "Xem đáp án"

**Files:**
- Modify: `src/session/reducer.ts` (`canAdvance`)
- Test: `src/session/reducer.test.ts`

**Interfaces:**
- Produces: `canAdvance(s: SessionState): boolean`, now also true when `s.answerShown && s.lastCheck !== null` and the scored words of `checkedInput` equal those of `input`. The panel already uses it for the button label ("Câu sau →").

- [ ] **Step 1: Write the failing tests** in `describe('enter')`:

```ts
it('moves on from a revealed sentence on the second Enter when the text is unchanged', () => {
  const once = run(fresh(), type('I want home'), { type: 'reveal' }, ENTER).state;
  expect(once.index).toBe(0);
  expect(reduce(once, ENTER).state.index).toBe(1);
});
it('moves on at the first Enter after reveal when that text was checked just before', () => {
  expect(run(fresh(), type('I want home'), ENTER, { type: 'reveal' }, ENTER).state.index).toBe(1);
});
it('checks again instead of moving on when the text changed after reveal', () => {
  const { state } = run(fresh(), type('I want home'), { type: 'reveal' }, ENTER, type('I went home'), ENTER);
  expect(state.index).toBe(0);
  expect(state.checkedInput).toBe('I went home');
});
```

- [ ] **Step 2: Run** `npx vitest run src/session/reducer.test.ts`. Expected: the first two FAIL (index stays 0).

- [ ] **Step 3: Implement** the widened `canAdvance`. Reuse the existing `unchanged` comparison; do not add a second one. Update its doc comment to match.

- [ ] **Step 4: Run** `npx vitest run src/session src/ui`. Expected: PASS. The existing reveal tests (`moves on from a revealed sentence…`, `does not record a first check after the answer was revealed`) still pass.

### Task 4: Panel feedback and the un-skip button

**Files:**
- Modify:
  - `src/i18n/messages.ts`: new keys `wrongLeftOne`, `wrongLeftMany`, `unignoreWordTitle`, in both `en` and `vi`.
  - `src/ui/ResultLine.tsx`: props `onUnignore`, `unignoreTitle`.
  - `src/ui/DictationPanel.tsx`: the status line, the pulse, and wiring.
  - `src/ui/panel.css`: `button.dp-word-ignored`, `.dp-result-wrap.dp-pulse`, `@keyframes dp-pulse`, and a reduced-motion override.
- Test: `src/ui/DictationPanel.test.tsx`

**Interfaces:**
- Consumes: `{ type: 'unignoreWord'; wordIdx }` (Task 2); `canAdvance` (Task 3).
- Produces: `ResultLineProps.onUnignore?: (idx: number) => void` and `ResultLineProps.unignoreTitle?: string`.

The copy:

| Key | en | vi |
|---|---|---|
| `wrongLeftOne` | `One word still wrong` | `Còn 1 từ chưa đúng` |
| `wrongLeftMany` | `{n} words still wrong` | `Còn {n} từ chưa đúng` |
| `unignoreWordTitle` | `Click to score this word again` | `Bấm để chấm lại từ này` |

- [ ] **Step 1: Write the failing tests** in `describe('DictationPanel')`. `checked()` has two wrong words (indices 9 and 11 of `EXAMPLE`).

```ts
it('counts the words still wrong after a check, with the skip tip, in a live region', () => {
  renderPanel({ state: checked() });
  const status = screen.getByTestId('check-status');
  expect(status.textContent).toBe('Còn 2 từ chưa đúng · Bấm vào từ bị che để bỏ qua từ này');
  expect(status.getAttribute('aria-live')).toBe('polite');
});
it('only counts once the answer is shown, and shows nothing before a check or when all is right', () => {
  const { unmount } = renderPanel({ state: sessionOf([EXAMPLE, 'b c d.'], { type: 'input', value: 'so today' }, { type: 'enter' }, { type: 'reveal' }) });
  expect(screen.getByTestId('check-status').textContent).toMatch(/^Còn \d+ từ chưa đúng$/);
  unmount();
  renderPanel({ state: sessionOf([EXAMPLE]) });
  expect(screen.queryByTestId('check-status')).toBeNull();
});
it('uses the singular in English', () => {
  renderPanel({ t: createT('en'), state: sessionOf(['One two three.'], { type: 'input', value: 'one two' }, { type: 'enter' }) });
  expect(screen.getByTestId('check-status').textContent).toBe('One word still wrong · Click a hidden word to skip it');
});
it('pulses the result area on every new check, even an identical one, but not on mount', () => {
  const first = checked();
  const { container, rerender, props } = renderPanel({ state: first });
  const wrap = container.querySelector('.dp-result-wrap')!;
  expect(wrap.classList.contains('dp-pulse')).toBe(false);
  rerender(<DictationPanel {...props} state={reduce(first, { type: 'enter' }).state} />);
  expect(wrap.classList.contains('dp-pulse')).toBe(true);
});
it('un-skips a skipped word with a click while the sentence is unfinished', () => {
  const { props } = renderPanel({ state: sessionOf([EXAMPLE, 'b c d.'], { type: 'input', value: 'so today i want to talk to you about some thing that change my life' }, { type: 'enter' }, { type: 'ignoreWord', wordIdx: 9 }) });
  const skipped = screen.getByTitle('Bấm để chấm lại từ này');
  expect(skipped.textContent).toBe('something');
  fireEvent.click(skipped);
  expect(props.dispatch).toHaveBeenCalledWith({ type: 'unignoreWord', wordIdx: 9 });
});
```

Also add a CSS check next to the existing `panelCss` assertions: `expect(panelCss).toMatch(/prefers-reduced-motion:\s*reduce\)[^}]*\{[^}]*\.dp-pulse[^}]*animation:\s*none/s)`.

Import `reduce` from `../session/reducer` in the test file.

- [ ] **Step 2: Run** `npx vitest run src/ui/DictationPanel.test.tsx`. Expected: the new tests FAIL.

- [ ] **Step 3: Implement.**
  - **`messages.ts`:** add the keys from the table.
  - **`ResultLine`:** while `!p.onLookup` and `p.onUnignore` is set, an `'ignored'` word renders as `<button type="button" class="dp-word dp-word-ignored" title={p.unignoreTitle}>`, and its click calls `p.onUnignore(i)`. Otherwise it renders as it does today.
  - **`DictationPanel` wiring:**
    - pass `onUnignore` only while `!nothingHidden`, dispatching `{ type: 'unignoreWord', wordIdx }`;
    - pass `unignoreTitle={t('unignoreWordTitle')}`.
  - **Status line:**
    - replace the `ignoreWordTip` paragraph with `<p class="dp-tip" role="status" aria-live="polite" data-testid="check-status">`;
    - render it when `lastCheck` exists and `n = totalCount − correctCount > 0`;
    - the text is `wrongLeftOne` or `wrongLeftMany`, followed by `` ` · ${t('ignoreWordTip')}` `` unless `answerShown`.
  - **Pulse:** a `useLayoutEffect` on `state?.lastCheck` that skips its first run. On later runs it removes `dp-pulse` from `resultWrap`, forces a reflow (`void el.offsetWidth`), adds `dp-pulse` back, and removes it on `animationend`.
  - **CSS:**
    - the pulse is 400 ms, `var(--dp-accent-soft)` fading to transparent;
    - under `@media (prefers-reduced-motion: reduce)`, `.dp-result-wrap.dp-pulse { animation: none; }`;
    - `button.dp-word-ignored` gets the same reset as `button.dp-word-bad` (no border or background, `font: inherit`, `cursor: pointer`) and keeps the dotted underline.

- [ ] **Step 4: Run** `npm test && npm run typecheck`. Expected: all test files pass; `tsc` prints nothing.

- [ ] **Step 5: Build** with `npm run build`. Expected: `✔ Built extension`. Tell the user to reload the extension at `chrome://extensions`, then reload the YouTube tab.
