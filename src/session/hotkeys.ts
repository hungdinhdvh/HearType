export type Platform = 'mac' | 'other';

export interface PlatformNav {
  userAgentData?: { platform?: string };
  platform?: string;
  userAgent?: string;
}

export type HotkeyCommand =
  | 'enter'
  | 'replay'
  | 'togglePlay'
  | 'seekBack'
  | 'seekForward'
  | 'prev'
  | 'next'
  | 'hint'
  | 'reveal'
  | 'rateDown'
  | 'rateUp';

export interface ShortcutLabels {
  ctrl: string;
  replayCombo: string;
  replay: string;
  togglePlay: string;
  seekBack: string;
  seekForward: string;
  prev: string;
  next: string;
  hint: string;
  reveal: string;
  rateDown: string;
  rateUp: string;
  enter: string;
}

export function detectPlatform(
  nav: PlatformNav | undefined = typeof navigator !== 'undefined' ? (navigator as PlatformNav) : undefined,
): Platform {
  const raw = nav?.userAgentData?.platform || nav?.platform || nav?.userAgent || '';
  return /mac|iphone|ipad|ipod/i.test(raw) ? 'mac' : 'other';
}

export function shortcutLabels(platform: Platform): ShortcutLabels {
  const ctrl = platform === 'mac' ? '⌃' : 'Ctrl';
  const alt = (key: string) => (platform === 'mac' ? `⌥+${key}` : `Alt+${key}`);
  const replay = alt('R');
  return {
    ctrl,
    replayCombo: `${ctrl} / ${replay}`,
    replay,
    togglePlay: alt('K'),
    seekBack: alt('J'),
    seekForward: alt('L'),
    prev: alt(','),
    next: alt('.'),
    hint: alt('H'),
    reveal: alt('S'),
    rateDown: alt('['),
    rateUp: alt(']'),
    enter: 'Enter',
  };
}

export interface KeyEventLike {
  type: 'keydown' | 'keyup' | 'keypress';
  key: string;
  code: string;
  ctrlKey: boolean;
  altKey: boolean;
  metaKey: boolean;
  shiftKey: boolean;
  isComposing: boolean;
  keyCode?: number;
  repeat?: boolean;
}

export interface KeyContext {
  /** The key was typed in the panel's answer box. */
  inPanelInput: boolean;
  /** The key was typed in some other editable field of the page (search, comments). */
  inOtherEditable: boolean;
}

export interface KeyDecision {
  command: HotkeyCommand | null;
  preventDefault: boolean;
  stopPropagation: boolean;
}

const ALT_CHORDS: Record<string, { command: HotkeyCommand; allowRepeat: boolean }> = {
  KeyR: { command: 'replay', allowRepeat: false },
  KeyK: { command: 'togglePlay', allowRepeat: false },
  KeyJ: { command: 'seekBack', allowRepeat: true },
  KeyL: { command: 'seekForward', allowRepeat: true },
  Comma: { command: 'prev', allowRepeat: true },
  Period: { command: 'next', allowRepeat: true },
  KeyH: { command: 'hint', allowRepeat: true },
  KeyS: { command: 'reveal', allowRepeat: false },
  BracketLeft: { command: 'rateDown', allowRepeat: false },
  BracketRight: { command: 'rateUp', allowRepeat: false },
};

