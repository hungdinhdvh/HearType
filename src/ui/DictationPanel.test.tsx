import { fireEvent, render, screen, waitFor, within } from '@testing-library/preact';
import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createT } from '../i18n';
import type { SessionState } from '../session/types';
import { buildSentence } from '../captions/segment';
import { END_GUARD_MS } from '../player/sentence-player';
import { createSession, reduce } from '../session/reducer';
import { DictationPanel, type DictationPanelProps } from './DictationPanel';
import { EXAMPLE, FakeClock, fakeLookupService, manySentences, sessionOf } from './test-utils';

const t = createT('vi');
const panelCss = readFileSync(`${__dirname}/panel.css`, 'utf8');

function renderPanel(over: Partial<DictationPanelProps> & { state: SessionState | null }) {
  const clock = new FakeClock();
  const props: DictationPanelProps = {
    layout: 'side',
    dark: false,
    t,
    trackKind: 'manual',
    notices: [],
    clock,
    rate: 1,
    resume: null,
    lookup: null,
    dispatch: vi.fn(),
    onTogglePlay: vi.fn(),
    onSeek: vi.fn(),
    onRate: vi.fn(),
    onSwapLayout: vi.fn(),
    onExit: vi.fn(),
    onResume: vi.fn(),
    ...over,
  };
  return { clock, props, ...render(<DictationPanel {...props} />) };
}

const checked = () =>
  sessionOf(
    [EXAMPLE, 'Second one here.'],
    { type: 'input', value: 'so today i want to talk to you about some thing that change my life' },
    { type: 'enter' },
  );

