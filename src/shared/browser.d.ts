// Cross-browser API compatibility
declare global {
  interface Window {
    chrome?: typeof chrome;
    browser?: typeof browser;
  }

  const chrome: typeof chrome;
  const browser: typeof browser;
}

// Firefox uses 'browser' namespace, Chrome uses 'chrome'
// This declaration makes both available
export {};

