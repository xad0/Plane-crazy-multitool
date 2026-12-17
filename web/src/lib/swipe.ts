/** Which way a finger swipe went, or 0 when it was too short or too diagonal to mean "next tool". */
export function swipeDirection(dx: number, dy: number, minimum = 70): -1 | 0 | 1 {
  if (Math.abs(dx) < minimum || Math.abs(dy) > Math.abs(dx) * 0.5) return 0;
  return dx < 0 ? 1 : -1;  // swiping left shows the next tool
}

/** True when the element, or something around it, scrolls sideways, so a sideways drag there is for scrolling. */
export function scrollsSideways(el: Element | null, stop: Element): boolean {
  for (let node: Element | null = el; node && node !== stop; node = node.parentElement) {
    if (node instanceof HTMLElement && node.scrollWidth > node.clientWidth + 1 && /(auto|scroll)/.test(getComputedStyle(node).overflowX)) return true;
  }
  return false;
}