/** Hotkey rules of spec 5.7 (amended by cross-platform hotkeys spec) as a pure state machine. */
export function createHotkeyMachine(): { handle(e: KeyEventLike, ctx: KeyContext): KeyDecision; reset(): void } {
  let ctrlPending = false;

  return {
    reset() {
      ctrlPending = false;
    },
    handle(e, ctx) {
      const decision: KeyDecision = { command: null, preventDefault: false, stopPropagation: ctx.inPanelInput };
      if (ctx.inOtherEditable) {
        ctrlPending = false;
        return decision;
      }

      if (e.type === 'keydown') {
        if (e.key === 'Control') {
          if (e.altKey || e.metaKey || e.shiftKey) ctrlPending = false;
          else if (!e.repeat) ctrlPending = true;
          return decision;
        }
        ctrlPending = false;

        if (e.altKey && !e.ctrlKey && !e.metaKey && !e.shiftKey && !e.isComposing && e.keyCode !== 229) {
          const chord = ALT_CHORDS[e.code];
          if (chord) {
            return {
              ...decision,
              command: e.repeat && !chord.allowRepeat ? null : chord.command,
              preventDefault: true,
            };
          }
        }
        if (
          e.key === 'Enter' &&
          ctx.inPanelInput &&
          !e.isComposing &&
          e.keyCode !== 229 &&
          !e.shiftKey &&
          !e.ctrlKey &&
          !e.altKey &&
          !e.metaKey
        ) {
          return { ...decision, command: e.repeat ? null : 'enter', preventDefault: true };
        }
        return decision;
      }

      if (e.type === 'keyup' && e.key === 'Control' && ctrlPending) {
        ctrlPending = false;
        return { ...decision, command: 'replay' };
      }
      return decision;
    },
  };
}

function isEditable(node: EventTarget | undefined): boolean {
  if (!(node instanceof Element)) return false;
  const tag = node.tagName;
  if (tag === 'TEXTAREA' || tag === 'SELECT') return true;
  if (tag === 'INPUT') {
    const type = (node as HTMLInputElement).type;
    return !['button', 'checkbox', 'radio', 'submit', 'reset', 'range', 'color', 'file', 'image'].includes(type);
  }
  return (node as HTMLElement).isContentEditable === true || node.getAttribute('contenteditable') === 'true';
}

/**
 * Listens at window capture phase (before YouTube's own handlers). Any key event from inside the panel
 * (`host`, whose shadow root must be open so composedPath reaches the real target) is kept from the page.
 */
export function installHotkeys(win: Window, host: HTMLElement, onCommand: (c: HotkeyCommand) => void): () => void {
  const machine = createHotkeyMachine();

  const onKey = (e: KeyboardEvent) => {
    const path = e.composedPath();
    const target = path[0];
    const inPanel = path.includes(host);
    const inNavInput = inPanel && target instanceof HTMLInputElement && target.hasAttribute('data-nav-input');
    const editable = isEditable(target);
    const decision = machine.handle(
      {
        type: e.type as KeyEventLike['type'],
        key: e.key,
        code: e.code,
        ctrlKey: e.ctrlKey,
        altKey: e.altKey,
        metaKey: e.metaKey,
        shiftKey: e.shiftKey,
        isComposing: e.isComposing,
        keyCode: e.keyCode,
        repeat: e.repeat,
      },
      { inPanelInput: inPanel && editable && !inNavInput, inOtherEditable: !inPanel && editable },
    );
    if (decision.preventDefault) e.preventDefault();
    if (decision.stopPropagation || inPanel) e.stopPropagation();
    if (decision.command) onCommand(decision.command);
    else if (inNavInput && e.type === 'keydown' && !e.isComposing && e.keyCode !== 229) {
      if (e.key === 'Enter') {
        e.preventDefault();
        target.form?.requestSubmit();
      } else if (e.key === 'Escape') {
        e.preventDefault();
        target.form?.reset();
      }
    }
  };
  const onReset = () => machine.reset();

  const types = ['keydown', 'keyup', 'keypress'] as const;
  types.forEach((t) => win.addEventListener(t, onKey as EventListener, true));
  win.addEventListener('mousedown', onReset, true);
  win.addEventListener('compositionstart', onReset, true);
  win.addEventListener('blur', onReset);
  win.document.addEventListener('visibilitychange', onReset);

  return () => {
    types.forEach((t) => win.removeEventListener(t, onKey as EventListener, true));
    win.removeEventListener('mousedown', onReset, true);
    win.removeEventListener('compositionstart', onReset, true);
    win.removeEventListener('blur', onReset);
    win.document.removeEventListener('visibilitychange', onReset);
  };
}
