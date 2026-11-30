import type { ClickableElement } from '@/shared/types';
import { getSettings } from '@/shared/storage';
import { findTextField, focusForTyping } from './editable';

const INTERACTIVE_TAGS = new Set(['a', 'button', 'input', 'select', 'textarea']);
const INTERACTIVE_ROLES = new Set(['button', 'link', 'tab', 'menuitem', 'option', 'checkbox', 'radio']);
const SVG_TAGS = new Set(['svg', 'path', 'circle', 'rect', 'g', 'polygon', 'polyline', 'line', 'ellipse']);

export class LinkHints {
  private active = false;
  private hints: Map<string, ClickableElement> = new Map();
  private hintOverlay: HTMLElement | null = null;
  private currentInput = '';
  private settings = { activationKey: 'f', hintChars: '' };
  private focusedTextField = false;

  get isActive(): boolean {
    return this.active;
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

      const href = (el as HTMLAnchorElement).href;
      if (!href) {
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
    document.body.appendChild(overlay);
    return overlay;
  }

  private showHints() {
    const elements = this.getClickableElements();
    if (elements.length === 0) {
      // Nothing to label: close hint mode rather than swallow every key waiting for a hint.
      this.deactivate();
      this.showNotice('No clickable elements found');
      return;
    }

    const clickableElements = this.generateHints(elements);
    this.hints.clear();

    if (this.hintOverlay) this.hintOverlay.remove();
    this.hintOverlay = document.createElement('div');
    this.hintOverlay.className = 'easy-nav-hints-container';
    document.body.appendChild(this.hintOverlay);

    clickableElements.forEach((item) => {
      this.hints.set(item.hint, item);
      this.createHintOverlay(item.hint, item.rect);
    });
  }

  private showNotice(message: string) {
    const notice = document.createElement('div');
    notice.className = 'easy-nav-notice';
    notice.textContent = message;
    notice.style.cssText = 'position:fixed;top:10px;right:10px;background:#333;color:white;padding:10px 20px;border-radius:5px;z-index:999999;font-family:sans-serif;font-size:14px;box-shadow:0 2px 10px rgba(0,0,0,0.3);pointer-events:none;';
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

  private clickElement(hint: string) {
    const item = this.hints.get(hint);
    if (!item) return;
    const el = item.element;
    this.deactivate();

    // click() doesn't put the cursor in a text field, so focus it directly.
    const textField = findTextField(el);
    if (textField && focusForTyping(textField)) {
      this.focusedTextField = true;
      return;
    }

    if (el.click) {
      el.click();
    } else {
      el.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, view: window }));
    }
  }

  handleKey(event: KeyboardEvent): boolean {
    if (!this.active) {
      if (event.key.toLowerCase() === this.settings.activationKey.toLowerCase() && !event.ctrlKey && !event.metaKey) {
        event.preventDefault();
        event.stopPropagation();
        this.activate();
        return true;
      }
      return false;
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
        this.clickElement(matching[0]);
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
      this.hintOverlay = document.createElement('div');
      this.hintOverlay.className = 'easy-nav-hints-container';
      document.body.appendChild(this.hintOverlay);
      matching.forEach(([h, item]) => this.createHintOverlay(h, item.rect));
    }
  }

  activate() {
    this.active = true;
    this.currentInput = '';
    this.loadSettings();
    this.showHints();
  }

  deactivate() {
    this.active = false;
    this.currentInput = '';
    this.hideHints(true);
  }
}
