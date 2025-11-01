import { onMessage } from '@/shared/messaging';
import { getSettings, saveSettings, toggleFeature, getFeatureFlags } from '@/shared/storage';
import type { Message, GetSettingsMessage, UpdateSettingsMessage, ToggleFeatureMessage } from '@/shared/types';
import { MESSAGE_TYPES } from '@/shared/constants';

// Handle extension installation
chrome.runtime.onInstalled.addListener(() => {
  console.log('Easy Nav extension installed');
});

// Handle messages from content scripts and popup
onMessage(async (message: Message, sender, sendResponse) => {
  try {
    switch (message.type) {
      case MESSAGE_TYPES.GET_SETTINGS: {
        const settings = await getSettings();
        sendResponse(settings);
        return true;
      }

      case MESSAGE_TYPES.UPDATE_SETTINGS: {
        const updateMsg = message as UpdateSettingsMessage;
        if (updateMsg.payload) {
          await saveSettings(updateMsg.payload);
          const updatedSettings = await getSettings();
          sendResponse(updatedSettings);
        }
        return true;
      }

      case MESSAGE_TYPES.TOGGLE_FEATURE: {
        const toggleMsg = message as ToggleFeatureMessage;
        if (toggleMsg.payload) {
          await toggleFeature(toggleMsg.payload.feature, toggleMsg.payload.enabled);
          
          // Notify all tabs of feature state change
          const featureFlags = await getFeatureFlags();
          const tabs = await chrome.tabs.query({});
          
          tabs.forEach((tab: any) => {
            if (tab.id) {
              chrome.tabs.sendMessage(tab.id, {
                type: MESSAGE_TYPES.FEATURE_STATE_CHANGED,
                payload: featureFlags,
              }).catch(() => {
                // Ignore errors (tab might not have content script loaded)
              });
            }
          });
          
          sendResponse({ success: true });
        }
        return true;
      }

      default:
        console.warn('Unknown message type:', message.type);
        sendResponse({ error: 'Unknown message type' });
        return true;
    }
  } catch (error) {
    console.error('Error handling message:', error);
    sendResponse({ error: error instanceof Error ? error.message : 'Unknown error' });
    return true;
  }
});