describe('DictationPanel', () => {
  it('opens on the Dictation tab and shows the ← n / N → navigator and caption kind', () => {
    renderPanel({ state: sessionOf(manySentences(148), { type: 'goto', index: 11 }), trackKind: 'asr' });
    expect(screen.getByRole('tab', { name: t('tabDictation') }).getAttribute('aria-selected')).toBe('true');
    expect(screen.getByRole('tab', { name: t('tabTranscript') }).getAttribute('aria-selected')).toBe('false');
    expect((screen.getByLabelText(t('jumpToSentence')) as HTMLInputElement).value).toBe('12');
    expect(screen.getByTestId('sentence-nav-pos').textContent).toBe('/ 148');
    const badge = screen.getByTitle(t('trackAsrTip'));
    expect(badge.textContent).toBe('Phụ đề tự động ⓘ');
  });

  it('names the Dictation tab differently from the start button, and words the stats plainly (C9)', () => {
    renderPanel({ state: sessionOf(manySentences(110), { type: 'input', value: 'sentence number 0 here' }, { type: 'enter' }) });
    expect(screen.getByRole('tab', { name: 'Chép chính tả' })).toBeTruthy();
    expect(t('tabDictation')).not.toBe(t('startButton'));
    expect(screen.getByTestId('progress-bar').textContent).toBe('Xong 1/110 · Đúng lần đầu 100%');
  });

  it('uses two text sizes only: 14px for the interface, 16px for what the learner types (C8)', () => {
    const sizes = [...panelCss.matchAll(/font-size:\s*([^;]+);(\s*\/\* icon \*\/)?/g)].filter((m) => !m[2]).map((m) => m[1]);
    expect(new Set(sizes)).toEqual(new Set(['14px', '16px']));
  });

  it("stacks its popups above YouTube's channel name (z-index 300) and below the masthead (2018+)", () => {
    // Without its own stacking context the host lets the word popup's z-index 30 compete with ytd-channel-name's 300.
    const host = /:host\(dictation-practice-panel\)\s*\{([^}]*)\}/.exec(panelCss)?.[1] ?? '';
    expect(host).toMatch(/position:\s*relative\s*!important/);
    const z = Number(/z-index:\s*(\d+)\s*!important/.exec(host)?.[1]);
    expect(z).toBeGreaterThan(300);
    expect(z).toBeLessThan(2018);
  });

  it('jumps to a specific sentence when typing a number and pressing Enter, and refocuses the answer box', () => {
    const { props } = renderPanel({ state: sessionOf(manySentences(104), { type: 'goto', index: 1 }) });
    const jump = screen.getByLabelText(t('jumpToSentence')) as HTMLInputElement;
    const box = screen.getByPlaceholderText(t('inputPlaceholder'));
    expect(jump.value).toBe('2');

    jump.focus();
    fireEvent.input(jump, { target: { value: '45' } });
    fireEvent.keyDown(jump, { key: 'Enter', code: 'Enter' });
    expect(props.dispatch).toHaveBeenCalledWith({ type: 'goto', index: 44 });
    expect(document.activeElement).toBe(box);
  });

  it('does not reset the current sentence on Enter when the number is unchanged, and reverts invalid numbers', () => {
    const { props } = renderPanel({ state: sessionOf(manySentences(104), { type: 'goto', index: 1 }) });
    const jump = screen.getByLabelText(t('jumpToSentence')) as HTMLInputElement;

    fireEvent.keyDown(jump, { key: 'Enter', code: 'Enter' });
    expect(props.dispatch).not.toHaveBeenCalled();

    for (const bad of ['0', '105', 'abc', '']) {
      fireEvent.input(jump, { target: { value: bad } });
      fireEvent.keyDown(jump, { key: 'Enter', code: 'Enter' });
      expect(props.dispatch).not.toHaveBeenCalled();
      expect(jump.value).toBe('2');
    }

    fireEvent.input(jump, { target: { value: '50' } });
    fireEvent.keyDown(jump, { key: 'Escape', code: 'Escape' });
    expect(props.dispatch).not.toHaveBeenCalled();
    expect(jump.value).toBe('2');

    fireEvent.input(jump, { target: { value: '60' } });
    fireEvent.blur(jump);
    expect(props.dispatch).not.toHaveBeenCalled();
    expect(jump.value).toBe('2');
  });

  it('disables ← on the first sentence and → on the last, and dispatches prev / next', () => {
    const first = renderPanel({ state: sessionOf(manySentences(3)) });
    expect((screen.getByLabelText(t('previous')) as HTMLButtonElement).disabled).toBe(true);
    expect((screen.getByLabelText(t('next')) as HTMLButtonElement).disabled).toBe(false);
    fireEvent.click(screen.getByLabelText(t('next')));
    expect(first.props.dispatch).toHaveBeenCalledWith({ type: 'next' });
    first.unmount();

    const last = renderPanel({ state: sessionOf(manySentences(3), { type: 'goto', index: 2 }) });
    expect((screen.getByLabelText(t('previous')) as HTMLButtonElement).disabled).toBe(false);
    expect((screen.getByLabelText(t('next')) as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(screen.getByLabelText(t('previous')));
    expect(last.props.dispatch).toHaveBeenCalledWith({ type: 'prev' });
  });

  it('does not render the old Skip, Replay or SentenceList UI', () => {
    renderPanel({ state: sessionOf(manySentences(5)), layout: 'side' });
    expect(screen.queryByTestId('sentence-list')).toBeNull();
    expect(screen.queryByText(/Bỏ qua/)).toBeNull();
    expect(screen.queryByText(/Nghe lại/)).toBeNull();
    expect(screen.queryByText(/Câu 1 \/ 5/)).toBeNull();
  });

  it('shows masked wrong words that can be skipped after a check', () => {
    const { props } = renderPanel({ state: checked() });
    const line = screen.getByTestId('result-line');
    expect(line.querySelectorAll('.dp-word-ok')).toHaveLength(12);
    const masked = within(line).getAllByRole('button');
    expect(masked.map((b) => b.textContent)).toEqual(['something', '*******']);
    fireEvent.click(masked[0]!);
    expect(props.dispatch).toHaveBeenCalledWith({ type: 'ignoreWord', wordIdx: 9 });
  });

  it('counts the words still wrong after a check, with the skip tip, in a live region', () => {
    renderPanel({ state: checked() });
    const status = screen.getByTestId('check-status');
    expect(status.textContent).toBe('Còn 2 từ chưa đúng · Bấm vào từ bị che để bỏ qua từ này');
    expect(status.getAttribute('aria-live')).toBe('polite');
  });

  it('only counts once the answer is shown, and says nothing before a check (the live region is already there)', () => {
    const { unmount } = renderPanel({
      state: sessionOf([EXAMPLE, 'b c d.'], { type: 'input', value: 'so today' }, { type: 'enter' }, { type: 'reveal' }),
    });
    expect(screen.getByTestId('check-status').textContent).toMatch(/^Còn \d+ từ chưa đúng$/);
    unmount();
    renderPanel({ state: sessionOf([EXAMPLE]) });
    expect(screen.getByTestId('check-status').textContent).toBe('');
  });

  it('announces an identical re-check again: the same live region gets its text replaced', () => {
    const first = checked();
    const { rerender, props } = renderPanel({ state: first });
    const status = screen.getByTestId('check-status');
    const before = status.firstElementChild;
    rerender(<DictationPanel {...props} state={reduce(first, { type: 'enter' }).state} />);
    expect(screen.getByTestId('check-status')).toBe(status);
    expect(status.firstElementChild).not.toBe(before);
    expect(status.textContent).toBe('Còn 2 từ chưa đúng · Bấm vào từ bị che để bỏ qua từ này');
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

  it('turns the pulse off for reduced motion', () => {
    expect(panelCss).toMatch(/prefers-reduced-motion:\s*reduce\)[^}]*\{[^}]*\.dp-pulse[^}]*animation:\s*none/s);
  });

  it('un-skips a skipped word with a click while the sentence is unfinished', () => {
    const { props } = renderPanel({
      state: sessionOf(
        [EXAMPLE, 'b c d.'],
        { type: 'input', value: 'so today i want to talk to you about some thing that change my life' },
        { type: 'enter' },
        { type: 'ignoreWord', wordIdx: 9 },
      ),
    });
    const skipped = screen.getByTitle('Bấm để chấm lại từ này');
    expect(skipped.textContent).toBe('something');
    fireEvent.click(skipped);
    expect(props.dispatch).toHaveBeenCalledWith({ type: 'unignoreWord', wordIdx: 9 });
  });

  it('shows a fully revealed word with its punctuation', () => {
    renderPanel({
      state: sessionOf(
        ['If you answered yes to these questions,', 'Next one here.'],
        { type: 'input', value: 'if you answered yes to these question' },
        { type: 'enter' },
      ),
    });
    expect(within(screen.getByTestId('result-line')).getByRole('button').textContent).toBe('questions,');
  });

  it('has no result line before the first check', () => {
    renderPanel({ state: sessionOf([EXAMPLE]) });
    expect(screen.queryByTestId('result-line')).toBeNull();
  });

  it('shows the whole sentence once the answer is shown', () => {
    renderPanel({ state: sessionOf([EXAMPLE], { type: 'reveal' }) });
    expect(screen.getByTestId('result-line').textContent?.replace(/\s+/g, ' ').trim()).toBe(EXAMPLE);
  });

  it('shows a revealed answer in the normal text color, not as correct (C10)', () => {
    renderPanel({ state: sessionOf([EXAMPLE], { type: 'reveal' }) });
    const line = screen.getByTestId('result-line');
    expect(line.querySelectorAll('.dp-word-ok')).toHaveLength(0);
    expect(line.querySelectorAll('.dp-word-shown')).toHaveLength(14);
  });

  it('keeps the words typed right green when the answer is revealed after a check (C10)', () => {
    const state = sessionOf(
      [EXAMPLE, 'Second one here.'],
      { type: 'input', value: 'so today i want to talk to you about some thing that change my life' },
      { type: 'enter' },
      { type: 'reveal' },
    );
    renderPanel({ state });
    const line = screen.getByTestId('result-line');
    expect(line.querySelectorAll('.dp-word-ok')).toHaveLength(12);
    expect([...line.querySelectorAll('.dp-word-shown')].map((w) => w.textContent)).toEqual(['something', 'changed']);
  });

  it('shows a finished sentence green when coming back to it (review #1)', () => {
    const state = sessionOf(
      [EXAMPLE, 'Second one here.'],
      { type: 'input', value: EXAMPLE },
      { type: 'enter' },
      { type: 'enter' },
      { type: 'prev' },
    );
    expect(state.index).toBe(0);
    renderPanel({ state });
    const line = screen.getByTestId('result-line');
    expect(line.querySelectorAll('.dp-word-ok')).toHaveLength(14);
    expect(line.querySelectorAll('.dp-word-shown')).toHaveLength(0);
  });

  it('disables Hint once every wrong word is already shown, keeping Show answer (review #4)', () => {
    renderPanel({
      state: sessionOf([EXAMPLE, 'b c d.'], { type: 'input', value: 'so today i want to talk to you about something that change my life' }, { type: 'enter' }),
    });
    expect((screen.getByText(t('hint')) as HTMLButtonElement).disabled).toBe(true);
    expect((screen.getByText(t('reveal')) as HTMLButtonElement).disabled).toBe(false);
  });

  it.each([
    ['the answer is shown', sessionOf([EXAMPLE, 'b c d.'], { type: 'reveal' })],
    ['every word is right', sessionOf([EXAMPLE, 'b c d.'], { type: 'input', value: EXAMPLE }, { type: 'enter' })],
  ])('disables Hint and Show answer once %s (C10)', (_, state) => {
    renderPanel({ state });
    expect((screen.getByText(t('hint')) as HTMLButtonElement).disabled).toBe(true);
    expect((screen.getByText(t('reveal')) as HTMLButtonElement).disabled).toBe(true);
  });

  it('keeps Hint and Show answer usable while words are still wrong', () => {
    renderPanel({ state: checked() });
    expect((screen.getByText(t('hint')) as HTMLButtonElement).disabled).toBe(false);
    expect((screen.getByText(t('reveal')) as HTMLButtonElement).disabled).toBe(false);
  });

  it('sends typing as input actions only', () => {
    const { props } = renderPanel({ state: sessionOf([EXAMPLE]) });
    fireEvent.input(screen.getByPlaceholderText(t('inputPlaceholder')), { target: { value: 'so' } });
    expect(props.dispatch).toHaveBeenCalledWith({ type: 'input', value: 'so' });
  });

  it('offers Next when the answer is shown and the box holds only punctuation', () => {
    renderPanel({ state: sessionOf([EXAMPLE, 'Second one here.'], { type: 'reveal' }, { type: 'input', value: ' . ' }) });
    expect(screen.getByText(`${t('next')} →`)).toBeTruthy();
  });

  it.each(['hint', 'check', 'reveal'] as const)('puts focus back in the answer box after clicking %s', (key) => {
    renderPanel({ state: sessionOf([EXAMPLE, 'Second one here.']) });
    const box = screen.getByPlaceholderText(t('inputPlaceholder'));
    const button = screen.getByText((text) => text.includes(t(key)), { selector: 'button' });
    button.focus();
    fireEvent.click(button);
    expect(document.activeElement).toBe(box);
  });

  it('puts focus back in the answer box after clicking play or picking a speed', () => {
    renderPanel({ state: sessionOf([EXAMPLE]) });
    const box = screen.getByPlaceholderText(t('inputPlaceholder'));
    const playBtn = screen.getByLabelText(t('play'));
    playBtn.focus();
    fireEvent.click(playBtn);
    expect(document.activeElement).toBe(box);

    fireEvent.click(screen.getByLabelText(t('speed')));
    const option = screen.getByText('0.6x');
    option.focus();
    fireEvent.click(option);
    expect(document.activeElement).toBe(box);
  });

  it('puts focus back in the answer box after a click on plain text, so Enter and typing never fall through to YouTube', () => {
    const { container } = renderPanel({ state: checked() });
    const box = screen.getByPlaceholderText(t('inputPlaceholder'));
    for (const plain of [container.querySelector('.dp-help')!, screen.getByTestId('result-line')]) {
      (document.activeElement as HTMLElement | null)?.blur();
      fireEvent.click(plain);
      expect(document.activeElement).toBe(box);
    }
  });

  it('leaves focus where it is after a click that selected text, or a click in the sentence-number box', () => {
    const { container } = renderPanel({ state: checked() });
    const box = screen.getByPlaceholderText(t('inputPlaceholder'));
    const help = container.querySelector('.dp-help')!;
    (document.activeElement as HTMLElement | null)?.blur();
    const range = document.createRange();
    range.selectNodeContents(help);
    document.getSelection()!.addRange(range);
    fireEvent.click(help);
    expect(document.activeElement).not.toBe(box);
    document.getSelection()!.removeAllRanges();

    const jump = screen.getByLabelText(t('jumpToSentence'));
    jump.focus();
    fireEvent.click(jump);
    expect(document.activeElement).toBe(jump);
  });

  it('puts focus back in the answer box after a button click, even while some text is still selected', () => {
    const { container } = renderPanel({ state: checked() });
    const box = screen.getByPlaceholderText(t('inputPlaceholder'));
    const range = document.createRange();
    range.selectNodeContents(container.querySelector('.dp-help')!);
    document.getSelection()!.addRange(range);
    const playBtn = screen.getByLabelText(t('play'));
    playBtn.focus();
    fireEvent.click(playBtn);
    document.getSelection()!.removeAllRanges();
    expect(document.activeElement).toBe(box);
  });

  it('puts focus back in the answer box after seeking with the mouse (B4)', () => {
    renderPanel({ state: sessionOf([EXAMPLE]) });
    const box = screen.getByPlaceholderText(t('inputPlaceholder'));
    const seek = screen.getByLabelText(t('seek'));
    seek.focus();
    fireEvent.pointerDown(seek);
    fireEvent.pointerUp(seek);
    expect(document.activeElement).toBe(box);
  });

  it('wires the action buttons and play bar callbacks', () => {
    const { props } = renderPanel({ state: sessionOf([EXAMPLE, 'Second one here.']) });
    fireEvent.click(screen.getByText(t('check')));
    fireEvent.click(screen.getByText(t('hint')));
    fireEvent.click(screen.getByText(t('reveal')));
    fireEvent.click(screen.getByLabelText(t('more')));
    fireEvent.click(screen.getByText(t('mergeNext')));
    expect((props.dispatch as ReturnType<typeof vi.fn>).mock.calls.map((c) => c[0].type)).toEqual(['enter', 'hint', 'reveal', 'merge']);
    fireEvent.click(screen.getByLabelText(t('play')));
    expect(props.onTogglePlay).toHaveBeenCalled();
    fireEvent.input(screen.getByLabelText(t('seek')), { target: { value: '500' } });
    expect(props.onSeek).toHaveBeenCalledWith(1500);
    fireEvent.click(screen.getByLabelText(t('speed')));
    fireEvent.click(screen.getByText('1.3x'));
    expect(props.onRate).toHaveBeenCalledWith(1.3);
    fireEvent.click(screen.getByLabelText(t('moveLayout')));
    expect(props.onSwapLayout).toHaveBeenCalled();
    fireEvent.click(screen.getByLabelText(t('stopButton')));
    expect(props.onExit).toHaveBeenCalled();
  });

  it('switches to Full transcript, shows every sentence unmasked, and jumps back on click', () => {
    const state = sessionOf(['First line.', 'Second line.', 'Third line.'], { type: 'goto', index: 1 });
    const { props } = renderPanel({ state });
    expect(screen.queryByTestId('transcript-row')).toBeNull();

    fireEvent.click(screen.getByRole('tab', { name: t('tabTranscript') }));
    const rows = screen.getAllByTestId('transcript-row');
    expect(rows.map((r) => r.textContent)).toEqual(['First line.', 'Second line.', 'Third line.']);
    expect(rows[1]!.getAttribute('aria-current')).toBe('true');

    fireEvent.click(rows[2]!);
    expect(props.dispatch).toHaveBeenCalledWith({ type: 'goto', index: 2 });
    expect(screen.getByRole('tab', { name: t('tabDictation') }).getAttribute('aria-selected')).toBe('true');
    expect(screen.getByPlaceholderText(t('inputPlaceholder'))).toBeTruthy();
  });

  it('keeps the resume prompt on Dictation when picking a transcript row while resume is pending (Review Focus #5)', () => {
    const { props } = renderPanel({ state: sessionOf(manySentences(4)), resume: { sentenceNumber: 2 } });
    fireEvent.click(screen.getByRole('tab', { name: t('tabTranscript') }));
    fireEvent.click(screen.getAllByTestId('transcript-row')[3]!);
    expect(props.dispatch).toHaveBeenCalledWith({ type: 'goto', index: 3 });
    expect(screen.getByText('Tiếp tục từ câu 2?')).toBeTruthy();
  });

  it('has no ⋯ menu on the last sentence before the answer is shown (Review Focus #5)', () => {
    renderPanel({ state: sessionOf([EXAMPLE]) });
    expect(screen.queryByLabelText(t('more'))).toBeNull();
  });

  it('lists in ⋯ only what applies: merge before the last sentence, split once the answer is shown', () => {
    const menuItems = () => {
      fireEvent.click(screen.getByLabelText(t('more')));
      return [...screen.getByTestId('more-menu').querySelectorAll('button')].map((b) => b.textContent);
    };
    const first = renderPanel({ state: sessionOf([EXAMPLE, 'Second one here.']) });
    expect(menuItems()).toEqual([t('mergeNext')]);
    first.unmount();
    const last = renderPanel({ state: sessionOf([EXAMPLE], { type: 'reveal' }) });
    expect(menuItems()).toEqual([t('splitHere')]);
    last.unmount();
    renderPanel({ state: sessionOf([EXAMPLE, 'Second one here.'], { type: 'reveal' }) });
    expect(menuItems()).toEqual([t('mergeNext'), t('splitHere')]);
  });

  it('uses only the three button kinds besides tabs, words, menus and transcript rows (C7)', () => {
    const allowed = ['dp-btn', 'dp-icon-btn', 'dp-tab', 'dp-word', 'dp-gap', 'dp-menu-item'];
    const { container } = renderPanel({ state: checked() });
    fireEvent.click(screen.getByLabelText(t('speed')));
    const odd = [...container.querySelectorAll('button')].filter((b) => !allowed.some((c) => b.classList.contains(c)));
    expect(odd.map((b) => b.outerHTML)).toEqual([]);
    const nav = [t('previous'), t('next'), t('play'), t('moveLayout'), t('stopButton'), t('more')];
    for (const label of nav) expect(screen.getByLabelText(label).classList.contains('dp-icon-btn')).toBe(true);
  });

  it('splits between two words once the answer is shown', () => {
    const { props } = renderPanel({ state: sessionOf([EXAMPLE], { type: 'reveal' }) });
    fireEvent.click(screen.getByLabelText(t('more')));
    fireEvent.click(screen.getByText(t('splitHere')));
    expect(screen.getByText(t('splitTip'))).toBeTruthy();
    fireEvent.click(screen.getAllByTestId('split-gap')[4]!);
    expect(props.dispatch).toHaveBeenCalledWith({ type: 'split', atWordIdx: 5 });
  });

  it('labels the check button "next" when the sentence is finished', () => {
    renderPanel({ state: sessionOf([EXAMPLE, 'b c d.'], { type: 'input', value: EXAMPLE }, { type: 'enter' }) });
    expect(screen.getByText(`${t('next')} →`)).toBeTruthy();
  });

  it('warns about a Vietnamese input method', () => {
    renderPanel({ state: sessionOf([EXAMPLE], { type: 'input', value: 'wá' }) });
    expect(screen.getByText(t('imeWarning'))).toBeTruthy();
  });

  it('celebrates a finished video', () => {
    renderPanel({ state: sessionOf(['One two three.'], { type: 'input', value: 'one two three' }, { type: 'enter' }) });
    expect(screen.getByText(t('videoComplete'))).toBeTruthy();
  });

  it('asks whether to resume', () => {
    const { props } = renderPanel({ state: sessionOf(manySentences(5)), resume: { sentenceNumber: 3 } });
    expect(screen.getByText('Tiếp tục từ câu 3?')).toBeTruthy();
    fireEvent.click(screen.getByText(t('resumeContinue')));
    expect(props.onResume).toHaveBeenCalledWith('continue');
  });

  it('follows the dark theme', () => {
    const { container } = renderPanel({ state: sessionOf([EXAMPLE]), dark: true });
    expect(container.querySelector('.dp-panel')?.getAttribute('data-theme')).toBe('dark');
  });

  it('shows only notices and exit when there is no session', () => {
    const { props } = renderPanel({ state: null, notices: ['noEnglishCaptions'] });
    expect(screen.getByText(t('noEnglishCaptions'))).toBeTruthy();
    expect(screen.queryByPlaceholderText(t('inputPlaceholder'))).toBeNull();
    fireEvent.click(screen.getByLabelText(t('stopButton')));
    expect(props.onExit).toHaveBeenCalled();
  });

  it('shows notices under the tab bar in both tabs', () => {
    renderPanel({ state: sessionOf([EXAMPLE]), notices: ['tracksChanged', 'saveFailed'] });
    expect(screen.getByText(t('tracksChanged'))).toBeTruthy();
    expect(screen.getByText(t('saveFailed'))).toBeTruthy();
    fireEvent.click(screen.getByRole('tab', { name: t('tabTranscript') }));
    expect(screen.getByText(t('tracksChanged'))).toBeTruthy();
    expect(screen.getByText(t('saveFailed'))).toBeTruthy();
  });

  it('renders macOS shortcut symbols (⌥ / ⌃) in tooltips and summary line', () => {
    renderPanel({ state: sessionOf([EXAMPLE, 'Second one here.']), platform: 'mac' });
    expect(screen.getByLabelText(t('previous')).getAttribute('title')).toBe('Câu trước (⌥+,)');
    expect(screen.getByLabelText(t('next')).getAttribute('title')).toBe('Câu sau (⌥+.)');
    expect(screen.getByLabelText(t('play')).getAttribute('title')).toBe('Phát câu (⌥+K)');
    expect(screen.getByLabelText(t('speed')).getAttribute('title')).toBe('Tốc độ (⌥+[ / ⌥+])');
    expect(screen.getByText(t('check')).getAttribute('title')).toBe('Enter');
    expect(screen.getByText(t('hint')).getAttribute('title')).toBe('⌥+H');
    expect(screen.getByText(t('reveal')).getAttribute('title')).toBe('⌥+S');
    expect(screen.getByText('⌃ / ⌥+R: nghe lại · ⌥+K: phát/dừng · Enter: kiểm tra')).toBeTruthy();
    expect(screen.queryByTestId('shortcuts-list')).toBeNull();
  });

  it('renders Windows/Linux shortcut labels (Alt / Ctrl) when platform is other', () => {
    renderPanel({ state: sessionOf([EXAMPLE, 'Second one here.']), platform: 'other' });
    expect(screen.getByLabelText(t('previous')).getAttribute('title')).toBe('Câu trước (Alt+,)');
    expect(screen.getByLabelText(t('next')).getAttribute('title')).toBe('Câu sau (Alt+.)');
    expect(screen.getByLabelText(t('play')).getAttribute('title')).toBe('Phát câu (Alt+K)');
    expect(screen.getByLabelText(t('speed')).getAttribute('title')).toBe('Tốc độ (Alt+[ / Alt+])');
    expect(screen.getByText(t('hint')).getAttribute('title')).toBe('Alt+H');
    expect(screen.getByText(t('reveal')).getAttribute('title')).toBe('Alt+S');
    expect(screen.getByText('Ctrl / Alt+R: nghe lại · Alt+K: phát/dừng · Enter: kiểm tra')).toBeTruthy();
  });

  it('toggles the full 8-item shortcut list and returns focus to the answer box (Review Focus #5)', () => {
    const allowed = ['dp-btn', 'dp-icon-btn', 'dp-tab', 'dp-word', 'dp-gap', 'dp-menu-item'];
    const { container } = renderPanel({ state: sessionOf([EXAMPLE, 'Second one here.']), platform: 'mac' });
    const box = screen.getByPlaceholderText(t('inputPlaceholder'));
    const toggle = screen.getByTestId('shortcuts-toggle');
    expect(toggle.classList.contains('dp-btn')).toBe(true);
    expect(toggle.getAttribute('aria-expanded')).toBe('false');

    toggle.focus();
    fireEvent.click(toggle);
    expect(toggle.getAttribute('aria-expanded')).toBe('true');
    expect(document.activeElement).toBe(box);

    const list = screen.getByTestId('shortcuts-list');
    expect([...list.querySelectorAll('dt')].map((el) => el.textContent)).toEqual([
      '⌃ / ⌥+R',
      '⌥+K',
      '⌥+J / ⌥+L',
      'Enter',
      '⌥+H',
      '⌥+S',
      '⌥+, / ⌥+.',
      '⌥+[ / ⌥+]',
    ]);
    const odd = [...container.querySelectorAll('button')].filter((b) => !allowed.some((c) => b.classList.contains(c)));
    expect(odd.map((b) => b.outerHTML)).toEqual([]);

    fireEvent.click(toggle);
    expect(toggle.getAttribute('aria-expanded')).toBe('false');
    expect(screen.queryByTestId('shortcuts-list')).toBeNull();
  });
});

