<template>
  <div class="popup-container">
    <header class="popup-header">
      <h1>Easy Nav</h1>
      <p class="subtitle">Keyboard Navigation Assistant</p>
    </header>

    <main class="popup-content">
      <section class="feature-section">
        <h2>Features</h2>
        
        <div class="feature-item">
          <div class="feature-header">
            <label class="toggle-switch">
              <input
                type="checkbox"
                v-model="settings.linkHints.enabled"
                @change="saveSettings"
              />
              <span class="slider"></span>
            </label>
            <div class="feature-info">
              <h3>Link Hints</h3>
              <p class="feature-desc">Show hints on clickable elements</p>
            </div>
          </div>
          <div v-if="settings.linkHints.enabled" class="feature-settings">
            <label>
              Activation Key:
              <input
                type="text"
                v-model="settings.linkHints.activationKey"
                @change="saveSettings"
                maxlength="1"
                class="key-input"
              />
            </label>
          </div>
        </div>

        <div class="feature-item">
          <div class="feature-header">
            <label class="toggle-switch">
              <input
                type="checkbox"
                v-model="settings.commandPalette.enabled"
                @change="saveSettings"
              />
              <span class="slider"></span>
            </label>
            <div class="feature-info">
              <h3>Command Palette</h3>
              <p class="feature-desc">Quick command search and execution</p>
            </div>
          </div>
          <div v-if="settings.commandPalette.enabled" class="feature-settings">
            <label>
              Activation Key:
              <input
                type="text"
                v-model="settings.commandPalette.activationKey"
                @change="saveSettings"
                maxlength="1"
                class="key-input"
              />
            </label>
          </div>
        </div>

        <div class="feature-item">
          <div class="feature-header">
            <label class="toggle-switch">
              <input
                type="checkbox"
                v-model="settings.shortcuts.enabled"
                @change="saveSettings"
              />
              <span class="slider"></span>
            </label>
            <div class="feature-info">
              <h3>Keyboard Shortcuts</h3>
              <p class="feature-desc">Custom keyboard shortcuts for navigation</p>
            </div>
          </div>
        </div>
      </section>

      <section class="info-section">
        <h2>Usage</h2>
        <div class="info-item">
          <strong>Activation:</strong> Press <kbd>Alt+K</kbd> to activate navigation mode
        </div>
        <div class="info-item">
          <strong>Link Hints:</strong> Press <kbd>{{ settings.linkHints.activationKey.toUpperCase() }}</kbd> (when active) to show hints
        </div>
        <div class="info-item">
          <strong>Open in New Tab:</strong> Press <kbd>O</kbd> (when active), then type a link's hint
        </div>
        <div class="info-item">
          <strong>Copy Link:</strong> Press <kbd>C</kbd> (when active), then type a link's hint
        </div>
        <div class="info-item">
          <strong>Scroll Picker:</strong> Press <kbd>S</kbd> (when active), type an area's hint, then scroll with <kbd>J</kbd>/<kbd>K</kbd> or <kbd>D</kbd>/<kbd>U</kbd>
        </div>
        <div class="info-item">
          <strong>Command Palette:</strong> Press <kbd>{{ settings.commandPalette.activationKey.toUpperCase() }}</kbd> (when active) to open
        </div>
        <div class="info-item">
          <strong>Escape:</strong> Press <kbd>Esc</kbd> to cancel or exit
        </div>
      </section>
    </main>
  </div>
</template>

<script setup lang="ts">
import { ref, onMounted } from 'vue';
import type { ExtensionSettings } from '@/shared/types';
import { getSettings, saveSettings as saveSettingsToStorage } from '@/shared/storage';
import { DEFAULT_SETTINGS } from '@/shared/constants';
import { sendMessage } from '@/shared/messaging';
import { MESSAGE_TYPES } from '@/shared/constants';

const settings = ref<ExtensionSettings>({ ...DEFAULT_SETTINGS });

async function loadSettings() {
  try {
    const loadedSettings = await getSettings();
    settings.value = loadedSettings;
  } catch (error) {
    console.error('Error loading settings:', error);
    settings.value = { ...DEFAULT_SETTINGS };
  }
}

async function saveSettings() {
  try {
    await saveSettingsToStorage(settings.value);
    
    // Notify background to update all tabs
    await sendMessage({
      type: MESSAGE_TYPES.UPDATE_SETTINGS,
      payload: settings.value,
    });
  } catch (error) {
    console.error('Error saving settings:', error);
  }
}

onMounted(() => {
  loadSettings();
});
</script>

<style scoped>
.popup-container {
  width: 400px;
  font-family: system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
}

.popup-header {
  background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
  color: white;
  padding: 20px;
  text-align: center;
}

.popup-header h1 {
  margin: 0;
  font-size: 24px;
  font-weight: 600;
}

.subtitle {
  margin: 5px 0 0 0;
  font-size: 14px;
  opacity: 0.9;
}

.popup-content {
  padding: 20px;
}

.feature-section,
.info-section {
  margin-bottom: 24px;
}

.feature-section h2,
.info-section h2 {
  margin: 0 0 16px 0;
  font-size: 18px;
  font-weight: 600;
  color: #333;
}

.feature-item {
  margin-bottom: 16px;
  padding: 12px;
  border: 1px solid #e0e0e0;
  border-radius: 8px;
  background: #fafafa;
}

.feature-header {
  display: flex;
  align-items: flex-start;
  gap: 12px;
}

.toggle-switch {
  position: relative;
  display: inline-block;
  width: 44px;
  height: 24px;
  flex-shrink: 0;
  margin-top: 2px;
}

.toggle-switch input {
  opacity: 0;
  width: 0;
  height: 0;
}

.slider {
  position: absolute;
  cursor: pointer;
  top: 0;
  left: 0;
  right: 0;
  bottom: 0;
  background-color: #ccc;
  transition: 0.3s;
  border-radius: 24px;
}

.slider:before {
  position: absolute;
  content: "";
  height: 18px;
  width: 18px;
  left: 3px;
  bottom: 3px;
  background-color: white;
  transition: 0.3s;
  border-radius: 50%;
}

input:checked + .slider {
  background-color: #667eea;
}

input:checked + .slider:before {
  transform: translateX(20px);
}

.feature-info {
  flex: 1;
}

.feature-info h3 {
  margin: 0 0 4px 0;
  font-size: 16px;
  font-weight: 600;
  color: #333;
}

.feature-desc {
  margin: 0;
  font-size: 13px;
  color: #666;
}

.feature-settings {
  margin-top: 12px;
  padding-top: 12px;
  border-top: 1px solid #e0e0e0;
}

.feature-settings label {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 13px;
  color: #555;
}

.key-input {
  width: 40px;
  padding: 4px 8px;
  border: 1px solid #ccc;
  border-radius: 4px;
  font-family: monospace;
  text-align: center;
  text-transform: lowercase;
}

.info-section {
  background: #f5f5f5;
  padding: 16px;
  border-radius: 8px;
}

.info-item {
  margin-bottom: 12px;
  font-size: 13px;
  color: #555;
  line-height: 1.6;
}

.info-item:last-child {
  margin-bottom: 0;
}

kbd {
  display: inline-block;
  padding: 2px 6px;
  font-family: monospace;
  font-size: 12px;
  background: #fff;
  border: 1px solid #ccc;
  border-radius: 3px;
  box-shadow: 0 1px 2px rgba(0, 0, 0, 0.1);
  font-weight: 600;
}
</style>

