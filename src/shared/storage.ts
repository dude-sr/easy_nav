import type { ExtensionSettings, FeatureFlags } from './types';
import { DEFAULT_SETTINGS, STORAGE_KEYS } from './constants';

// Cross-browser storage API abstraction
const getStorage = () => {
  if (typeof chrome !== 'undefined' && chrome.storage) {
    return chrome.storage.local;
  }
  if (typeof browser !== 'undefined' && browser.storage) {
    return browser.storage.local;
  }
  throw new Error('Storage API not available');
};

export async function getSettings(): Promise<ExtensionSettings> {
  try {
    const storage = getStorage();
    const result = await storage.get(STORAGE_KEYS.SETTINGS);
    return (result[STORAGE_KEYS.SETTINGS] as ExtensionSettings) || DEFAULT_SETTINGS;
  } catch (error) {
    console.error('Error getting settings:', error);
    return DEFAULT_SETTINGS;
  }
}

export async function saveSettings(settings: Partial<ExtensionSettings>): Promise<void> {
  try {
    const currentSettings = await getSettings();
    const updatedSettings = { ...currentSettings, ...settings };
    const storage = getStorage();
    await storage.set({ [STORAGE_KEYS.SETTINGS]: updatedSettings });
  } catch (error) {
    console.error('Error saving settings:', error);
    throw error;
  }
}

export async function getFeatureFlags(): Promise<FeatureFlags> {
  try {
    const settings = await getSettings();
    return {
      linkHints: settings.linkHints.enabled,
      commandPalette: settings.commandPalette.enabled,
      shortcuts: settings.shortcuts.enabled,
    };
  } catch (error) {
    console.error('Error getting feature flags:', error);
    return {
      linkHints: DEFAULT_SETTINGS.linkHints.enabled,
      commandPalette: DEFAULT_SETTINGS.commandPalette.enabled,
      shortcuts: DEFAULT_SETTINGS.shortcuts.enabled,
    };
  }
}

export async function toggleFeature(
  feature: keyof FeatureFlags,
  enabled: boolean
): Promise<void> {
  try {
    const settings = await getSettings();
    
    switch (feature) {
      case 'linkHints':
        settings.linkHints.enabled = enabled;
        break;
      case 'commandPalette':
        settings.commandPalette.enabled = enabled;
        break;
      case 'shortcuts':
        settings.shortcuts.enabled = enabled;
        break;
    }
    
    await saveSettings(settings);
  } catch (error) {
    console.error('Error toggling feature:', error);
    throw error;
  }
}

export function onSettingsChanged(callback: (settings: ExtensionSettings) => void): () => void {
  const storage = getStorage();
  
  const listener = (changes: Record<string, chrome.storage.StorageChange>) => {
    if (changes[STORAGE_KEYS.SETTINGS]) {
      callback(changes[STORAGE_KEYS.SETTINGS].newValue as ExtensionSettings);
    }
  };
  
  storage.onChanged.addListener(listener);
  
  // Return cleanup function
  return () => {
    storage.onChanged.removeListener(listener);
  };
}

