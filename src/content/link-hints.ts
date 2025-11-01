import type { ClickableElement } from '@/shared/types';
import { getSettings } from '@/shared/storage';

export class LinkHints {
  private active = false;
  private hints: Map<string, ClickableElement> = new Map();
  private hintOverlay: HTMLElement | null = null;
  private currentInput = '';
  private settings = { activationKey: 'f', hintChars: '' };

  constructor() {
    this.loadSettings();
  }

  private async loadSettings() {
    const settings = await getSettings();
    this.settings = settings.linkHints;
  }

  private isClickable(element: HTMLElement): boolean {
    // Skip hidden or very small elements
    const rect = element.getBoundingClientRect();
    if (rect.width < 10 || rect.height < 10) {
      return false;
    }
    
    // Skip SVG elements unless they're inside a clickable container
    const tagName = element.tagName.toLowerCase();
    if (tagName === 'svg' || tagName === 'path' || tagName === 'circle' || tagName === 'rect' || tagName === 'g') {
      // Only consider SVG elements if their parent is clearly clickable
      const parent = element.parentElement;
      if (parent && parent.tagName.toLowerCase() === 'a') {
        return true;
      }
      return false;
    }
    
    // Always include these interactive elements
    const clickableTags = ['a', 'button', 'input', 'select', 'textarea'];
    
    if (clickableTags.includes(tagName)) {
      if (tagName === 'input') {
        const type = element.getAttribute('type');
        // Skip hidden inputs
        if (type === 'hidden') {
          return false;
        }
        // Include other input types (text, checkbox, radio, submit, etc.)
        return true;
      }
      // Include buttons, selects, textareas, and links
      return true;
    }
    
    // Check for explicit interactive attributes
    const hasRole = element.getAttribute('role');
    if (hasRole === 'button' || hasRole === 'link' || hasRole === 'tab' || hasRole === 'menuitem') {
      return true;
    }
    
    // Check for tabindex (positive values indicate interactive elements)
    const tabIndex = element.getAttribute('tabindex');
    if (tabIndex && parseInt(tabIndex) >= 0) {
      return true;
    }
    
    // Check for click handlers on the element itself (not just parent)
    if (element.onclick !== null || element.getAttribute('onclick') !== null) {
      // But verify it's not just a decorative element
      const style = window.getComputedStyle(element);
      if (style.cursor === 'pointer' || style.cursor === 'grab') {
        return true;
      }
    }
    
    // Check parent for clickability (for elements inside clickable containers)
    let current: HTMLElement | null = element.parentElement;
    let depth = 0;
    while (current && depth < 3) { // Only check up to 3 levels deep
      const parentTag = current.tagName.toLowerCase();
      if (parentTag === 'a' || parentTag === 'button') {
        return true;
      }
      if (current.onclick !== null && current.getBoundingClientRect().width >= 20 && current.getBoundingClientRect().height >= 20) {
        return true;
      }
      current = current.parentElement;
      depth++;
    }
    
    return false;
  }

  private getClickableElements(): HTMLElement[] {
    const elements: HTMLElement[] = [];
    const seen = new WeakSet<HTMLElement>();
    const walker = document.createTreeWalker(
      document.body,
      NodeFilter.SHOW_ELEMENT,
      {
        acceptNode: (node) => {
          const element = node as HTMLElement;
          
          // Skip if we've already processed this element
          if (seen.has(element)) {
            return NodeFilter.FILTER_REJECT;
          }
          
          // Skip hidden elements
          if (element.offsetParent === null) {
            return NodeFilter.FILTER_REJECT;
          }
          
          // Skip elements with negative z-index or display none
          const style = window.getComputedStyle(element);
          if (style.display === 'none' || style.visibility === 'hidden' || style.pointerEvents === 'none') {
            return NodeFilter.FILTER_REJECT;
          }
          
          // Check if element is clickable
          if (this.isClickable(element)) {
            // For elements inside clickable parents, prefer the parent
            const parent = element.parentElement;
            if (parent && this.isClickable(parent)) {
              const parentTag = parent.tagName.toLowerCase();
              const elementTag = element.tagName.toLowerCase();
              
              // If parent is a link/button, prefer parent unless child is also interactive
              if ((parentTag === 'a' || parentTag === 'button') && 
                  elementTag !== 'a' && elementTag !== 'button' && 
                  !element.onclick && !element.getAttribute('onclick')) {
                // Skip child, will get parent instead
                return NodeFilter.FILTER_SKIP;
              }
            }
            
            seen.add(element);
            return NodeFilter.FILTER_ACCEPT;
          }
          
          return NodeFilter.FILTER_SKIP;
        },
      }
    );
    
    let node;
    while ((node = walker.nextNode())) {
      const element = node as HTMLElement;
      
      // Final check: ensure element has reasonable size
      const rect = element.getBoundingClientRect();
      if (rect.width >= 10 && rect.height >= 10) {
        elements.push(element);
      }
    }
    
    return elements;
  }

  private generateHints(elements: HTMLElement[]): ClickableElement[] {
    const chars = this.settings.hintChars || 'abcdefghijklmnopqrstuvwxyz0123456789';
    const hints: ClickableElement[] = [];
    
    // Calculate number of characters needed
    let neededChars = 1;
    while (Math.pow(chars.length, neededChars) < elements.length) {
      neededChars++;
    }
    
    for (let i = 0; i < elements.length; i++) {
      let hint = '';
      let index = i;
      
      // Generate hint string
      for (let j = 0; j < neededChars; j++) {
        hint = chars[index % chars.length] + hint;
        index = Math.floor(index / chars.length);
      }
      
      const rect = elements[i].getBoundingClientRect();
      hints.push({
        element: elements[i],
        hint,
        rect,
      });
    }
    
    return hints;
  }

