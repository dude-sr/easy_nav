import { getSettings } from '@/shared/storage';
import type { ShortcutsSettings } from '@/shared/types';

interface ShortcutAction {
  execute: () => void;
}

export class Shortcuts {
  private settings: Pick<ShortcutsSettings, 'mappings'> = { mappings: {} };
  private keyBuffer: string[] = [];
  private keyBufferTimeout: number | null = null;
  private readonly BUFFER_TIMEOUT = 1000; // 1 second

  constructor() {
    this.loadSettings();
  }

  private async loadSettings() {
    const settings = await getSettings();
    this.settings = settings.shortcuts;
  }

  private getAction(actionName: string): ShortcutAction | null {
    const actions: Record<string, ShortcutAction> = {
      scrollDown: {
        execute: () => window.scrollBy({ top: 100, behavior: 'smooth' }),
      },
      scrollUp: {
        execute: () => window.scrollBy({ top: -100, behavior: 'smooth' }),
      },
      scrollLeft: {
        execute: () => window.scrollBy({ left: -100, behavior: 'smooth' }),
      },
      scrollRight: {
        execute: () => window.scrollBy({ left: 100, behavior: 'smooth' }),
      },
      scrollTop: {
        execute: () => window.scrollTo({ top: 0, behavior: 'smooth' }),
      },
      scrollBottom: {
        execute: () => window.scrollTo({ top: document.body.scrollHeight, behavior: 'smooth' }),
      },
      scrollPageUp: {
        execute: () => window.scrollBy({ top: -window.innerHeight * 0.8, behavior: 'smooth' }),
      },
      scrollPageDown: {
        execute: () => window.scrollBy({ top: window.innerHeight * 0.8, behavior: 'smooth' }),
      },
    };

    return actions[actionName] || null;
  }

  private checkShortcut(keys: string): boolean {
    const mapping = this.settings.mappings[keys];
    if (!mapping || !mapping.enabled) {
      return false;
    }

    const action = this.getAction(mapping.action);
    if (action) {
      action.execute();
      return true;
    }

    return false;
  }

  private clearKeyBuffer() {
    this.keyBuffer = [];
    if (this.keyBufferTimeout !== null) {
      clearTimeout(this.keyBufferTimeout);
      this.keyBufferTimeout = null;
    }
  }

  private processKeyBuffer() {
    const keyString = this.keyBuffer.join('');
    
    // Check for multi-character shortcuts first (longest first)
    const sortedKeys = Object.keys(this.settings.mappings).sort((a, b) => b.length - a.length);
    
    for (const shortcut of sortedKeys) {
      if (keyString === shortcut || keyString.endsWith(shortcut)) {
        if (this.checkShortcut(shortcut)) {
          this.clearKeyBuffer();
          return true;
        }
      }
    }
    
    // If no match, clear buffer after timeout
    if (this.keyBufferTimeout === null) {
      this.keyBufferTimeout = window.setTimeout(() => {
        this.clearKeyBuffer();
      }, this.BUFFER_TIMEOUT);
    }
    
    return false;
  }

  handleKey(event: KeyboardEvent): boolean {
    // Don't intercept keys when user is typing in input fields
    const target = event.target as HTMLElement;
    if (
      target &&
      (target.tagName === 'INPUT' ||
        target.tagName === 'TEXTAREA' ||
        target.isContentEditable ||
        target.getAttribute('contenteditable') === 'true')
    ) {
      // Only allow shortcuts in input if they're explicitly enabled or it's a special key
      if (event.key !== 'Escape' && !target.classList.contains('easy-nav-shortcut-enabled')) {
        return false;
      }
    }

    // Don't intercept if modifier keys are pressed (except for special cases)
    if (event.ctrlKey || event.metaKey || event.altKey) {
      return false;
    }

    const key = event.key.toLowerCase();
    
    // Handle single character shortcuts
    if (this.checkShortcut(key)) {
      event.preventDefault();
      event.stopPropagation();
      return true;
    }

    // Handle multi-character shortcuts (e.g., 'gg', 'G')
    this.keyBuffer.push(key);
    
    if (this.processKeyBuffer()) {
      event.preventDefault();
      event.stopPropagation();
      return true;
    }

    // If buffer is getting too long, clear it
    if (this.keyBuffer.length > 10) {
      this.clearKeyBuffer();
    }

    return false;
  }
}

