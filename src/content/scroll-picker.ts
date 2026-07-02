const SCROLL_AMOUNT = 150;
const SCROLL_PAGE_FRACTION = 0.8;
const HINT_CHARS = 'abcdefghijklmnopqrstuvwxyz';

type Mode = 'picking' | 'locked' | 'inactive';

interface ScrollTarget {
  element: HTMLElement | null; // null = main window
  hint: string;
  rect: DOMRect;
}

export class ScrollPicker {
  private mode: Mode = 'inactive';
  private targets: Map<string, ScrollTarget> = new Map();
  private lockedTarget: ScrollTarget | null = null;
  private currentInput = '';
  private hintContainer: HTMLElement | null = null;
  private lockedIndicator: HTMLElement | null = null;
  private savedOutline = '';
  private savedOutlineOffset = '';

  get isActive(): boolean {
    return this.mode !== 'inactive';
  }

  activate() {
    this.mode = 'picking';
    this.currentInput = '';
    this.showHints();
  }

  deactivate() {
    this.clearHints();
    this.clearLockedState();
    this.mode = 'inactive';
    this.currentInput = '';
    this.targets.clear();
    this.lockedTarget = null;
  }

  handleKey(event: KeyboardEvent): boolean {
    if (this.mode === 'picking') return this.handlePickingKey(event);
    if (this.mode === 'locked') return this.handleLockedKey(event);
    return false;
  }

  private handlePickingKey(event: KeyboardEvent): boolean {
    if (event.key === 'Escape') return false; // Let content.ts Escape handler clean up

    if (event.key.length === 1 && !event.ctrlKey && !event.metaKey && !event.altKey) {
      event.preventDefault();
      event.stopPropagation();
      event.stopImmediatePropagation();

      this.currentInput += event.key.toLowerCase();

      const matching = Array.from(this.targets.keys()).filter((h) =>
        h.startsWith(this.currentInput)
      );

      if (matching.length === 1) {
        this.lockTarget(this.targets.get(matching[0])!);
      } else if (matching.length === 0) {
        this.currentInput = '';
        this.clearHints();
        this.showHints();
      } else {
        this.updateHints();
      }

      return true;
    }

    return true; // Consume unrecognised keys while picking
  }

  private handleLockedKey(event: KeyboardEvent): boolean {
    if (event.key === 'Escape') return false; // Let content.ts Escape handler clean up

    switch (event.key) {
      case 'j':
      case 'ArrowDown':
        event.preventDefault();
        this.scroll(SCROLL_AMOUNT);
        return true;
      case 'k':
      case 'ArrowUp':
        event.preventDefault();
        this.scroll(-SCROLL_AMOUNT);
        return true;
      case 'd':
      case 'PageDown':
        event.preventDefault();
        this.scrollPage(1);
        return true;
      case 'u':
      case 'PageUp':
        event.preventDefault();
        this.scrollPage(-1);
        return true;
    }

    return false;
  }

  private scroll(amount: number) {
    const el = this.lockedTarget?.element;
    if (el) {
      el.scrollBy({ top: amount, behavior: 'smooth' });
    } else {
      window.scrollBy({ top: amount, behavior: 'smooth' });
    }
  }

  private scrollPage(direction: 1 | -1) {
    const el = this.lockedTarget?.element;
    const height = el ? el.clientHeight : window.innerHeight;
    this.scroll(direction * height * SCROLL_PAGE_FRACTION);
  }

  private lockTarget(target: ScrollTarget) {
    this.clearHints();
    this.lockedTarget = target;
    this.mode = 'locked';

    // Highlight the locked element
    if (target.element) {
      this.savedOutline = target.element.style.outline;
      this.savedOutlineOffset = target.element.style.outlineOffset;
      target.element.style.outline = '2px solid #667eea';
      target.element.style.outlineOffset = '-2px';
    }

    // Show status bar
    const indicator = document.createElement('div');
    indicator.className = 'easy-nav-scroll-indicator';
    indicator.textContent = 'Scroll locked — j/k scroll · d/u page · Esc exit';
    indicator.style.cssText = `
      position: fixed;
      bottom: 20px;
      left: 50%;
      transform: translateX(-50%);
      background: #667eea;
      color: white;
      padding: 8px 16px;
      border-radius: 6px;
      z-index: 999999;
      font-size: 13px;
      font-family: system-ui, -apple-system, sans-serif;
      pointer-events: none;
      box-shadow: 0 2px 8px rgba(0, 0, 0, 0.3);
      white-space: nowrap;
    `;
    document.body.appendChild(indicator);
    this.lockedIndicator = indicator;
  }

