import { getSettings } from '@/shared/storage';
import { focusForTyping, isTextEditable } from './editable';

// Commands that move the cursor or selection stay open briefly so the user sees the result.
const DELAYED_CLOSE_PREFIXES = ['select-', 'move-', 'next-', 'prev-'];

interface Command {
  id: string;
  name: string;
  description: string;
  action: () => void;
  keywords: string[];
}

export class CommandPalette {
  private active = false;
  private overlay: HTMLElement | null = null;
  private input: HTMLInputElement | null = null;
  private results: HTMLElement | null = null;
  private commands: Command[] = [];
  private filteredCommands: Command[] = [];
  private selectedIndex = 0;
  private settings = { activationKey: 'p' };
  private previousActiveElement: HTMLElement | null = null;
  private previousSelection: { start: number; end: number } | null = null;
  private focusedTextField = false;

  constructor() {
    this.registerDefaultCommands();
    this.loadSettings();
  }

  get isActive(): boolean {
    return this.active;
  }

  /**
   * True once after a command left the cursor in a page text field. The caller then
   * leaves navigation mode so the user's keys go into the field.
   */
  consumeFocusedTextField(): boolean {
    const focused = this.focusedTextField;
    this.focusedTextField = false;
    return focused;
  }

  private async loadSettings() {
    const settings = await getSettings();
    this.settings = settings.commandPalette;
  }

