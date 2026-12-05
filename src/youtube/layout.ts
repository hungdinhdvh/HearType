import type { Layout } from '../storage/schema';

/** The layout to show (spec 5.5): the saved one, except below in theater/one-column, hidden in fullscreen. */
export function resolveLayout(
  saved: Layout,
  page: { theater: boolean; twoColumns: boolean; fullscreen: boolean },
): Layout | 'hidden' {
  if (page.fullscreen) return 'hidden';
  if (page.theater || !page.twoColumns) return 'below';
  return saved;
}