  private clearLockedState() {
    if (this.lockedIndicator) {
      this.lockedIndicator.remove();
      this.lockedIndicator = null;
    }
    if (this.lockedTarget?.element) {
      this.lockedTarget.element.style.outline = this.savedOutline;
      this.lockedTarget.element.style.outlineOffset = this.savedOutlineOffset;
    }
    this.savedOutline = '';
    this.savedOutlineOffset = '';
  }

  private findScrollTargets(): ScrollTarget[] {
    const targets: ScrollTarget[] = [];

    // Main window scroll
    if (document.documentElement.scrollHeight > window.innerHeight + 1) {
      targets.push({
        element: null,
        hint: '',
        rect: new DOMRect(0, 0, 120, 40),
      });
    }

    // Scrollable DOM elements
    const walker = document.createTreeWalker(
      document.body,
      NodeFilter.SHOW_ELEMENT,
      {
        acceptNode: (node) => {
          const el = node as HTMLElement;
          const style = window.getComputedStyle(el);

          if (style.display === 'none' || style.visibility === 'hidden') {
            return NodeFilter.FILTER_REJECT;
          }

          const oy = style.overflowY;
          const ox = style.overflowX;
          const scrollsY =
            (oy === 'auto' || oy === 'scroll') &&
            el.scrollHeight > el.clientHeight + 1;
          const scrollsX =
            (ox === 'auto' || ox === 'scroll') &&
            el.scrollWidth > el.clientWidth + 1;

          if (scrollsY || scrollsX) return NodeFilter.FILTER_ACCEPT;
          return NodeFilter.FILTER_SKIP;
        },
      }
    );

    let node: Node | null;
    while ((node = walker.nextNode())) {
      const el = node as HTMLElement;
      const rect = el.getBoundingClientRect();
      const inViewport =
        rect.width > 0 &&
        rect.height > 0 &&
        rect.right > 0 &&
        rect.bottom > 0 &&
        rect.left < window.innerWidth &&
        rect.top < window.innerHeight;

      if (inViewport) {
        targets.push({ element: el, hint: '', rect });
      }
    }

    return targets;
  }

  private showHints() {
    const targets = this.findScrollTargets();
    if (targets.length === 0) return;

    this.targets.clear();

    // Assign single-char hints (sufficient for typical page scroll count)
    targets.forEach((target, i) => {
      target.hint = HINT_CHARS[i] ?? String(i);
      this.targets.set(target.hint, target);
    });

    this.hintContainer = document.createElement('div');
    this.hintContainer.className = 'easy-nav-scroll-hints-container';
    document.body.appendChild(this.hintContainer);

    for (const [hint, target] of this.targets) {
      this.renderHint(hint, target);
    }
  }

  private renderHint(hint: string, target: ScrollTarget) {
    const label = document.createElement('div');
    label.className = 'easy-nav-scroll-hint';

    const isWindow = target.element === null;
    label.textContent = isWindow ? `${hint} (page)` : hint;
    label.style.cssText = `
      position: fixed;
      left: ${target.rect.left + 4}px;
      top: ${target.rect.top + 4}px;
      background: rgba(80, 100, 240, 0.92);
      color: white;
      padding: 2px 7px;
      font-size: 12px;
      font-weight: bold;
      font-family: monospace;
      border-radius: 3px;
      z-index: 999999;
      pointer-events: none;
      border: 1px solid rgba(0, 0, 0, 0.25);
      white-space: nowrap;
    `;
    this.hintContainer?.appendChild(label);
  }

  private clearHints() {
    if (this.hintContainer) {
      this.hintContainer.remove();
      this.hintContainer = null;
    }
    document.querySelectorAll('.easy-nav-scroll-hint').forEach((el) => el.remove());
  }

  private updateHints() {
    this.clearHints();

    const matching = Array.from(this.targets.entries()).filter(([h]) =>
      h.startsWith(this.currentInput)
    );

    if (matching.length === 0) return;

    this.hintContainer = document.createElement('div');
    this.hintContainer.className = 'easy-nav-scroll-hints-container';
    document.body.appendChild(this.hintContainer);

    for (const [hint, target] of matching) {
      this.renderHint(hint, target);
    }
  }
}
