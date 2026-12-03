/**
 * Click an element the way a mouse does: press, then release.
 * `element.click()` alone fires only `click`, so menus that open on `pointerdown`
 * or `mousedown` (Radix and similar libraries) never opened.
 */
export async function clickLikeMouse(el: HTMLElement): Promise<void> {
  const rect = el.getBoundingClientRect();
  const mouse: MouseEventInit = {
    bubbles: true,
    cancelable: true,
    composed: true,
    view: window,
    button: 0,
    clientX: rect.left + rect.width / 2,
    clientY: rect.top + rect.height / 2,
  };
  const pointer: PointerEventInit = { ...mouse, pointerId: 1, pointerType: 'mouse', isPrimary: true };

  // As in a real click, cancelling pointerdown suppresses mousedown and mouseup.
  const mouseAllowed = el.dispatchEvent(new PointerEvent('pointerdown', { ...pointer, buttons: 1 }));
  if (mouseAllowed) el.dispatchEvent(new MouseEvent('mousedown', { ...mouse, buttons: 1 }));

  // Let the page react to the press before the release, as it can with a real mouse.
  await new Promise((resolve) => setTimeout(resolve, 0));
  if (!el.isConnected) return;

  el.dispatchEvent(new PointerEvent('pointerup', pointer));
  if (mouseAllowed) el.dispatchEvent(new MouseEvent('mouseup', mouse));

  if (el.click) {
    el.click();
  } else {
    el.dispatchEvent(new MouseEvent('click', mouse));
  }
}
