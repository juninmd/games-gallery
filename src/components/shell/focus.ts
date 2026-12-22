type FocusTarget = Pick<HTMLElement, "tagName" | "isContentEditable"> & { closest: (selector: string) => unknown };

const isTextEntry = (el: Pick<HTMLElement, "tagName" | "isContentEditable">) => el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName);

export const isTyping = (el: EventTarget | null) => el instanceof HTMLElement && isTextEntry(el);

/** Text field in the page itself; one in a dialog is about to close with it, so it does not count. */
export const isTypingOutsideDialog = (el: FocusTarget | null) => !!el && isTextEntry(el) && !el.closest("dialog");

/** Next item of a roving-tabindex group for a key, or undefined when the key does not move. */
export function rovingIndex(key: string, index: number, length: number): number | undefined {
  if (key === "ArrowRight" || key === "ArrowDown") return (index + 1) % length;
  if (key === "ArrowLeft" || key === "ArrowUp") return (index - 1 + length) % length;
  if (key === "Home") return 0;
  if (key === "End") return length - 1;
  return undefined;
}

/** Scrolls a horizontal strip so its current item is visible, without moving the page. */
export function centerCurrent(strip: Element | null | undefined) {
  const item = strip?.querySelector('[aria-current]:not([aria-current="false"]), [aria-selected="true"]');
  if (!strip || !item || strip.scrollWidth <= strip.clientWidth) return;
  const s = strip.getBoundingClientRect();
  const i = item.getBoundingClientRect();
  strip.scrollLeft += i.left + i.width / 2 - (s.left + s.width / 2);
}
