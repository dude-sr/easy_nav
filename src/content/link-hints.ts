import type { ClickableElement } from '@/shared/types';
import { getSettings } from '@/shared/storage';
import { clickLikeMouse } from './click';
import { copyText } from './clipboard';
import { findTextField, focusForTyping } from './editable';
import { isReachable, prepareMenuWatch } from './opened-menu';

const INTERACTIVE_TAGS = new Set(['a', 'button', 'input', 'select', 'textarea', 'summary']);
const INTERACTIVE_ROLES = new Set([
  'button', 'link', 'tab', 'menuitem', 'menuitemcheckbox', 'menuitemradio', 'treeitem',
  'option', 'checkbox', 'radio',
]);
// Roles that hold items. Focusable ones must not swallow the items inside them.
const CONTAINER_ROLES = new Set([
  'menu', 'menubar', 'listbox', 'tree', 'grid', 'tablist', 'tabpanel', 'dialog',
  'alertdialog', 'navigation', 'toolbar', 'radiogroup', 'group', 'region',
]);
const SVG_TAGS = new Set(['svg', 'path', 'circle', 'rect', 'g', 'polygon', 'polyline', 'line', 'ellipse']);

// What choosing a hint does: click the element, open its link in a new tab, or copy the link.
type HintMode = 'click' | 'newTab' | 'copy';
const LINK_ACTION_KEYS: Record<string, HintMode> = { o: 'newTab', c: 'copy' };

/** A link with an address of its own, which can be opened elsewhere or copied. */
function hasLinkAddress(el: HTMLElement): boolean {
  if (!(el instanceof HTMLAnchorElement)) return false;
  const raw = el.getAttribute('href')?.trim().toLowerCase();
  return !!raw && raw !== '#' && !raw.startsWith('javascript:');
}

export class LinkHints {
  private active = false;
  private mode: HintMode = 'click';
  private hints: Map<string, ClickableElement> = new Map();
  private hintOverlay: HTMLElement | null = null;
  private currentInput = '';
  private settings = { activationKey: 'f', hintChars: '' };
  private focusedTextField = false;
  // Set while only what a click opened (a menu, dropdown or sidebar) is being hinted.
  private scope: Set<HTMLElement> | null = null;
  // Set while waiting to see whether a click opens one.
  private cancelMenuWatch: (() => void) | null = null;

  get isActive(): boolean {
    return this.active || this.cancelMenuWatch !== null;
  }

  /**
   * True once after a hint put the cursor in a text field. The caller then leaves
   * navigation mode so the user's keys go into the field.
   */
  consumeFocusedTextField(): boolean {
    const focused = this.focusedTextField;
    this.focusedTextField = false;
    return focused;
  }

  constructor() {
    this.loadSettings();
    // A real mouse press means the user took over; leftover labels would eat their typing.
    window.addEventListener(
      'mousedown',
      (event) => {
        if (event.isTrusted && this.isActive) this.deactivate();
      },
      true
    );
  }

  private async loadSettings() {
    const settings = await getSettings();
    this.settings = settings.linkHints;
  }

  // Step 1: Is this element itself interactive, ignoring ancestors?
  private isNativelyInteractive(element: HTMLElement): boolean {
    const tag = element.tagName.toLowerCase();

    if (SVG_TAGS.has(tag)) return false;

    const rect = element.getBoundingClientRect();
    if (rect.width < 10 || rect.height < 10) return false;

    if (INTERACTIVE_TAGS.has(tag)) {
      if (tag === 'input' && element.getAttribute('type') === 'hidden') return false;
      return true;
    }

    const role = element.getAttribute('role');
    if (role && INTERACTIVE_ROLES.has(role)) return true;

    // Rich text editors (chat boxes, comment fields): only the editing host carries
    // the attribute, so its editable descendants don't get hints of their own.
    if (element.isContentEditable && element.hasAttribute('contenteditable')) return true;

    const tabIndex = element.getAttribute('tabindex');
    if (tabIndex !== null && parseInt(tabIndex) >= 0) return true;

    if (
      (element.onclick !== null || element.getAttribute('onclick') !== null) &&
      window.getComputedStyle(element).cursor === 'pointer'
    ) {
      return true;
    }

    return false;
  }

  // Every element that might be interactive, without computing any styles. Used to watch
  // for opened menus, where walking the whole page with styles is too slow on long pages.
  private listPossibleTargets(): HTMLElement[] {
    return Array.from(document.body.querySelectorAll<HTMLElement>('*')).filter(
      (el) =>
        INTERACTIVE_TAGS.has(el.tagName.toLowerCase()) ||
        el.hasAttribute('role') ||
        el.hasAttribute('tabindex') ||
        el.hasAttribute('contenteditable') ||
        el.onclick != null
    );
  }