  private createHintOverlay(hint: string, rect: DOMRect): HTMLElement {
    const overlay = document.createElement('div');
    overlay.className = 'easy-nav-hint';
    overlay.textContent = hint;
    overlay.style.position = 'fixed';
    overlay.style.left = `${rect.left + window.scrollX}px`;
    overlay.style.top = `${rect.top + window.scrollY}px`;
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
      return;
    }
    
    const clickableElements = this.generateHints(elements);
    this.hints.clear();
    
    // Create overlay container
    if (this.hintOverlay) {
      this.hintOverlay.remove();
    }
    this.hintOverlay = document.createElement('div');
    this.hintOverlay.className = 'easy-nav-hints-container';
    document.body.appendChild(this.hintOverlay);
    
    // Display hints
    clickableElements.forEach((item) => {
      this.hints.set(item.hint, item);
      this.createHintOverlay(item.hint, item.rect);
    });
  }

  private hideHints(clearInput: boolean = false) {
    if (this.hintOverlay) {
      this.hintOverlay.remove();
      this.hintOverlay = null;
    }
    
    // Remove all hint overlays
    document.querySelectorAll('.easy-nav-hint').forEach((el) => el.remove());
    
    // Only clear hints map if we're completely hiding (not just filtering)
    if (clearInput) {
      this.hints.clear();
      this.currentInput = '';
    }
  }

  private clickElement(hint: string) {
    const item = this.hints.get(hint);
    if (item) {
      const element = item.element;
      
      // Try to click the element
      if (element.click) {
        element.click();
      } else {
        // Fallback: create and dispatch click event
        const event = new MouseEvent('click', {
          bubbles: true,
          cancelable: true,
          view: window,
        });
        element.dispatchEvent(event);
      }
      
      this.deactivate();
    }
  }

  handleKey(event: KeyboardEvent): boolean {
    if (!this.active) {
      // Check for activation key
      if (event.key.toLowerCase() === this.settings.activationKey.toLowerCase() && !event.ctrlKey && !event.metaKey) {
        event.preventDefault();
        event.stopPropagation();
        this.activate();
        return true;
      }
      return false;
    }
    
    // Handle hint input
    if (event.key === 'Escape') {
      this.deactivate();
      return true;
    }
    
    // Handle backspace
    if (event.key === 'Backspace') {
      event.preventDefault();
      event.stopPropagation();
      this.currentInput = this.currentInput.slice(0, -1);
      this.updateHints();
      return true;
    }
    
    // Handle regular characters
    if (event.key.length === 1 && !event.ctrlKey && !event.metaKey && !event.altKey) {
      event.preventDefault();
      event.stopPropagation();
      event.stopImmediatePropagation();
      
      const char = event.key.toLowerCase();
      const previousInput = this.currentInput;
      this.currentInput += char;
      
      console.log('[Easy Nav Link Hints] Key pressed:', char, 'Current input:', this.currentInput);
      
      // Get all hints that start with current input
      const matchingHints = Array.from(this.hints.keys()).filter((hint) =>
        hint.toLowerCase().startsWith(this.currentInput)
      );
      
      console.log('[Easy Nav Link Hints] Matching hints:', matchingHints.length, matchingHints);
      
      if (matchingHints.length === 1) {
        // Exact match - click it
        console.log('[Easy Nav Link Hints] Exact match found, clicking:', matchingHints[0]);
        this.clickElement(matchingHints[0]);
      } else if (matchingHints.length === 0) {
        // No match - reset and show all hints again
        console.log('[Easy Nav Link Hints] No match, resetting');
        this.currentInput = '';
        this.hideHints(true); // Clear everything
        this.showHints();
      } else {
        // Multiple matches - filter to show only matching hints
        console.log('[Easy Nav Link Hints] Multiple matches, filtering hints');
        this.updateHints();
      }
      
      return true;
    }
    
    return false;
  }

  private updateHints() {
    // Only remove the visual overlays, don't clear the hints map or input
    if (this.hintOverlay) {
      this.hintOverlay.remove();
      this.hintOverlay = null;
    }
    
    // Remove all hint overlays
    document.querySelectorAll('.easy-nav-hint').forEach((el) => el.remove());
    
    if (this.currentInput === '') {
      this.showHints();
      return;
    }
    
    // Show only matching hints from the original hints map
    const matchingItems = Array.from(this.hints.entries()).filter(([hint]) =>
      hint.toLowerCase().startsWith(this.currentInput.toLowerCase())
    );
    
    if (matchingItems.length > 0) {
      // Create new overlay container
      this.hintOverlay = document.createElement('div');
      this.hintOverlay.className = 'easy-nav-hints-container';
      document.body.appendChild(this.hintOverlay);
      
      matchingItems.forEach(([hint, item]) => {
        this.createHintOverlay(hint, item.rect);
      });
    }
  }

  activate() {
    this.active = true;
    this.currentInput = ''; // Reset input when activating
    this.loadSettings();
    this.showHints();
  }

  deactivate() {
    this.active = false;
    this.currentInput = ''; // Reset input when deactivating
    this.hideHints(true); // Clear everything when deactivating
  }
}

