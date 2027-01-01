/**
 * Moves focus to `element` and brings `anchor` to the top of the screen at once.
 *
 * Plain focus() glides, because the page uses `scroll-behavior: smooth`. When
 * the layout has just changed (an error list appears, the form becomes a
 * confirmation) ScrollTrigger re-measures about 100 ms later, and that stops a
 * glide part-way, leaving the guest looking at the wrong part of the page.
 * Each target sets its own scroll-margin-top to clear the floating controls.
 */
export function focusInView(element: HTMLElement | null, anchor: Element | null = element): void {
  element?.focus({ preventScroll: true });
  // jsdom and very old in-app browsers may not have scrollIntoView.
  if (typeof anchor?.scrollIntoView === 'function') anchor.scrollIntoView({ behavior: 'instant', block: 'start' });
}