  private isClickable(element: HTMLElement): boolean {
    const style = window.getComputedStyle(element);
    return (
      style.visibility === 'visible' &&
      style.pointerEvents !== 'none' &&
      this.isNativelyInteractive(element)
    );
  }

  // Step 2: Collect all candidates via TreeWalker, skipping hidden subtrees.
  private collectCandidates(): HTMLElement[] {
    const candidates: HTMLElement[] = [];

    const walker = document.createTreeWalker(
      document.body,
      NodeFilter.SHOW_ELEMENT,
      {
        acceptNode: (node) => {
          const el = node as HTMLElement;
          const style = window.getComputedStyle(el);

          // display:none hides the whole subtree. offsetParent is not a visibility test:
          // it is null for position:fixed elements, and full-page app shells
          // (`fixed inset-0`) are fixed, so checking it hid every element on such pages.
          if (style.display === 'none') {
            return NodeFilter.FILTER_REJECT;
          }

          // Descendants can turn visibility and pointer-events back on, so skip only this
          // element and keep walking its children.
          if (style.visibility !== 'visible' || style.pointerEvents === 'none') {
            return NodeFilter.FILTER_SKIP;
          }

          if (this.isNativelyInteractive(el)) {
            return NodeFilter.FILTER_ACCEPT;
          }

          return NodeFilter.FILTER_SKIP;
        },
      }
    );

    let node: Node | null;
    while ((node = walker.nextNode())) {
      candidates.push(node as HTMLElement);
    }

    return candidates;
  }

  // A focusable menu, list or scroll area holds things to click; it isn't one itself.
  private isContainer(el: HTMLElement, candidates: HTMLElement[]): boolean {
    const role = el.getAttribute('role');
    if (INTERACTIVE_TAGS.has(el.tagName.toLowerCase())) return false;
    if ((role && INTERACTIVE_ROLES.has(role)) || el.isContentEditable) return false;

    const inside = candidates.filter((other) => other !== el && el.contains(other)).length;
    if (role && CONTAINER_ROLES.has(role)) return inside > 0;
    // Without a role: several things inside and no pointer cursor means a wrapper, not a card.
    return inside > 1 && window.getComputedStyle(el).cursor !== 'pointer';
  }

  // Step 3: Remove descendants when an ancestor is already in the set.
  private deduplicateByAncestry(candidates: HTMLElement[]): HTMLElement[] {
    const set = new Set(candidates);

    return candidates.filter((el) => {
      let ancestor = el.parentElement;
      while (ancestor && ancestor !== document.body) {
        if (set.has(ancestor)) return false;
        ancestor = ancestor.parentElement;
      }
      return true;
    });
  }

  // Step 4: Among <a> elements sharing the same href, keep the largest one.
  private deduplicateByHref(candidates: HTMLElement[]): HTMLElement[] {
    const hrefMap = new Map<string, HTMLElement>();

    const others: HTMLElement[] = [];

    for (const el of candidates) {
      if (el.tagName.toLowerCase() !== 'a') {
        others.push(el);
        continue;
      }

      // `#` and `javascript:` links are separate actions that only share a placeholder.
      const raw = el.getAttribute('href');
      const href = (el as HTMLAnchorElement).href;
      if (!href || raw === '#' || raw?.startsWith('javascript:')) {
        others.push(el);
        continue;
      }

      const existing = hrefMap.get(href);
      if (!existing) {
        hrefMap.set(href, el);
      } else {
        const existingRect = existing.getBoundingClientRect();
        const elRect = el.getBoundingClientRect();
        if (elRect.width * elRect.height > existingRect.width * existingRect.height) {
          hrefMap.set(href, el);
        }
      }
    }

    return [...hrefMap.values(), ...others];
  }

  // Step 5: Drop elements outside the visible viewport.
  private filterInViewport(candidates: HTMLElement[]): HTMLElement[] {
    const vw = window.innerWidth;
    const vh = window.innerHeight;

    return candidates.filter((el) => {
      const r = el.getBoundingClientRect();
      return r.right > 0 && r.bottom > 0 && r.left < vw && r.top < vh;
    });
  }