  private registerDefaultCommands() {
    this.commands = [
      {
        id: 'scroll-top',
        name: 'Scroll to Top',
        description: 'Scroll to the top of the page',
        action: () => window.scrollTo({ top: 0, behavior: 'smooth' }),
        keywords: ['scroll', 'top', 'beginning'],
      },
      {
        id: 'scroll-bottom',
        name: 'Scroll to Bottom',
        description: 'Scroll to the bottom of the page',
        action: () => window.scrollTo({ top: document.body.scrollHeight, behavior: 'smooth' }),
        keywords: ['scroll', 'bottom', 'end'],
      },
      {
        id: 'reload',
        name: 'Reload Page',
        description: 'Reload the current page',
        action: () => window.location.reload(),
        keywords: ['reload', 'refresh'],
      },
      {
        id: 'back',
        name: 'Go Back',
        description: 'Go back in browser history',
        action: () => window.history.back(),
        keywords: ['back', 'history'],
      },
      {
        id: 'forward',
        name: 'Go Forward',
        description: 'Go forward in browser history',
        action: () => window.history.forward(),
        keywords: ['forward', 'history'],
      },
      {
        id: 'focus-search',
        name: 'Focus Search Box',
        description: 'Focus the first search input on the page',
        action: () => {
          // The first match can be hidden (e.g. a collapsed mobile search), so try each.
          const searchInputs = document.querySelectorAll<HTMLInputElement>(
            'input[type="search"], input[name*="search"], input[id*="search"]'
          );
          for (const searchInput of searchInputs) {
            if (isTextEditable(searchInput) && focusForTyping(searchInput)) return;
          }
          this.showNotification('No search box found');
        },
        keywords: ['search', 'focus', 'input'],
      },
      {
        id: 'toggle-reader',
        name: 'Toggle Reader Mode',
        description: 'Toggle reader mode if available',
        action: () => {
          // This would need browser API access
          console.log('Reader mode toggle (requires browser API)');
        },
        keywords: ['reader', 'read'],
      },
      {
        id: 'move-to-paragraph-start',
        name: 'Move to Beginning of Paragraph',
        description: 'Place cursor at the start of the current paragraph',
        action: () => {
          try {
            const paragraph = this.findCurrentParagraph(this.previousActiveElement);
            if (paragraph) {
              if (this.moveCursorToElement(paragraph, 'start')) {
                this.showNotification('Moved to beginning of paragraph');
              } else {
                this.showNotification('Failed to move cursor');
              }
            } else {
              this.showNotification('No paragraph found');
            }
          } catch (error) {
            console.error('[Easy Nav] Error moving to paragraph start:', error);
            this.showNotification('Failed to move to paragraph start');
          }
        },
        keywords: ['move', 'paragraph', 'start', 'beginning', 'begin'],
      },
      {
        id: 'move-to-paragraph-end',
        name: 'Move to End of Paragraph',
        description: 'Place cursor at the end of the current paragraph',
        action: () => {
          try {
            const paragraph = this.findCurrentParagraph(this.previousActiveElement);
            if (paragraph) {
              if (this.moveCursorToElement(paragraph, 'end')) {
                this.showNotification('Moved to end of paragraph');
              } else {
                this.showNotification('Failed to move cursor');
              }
            } else {
              this.showNotification('No paragraph found');
            }
          } catch (error) {
            console.error('[Easy Nav] Error moving to paragraph end:', error);
            this.showNotification('Failed to move to paragraph end');
          }
        },
        keywords: ['move', 'paragraph', 'end'],
      },
      {
        id: 'next-paragraph',
        name: 'Next Paragraph',
        description: 'Move cursor to the start of the next paragraph',
        action: () => {
          try {
            const target = this.findNearestParagraph('next');
            if (target) {
              if (this.moveCursorToElement(target, 'start')) {
                this.showNotification('Moved to next paragraph');
              } else {
                this.showNotification('Failed to move cursor');
              }
            } else {
              this.showNotification('No next paragraph found');
            }
          } catch (error) {
            console.error('[Easy Nav] Error moving to next paragraph:', error);
            this.showNotification('Failed to move to next paragraph');
          }
        },
        keywords: ['next', 'paragraph', 'forward', 'down'],
      },
      {
        id: 'prev-paragraph',
        name: 'Previous Paragraph',
        description: 'Move cursor to the start of the previous paragraph',
        action: () => {
          try {
            const target = this.findNearestParagraph('prev');
            if (target) {
              if (this.moveCursorToElement(target, 'start')) {
                this.showNotification('Moved to previous paragraph');
              } else {
                this.showNotification('Failed to move cursor');
              }
            } else {
              this.showNotification('No previous paragraph found');
            }
          } catch (error) {
            console.error('[Easy Nav] Error moving to previous paragraph:', error);
            this.showNotification('Failed to move to previous paragraph');
          }
        },
        keywords: ['previous', 'paragraph', 'back', 'up'],
      },
      {
        id: 'next-header',
        name: 'Next Header',
        description: 'Move cursor to the next heading (h1-h6)',
        action: () => {
          try {
            const target = this.findNearestHeader('next');
            if (target) {
              if (this.moveCursorToElement(target, 'start')) {
                const tagName = target.tagName.toLowerCase();
                this.showNotification(`Moved to next ${tagName}`);
              } else {
                this.showNotification('Failed to move cursor');
              }
            } else {
              this.showNotification('No next header found');
            }
          } catch (error) {
            console.error('[Easy Nav] Error moving to next header:', error);
            this.showNotification('Failed to move to next header');
          }
        },
        keywords: ['next', 'header', 'heading', 'h1', 'h2', 'forward'],
      },
      {
        id: 'prev-header',
        name: 'Previous Header',
        description: 'Move cursor to the previous heading',
        action: () => {
          try {
            const target = this.findNearestHeader('prev');
            if (target) {
              if (this.moveCursorToElement(target, 'start')) {
                const tagName = target.tagName.toLowerCase();
                this.showNotification(`Moved to previous ${tagName}`);
              } else {
                this.showNotification('Failed to move cursor');
              }
            } else {
              this.showNotification('No previous header found');
            }
          } catch (error) {
            console.error('[Easy Nav] Error moving to previous header:', error);
            this.showNotification('Failed to move to previous header');
          }
        },
        keywords: ['previous', 'header', 'heading', 'back'],
      },
      {
        id: 'select-paragraph',
        name: 'Select Paragraph',
        description: 'Select the entire current paragraph',
        action: () => {
          try {
            const paragraph = this.findCurrentParagraph(this.previousActiveElement);
            if (paragraph) {
              if (this.selectElementText(paragraph)) {
                const text = paragraph.textContent || '';
                const preview = text.substring(0, 30);
                this.showNotification(`Selected paragraph: "${preview}${text.length > 30 ? '...' : ''}"`);
              } else {
                this.showNotification('Failed to select paragraph');
              }
            } else {
              this.showNotification('No paragraph found');
            }
          } catch (error) {
            console.error('[Easy Nav] Error selecting paragraph:', error);
            this.showNotification('Failed to select paragraph');
          }
        },
        keywords: ['select', 'paragraph', 'all'],
      },
      {
        id: 'select-header',
        name: 'Select Header',
        description: 'Select the entire current header text',
        action: () => {
          try {
            const header = this.findCurrentHeader(this.previousActiveElement);
            if (header) {
              if (this.selectElementText(header)) {
                const text = header.textContent || '';
                this.showNotification(`Selected header: "${text.substring(0, 50)}${text.length > 50 ? '...' : ''}"`);
              } else {
                this.showNotification('Failed to select header');
              }
            } else {
              this.showNotification('No header found');
            }
          } catch (error) {
            console.error('[Easy Nav] Error selecting header:', error);
            this.showNotification('Failed to select header');
          }
        },
        keywords: ['select', 'header', 'heading'],
      },
    ];
  }

