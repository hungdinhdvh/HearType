import type { Layout } from '../storage/schema';

const STYLE_ID = 'dictation-practice-page-style';

/** The only CSS the extension adds to YouTube's page: hide captions, and recommendations in the side layout. */
const PAGE_CSS = `
html[data-dp-active] .ytp-caption-window-container { display: none !important; }
html[data-dp-layout="side"] #secondary > :not(dictation-practice-panel) { display: none !important; }
`;

export function setPageMode(doc: Document, mode: { active: boolean; layout: Layout | 'hidden' }): void {
  const html = doc.documentElement;
  if (!mode.active) {
    html.removeAttribute('data-dp-active');
    html.removeAttribute('data-dp-layout');
    doc.getElementById(STYLE_ID)?.remove();
    return;
  }
  if (!doc.getElementById(STYLE_ID)) {
    const style = doc.createElement('style');
    style.id = STYLE_ID;
    style.textContent = PAGE_CSS;
    (doc.head ?? html).append(style);
  }
  html.setAttribute('data-dp-active', '');
  html.setAttribute('data-dp-layout', mode.layout);
}