  // Step 6: If two hints would render within 8px of each other, keep the larger element.
  private deduplicateByPosition(candidates: HTMLElement[]): HTMLElement[] {
    const THRESHOLD = 8;
    const kept: HTMLElement[] = [];

    for (const el of candidates) {
      const r = el.getBoundingClientRect();
      const elArea = r.width * r.height;

      const tooClose = kept.some((other) => {
        const or = other.getBoundingClientRect();
        return (
          Math.abs(r.left - or.left) < THRESHOLD &&
          Math.abs(r.top - or.top) < THRESHOLD
        );
      });

      if (!tooClose) {
        kept.push(el);
      } else {
        // Replace the existing one if this one is larger
        const idx = kept.findIndex((other) => {
          const or = other.getBoundingClientRect();
          return (
            Math.abs(r.left - or.left) < THRESHOLD &&
            Math.abs(r.top - or.top) < THRESHOLD
          );
        });
        if (idx !== -1) {
          const existingArea =
            kept[idx].getBoundingClientRect().width *
            kept[idx].getBoundingClientRect().height;
          if (elArea > existingArea) {
            kept[idx] = el;
          }
        }
      }
    }

    return kept;
  }

  private getClickableElements(): HTMLElement[] {
    let candidates = this.collectCandidates();
    const scope = this.scope;
    if (scope) {
      candidates = candidates.filter((el) => scope.has(el) && isReachable(el));
    }
    if (this.mode !== 'click') {
      // Filter before deduplicating, so a clickable card doesn't hide the link inside it.
      candidates = candidates.filter(hasLinkAddress);
    }
    const all = candidates;
    candidates = candidates.filter((el) => !this.isContainer(el, all));
    candidates = this.deduplicateByAncestry(candidates);
    candidates = this.deduplicateByHref(candidates);
    candidates = this.filterInViewport(candidates);
    candidates = this.deduplicateByPosition(candidates);
    return candidates;
  }

  private generateHints(elements: HTMLElement[]): ClickableElement[] {
    const chars = this.settings.hintChars || 'abcdefghijklmnopqrstuvwxyz0123456789';
    const hints: ClickableElement[] = [];

    let neededChars = 1;
    while (Math.pow(chars.length, neededChars) < elements.length) {
      neededChars++;
    }

    for (let i = 0; i < elements.length; i++) {
      let hint = '';
      let index = i;
      for (let j = 0; j < neededChars; j++) {
        hint = chars[index % chars.length] + hint;
        index = Math.floor(index / chars.length);
      }
      hints.push({ element: elements[i], hint, rect: elements[i].getBoundingClientRect() });
    }

    return hints;
  }

  private createHintOverlay(hint: string, rect: DOMRect): HTMLElement {
    const overlay = document.createElement('div');
    overlay.className = 'easy-nav-hint';
    overlay.textContent = hint;
    overlay.style.position = 'fixed';
    overlay.style.left = `${rect.left}px`;
    overlay.style.top = `${rect.top}px`;
    overlay.style.zIndex = '999999';
    overlay.style.pointerEvents = 'none';
    overlay.style.fontSize = '12px';
    overlay.style.fontWeight = 'bold';
    overlay.style.padding = '2px 6px';
    overlay.style.background = 'rgba(255, 255, 0, 0.9)';
    overlay.style.color = '#000';
    overlay.style.border = '1px solid #000';
    overlay.style.borderRadius = '3px';
    overlay.style.fontFamily = 'monospace';
    (this.hintOverlay ?? document.body).appendChild(overlay);
    return overlay;
  }

  // The labels' container is a popover so that they draw above everything, including
  // modal dialogs and other popovers, which no z-index can get over.
  private createHintContainer() {
    const container = document.createElement('div');
    container.className = 'easy-nav-hints-container';
    container.setAttribute('popover', 'manual');
    container.style.cssText =
      'position:fixed;inset:0;width:100%;height:100%;margin:0;padding:0;border:0;' +
      'background:transparent;overflow:visible;pointer-events:none;z-index:2147483647;';
    document.body.appendChild(container);
    container.showPopover?.();
    this.hintOverlay = container;
  }

  private showHints() {
    const elements = this.getClickableElements();
    if (elements.length === 0) {
      // Nothing to label: close hint mode rather than swallow every key waiting for a hint.
      const wasScoped = this.scope !== null;
      const mode = this.mode;
      this.deactivate();
      if (!wasScoped) {
        this.showNotice(mode === 'click' ? 'No clickable elements found' : 'No links found');
      }
      return;
    }

    const clickableElements = this.generateHints(elements);
    this.hints.clear();

    if (this.hintOverlay) this.hintOverlay.remove();
    this.createHintContainer();

    clickableElements.forEach((item) => {
      this.hints.set(item.hint, item);
      this.createHintOverlay(item.hint, item.rect);
    });
  }

  private showNotice(message: string) {
    const notice = document.createElement('div');
    notice.className = 'easy-nav-notice';
    notice.textContent = message;
    notice.style.cssText = 'position:fixed;top:10px;right:10px;background:#333;color:white;padding:10px 20px;border-radius:5px;z-index:999999;font-family:sans-serif;font-size:14px;box-shadow:0 2px 10px rgba(0,0,0,0.3);pointer-events:none;max-width:60vw;overflow:hidden;white-space:nowrap;text-overflow:ellipsis;';
    document.body.appendChild(notice);
    setTimeout(() => notice.remove(), 2000);
  }

