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
        cmd.action();
        this.deactivate();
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
          selectedCommand.action();
          this.deactivate();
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
  }
}