describe('DictationPanel play bar', () => {
  const words = (startMs: number, ...texts: string[]) =>
    texts.map((text, i) => ({ text, startMs: startMs + i * 400, endMs: startMs + (i + 1) * 400, cueStart: i === 0, precise: false }));

  it('ends the bar where the sentence stops playing when the next sentence follows back to back', () => {
    // Back-to-back captions: "Hi Phil." 1000–1800, "Hi Becca." 1800–2600.
    const state = createSession([buildSentence(words(1000, 'Hi', 'Phil.')), buildSentence(words(1800, 'Hi', 'Becca.'))], 'manual');
    const { container } = renderPanel({ state });
    expect(container.querySelector<HTMLInputElement>('.dp-seek')!.max).toBe(String(1800 - END_GUARD_MS - 1000));
  });

  it('ends the bar at the sentence end when a pause follows it', () => {
    const state = createSession([buildSentence(words(1000, 'Hi', 'Phil.')), buildSentence(words(5000, 'Hi', 'Becca.'))], 'manual');
    const { container } = renderPanel({ state });
    expect(container.querySelector<HTMLInputElement>('.dp-seek')!.max).toBe('800');
  });
});

describe('DictationPanel word lookup', () => {
  const allRight = () => sessionOf([EXAMPLE, 'Second one here.'], { type: 'input', value: EXAMPLE }, { type: 'enter' });
  const revealed = () => sessionOf([EXAMPLE, 'Second one here.'], { type: 'reveal' });
  const lookupWords = () => [...screen.getByTestId('result-line').querySelectorAll('.dp-word-lookup')];
  const wordButton = (word: string) => lookupWords().find((b) => b.textContent === word)!;
  const popupWord = () => screen.getByTestId('popup-word').textContent;

  it('has no clickable words before the sentence is finished', () => {
    renderPanel({ state: checked(), lookup: fakeLookupService() });
    expect(lookupWords()).toHaveLength(0);
  });

  it('makes every word with letters a lookup button after an all-correct check and after reveal', () => {
    const { rerender, props } = renderPanel({ state: allRight(), lookup: fakeLookupService() });
    expect(lookupWords()).toHaveLength(14);
    expect(lookupWords().every((b) => b.tagName === 'BUTTON' && b.classList.contains('dp-word'))).toBe(true);
    rerender(<DictationPanel {...props} state={revealed()} />);
    expect(lookupWords()).toHaveLength(14);

    rerender(<DictationPanel {...props} state={sessionOf(['It cost 42 dollars — really.'], { type: 'reveal' })} />);
    expect(lookupWords().map((b) => b.textContent)).toEqual(['It', 'cost', 'dollars', 'really.']);
  });

  it('opens the popup under the clicked word and switches it to another word', async () => {
    const lookup = fakeLookupService();
    renderPanel({ state: allRight(), lookup });
    fireEvent.click(wordButton('something'));
    expect(screen.getByTestId('word-popup')).toBeTruthy();
    expect(popupWord()).toBe('something');
    expect(lookup.lookup).toHaveBeenCalledWith('something', expect.any(Function));
    expect(wordButton('something').getAttribute('aria-expanded')).toBe('true');

    fireEvent.click(wordButton('life.'));
    expect(screen.getAllByTestId('word-popup')).toHaveLength(1);
    expect(popupWord()).toBe('life');
    expect(wordButton('something').getAttribute('aria-expanded')).toBe('false');
    await waitFor(() => expect(screen.getByTestId('popup-ipa')).toBeTruthy());
  });

  it('closes the popup on Escape, on a mousedown outside, and on moving to another sentence', () => {
    const { rerender, props } = renderPanel({ state: allRight(), lookup: fakeLookupService() });
    fireEvent.click(wordButton('something'));
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.queryByTestId('word-popup')).toBeNull();

    fireEvent.click(wordButton('something'));
    fireEvent.mouseDown(screen.getByTestId('popup-word'));
    expect(screen.getByTestId('word-popup')).toBeTruthy();
    fireEvent.mouseDown(screen.getByPlaceholderText(t('inputPlaceholder')));
    expect(screen.queryByTestId('word-popup')).toBeNull();

    fireEvent.click(wordButton('something'));
    rerender(<DictationPanel {...props} state={sessionOf([EXAMPLE, 'Second one here.'], { type: 'next' }, { type: 'reveal' })} />);
    expect(screen.queryByTestId('word-popup')).toBeNull();
  });

  it('never opens a popup or looks up a word on arriving at another finished sentence (review #1)', () => {
    const LONG = 'Another long sentence with many words in it for testing the popup.';
    const lookup = fakeLookupService();
    const both = (...actions: Parameters<typeof sessionOf>[1][]) => sessionOf([EXAMPLE, LONG], ...actions);
    const { rerender, props } = renderPanel({ state: both({ type: 'reveal' }), lookup });
    fireEvent.click(wordButton('something'));
    expect(lookup.lookup).toHaveBeenCalledTimes(1);

    rerender(<DictationPanel {...props} state={both({ type: 'reveal' }, { type: 'next' }, { type: 'reveal' })} />);
    expect(screen.queryByTestId('word-popup')).toBeNull();
    expect(lookup.lookup).toHaveBeenCalledTimes(1);
    expect(lookup.lookup).not.toHaveBeenCalledWith('testing');
  });

  describe('looking up ahead', () => {
    afterEach(() => vi.useRealTimers());

    it('starts looking up a word the pointer rests on, before it is clicked', () => {
      vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
      const lookup = fakeLookupService();
      renderPanel({ state: allRight(), lookup });
      fireEvent.pointerEnter(wordButton('something'));
      vi.advanceTimersByTime(200);
      expect(lookup.prefetch).toHaveBeenCalledWith('something');
      expect(lookup.lookup).not.toHaveBeenCalled();
    });

    it('does not look up words the pointer only passes over', () => {
      vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
      const lookup = fakeLookupService();
      renderPanel({ state: allRight(), lookup });
      for (const w of ['want', 'to', 'talk']) {
        fireEvent.pointerEnter(wordButton(w));
        vi.advanceTimersByTime(40);
        fireEvent.pointerLeave(wordButton(w));
      }
      vi.advanceTimersByTime(1000);
      expect(lookup.prefetch).not.toHaveBeenCalled();
    });

    it('starts looking up on pointer down, before the click lands', () => {
      const lookup = fakeLookupService();
      renderPanel({ state: allRight(), lookup });
      fireEvent.pointerDown(wordButton('life.'));
      expect(lookup.prefetch).toHaveBeenCalledWith('life.');
    });
  });

  it('keeps splitting on the gaps in split mode while words open the popup', () => {
    const { props } = renderPanel({ state: sessionOf([EXAMPLE], { type: 'reveal' }), lookup: fakeLookupService() });
    fireEvent.click(screen.getByLabelText(t('more')));
    fireEvent.click(screen.getByText(t('splitHere')));
    fireEvent.click(screen.getAllByTestId('split-gap')[4]!);
    expect(props.dispatch).toHaveBeenCalledWith({ type: 'split', atWordIdx: 5 });
    fireEvent.click(wordButton('talk'));
    expect(popupWord()).toBe('talk');
  });

  it('has no clickable words and no translation without a lookup service', async () => {
    renderPanel({ state: allRight(), lookup: null });
    expect(lookupWords()).toHaveLength(0);
    await new Promise((r) => setTimeout(r, 0));
    expect(screen.queryByTestId('sentence-translation')).toBeNull();
  });

  it('translates the finished sentence in a Vietnamese UI only', async () => {
    const vi_ = fakeLookupService('vi');
    const { unmount } = renderPanel({ state: allRight(), lookup: vi_ });
    await waitFor(() => expect(screen.getByTestId('sentence-translation').textContent).toContain(`vi:${EXAMPLE}`));
    unmount();

    const en = fakeLookupService('en');
    renderPanel({ state: allRight(), lookup: en, t: createT('en') });
    await new Promise((r) => setTimeout(r, 0));
    expect(screen.queryByTestId('sentence-translation')).toBeNull();
    expect(en.translator.availability).not.toHaveBeenCalled();
  });

  it('does not translate a sentence that is not finished', async () => {
    const lookup = fakeLookupService('vi');
    renderPanel({ state: checked(), lookup });
    await new Promise((r) => setTimeout(r, 0));
    expect(screen.queryByTestId('sentence-translation')).toBeNull();
    expect(lookup.translator.translate).not.toHaveBeenCalled();
  });

  it('uses only the allowed button kinds with the popup and translation open (C7)', async () => {
    const allowed = ['dp-btn', 'dp-icon-btn', 'dp-tab', 'dp-word', 'dp-gap', 'dp-menu-item'];
    const { container } = renderPanel({ state: revealed(), lookup: fakeLookupService() });
    fireEvent.click(wordButton('something'));
    await waitFor(() => expect(screen.getByTestId('popup-ipa')).toBeTruthy());
    const odd = [...container.querySelectorAll('button')].filter((b) => !allowed.some((c) => b.classList.contains(c)));
    expect(odd.map((b) => b.outerHTML)).toEqual([]);
  });
});
