# Easy Nav - Keyboard Navigation Browser Extension

A cross-browser (Chrome/Firefox) keyboard navigation extension that helps users navigate websites more easily without a mouse.

## Features

### Navigation Mode
Press `Alt+K` to toggle navigation mode on/off. A brief on-screen indicator confirms activation. While active, the keys below trigger the extension's features instead of the page's default behavior; `Escape` exits navigation mode (and cancels any active feature) at any time. Clicking into a text field with the mouse also leaves navigation mode, so what you type goes into the field.

### Link Hints (`f`)
Overlays a keyboard-reachable hint (e.g. `a`, `b`, `aa`) on every clickable element in the viewport — links, buttons, inputs, `<summary>` toggles, rich text editors (`contenteditable`), and elements with interactive ARIA roles or `tabindex`. Type the hint's letters to click that element.
- `o` labels only links, and typing a hint opens that link in a new tab
- `c` labels only links, and typing a hint copies that link's address to the clipboard
- Picking a text field (text-like input, textarea, or rich text editor) puts the cursor at the end of its content and leaves navigation mode, so you can start typing right away. A focusable wrapper around a single text field (e.g. a `tabindex` div around a search box) focuses that field.
- If the picked element opens a menu, dropdown, sidebar or dialog, hints appear on its contents by themselves (waiting up to about a second for it to appear). `Esc` dismisses them, as does a mouse click; pressing a key before they appear cancels them. Content added to the page flow, toasts, tab switches and page changes don't trigger this, and neither do menus that open only on mouse hover
- Picking a hint sends the same events as a mouse click (`pointerdown`, `mousedown`, `pointerup`, `mouseup`, `click`)
- Candidate detection walks the DOM once, skipping hidden/zero-size elements
- Deduplicates nested interactive elements (keeps the outermost, except for focusable menus, lists and wrappers, whose items are labelled instead), same-href links (keeps the largest), and overlapping hints within 8px of each other (keeps the larger element)
- Hint character set and activation key are configurable
- `Backspace` removes the last typed character; typing a non-matching character resets and re-shows the hints

### Command Palette (`p`)
Opens a fuzzy-searchable command list (matches on name, description, or keywords). Navigate results with `↑`/`↓`, run the highlighted command with `Enter`, or click an entry. Built-in commands include:
- **Page**: Scroll to Top, Scroll to Bottom, Reload Page, Go Back, Go Forward, Focus Search Box, Toggle Reader Mode
- **Cursor & content navigation**: Move to Beginning/End of Paragraph, Next/Previous Paragraph, Next/Previous Header, Select Paragraph, Select Header — these place the text cursor (or selection) at the target so native browser shortcuts (`Shift+Arrow`, `Ctrl+C`, etc.) can be used afterward
- Focus and text selection in the previously active element are restored when the palette closes

### Scroll Picker (`s`)
Finds every scrollable region on the page — the main window plus any element with scrollable overflow that's currently visible — and labels each with a single-letter hint. Typing a hint "locks" scrolling to that target:
- `j`/`↓` and `k`/`↑` scroll by a fixed amount; `d`/`PageDown` and `u`/`PageUp` scroll by a page
- The locked element is outlined and a status bar shows the active shortcuts
- `Escape` unlocks and exits

### Keyboard Shortcuts
Vim-style shortcuts for scrolling, active even outside navigation mode: `j`/`k`/`h`/`l` (scroll down/up/left/right), `gg`/`G` (top/bottom), `u`/`d` (page up/down). Multi-key sequences are buffered with a 1-second timeout. Shortcuts are ignored while typing in inputs, textareas, or contenteditable elements, and every mapping can be individually enabled/disabled or reassigned.

### Settings Popup
Click the toolbar icon to enable/disable Link Hints, Command Palette, and Keyboard Shortcuts independently, and to customize the activation key for Link Hints and Command Palette. Changes apply immediately to all open tabs.

## Installation

### Development Setup

1. Install dependencies:
```bash
npm install
```

2. Build the extension:
```bash
npm run build
```

3. Load the extension in your browser:
   - **Chrome**: Go to `chrome://extensions/`, enable "Developer mode", click "Load unpacked", select the `dist` folder
   - **Firefox**: Go to `about:debugging`, click "This Firefox", click "Load Temporary Add-on", select `manifest.json` from the `dist` folder

### Development Mode

For development with watch mode:
```bash
npm run dev
```

This will watch for file changes and rebuild automatically.

## Usage

1. **Activate Navigation Mode**: Press `Alt+K` to activate navigation mode
2. **Link Hints**: While in navigation mode, press `f` (or your configured key) to show hints on clickable elements, then type the hint letters to navigate
3. **Link actions**: While in navigation mode, press `o` to open a link in a new tab, or `c` to copy a link, then type the link's hint
4. **Command Palette**: While in navigation mode, press `p` (or your configured key) to open the command palette
5. **Scroll Picker**: While in navigation mode, press `s` to label scrollable regions, then type a hint to lock scrolling to it (`j`/`k`/`d`/`u` to scroll)
6. **Exit**: Press `Escape` to exit navigation mode or cancel any active feature

## Configuration

Click the extension icon in your browser toolbar to open the settings popup where you can:
- Enable/disable individual features
- Configure activation keys for link hints and command palette
- View current keyboard shortcuts

## Project Structure

```
easy_nav/
├── src/
│   ├── background/         # Background service worker
│   ├── content/            # Content scripts (runs on web pages)
│   ├── popup/              # Popup UI (Vue.js)
│   ├── shared/            # Shared utilities and types
│   └── styles/            # CSS styles
├── public/                # Static assets (icons)
├── dist/                  # Build output (generated)
└── manifest.json          # Extension manifest
```

## Technology Stack

- **Vue.js 3** - For popup UI
- **TypeScript** - For type safety
- **Vite** - Build tool
- **Manifest V3** - Modern extension format

## Development

### Build Commands

- `npm run build` - Production build
- `npm run dev` - Development build with watch mode
- `npm run type-check` - Type checking without building

### Code Structure

- Content scripts use vanilla JavaScript (no framework) for performance
- Vue.js is only used in the popup/options pages
- Shared utilities provide cross-browser compatibility (Chrome/Firefox)
- Feature toggle system allows users to enable/disable features

## Browser Compatibility

- Chrome 88+ (Manifest V3)
- Firefox 109+ (Manifest V3)

## License

MIT
