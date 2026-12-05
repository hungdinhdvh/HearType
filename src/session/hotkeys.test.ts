import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createHotkeyMachine, installHotkeys, type KeyContext, type KeyEventLike } from './hotkeys';

const IDLE: KeyContext = { inPanelInput: false, inOtherEditable: false };
const PANEL: KeyContext = { inPanelInput: true, inOtherEditable: false };
const OTHER: KeyContext = { inPanelInput: false, inOtherEditable: true };

function ev(type: KeyEventLike['type'], key: string, code: string, mods: Partial<KeyEventLike> = {}): KeyEventLike {
  return { type, key, code, ctrlKey: false, altKey: false, metaKey: false, shiftKey: false, isComposing: false, ...mods };
}
const ctrlDown = ev('keydown', 'Control', 'ControlLeft', { ctrlKey: true });
const ctrlUp = ev('keyup', 'Control', 'ControlLeft');

describe('hotkey machine', () => {
  it('replays on a lone Ctrl press', () => {
    const m = createHotkeyMachine();
    expect(m.handle(ctrlDown, IDLE).command).toBeNull();
    expect(m.handle(ctrlUp, IDLE).command).toBe('replay');
  });
  it('ignores Ctrl used as a modifier (Ctrl+V)', () => {
    const m = createHotkeyMachine();
    m.handle(ctrlDown, PANEL);
    m.handle(ev('keydown', 'v', 'KeyV', { ctrlKey: true }), PANEL);
    expect(m.handle(ctrlUp, PANEL).command).toBeNull();
  });
  it('keeps waiting through auto-repeat of Ctrl', () => {
    const m = createHotkeyMachine();
    m.handle(ctrlDown, IDLE);
    m.handle({ ...ctrlDown, repeat: true }, IDLE);
    expect(m.handle(ctrlUp, IDLE).command).toBe('replay');
  });
  it('forgets a pending Ctrl after reset (e.g. Ctrl+click)', () => {
    const m = createHotkeyMachine();
    m.handle(ctrlDown, IDLE);
    m.reset();
    expect(m.handle(ctrlUp, IDLE).command).toBeNull();
  });
  it('Alt+. and Alt+, move between sentences by key code', () => {
    const m = createHotkeyMachine();
    expect(m.handle(ev('keydown', '.', 'Period', { altKey: true }), IDLE)).toMatchObject({ command: 'next', preventDefault: true });
    expect(m.handle(ev('keydown', '≥', 'Period', { altKey: true }), PANEL)).toMatchObject({ command: 'next', preventDefault: true });
    expect(m.handle(ev('keydown', '≤', 'Comma', { altKey: true }), IDLE)).toMatchObject({ command: 'prev', preventDefault: true });
    expect(m.handle(ev('keydown', '.', 'Period', { altKey: true, ctrlKey: true }), IDLE).command).toBeNull();
  });
  it('Enter checks only from the panel input, never while composing', () => {
    const m = createHotkeyMachine();
    expect(m.handle(ev('keydown', 'Enter', 'Enter'), PANEL)).toMatchObject({ command: 'enter', preventDefault: true });
    expect(m.handle(ev('keydown', 'Enter', 'Enter', { isComposing: true }), PANEL).command).toBeNull();
    expect(m.handle(ev('keydown', 'Process', 'Enter', { keyCode: 229 }), PANEL).command).toBeNull();
    expect(m.handle(ev('keydown', 'Enter', 'Enter', { shiftKey: true }), PANEL).command).toBeNull();
    expect(m.handle(ev('keydown', 'Enter', 'Enter'), IDLE).command).toBeNull();
  });
  it('isolates every key typed in the panel input', () => {
    const m = createHotkeyMachine();
    for (const type of ['keydown', 'keypress', 'keyup'] as const) {
      expect(m.handle(ev(type, 'k', 'KeyK'), PANEL)).toEqual({ command: null, preventDefault: false, stopPropagation: true });
    }
  });
  it('leaves other inputs on the page alone', () => {
    const m = createHotkeyMachine();
    expect(m.handle(ev('keydown', 'k', 'KeyK'), OTHER)).toEqual({ command: null, preventDefault: false, stopPropagation: false });
    expect(m.handle(ev('keydown', '.', 'Period', { altKey: true }), OTHER).command).toBeNull();
    m.handle(ctrlDown, IDLE);
    m.handle(ev('keydown', 'Control', 'ControlLeft', { ctrlKey: true }), OTHER);
    expect(m.handle(ctrlUp, IDLE).command).toBeNull();
  });
});