  private createOverlay() {
    if (this.overlay) {
      return;
    }

    this.overlay = document.createElement('div');
    this.overlay.className = 'easy-nav-command-palette';
    this.overlay.style.position = 'fixed';
    this.overlay.style.top = '20%';
    this.overlay.style.left = '50%';
    this.overlay.style.transform = 'translateX(-50%)';
    this.overlay.style.width = '600px';
    this.overlay.style.maxWidth = '90vw';
    this.overlay.style.zIndex = '999999';
    this.overlay.style.background = 'rgba(255, 255, 255, 0.95)';
    this.overlay.style.border = '1px solid #ccc';
    this.overlay.style.borderRadius = '8px';
    this.overlay.style.boxShadow = '0 4px 20px rgba(0, 0, 0, 0.3)';
    this.overlay.style.fontFamily = 'system-ui, -apple-system, sans-serif';

    // Input field
    this.input = document.createElement('input');
    this.input.type = 'text';
    this.input.placeholder = 'Type a command...';
    this.input.style.width = '100%';
    this.input.style.padding = '12px 16px';
    this.input.style.fontSize = '16px';
    this.input.style.border = 'none';
    this.input.style.outline = 'none';
    this.input.style.background = 'transparent';
    this.input.style.boxSizing = 'border-box';

    // Results container
    this.results = document.createElement('div');
    this.results.className = 'easy-nav-command-results';
    this.results.style.maxHeight = '400px';
    this.results.style.overflowY = 'auto';
    this.results.style.borderTop = '1px solid #eee';

    this.overlay.appendChild(this.input);
    this.overlay.appendChild(this.results);

    // Backdrop
    const backdrop = document.createElement('div');
    backdrop.className = 'easy-nav-command-backdrop';
    backdrop.style.position = 'fixed';
    backdrop.style.top = '0';
    backdrop.style.left = '0';
    backdrop.style.width = '100%';
    backdrop.style.height = '100%';
    backdrop.style.background = 'rgba(0, 0, 0, 0.3)';
    backdrop.style.zIndex = '999998';
    backdrop.addEventListener('click', () => this.deactivate());

    document.body.appendChild(backdrop);
    document.body.appendChild(this.overlay);

    // Focus input
    setTimeout(() => this.input?.focus(), 0);

    // Listen to input changes
    this.input.addEventListener('input', () => this.filterCommands());
    this.input.addEventListener('keydown', (e) => this.handleInputKey(e));
  }

