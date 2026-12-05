/** Every YouTube DOM selector the extension depends on lives here (spec 6: YouTube DOM changes are contained). */
export const SEL = {
  flexy: 'ytd-watch-flexy',
  secondary: '#secondary',
  below: '#below',
  player: '#movie_player',
  /** YouTube's action buttons (Like, Share…): the start button goes first in this row, before the ⋯ menu. */
  startAnchor: '#below ytd-watch-metadata #top-row #actions #top-level-buttons-computed',
} as const;

export function getVideoIdFromUrl(href: string): string | null {
  try {
    const u = new URL(href, 'https://www.youtube.com/');
    return u.pathname === '/watch' ? u.searchParams.get('v') || null : null;
  } catch {
    return null;
  }
}

/** `dictation=1`: opened from the popup to continue practising. */
export function hasAutostartParam(href: string): boolean {
  try {
    return new URL(href, 'https://www.youtube.com/').searchParams.get('dictation') === '1';
  } catch {
    return false;
  }
}

export function readPageState(doc: Document): { theater: boolean; twoColumns: boolean; fullscreen: boolean } {
  const flexy = doc.querySelector(SEL.flexy);
  return {
    theater: flexy?.hasAttribute('theater') ?? false,
    twoColumns: flexy?.hasAttribute('is-two-columns_') ?? false,
    fullscreen: doc.fullscreenElement != null,
  };
}

export function isDarkTheme(doc: Document): boolean {
  return doc.documentElement.hasAttribute('dark');
}

/** Resolves with the element once it exists, or null after `timeoutMs` or on abort. */
export function waitForElement(doc: Document, selector: string, timeoutMs: number, signal?: AbortSignal): Promise<Element | null> {
  const existing = doc.querySelector(selector);
  if (existing || signal?.aborted) return Promise.resolve(existing);
  return new Promise((resolve) => {
    const done = (el: Element | null) => {
      observer.disconnect();
      clearTimeout(timer);
      signal?.removeEventListener('abort', onAbort);
      resolve(el);
    };
    const onAbort = () => done(null);
    const observer = new MutationObserver(() => {
      const el = doc.querySelector(selector);
      if (el) done(el);
    });
    observer.observe(doc.documentElement, { childList: true, subtree: true });
    const timer = setTimeout(() => done(null), timeoutMs);
    signal?.addEventListener('abort', onAbort);
  });
}
