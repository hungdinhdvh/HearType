import { fireEvent, render, screen, within } from '@testing-library/preact';
import { describe, expect, it, vi } from 'vitest';
import { createT } from '../i18n';
import type { SessionState } from '../session/types';
import { DictationPanel, type DictationPanelProps } from './DictationPanel';
import { EXAMPLE, manySentences, sessionOf } from './test-utils';

const t = createT('vi');

function renderPanel(over: Partial<DictationPanelProps> & { state: SessionState | null }) {
  const props: DictationPanelProps = {
    layout: 'side',
    dark: false,
    t,
    trackKind: 'manual',
    notices: [],
    rate: 1,
    resume: null,
    dispatch: vi.fn(),
    onReplay: vi.fn(),
    onRate: vi.fn(),
    onSwapLayout: vi.fn(),
    onExit: vi.fn(),
    onResume: vi.fn(),
    ...over,
  };
  return { props, ...render(<DictationPanel {...props} />) };
}

const checked = () =>
  sessionOf([EXAMPLE, 'Second one here.'], { type: 'input', value: 'so today i want to talk to you about some thing that change my life' }, { type: 'enter' });

describe('DictationPanel', () => {
  it('shows the sentence counter and the caption kind', () => {
    renderPanel({ state: sessionOf(manySentences(148), { type: 'goto', index: 11 }), trackKind: 'asr' });
    expect(screen.getByText('Câu 12 / 148')).toBeTruthy();
    expect(screen.getByText(t('trackAsr'))).toBeTruthy();
  });

  it('shows masked wrong words that can be skipped after a check', () => {
    const { props } = renderPanel({ state: checked() });
    const line = screen.getByTestId('result-line');
    expect(line.querySelectorAll('.dp-word-ok')).toHaveLength(12);
    const masked = within(line).getAllByRole('button');
    expect(masked.map((b) => b.textContent)).toEqual(['*********', '*******']);
    fireEvent.click(masked[0]!);
    expect(props.dispatch).toHaveBeenCalledWith({ type: 'ignoreWord', wordIdx: 9 });
  });

  it('has no result line before the first check', () => {
    renderPanel({ state: sessionOf([EXAMPLE]) });
    expect(screen.queryByTestId('result-line')).toBeNull();
  });

  it('shows the whole sentence once the answer is shown', () => {
    renderPanel({ state: sessionOf([EXAMPLE], { type: 'reveal' }) });
    expect(screen.getByTestId('result-line').textContent?.replace(/\s+/g, ' ').trim()).toBe(EXAMPLE);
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

  it.each(['hint', 'check', 'replay', 'reveal'] as const)('puts focus back in the answer box after clicking %s', (key) => {
    renderPanel({ state: sessionOf([EXAMPLE, 'Second one here.']) });
    const box = screen.getByPlaceholderText(t('inputPlaceholder'));
    const button = screen.getByText((text) => text.includes(t(key)), { selector: 'button' });
    button.focus();
    fireEvent.click(button);
    expect(document.activeElement).toBe(box);
  });

  it('puts focus back in the answer box after picking a speed', () => {
    renderPanel({ state: sessionOf([EXAMPLE]) });
    const button = screen.getByText('0.5×');
    button.focus();
    fireEvent.click(button);
    expect(document.activeElement).toBe(screen.getByPlaceholderText(t('inputPlaceholder')));
  });

  it('wires the action buttons', () => {
    const { props } = renderPanel({ state: sessionOf([EXAMPLE, 'Second one here.']) });
    fireEvent.click(screen.getByText(t('check')));
    fireEvent.click(screen.getByText(t('hint')));
    fireEvent.click(screen.getByText(t('reveal')));
    fireEvent.click(screen.getByText(`${t('skip')} →`));
    fireEvent.click(screen.getByText(t('mergeNext')));
    expect((props.dispatch as ReturnType<typeof vi.fn>).mock.calls.map((c) => c[0].type)).toEqual(['enter', 'hint', 'reveal', 'skip', 'merge']);
    fireEvent.click(screen.getByText(`▶ ${t('replay')}`));
    expect(props.onReplay).toHaveBeenCalled();
    fireEvent.click(screen.getByText('0.75×'));
    expect(props.onRate).toHaveBeenCalledWith(0.75);
    fireEvent.click(screen.getByText(t('swapLayout')));
    expect(props.onSwapLayout).toHaveBeenCalled();
    fireEvent.click(screen.getByText(t('exit')));
    expect(props.onExit).toHaveBeenCalled();
  });

  it('offers merging except on the last sentence', () => {
    renderPanel({ state: sessionOf([EXAMPLE]) });
    expect(screen.queryByText(t('mergeNext'))).toBeNull();
  });

  it('splits between two words once the answer is shown', () => {
    const { props } = renderPanel({ state: sessionOf([EXAMPLE], { type: 'reveal' }) });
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

  it('hides the sentence list in the below layout until the progress bar is clicked', () => {
    renderPanel({ state: sessionOf(manySentences(5)), layout: 'below' });
    expect(screen.queryByTestId('sentence-list')).toBeNull();
    fireEvent.click(screen.getByTestId('progress-bar'));
    expect(screen.getByTestId('sentence-list')).toBeTruthy();
  });

  it('always shows the sentence list in the side layout', () => {
    renderPanel({ state: sessionOf(manySentences(5)), layout: 'side' });
    expect(screen.getByTestId('sentence-list')).toBeTruthy();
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
    fireEvent.click(screen.getByText(t('exit')));
    expect(props.onExit).toHaveBeenCalled();
  });

  it('shows notices above a session', () => {
    renderPanel({ state: sessionOf([EXAMPLE]), notices: ['tracksChanged', 'saveFailed'] });
    expect(screen.getByText(t('tracksChanged'))).toBeTruthy();
    expect(screen.getByText(t('saveFailed'))).toBeTruthy();
  });
});