  private filterCommands() {
    if (!this.input) return;

    const query = this.input.value.toLowerCase().trim();
    this.selectedIndex = 0;

    if (query === '') {
      this.filteredCommands = [...this.commands];
    } else {
      this.filteredCommands = this.commands.filter((cmd) => {
        const matchName = cmd.name.toLowerCase().includes(query);
        const matchDescription = cmd.description.toLowerCase().includes(query);
        const matchKeywords = cmd.keywords.some((kw) => kw.toLowerCase().includes(query));
        return matchName || matchDescription || matchKeywords;
      });
    }

    this.renderResults();
  }

  private renderResults() {
    if (!this.results) return;

    this.results.innerHTML = '';

    if (this.filteredCommands.length === 0) {
      const noResults = document.createElement('div');
      noResults.style.padding = '16px';
      noResults.style.textAlign = 'center';
      noResults.style.color = '#999';
      noResults.textContent = 'No commands found';
      this.results.appendChild(noResults);
      return;
    }

    this.filteredCommands.forEach((cmd, index) => {
      const item = document.createElement('div');
      item.className = 'easy-nav-command-item';
      item.style.padding = '12px 16px';
      item.style.cursor = 'pointer';
      item.style.borderBottom = '1px solid #eee';
      
      if (index === this.selectedIndex) {
        item.style.background = '#e3f2fd';
      }

      item.addEventListener('mouseenter', () => {
        this.selectedIndex = index;
        this.renderResults();
      });

      item.addEventListener('click', () => this.runCommand(cmd));

      const name = document.createElement('div');
      name.style.fontWeight = 'bold';
      name.style.marginBottom = '4px';
      name.textContent = cmd.name;

      const description = document.createElement('div');
      description.style.fontSize = '12px';
      description.style.color = '#666';
      description.textContent = cmd.description;

      item.appendChild(name);
      item.appendChild(description);
      if (this.results) {
        this.results.appendChild(item);
      }
    });

    // Scroll selected item into view
    if (this.results) {
      const selectedItem = this.results.children[this.selectedIndex] as HTMLElement;
      if (selectedItem) {
        selectedItem.scrollIntoView({ block: 'nearest' });
      }
    }
  }

  private runCommand(cmd: Command) {
    try {
      cmd.action();
    } catch (error) {
      console.error('[Easy Nav] Error executing command:', error);
      this.showNotification('Command failed - check console');
    }

    // A command that left the cursor in a page text field (Focus Search Box, or a cursor
    // command inside an input) keeps it there: closing must not restore the old focus and
    // selection, which would undo the command.
    const focused = document.activeElement;
    if (isTextEditable(focused) && !this.overlay?.contains(focused)) {
      this.previousActiveElement = null;
      this.previousSelection = null;
      this.focusedTextField = true;
    }

    if (DELAYED_CLOSE_PREFIXES.some((prefix) => cmd.id.startsWith(prefix))) {
      setTimeout(() => this.deactivate(), 100);
    } else {
      this.deactivate();
    }
  }

