export interface ExtensionSettings {
  linkHints: LinkHintsSettings;
  commandPalette: CommandPaletteSettings;
  shortcuts: ShortcutsSettings;
}

export interface LinkHintsSettings {
  enabled: boolean;
  activationKey: string;
  hintChars: string;
}

export interface CommandPaletteSettings {
  enabled: boolean;
  activationKey: string;
}

export interface ShortcutsSettings {
  enabled: boolean;
  mappings: Record<string, ShortcutMapping>;
}

export interface ShortcutMapping {
  action: string;
  enabled: boolean;
}

export interface FeatureFlags {
  linkHints: boolean;
  commandPalette: boolean;
  shortcuts: boolean;
}

export type MessageType = 
  | 'get_settings'
  | 'update_settings'
  | 'toggle_feature'
  | 'feature_state_changed';

export interface Message {
  type: MessageType;
  payload?: unknown;
}

export interface GetSettingsMessage extends Message {
  type: 'get_settings';
}

export interface UpdateSettingsMessage extends Message {
  type: 'update_settings';
  payload: Partial<ExtensionSettings>;
}

export interface ToggleFeatureMessage extends Message {
  type: 'toggle_feature';
  payload: {
    feature: keyof FeatureFlags;
    enabled: boolean;
  };
}

export interface FeatureStateChangedMessage extends Message {
  type: 'feature_state_changed';
  payload: FeatureFlags;
}

export interface ClickableElement {
  element: HTMLElement;
  hint: string;
  rect: DOMRect;
}