  private hideHints(clearInput = false) {
    if (this.hintOverlay) {
      this.hintOverlay.remove();
      this.hintOverlay = null;
    }
    document.querySelectorAll('.easy-nav-hint').forEach((el) => el.remove());
    if (clearInput) {
      this.hints.clear();
      this.currentInput = '';
    }
  }

  private chooseHint(hint: string) {
    const item = this.hints.get(hint);
    if (!item) return;
    const el = item.element;
    const mode = this.mode;
    this.deactivate();

    if (mode !== 'click') {
      const { href } = el as HTMLAnchorElement;
      if (mode === 'newTab') {
        window.open(href, '_blank', 'noopener');
      } else {
        void this.copyLink(href);
      }
      return;
    }

    // click() doesn't put the cursor in a text field, so focus it directly.
    const textField = findTextField(el);
    if (textField && focusForTyping(textField)) {
      this.focusedTextField = true;
      return;
    }

    // If this click opens a menu, dropdown or sidebar, label what's inside it.
    const watch = prepareMenuWatch(
      el,
      () => this.listPossibleTargets(),
      (candidate) => this.isClickable(candidate)
    );
    void clickLikeMouse(el);
    this.cancelMenuWatch = watch((items) => {
      this.cancelMenuWatch = null;
      if (items.length > 0) this.showOpenedHints(items);
    });
  }

  private async copyLink(href: string) {
    const copied = await copyText(href);
    this.showNotice(copied ? `Link copied: ${href}` : 'Could not copy the link');
  }

  private showOpenedHints(items: HTMLElement[]) {
    this.active = true;
    this.currentInput = '';
    this.scope = new Set(items);
    this.showHints();
  }

  private stopMenuWatch() {
    this.cancelMenuWatch?.();
    this.cancelMenuWatch = null;
  }

  handleKey(event: KeyboardEvent): boolean {
    // The user moved on before anything opened: don't pop labels up under their next keys.
    if (this.cancelMenuWatch && !event.repeat) {
      this.stopMenuWatch();
    }

    if (!this.active) {
      // Ctrl/Cmd combinations, such as Ctrl+C, stay with the browser.
      if (event.ctrlKey || event.metaKey) return false;
      const key = event.key.toLowerCase();
      let mode: HintMode | undefined;
      if (key === this.settings.activationKey.toLowerCase()) {
        mode = 'click';
      } else if (!event.altKey) {
        mode = LINK_ACTION_KEYS[key];
      }
      if (!mode) return false;
      event.preventDefault();
      event.stopPropagation();
      this.activate(mode);
      return true;
    }

    if (event.key === 'Escape') {
      this.deactivate();
      return true;
    }

    if (event.key === 'Backspace') {
      event.preventDefault();
      event.stopPropagation();
      this.currentInput = this.currentInput.slice(0, -1);
      this.updateHints();
      return true;
    }

    if (event.key.length === 1 && !event.ctrlKey && !event.metaKey && !event.altKey) {
      event.preventDefault();
      event.stopPropagation();
      event.stopImmediatePropagation();

      this.currentInput += event.key.toLowerCase();

      const matching = Array.from(this.hints.keys()).filter((h) =>
        h.startsWith(this.currentInput)
      );

      if (matching.length === 1) {
        this.chooseHint(matching[0]);
      } else if (matching.length === 0) {
        this.currentInput = '';
        this.hideHints(true);
        this.showHints();
      } else {
        this.updateHints();
      }

      return true;
    }

    return false;
  }

  private updateHints() {
    if (this.hintOverlay) {
      this.hintOverlay.remove();
      this.hintOverlay = null;
    }
    document.querySelectorAll('.easy-nav-hint').forEach((el) => el.remove());

    if (this.currentInput === '') {
      this.showHints();
      return;
    }

    const matching = Array.from(this.hints.entries()).filter(([h]) =>
      h.startsWith(this.currentInput)
    );

    if (matching.length > 0) {
      this.createHintContainer();
      matching.forEach(([h, item]) => this.createHintOverlay(h, item.rect));
    }
  }

  activate(mode: HintMode = 'click') {
    this.mode = mode;
    this.active = true;
    this.currentInput = '';
    this.loadSettings();
    this.showHints();
  }

  deactivate() {
    this.stopMenuWatch();
    this.scope = null;
    this.mode = 'click';
    this.active = false;
    this.currentInput = '';
    this.hideHints(true);
  }
}
