import type { ComponentChildren, JSX } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';

export interface MenuItem {
  key: string;
  label: string;
  /** Set for items that show a state (the current speed, split mode on). */
  pressed?: boolean;
  onSelect(): void;
}

export interface MenuButtonProps {
  /** Accessible name of the trigger, and its tooltip unless `title` is given. */
  label: string;
  title?: string;
  buttonClass: string;
  content: ComponentChildren;
  items: MenuItem[];
  testId?: string;
}

/** A button that opens a small list of choices; closes on a pick, Escape or a click outside. */
export function MenuButton(p: MenuButtonProps): JSX.Element {
  const [open, setOpen] = useState(false);
  const wrap = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    // composedPath: inside a shadow root the event target is retargeted to the host.
    const onPointerDown = (e: Event) => {
      if (wrap.current && !e.composedPath().includes(wrap.current)) setOpen(false);
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    window.addEventListener('pointerdown', onPointerDown, true);
    window.addEventListener('mousedown', onPointerDown, true);
    window.addEventListener('keydown', onKeyDown, true);
    return () => {
      window.removeEventListener('pointerdown', onPointerDown, true);
      window.removeEventListener('mousedown', onPointerDown, true);
      window.removeEventListener('keydown', onKeyDown, true);
    };
  }, [open]);

  return (
    <div class="dp-menu-wrap" ref={wrap}>
      <button
        type="button"
        class={p.buttonClass}
        aria-label={p.label}
        aria-expanded={open}
        title={p.title ?? p.label}
        onClick={() => setOpen((o) => !o)}
      >
        {p.content}
      </button>
      {open && (
        <div class="dp-menu" data-testid={p.testId}>
          {p.items.map((item) => (
            <button
              type="button"
              key={item.key}
              class="dp-menu-item"
              aria-pressed={item.pressed}
              onClick={() => {
                setOpen(false);
                item.onSelect();
              }}
            >
              {item.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
