export type HotkeyCommand = 'replay' | 'next' | 'prev' | 'enter';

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

/** Hotkey rules of spec 5.7 as a pure state machine (the only state: a lone Ctrl press pending). */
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
          if (!e.repeat) ctrlPending = true;
          return decision;
        }
        ctrlPending = false;

        if (e.altKey && !e.ctrlKey && !e.metaKey && (e.code === 'Period' || e.code === 'Comma')) {
          return { ...decision, command: e.code === 'Period' ? 'next' : 'prev', preventDefault: true };
        }
        if (e.key === 'Enter' && ctx.inPanelInput && !e.isComposing && e.keyCode !== 229 && !e.shiftKey) {
          return { ...decision, command: 'enter', preventDefault: true };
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
  win.addEventListener('blur', onReset);

  return () => {
    types.forEach((t) => win.removeEventListener(t, onKey as EventListener, true));
    win.removeEventListener('mousedown', onReset, true);
    win.removeEventListener('blur', onReset);
  };
}