describe('installHotkeys', () => {
  let host: HTMLElement;
  let input: HTMLInputElement;
  let button: HTMLButtonElement;
  let search: HTMLInputElement;
  let uninstall: () => void;
  const commands: string[] = [];

  beforeEach(() => {
    document.body.innerHTML = '';
    commands.length = 0;
    host = document.createElement('dictation-practice-panel');
    const root = host.attachShadow({ mode: 'open' });
    input = document.createElement('input');
    button = document.createElement('button');
    root.append(input, button);
    search = document.createElement('input');
    document.body.append(search, host);
    uninstall = installHotkeys(window, host, (c) => commands.push(c));
  });
  afterEach(() => uninstall());

  const press = (target: Element, type: string, init: KeyboardEventInit) => {
    const e = new KeyboardEvent(type, { bubbles: true, composed: true, cancelable: true, ...init });
    target.dispatchEvent(e);
    return e;
  };

  it('keeps keys typed in the panel input away from page listeners', () => {
    const pageListener = vi.fn();
    document.addEventListener('keydown', pageListener);
    press(input, 'keydown', { key: 'k', code: 'KeyK' });
    document.removeEventListener('keydown', pageListener);
    expect(pageListener).not.toHaveBeenCalled();
  });

  it('keeps keys on other panel controls away from page listeners', () => {
    const pageListener = vi.fn();
    document.addEventListener('keydown', pageListener);
    press(button, 'keydown', { key: ' ', code: 'Space' });
    document.removeEventListener('keydown', pageListener);
    expect(pageListener).not.toHaveBeenCalled();
    expect(commands).toEqual([]);
  });

  it('lets keys typed in the YouTube search box through', () => {
    const pageListener = vi.fn();
    document.addEventListener('keydown', pageListener);
    press(search, 'keydown', { key: 'k', code: 'KeyK' });
    document.removeEventListener('keydown', pageListener);
    expect(pageListener).toHaveBeenCalled();
  });

  it('turns Enter in the panel input into a command and prevents its default', () => {
    const e = press(input, 'keydown', { key: 'Enter', code: 'Enter' });
    expect(commands).toEqual(['enter']);
    expect(e.defaultPrevented).toBe(true);
  });

  it('submits or resets the sentence-jump form on Enter / Escape without firing check or leaking digits to YouTube', () => {
    const form = document.createElement('form');
    const navInput = document.createElement('input');
    navInput.setAttribute('data-nav-input', '');
    form.append(navInput);
    host.shadowRoot!.append(form);

    const onSubmit = vi.fn((e: Event) => e.preventDefault());
    const onReset = vi.fn((e: Event) => e.preventDefault());
    const pageListener = vi.fn();
    form.addEventListener('submit', onSubmit);
    form.addEventListener('reset', onReset);
    document.addEventListener('keydown', pageListener);

    press(navInput, 'keydown', { key: '2', code: 'Digit2' });
    press(navInput, 'keydown', { key: 'Enter', code: 'Enter' });
    press(navInput, 'keydown', { key: 'Escape', code: 'Escape' });
    document.removeEventListener('keydown', pageListener);

    expect(pageListener).not.toHaveBeenCalled();
    expect(commands).toEqual([]);
    expect(onSubmit).toHaveBeenCalledTimes(1);
    expect(onReset).toHaveBeenCalledTimes(1);
  });

  it('works anywhere on the page for Ctrl and Alt+.', () => {
    press(document.body, 'keydown', { key: 'Control', code: 'ControlLeft', ctrlKey: true });
    press(document.body, 'keyup', { key: 'Control', code: 'ControlLeft' });
    press(document.body, 'keydown', { key: '.', code: 'Period', altKey: true });
    expect(commands).toEqual(['replay', 'next']);
  });

  it('cancels a pending Ctrl on mouse down and stops listening once uninstalled', () => {
    press(document.body, 'keydown', { key: 'Control', code: 'ControlLeft', ctrlKey: true });
    document.body.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }));
    press(document.body, 'keyup', { key: 'Control', code: 'ControlLeft' });
    uninstall();
    press(document.body, 'keydown', { key: '.', code: 'Period', altKey: true });
    expect(commands).toEqual([]);
  });
});
