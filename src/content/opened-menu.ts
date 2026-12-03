// Finds the menu, dropdown or sidebar that a click opened, so it can be hinted straight away.
// Many pages mark these up with nothing but CSS, so this compares what was on screen
// before the click with what is there after it.

const POPUP_SELECTOR =
  'dialog, menu, nav, aside, details, [popover], [aria-modal="true"], [role="menu"], ' +
  '[role="listbox"], [role="dialog"], [role="alertdialog"], [role="navigation"], [role="tree"]';
// Toasts and live announcements also appear after a click, but nobody opened them.
const NOTIFICATION_SELECTOR = '[role="status"], [role="alert"], [aria-live]:not([aria-live="off"])';
// Waits between looks after a click: about a second in total, enough for slide-in
// animations and menus that load their items first.
const CHECK_DELAYS = [60, 80, 80, 100, 150, 200, 300];

/**
 * Returns a test for whether the user could already see an element, possibly after
 * scrolling. Make a new one for each look at the page: it remembers what it computed.
 */
function createShownTest(): (el: HTMLElement) => boolean {
  const fixed = new Map<HTMLElement, boolean>();
  function isInFixedLayer(el: HTMLElement | null): boolean {
    if (!el || el === document.body) return false;
    let result = fixed.get(el);
    if (result === undefined) {
      result = getComputedStyle(el).position === 'fixed' || isInFixedLayer(el.parentElement);
      fixed.set(el, result);
    }
    return result;
  }

  return (el) => {
    const r = el.getBoundingClientRect();
    if (r.width === 0 || r.height === 0) return false;
    if (el.checkVisibility && !el.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true })) {
      return false;
    }
    // Parked off the side, like a closed drawer.
    if (r.right <= 0 || r.left >= window.innerWidth) return false;
    // Above or below the screen only counts as hidden if scrolling cannot bring it in.
    return !((r.bottom <= 0 || r.top >= window.innerHeight) && isInFixedLayer(el));
  };
}

/** Whether a mouse could reach the element: nothing covers it and no scroll area clips it. */
export function isReachable(el: HTMLElement): boolean {
  const r = el.getClientRects()[0];
  if (!r) return false;
  const x = (Math.max(r.left, 0) + Math.min(r.right, window.innerWidth)) / 2;
  const y = (Math.max(r.top, 0) + Math.min(r.bottom, window.innerHeight)) / 2;
  const hit = document.elementFromPoint(x, y);
  if (!hit) return false;
  if (el.contains(hit)) return true;
  // Styled checkboxes and radios are covered by their own label.
  return el.closest('label')?.contains(hit) ?? false;
}

/** The clicked element says itself that it has just opened something. */
function declaresPopup(trigger: HTMLElement): boolean {
  if (trigger.getAttribute('role') === 'tab') return false;
  const expanded = trigger.getAttribute('aria-expanded');
  if (expanded !== null) return expanded === 'true';
  const popup = trigger.getAttribute('aria-haspopup');
  if (popup !== null && popup !== 'false') return true;
  return trigger.tagName === 'SUMMARY';
}

/** The element sits in a floating layer or menu-like container that was not on screen before. */
function isInNewPopup(el: HTMLElement, shownBefore: HTMLElement[]): boolean {
  for (let node = el.parentElement; node && node !== document.body; node = node.parentElement) {
    const { position } = getComputedStyle(node);
    if (position === 'fixed' || position === 'absolute' || node.matches(POPUP_SELECTOR)) {
      const layer = node;
      // A layer that already had things to click was there before; this isn't it opening.
      return !shownBefore.some((other) => layer.contains(other));
    }
  }
  return false;
}

function isWithin(inner: DOMRect, outer: DOMRect): boolean {
  const x = inner.left + inner.width / 2;
  const y = inner.top + inner.height / 2;
  return x >= outer.left && x <= outer.right && y >= outer.top && y <= outer.bottom;
}

/** What is off screen can't be labelled; this is also the cheapest test to fail. */
function isOnScreen(el: HTMLElement): boolean {
  const r = el.getBoundingClientRect();
  return r.right > 0 && r.bottom > 0 && r.left < window.innerWidth && r.top < window.innerHeight;
}

const pageAddress = () => location.href.split('#')[0];

/**
 * Call just before clicking `trigger`. `list` returns every element that might be
 * clickable and must be cheap, as it runs repeatedly; `isClickable` settles it.
 * Call the returned function after the click: it watches for a menu, dropdown or
 * sidebar, then passes what can be clicked inside it to `onDone` (an empty list if
 * nothing opened). It returns a function that cancels the watch.
 */
export function prepareMenuWatch(
  trigger: HTMLElement,
  list: () => HTMLElement[],
  isClickable: (el: HTMLElement) => boolean
) {
  const wasShown = createShownTest();
  const shownBefore = list().filter((el) => wasShown(el) && isClickable(el));
  const before = new Set(shownBefore);
  const triggerRect = trigger.getBoundingClientRect();
  const address = pageAddress();

  function findOpened(): HTMLElement[] {
    const isShown = createShownTest();
    // Only elements that weren't already showing are examined, which keeps long pages fast.
    const added = list().filter(
      (el) =>
        !before.has(el) &&
        isOnScreen(el) &&
        isShown(el) &&
        isClickable(el) &&
        isReachable(el) &&
        !el.closest(NOTIFICATION_SELECTOR)
    );
    const items = declaresPopup(trigger) ? added : added.filter((el) => isInNewPopup(el, shownBefore));
    // A button that was only swapped for another one in the same spot is not a menu.
    const swapped = items.every((el) => isWithin(el.getBoundingClientRect(), triggerRect));
    return swapped ? [] : items;
  }

  return function watch(onDone: (items: HTMLElement[]) => void): () => void {
    let step = 0;
    let previousLayout = '';
    let timer = window.setTimeout(check, CHECK_DELAYS[0]);

    function check() {
      // The click went to another page (single-page apps change the address in place).
      if (pageAddress() !== address) {
        onDone([]);
        return;
      }
      const items = findOpened();
      const layout = items
        .map((el) => {
          const r = el.getBoundingClientRect();
          return `${Math.round(r.left)},${Math.round(r.top)}`;
        })
        .join(' ');
      step++;
      // Done once the items stop moving, so labels don't land mid-animation.
      if ((layout !== '' && layout === previousLayout) || step === CHECK_DELAYS.length) {
        onDone(items);
        return;
      }
      previousLayout = layout;
      timer = window.setTimeout(check, CHECK_DELAYS[step]);
    }

    return () => window.clearTimeout(timer);
  };
}
