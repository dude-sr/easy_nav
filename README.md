# Easy Nav - Keyboard Navigation Browser Extension

A cross-browser (Chrome/Firefox) keyboard navigation extension that helps users navigate websites more easily without a mouse.

## Features

- **Link Hints**: Show hints on clickable elements for quick navigation
- **Command Palette**: Search and execute commands quickly
- **Keyboard Shortcuts**: Customizable keyboard shortcuts for common navigation actions
- **User Configurable**: All features can be enabled/disabled individually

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
3. **Command Palette**: While in navigation mode, press `p` (or your configured key) to open the command palette
4. **Exit**: Press `Escape` to exit navigation mode or cancel any active feature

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

