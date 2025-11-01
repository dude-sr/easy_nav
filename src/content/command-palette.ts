import { getSettings } from '@/shared/storage';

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

  constructor() {
    this.registerDefaultCommands();
    this.loadSettings();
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
          const searchInput = document.querySelector('input[type="search"], input[name*="search"], input[id*="search"]') as HTMLInputElement;
          if (searchInput) {
            searchInput.focus();
          }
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
        id: 'select-word',
        name: 'Select Word at Cursor',
        description: 'Select the word at the current cursor position',
        action: () => this.selectWord(),
        keywords: ['select', 'word', 'text'],
      },
      {
        id: 'select-line',
        name: 'Select Line',
        description: 'Select the line containing the cursor',
        action: () => this.selectLine(),
        keywords: ['select', 'line', 'text'],
      },
      {
        id: 'select-all-text',
        name: 'Select All Text',
        description: 'Select all visible text on the page',
        action: () => this.selectAllText(),
        keywords: ['select', 'all', 'text', 'everything'],
      },
      {
        id: 'copy-selection',
        name: 'Copy Selection',
        description: 'Copy currently selected text to clipboard',
        action: () => this.copySelection(),
        keywords: ['copy', 'clipboard', 'selection'],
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

      item.addEventListener('click', () => {
        try {
          cmd.action();
        } catch (error) {
          console.error('[Easy Nav] Error executing command:', error);
          this.showNotification('Command failed - check console');
        }
        // Don't deactivate immediately for selection commands - let user see the selection
        // But still restore focus after a short delay
        if (cmd.id.startsWith('select-') || cmd.id === 'copy-selection') {
          setTimeout(() => {
            this.deactivate();
          }, 100);
        } else {
          this.deactivate();
        }
      });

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
          try {
            selectedCommand.action();
          } catch (error) {
            console.error('[Easy Nav] Error executing command:', error);
            this.showNotification('Command failed - check console');
          }
          // Don't deactivate immediately for selection commands
          if (selectedCommand.id.startsWith('select-') || selectedCommand.id === 'copy-selection') {
            setTimeout(() => {
              this.deactivate();
            }, 100);
          } else {
            this.deactivate();
          }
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

  private selectWord() {
    try {
      const selection = window.getSelection();
      if (!selection) {
        this.showNotification('Selection API not available');
        return;
      }

      // If there's already a selection, use it as starting point
      if (selection.rangeCount > 0) {
        const range = selection.getRangeAt(0);
        this.selectWordInRange(range);
      } else {
        // Try to find cursor position from stored previous element or current active element
        const activeElement = this.previousActiveElement || document.activeElement;
        if (activeElement && (activeElement instanceof HTMLInputElement || activeElement instanceof HTMLTextAreaElement)) {
          const input = activeElement as HTMLInputElement | HTMLTextAreaElement;
          // Use stored selection if available, otherwise use current selection
          const cursorPos = this.previousSelection ? this.previousSelection.start : (input.selectionStart || 0);
          const text = input.value || input.textContent || '';
          
          // Find word boundaries
          const beforeText = text.substring(0, cursorPos);
          const afterText = text.substring(cursorPos);
          const beforeMatch = beforeText.match(/([\w]+)$/);
          const afterMatch = afterText.match(/^([\w]+)/);
          
          const wordStart = cursorPos - (beforeMatch ? beforeMatch[1].length : 0);
          const wordEnd = cursorPos + (afterMatch ? afterMatch[1].length : 0);
          
          input.setSelectionRange(wordStart, wordEnd);
          const selected = input.value.substring(wordStart, wordEnd);
          if (selected.trim()) {
            this.showNotification(`Selected: "${selected}"`);
          }
          return;
        }
        
        // Create a range at a default position (start of body)
        const range = document.createRange();
        const walker = document.createTreeWalker(
          document.body,
          NodeFilter.SHOW_TEXT,
          null
        );
        const firstTextNode = walker.nextNode();
        if (firstTextNode) {
          range.setStart(firstTextNode, 0);
          range.setEnd(firstTextNode, Math.min(firstTextNode.textContent?.length || 0, 50));
          this.selectWordInRange(range);
        } else {
          this.showNotification('No text found on page');
        }
      }
    } catch (error) {
      console.error('[Easy Nav] Error selecting word:', error);
      this.showNotification('Failed to select word');
    }
  }

  private selectWordInRange(range: Range) {
    const selection = window.getSelection();
    if (!selection) return;

    const text = range.toString();
    
    // Get the text content and offset from the start container
    const startText = range.startContainer.textContent || '';
    const offset = range.startOffset;
    const textBefore = startText.substring(0, offset);
    const textAfter = startText.substring(offset);
    
    // Find word boundaries using word characters (\w = letters, digits, underscore)
    const beforeMatch = textBefore.match(/([\w]+)$/);
    const afterMatch = textAfter.match(/^([\w]+)/);
    
    const wordStart = offset - (beforeMatch ? beforeMatch[1].length : 0);
    const wordEnd = offset + (afterMatch ? afterMatch[1].length : 0);
    
    const newRange = document.createRange();
    newRange.setStart(range.startContainer, Math.max(0, wordStart));
    newRange.setEnd(range.startContainer, Math.min(wordEnd, startText.length));
    
    selection.removeAllRanges();
    selection.addRange(newRange);
    
    const selectedWord = newRange.toString();
    if (selectedWord.trim()) {
      this.showNotification(`Selected: "${selectedWord}"`);
    }
  }

  private selectLine() {
    try {
      const selection = window.getSelection();
      if (!selection) {
        this.showNotification('Selection API not available');
        return;
      }

      // Check if we're in an input field (use stored previous element)
      const activeElement = this.previousActiveElement || document.activeElement;
      if (activeElement && (activeElement instanceof HTMLInputElement || activeElement instanceof HTMLTextAreaElement)) {
        const input = activeElement as HTMLInputElement | HTMLTextAreaElement;
        const text = input.value || input.textContent || '';
        const cursorPos = this.previousSelection ? this.previousSelection.start : (input.selectionStart || 0);
        
        // Find line boundaries
        const lineStart = text.lastIndexOf('\n', cursorPos - 1) + 1;
        const lineEnd = text.indexOf('\n', cursorPos);
        const endPos = lineEnd === -1 ? text.length : lineEnd;
        
        input.setSelectionRange(lineStart, endPos);
        const selected = text.substring(lineStart, endPos);
        this.showNotification(`Selected line: "${selected.substring(0, 50)}${selected.length > 50 ? '...' : ''}"`);
        return;
      }

      let startNode: Node | null = null;
      let startOffset = 0;

      if (selection.rangeCount > 0) {
        const range = selection.getRangeAt(0);
        startNode = range.startContainer;
        startOffset = range.startOffset;
      } else {
        // Find first text node
        const walker = document.createTreeWalker(
          document.body,
          NodeFilter.SHOW_TEXT,
          null
        );
        startNode = walker.nextNode();
        startOffset = 0;
      }

      if (!startNode) {
        this.showNotification('No text found on page');
        return;
      }

      // Handle text nodes
      if (startNode.nodeType === Node.TEXT_NODE) {
        const textContent = startNode.textContent || '';
        const textBefore = textContent.substring(0, startOffset);
        const textAfter = textContent.substring(startOffset);

        const lineStart = textBefore.lastIndexOf('\n') + 1;
        const lineEnd = textAfter.indexOf('\n');
        const endOffset = lineEnd === -1 
          ? textContent.length 
          : startOffset + lineEnd;

        const newRange = document.createRange();
        newRange.setStart(startNode, lineStart);
        newRange.setEnd(startNode, endOffset);

        selection.removeAllRanges();
        selection.addRange(newRange);

        const selectedText = newRange.toString();
        const preview = selectedText.substring(0, 50);
        this.showNotification(`Selected line: "${preview}${selectedText.length > 50 ? '...' : ''}"`);
      } else {
        // For non-text nodes, try to select the parent element's text
        const range = document.createRange();
        if (startNode.parentElement) {
          range.selectNodeContents(startNode.parentElement);
          selection.removeAllRanges();
          selection.addRange(range);
          this.showNotification('Selected element text');
        }
      }
    } catch (error) {
      console.error('[Easy Nav] Error selecting line:', error);
      this.showNotification('Failed to select line');
    }
  }

  private selectAllText() {
    try {
      // Check if we're in an input field (use stored previous element)
      const activeElement = this.previousActiveElement || document.activeElement;
      if (activeElement && (activeElement instanceof HTMLInputElement || activeElement instanceof HTMLTextAreaElement)) {
        const input = activeElement as HTMLInputElement | HTMLTextAreaElement;
        input.select();
        const selected = input.value || input.textContent || '';
        this.showNotification(`Selected ${selected.length} characters in input`);
        return;
      }

      const selection = window.getSelection();
      if (!selection) {
        this.showNotification('Selection API not available');
        return;
      }

      const range = document.createRange();
      range.selectNodeContents(document.body);
      
      selection.removeAllRanges();
      selection.addRange(range);

      const selectedText = selection.toString();
      this.showNotification(`Selected ${selectedText.length} characters`);
    } catch (error) {
      console.error('[Easy Nav] Error selecting all text:', error);
      this.showNotification('Failed to select all text');
    }
  }

  private async copySelection() {
    const selection = window.getSelection();
    if (!selection || selection.toString().length === 0) {
      this.showNotification('No text selected');
      return;
    }

    const text = selection.toString();
    try {
      await navigator.clipboard.writeText(text);
      this.showNotification(`Copied ${text.length} characters to clipboard`);
    } catch (error) {
      console.error('Failed to copy text:', error);
      // Fallback for older browsers
      const textarea = document.createElement('textarea');
      textarea.value = text;
      textarea.style.position = 'fixed';
      textarea.style.opacity = '0';
      document.body.appendChild(textarea);
      textarea.select();
      try {
        document.execCommand('copy');
        this.showNotification(`Copied ${text.length} characters to clipboard`);
      } catch (err) {
        this.showNotification('Failed to copy - please use Ctrl+C');
      }
      document.body.removeChild(textarea);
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

