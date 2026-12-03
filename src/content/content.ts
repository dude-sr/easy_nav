// Log immediately to verify script is loaded - using multiple methods
console.log('[Easy Nav] Content script file loaded');
console.error('[Easy Nav] ERROR TEST - If you see this, console works');

import { onMessage } from '@/shared/messaging';
import { getFeatureFlags, onSettingsChanged } from '@/shared/storage';
import { ACTIVATION_KEY } from '@/shared/constants';
import { LinkHints } from './link-hints';
import { CommandPalette } from './command-palette';
import { Shortcuts } from './shortcuts';
import { ScrollPicker } from './scroll-picker';
import { isTextEditable } from './editable';
import type { FeatureFlags } from '@/shared/types';
import '@/styles/content.css';

// State management
let isActivated = false;
let currentFeature: 'linkHints' | 'commandPalette' | 'scrollPicker' | null = null;
let featureFlags: FeatureFlags = {
  linkHints: false,
  commandPalette: false,
  shortcuts: false,
};

let linkHintsInstance: LinkHints | null = null;
let commandPaletteInstance: CommandPalette | null = null;
let shortcutsInstance: Shortcuts | null = null;
let scrollPickerInstance: ScrollPicker | null = null;

// Initialize features
async function initializeFeatures() {
  featureFlags = await getFeatureFlags();
  
  // Initialize instances based on enabled features
  if (featureFlags.linkHints) {
    linkHintsInstance = new LinkHints();
  }
  
  if (featureFlags.commandPalette) {
    commandPaletteInstance = new CommandPalette();
  }
  
  if (featureFlags.shortcuts) {
    shortcutsInstance = new Shortcuts();
  }

  scrollPickerInstance = new ScrollPicker();
}

// Features close themselves (a hint is picked, Enter runs a palette command), so forget a
// feature once it has closed; otherwise its key stays claimed and f/p/s stop responding.
// If the feature left the cursor in a text field, leave navigation mode so the user's
// typing goes into that field.
function syncWithFeatures() {
  const open =
    (currentFeature === 'linkHints' && linkHintsInstance?.isActive) ||
    (currentFeature === 'commandPalette' && commandPaletteInstance?.isActive) ||
    (currentFeature === 'scrollPicker' && scrollPickerInstance?.isActive);
  if (!open) {
    currentFeature = null;
  }

  const hintFocusedField = linkHintsInstance?.consumeFocusedTextField() ?? false;
  const paletteFocusedField = commandPaletteInstance?.consumeFocusedTextField() ?? false;
  if (hintFocusedField || paletteFocusedField) {
    isActivated = false;
    currentFeature = null;
  }
}

