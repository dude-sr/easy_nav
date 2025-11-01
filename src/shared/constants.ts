import type { ExtensionSettings } from './types';

// Activation key combination
export const ACTIVATION_KEY = 'Alt+K';

// Default feature settings
export const DEFAULT_SETTINGS: ExtensionSettings = {
  linkHints: {
    enabled: true,
    activationKey: 'f',
    hintChars: 'abcdefghijklmnopqrstuvwxyz0123456789',
  },
  commandPalette: {
    enabled: true,
    activationKey: 'p',
  },
  shortcuts: {
    enabled: true,
    mappings: {
      'j': { action: 'scrollDown', enabled: true },
      'k': { action: 'scrollUp', enabled: true },
      'h': { action: 'scrollLeft', enabled: true },
      'l': { action: 'scrollRight', enabled: true },
      'gg': { action: 'scrollTop', enabled: true },
      'G': { action: 'scrollBottom', enabled: true },
      'u': { action: 'scrollPageUp', enabled: true },
      'd': { action: 'scrollPageDown', enabled: true },
    },
  },
};

// Storage keys
export const STORAGE_KEYS = {
  SETTINGS: 'extension_settings',
  FEATURE_FLAGS: 'feature_flags',
} as const;

// Message types
export const MESSAGE_TYPES = {
  GET_SETTINGS: 'get_settings',
  UPDATE_SETTINGS: 'update_settings',
  TOGGLE_FEATURE: 'toggle_feature',
  FEATURE_STATE_CHANGED: 'feature_state_changed',
} as const;

