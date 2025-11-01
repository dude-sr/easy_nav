import { onMessage } from '@/shared/messaging';
import { getFeatureFlags, onSettingsChanged } from '@/shared/storage';
import { ACTIVATION_KEY } from '@/shared/constants';
import { LinkHints } from './link-hints';
import { CommandPalette } from './command-palette';
import { Shortcuts } from './shortcuts';
import type { FeatureFlags } from '@/shared/types';
import '@/styles/content.css';

// State management
let isActivated = false;
let currentFeature: 'linkHints' | 'commandPalette' | null = null;
let featureFlags: FeatureFlags = {
  linkHints: false,
  commandPalette: false,
  shortcuts: false,
};

let linkHintsInstance: LinkHints | null = null;
let commandPaletteInstance: CommandPalette | null = null;
let shortcutsInstance: Shortcuts | null = null;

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
}

// Handle keyboard events
function handleKeyDown(event: KeyboardEvent) {
  // Check for activation key (Alt+K)
  if (event.altKey && event.key.toLowerCase() === 'k' && !event.ctrlKey && !event.shiftKey && !event.metaKey) {
    event.preventDefault();
    event.stopPropagation();
    isActivated = !isActivated;
    
    if (!isActivated) {
      // Deactivate all features
      if (linkHintsInstance) {
        linkHintsInstance.deactivate();
      }
      if (commandPaletteInstance) {
        commandPaletteInstance.deactivate();
      }
      currentFeature = null;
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
  
  // Handle feature activation keys
  if (featureFlags.linkHints && linkHintsInstance) {
    if (linkHintsInstance.handleKey(event)) {
      if (currentFeature && currentFeature !== 'linkHints') {
        // Deactivate other feature
        if (commandPaletteInstance) {
          commandPaletteInstance.deactivate();
        }
      }
      currentFeature = 'linkHints';
      return;
    }
  }
  
  if (featureFlags.commandPalette && commandPaletteInstance) {
    if (commandPaletteInstance.handleKey(event)) {
      if (currentFeature && currentFeature !== 'commandPalette') {
        // Deactivate other feature
        if (linkHintsInstance) {
          linkHintsInstance.deactivate();
        }
      }
      currentFeature = 'commandPalette';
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
  }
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
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', () => {
    initializeFeatures();
    document.addEventListener('keydown', handleKeyDown, true);
  });
} else {
  initializeFeatures();
  document.addEventListener('keydown', handleKeyDown, true);
}