  private handleInputKey(event: KeyboardEvent) {
    switch (event.key) {
      case 'ArrowDown':
        event.preventDefault();
        this.selectedIndex = Math.min(this.selectedIndex + 1, this.filteredCommands.length - 1);
        this.renderResults();
        break;

      case 'ArrowUp':
        event.preventDefault();
        this.selectedIndex = Math.max(this.selectedIndex - 1, 0);
        this.renderResults();
        break;

      case 'Enter':
        event.preventDefault();
        const selectedCommand = this.filteredCommands[this.selectedIndex];
        if (selectedCommand) {
          this.runCommand(selectedCommand);
        }
        break;

      case 'Escape':
        event.preventDefault();
        this.deactivate();
        break;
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

    // Handle keys when active (handled by input event listeners)
    return true;
  }

  activate() {
    // Store the previously active element and selection before opening
    this.previousActiveElement = document.activeElement as HTMLElement;
    
    // Store selection in input/textarea if applicable
    if (this.previousActiveElement && 
        (this.previousActiveElement instanceof HTMLInputElement || 
         this.previousActiveElement instanceof HTMLTextAreaElement)) {
      const input = this.previousActiveElement as HTMLInputElement | HTMLTextAreaElement;
      this.previousSelection = {
        start: input.selectionStart || 0,
        end: input.selectionEnd || 0,
      };
    } else {
      this.previousSelection = null;
    }
    
    this.active = true;
    this.loadSettings();
    this.createOverlay();
    this.filterCommands();
  }

  deactivate() {
    this.active = false;
    
    if (this.overlay) {
      this.overlay.remove();
      this.overlay = null;
      this.input = null;
      this.results = null;
    }
    
    document.querySelectorAll('.easy-nav-command-backdrop').forEach((el) => el.remove());
    
    this.selectedIndex = 0;
    this.filteredCommands = [];
    
    // Restore focus and selection to previous element
    if (this.previousActiveElement && document.contains(this.previousActiveElement)) {
      this.previousActiveElement.focus();
      
      // Restore selection if it was an input/textarea
      if (this.previousSelection && 
          (this.previousActiveElement instanceof HTMLInputElement || 
           this.previousActiveElement instanceof HTMLTextAreaElement)) {
        const input = this.previousActiveElement as HTMLInputElement | HTMLTextAreaElement;
        try {
          input.setSelectionRange(this.previousSelection.start, this.previousSelection.end);
        } catch (e) {
          // Some inputs don't support setSelectionRange
        }
      }
    }
    
    this.previousActiveElement = null;
    this.previousSelection = null;
  }

  // Helper methods for navigation and cursor positioning

  private findCurrentParagraph(element: HTMLElement | null): HTMLElement | null {
    if (!element) {
      // Try to find from selection
      const selection = window.getSelection();
      if (selection && selection.rangeCount > 0) {
        element = selection.getRangeAt(0).startContainer as HTMLElement;
        if (element.nodeType === Node.TEXT_NODE) {
          element = element.parentElement;
        }
      }
    }

    // If element is input/textarea, paragraphs don't apply
    if (element && (element instanceof HTMLInputElement || element instanceof HTMLTextAreaElement)) {
      return null;
    }

    let current: HTMLElement | null = element as HTMLElement;
    while (current) {
      const tagName = current.tagName.toLowerCase();
      // Check if it's a paragraph or block-level element
      if (tagName === 'p' || 
          tagName === 'div' || 
          tagName === 'article' || 
          tagName === 'section' ||
          tagName === 'main') {
        // Check if it has substantial text content (likely a paragraph)
        const text = current.textContent || '';
        if (text.trim().length > 0 && !current.querySelector('p')) {
          return current;
        }
      }
      
      // If we find a <p> tag, return it
      if (tagName === 'p') {
        return current;
      }
      
      current = current.parentElement;
      
      // Stop at body to avoid going too far up
      if (current === document.body) {
        break;
      }
    }
    
    return null;
  }

  private findCurrentHeader(element: HTMLElement | null): HTMLElement | null {
    if (!element) {
      const selection = window.getSelection();
      if (selection && selection.rangeCount > 0) {
        element = selection.getRangeAt(0).startContainer as HTMLElement;
        if (element.nodeType === Node.TEXT_NODE) {
          element = element.parentElement;
        }
      }
    }

    let current: HTMLElement | null = element as HTMLElement;
    while (current) {
      const tagName = current.tagName.toLowerCase();
      if (['h1', 'h2', 'h3', 'h4', 'h5', 'h6'].includes(tagName)) {
        return current;
      }
      current = current.parentElement;
      if (current === document.body) {
        break;
      }
    }
    
    return null;
  }

  private findParagraphs(): HTMLElement[] {
    const paragraphs: HTMLElement[] = [];
    
    // Find all <p> tags
    const pTags = document.querySelectorAll('p');
    pTags.forEach((p) => paragraphs.push(p as HTMLElement));
    
    // Also find block-level divs with text content
    const blockDivs = document.querySelectorAll('div[class*="paragraph"], div[class*="content"], article, section');
    blockDivs.forEach((div) => {
      const text = div.textContent || '';
      if (text.trim().length > 20 && !div.querySelector('p')) {
        paragraphs.push(div as HTMLElement);
      }
    });
    
    return paragraphs;
  }

  private findHeaders(): HTMLElement[] {
    const headers: HTMLElement[] = [];
    const headerTags = document.querySelectorAll('h1, h2, h3, h4, h5, h6');
    headerTags.forEach((header) => headers.push(header as HTMLElement));
    return headers;
  }

  private moveCursorToElement(element: HTMLElement, position: 'start' | 'end'): boolean {
    try {
      // Handle input/textarea elements
      if (element instanceof HTMLInputElement || element instanceof HTMLTextAreaElement) {
        const input = element as HTMLInputElement | HTMLTextAreaElement;
        const length = input.value?.length || 0;
        const cursorPos = position === 'start' ? 0 : length;
        input.focus();
        input.setSelectionRange(cursorPos, cursorPos);
        return true;
      }

      // Handle page content elements
      const selection = window.getSelection();
      if (!selection) {
        return false;
      }

      const range = document.createRange();
      
      if (position === 'start') {
        // Find first text node
        const walker = document.createTreeWalker(
          element,
          NodeFilter.SHOW_TEXT,
          null
        );
        const firstTextNode = walker.nextNode();
        if (firstTextNode) {
          range.setStart(firstTextNode, 0);
          range.setEnd(firstTextNode, 0);
        } else {
          range.setStart(element, 0);
          range.setEnd(element, 0);
        }
      } else {
        // Find last text node
        let lastTextNode: Node | null = null;
        const walker = document.createTreeWalker(
          element,
          NodeFilter.SHOW_TEXT,
          null
        );
        let node;
        while ((node = walker.nextNode())) {
          lastTextNode = node;
        }
        
        if (lastTextNode) {
          const length = lastTextNode.textContent?.length || 0;
          range.setStart(lastTextNode, length);
          range.setEnd(lastTextNode, length);
        } else {
          const childCount = element.childNodes.length;
          range.setStart(element, childCount);
          range.setEnd(element, childCount);
        }
      }

      selection.removeAllRanges();
      selection.addRange(range);
      return true;
    } catch (error) {
      console.error('[Easy Nav] Error moving cursor:', error);
      return false;
    }
  }

  private findNearestParagraph(direction: 'next' | 'prev'): HTMLElement | null {
    try {
      const allParagraphs = this.findParagraphs();
      if (allParagraphs.length === 0) {
        return null;
      }

      // Get current position reference
      let referenceElement: HTMLElement | null = null;
      let referencePosition = 0;

      if (this.previousActiveElement) {
        referenceElement = this.previousActiveElement;
        
        // Get position of reference element
        if (referenceElement instanceof HTMLInputElement || referenceElement instanceof HTMLTextAreaElement) {
          referencePosition = this.previousSelection?.start || 0;
        } else {
          // Get element's position in document
          const rect = referenceElement.getBoundingClientRect();
          referencePosition = rect.top + window.scrollY;
        }
      } else {
        // Use current selection or scroll position
        const selection = window.getSelection();
        if (selection && selection.rangeCount > 0) {
          const range = selection.getRangeAt(0);
          const rect = range.getBoundingClientRect();
          referencePosition = rect.top + window.scrollY;
        } else {
          referencePosition = window.scrollY + window.innerHeight / 2;
        }
      }

      // Find paragraph containing reference
      const currentParagraph = this.findCurrentParagraph(referenceElement);
      let currentIndex = -1;
      if (currentParagraph) {
        currentIndex = allParagraphs.indexOf(currentParagraph);
      }

      if (direction === 'next') {
        // Find next paragraph after current
        if (currentIndex >= 0 && currentIndex < allParagraphs.length - 1) {
          return allParagraphs[currentIndex + 1];
        }
        
        // Fallback: find first paragraph below reference position
        for (const para of allParagraphs) {
          const rect = para.getBoundingClientRect();
          if (rect.top + window.scrollY > referencePosition) {
            return para;
          }
        }
      } else {
        // Find previous paragraph before current
        if (currentIndex > 0) {
          return allParagraphs[currentIndex - 1];
        }
        
        // Fallback: find last paragraph above reference position
        for (let i = allParagraphs.length - 1; i >= 0; i--) {
          const para = allParagraphs[i];
          const rect = para.getBoundingClientRect();
          if (rect.top + window.scrollY < referencePosition) {
            return para;
          }
        }
      }

      return null;
    } catch (error) {
      console.error('[Easy Nav] Error finding nearest paragraph:', error);
      return null;
    }
  }

  private findNearestHeader(direction: 'next' | 'prev'): HTMLElement | null {
    try {
      const allHeaders = this.findHeaders();
      if (allHeaders.length === 0) {
        return null;
      }

      // Get current position reference
      let referenceElement: HTMLElement | null = null;
      let referencePosition = 0;

      if (this.previousActiveElement) {
        referenceElement = this.previousActiveElement;
        const rect = referenceElement.getBoundingClientRect();
        referencePosition = rect.top + window.scrollY;
      } else {
        const selection = window.getSelection();
        if (selection && selection.rangeCount > 0) {
          const range = selection.getRangeAt(0);
          const rect = range.getBoundingClientRect();
          referencePosition = rect.top + window.scrollY;
        } else {
          referencePosition = window.scrollY + window.innerHeight / 2;
        }
      }

      // Find header at or containing reference
      const currentHeader = this.findCurrentHeader(referenceElement);
      let currentIndex = -1;
      if (currentHeader) {
        currentIndex = allHeaders.indexOf(currentHeader);
      }

      if (direction === 'next') {
        // Find next header after current
        if (currentIndex >= 0 && currentIndex < allHeaders.length - 1) {
          return allHeaders[currentIndex + 1];
        }
        
        // Fallback: find first header below reference position
        for (const header of allHeaders) {
          const rect = header.getBoundingClientRect();
          if (rect.top + window.scrollY > referencePosition) {
            return header;
          }
        }
      } else {
        // Find previous header before current
        if (currentIndex > 0) {
          return allHeaders[currentIndex - 1];
        }
        
        // Fallback: find last header above reference position
        for (let i = allHeaders.length - 1; i >= 0; i--) {
          const header = allHeaders[i];
          const rect = header.getBoundingClientRect();
          if (rect.top + window.scrollY < referencePosition) {
            return header;
          }
        }
      }

      return null;
    } catch (error) {
      console.error('[Easy Nav] Error finding nearest header:', error);
      return null;
    }
  }

  private selectElementText(element: HTMLElement): boolean {
    try {
      // Handle input/textarea
      if (element instanceof HTMLInputElement || element instanceof HTMLTextAreaElement) {
        element.focus();
        element.select();
        return true;
      }

      // Handle page content
      const selection = window.getSelection();
      if (!selection) {
        return false;
      }

      const range = document.createRange();
      range.selectNodeContents(element);
      
      selection.removeAllRanges();
      selection.addRange(range);
      return true;
    } catch (error) {
      console.error('[Easy Nav] Error selecting element text:', error);
      return false;
    }
  }

  private showNotification(message: string) {
    // Remove existing notification if any
    const existing = document.querySelector('.easy-nav-notification');
    if (existing) {
      existing.remove();
    }

    const notification = document.createElement('div');
    notification.className = 'easy-nav-notification';
    notification.textContent = message;
    notification.style.cssText = `
      position: fixed;
      top: 20px;
      left: 50%;
      transform: translateX(-50%);
      background: #667eea;
      color: white;
      padding: 12px 24px;
      border-radius: 6px;
      z-index: 999999;
      font-size: 14px;
      font-family: system-ui, -apple-system, sans-serif;
      box-shadow: 0 4px 12px rgba(0, 0, 0, 0.3);
      pointer-events: none;
    `;
    document.body.appendChild(notification);

    setTimeout(() => {
      notification.remove();
    }, 2000);
  }
}