// Handle keyboard events
function handleKeyDown(event: KeyboardEvent) {
  syncWithFeatures();


  // Check for activation key (Alt+K)
  // Try multiple detection methods for compatibility
  const key = event.key?.toLowerCase();
  const code = event.code?.toLowerCase();
  const keyCode = event.keyCode;
  console.log('event', event);
  // Debug logging
  if (event.altKey && (key === 'k' || code === 'keyk' || keyCode === 75)) {
    console.log('[Easy Nav] Alt+K detected! Details:', {
      key,
      code,
      keyCode,
      shiftKey: event.shiftKey,
      ctrlKey: event.ctrlKey,
      metaKey: event.metaKey
    });
  }
  
  const isAltK = event.altKey && 
                 (key === 'k' || code === 'keyk' || keyCode === 75) && 
                 !event.ctrlKey && 
                 !event.shiftKey &&
                 !event.metaKey;
  
  if (isAltK) {
    console.log('[Easy Nav] Alt+K ACTIVATION TRIGGERED!');
    event.preventDefault();
    event.stopPropagation();
    event.stopImmediatePropagation();
    isActivated = !isActivated;
    
    console.log('[Easy Nav] Activation toggled:', isActivated);
    
    if (!isActivated) {
      // Deactivate all features
      if (linkHintsInstance) {
        linkHintsInstance.deactivate();
      }
      if (commandPaletteInstance) {
        commandPaletteInstance.deactivate();
      }
      currentFeature = null;
    } else {
      console.log('[Easy Nav] Navigation mode activated. Features:', featureFlags);
      // Show visual feedback
      const indicator = document.createElement('div');
      indicator.textContent = 'Easy Nav Activated';
      indicator.style.cssText = 'position:fixed;top:10px;right:10px;background:#667eea;color:white;padding:10px 20px;border-radius:5px;z-index:999999;font-family:sans-serif;font-size:14px;box-shadow:0 2px 10px rgba(0,0,0,0.3);pointer-events:none;';
      document.body.appendChild(indicator);
      setTimeout(() => indicator.remove(), 2000);
    }
    return;
  }
  
  // If not activated, don't handle other keys
  if (!isActivated) {
    // Let shortcuts handle keys even when not in navigation mode
    if (shortcutsInstance && featureFlags.shortcuts) {
      shortcutsInstance.handleKey(event);
    }
    return;
  }
  
  // If a feature is active, give it priority to handle all keys
  if (currentFeature === 'linkHints' && linkHintsInstance) {
    const handled = linkHintsInstance.handleKey(event);
    // The key may have cancelled a pending menu watch: free it for the other features.
    if (!linkHintsInstance.isActive) {
      currentFeature = null;
    }
    if (handled) {
      // Prevent event from propagating to page
      event.preventDefault();
      event.stopPropagation();
      event.stopImmediatePropagation();
      return;
    }
  }
  
  if (currentFeature === 'commandPalette' && commandPaletteInstance) {
    if (commandPaletteInstance.handleKey(event)) {
      return;
    }
  }

  if (currentFeature === 'scrollPicker' && scrollPickerInstance) {
    const handled = scrollPickerInstance.handleKey(event);
    if (!scrollPickerInstance.isActive) {
      currentFeature = null;
    }
    if (handled) {
      event.preventDefault();
      event.stopPropagation();
      event.stopImmediatePropagation();
      return;
    }
  }

  // Handle feature activation keys (only if no feature is currently active)
  if (!currentFeature) {
    if (featureFlags.linkHints && linkHintsInstance) {
      if (linkHintsInstance.handleKey(event)) {
        currentFeature = 'linkHints';
        return;
      }
    }

    if (featureFlags.commandPalette && commandPaletteInstance) {
      if (commandPaletteInstance.handleKey(event)) {
        currentFeature = 'commandPalette';
        return;
      }
    }

    if (event.key.toLowerCase() === 's' && scrollPickerInstance) {
      event.preventDefault();
      event.stopPropagation();
      scrollPickerInstance.activate();
      currentFeature = 'scrollPicker';
      return;
    }
  }
  
  // Handle escape to deactivate
  if (event.key === 'Escape') {
    event.preventDefault();
    event.stopPropagation();
    isActivated = false;
    currentFeature = null;
    
    if (linkHintsInstance) {
      linkHintsInstance.deactivate();
    }
    if (commandPaletteInstance) {
      commandPaletteInstance.deactivate();
    }
    if (scrollPickerInstance) {
      scrollPickerInstance.deactivate();
    }
  }
}

// Clicking into a text field means the user wants to type: leave navigation mode, or
// letters such as f, o and c would be taken as commands.
function handleMouseDown(event: MouseEvent) {
  if (!isActivated || !event.isTrusted) return;
  const target = event.composedPath()[0];
  if (!(target instanceof Element) || !isTextEditable(target)) return;
  // The extension's own inputs, such as the palette's search box, don't count.
  if (target.closest('[class^="easy-nav"]')) return;

  isActivated = false;
  currentFeature = null;
  if (linkHintsInstance?.isActive) linkHintsInstance.deactivate();
  if (commandPaletteInstance?.isActive) commandPaletteInstance.deactivate();
  scrollPickerInstance?.deactivate();
}

// Listen for settings changes
onSettingsChanged(async (settings) => {
  featureFlags = {
    linkHints: settings.linkHints.enabled,
    commandPalette: settings.commandPalette.enabled,
    shortcuts: settings.shortcuts.enabled,
  };
  
  // Reinitialize features
  await initializeFeatures();
});

// Listen for feature state changes from background
onMessage((message) => {
  if (message.type === 'feature_state_changed' && message.payload) {
    featureFlags = message.payload as FeatureFlags;
    initializeFeatures();
  }
});

// Initialize when DOM is ready
async function init() {
  try {
    console.log('[Easy Nav] Initializing content script...');
    await initializeFeatures();
    console.log('[Easy Nav] Content script initialized. Features:', featureFlags);
    
    // Add event listener with capture phase for early interception
    // Also add to window for better compatibility
    window.addEventListener('keydown', handleKeyDown, true);
    window.addEventListener('mousedown', handleMouseDown, true);
    document.addEventListener('keydown', handleKeyDown, true);
    
    // DEBUG: Log ALL keydown events to see what's happening
    window.addEventListener('keydown', (e) => {
      if (e.altKey) {
        console.log('[Easy Nav DEBUG] Alt key pressed:', {
          key: e.key,
          code: e.code,
          keyCode: e.keyCode,
          altKey: e.altKey,
          ctrlKey: e.ctrlKey,
          shiftKey: e.shiftKey,
          metaKey: e.metaKey,
          target: e.target?.constructor?.name || 'unknown'
        });
      }
    }, { capture: true, passive: true });
    
    console.log('[Easy Nav] Event listeners attached. Ready for Alt+K');
    console.log('[Easy Nav] Try pressing Alt+K and check console for debug messages');
  } catch (error) {
    console.error('[Easy Nav] Error during initialization:', error);
  }
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', init);
} else {
  // Already loaded, initialize immediately
  init();
}

