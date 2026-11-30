import type { Message, MessageType } from './types';
import { MESSAGE_TYPES } from './constants';

// Cross-browser messaging API abstraction
const getRuntime = () => {
  if (typeof chrome !== 'undefined' && chrome.runtime) {
    return chrome.runtime;
  }
  if (typeof browser !== 'undefined' && browser.runtime) {
    return browser.runtime;
  }
  throw new Error('Runtime API not available');
};

export async function sendMessage<T = unknown>(message: Message): Promise<T> {
  const runtime = getRuntime();
  return new Promise((resolve, reject) => {
    try {
      runtime.sendMessage(message, (response: unknown) => {
        if (runtime.lastError) {
          reject(new Error(runtime.lastError.message));
        } else {
          resolve(response as T);
        }
      });
    } catch (error) {
      reject(error);
    }
  });
}

export function onMessage(
  handler: (message: Message, sender: chrome.runtime.MessageSender, sendResponse: (response?: unknown) => void) => void | boolean | Promise<unknown>
): () => void {
  const runtime = getRuntime();
  
  const listener = (
    message: Message,
    sender: chrome.runtime.MessageSender,
    sendResponse: (response?: unknown) => void
  ) => {
    const result = handler(message, sender, sendResponse);
    
    // Handle async handlers
    if (result instanceof Promise) {
      result.then(sendResponse).catch((error) => {
        console.error('Message handler error:', error);
        sendResponse({ error: error.message });
      });
      return true; // Indicate async response
    }
    
    return result;
  };
  
  runtime.onMessage.addListener(listener);
  
  // Return cleanup function
  return () => {
    runtime.onMessage.removeListener(listener);
  };
}

export function sendMessageToTab(
  tabId: number,
  message: Message
): Promise<unknown> {
  const runtime = getRuntime();
  return new Promise((resolve, reject) => {
    try {
      runtime.sendMessage(tabId, message, (response: unknown) => {
        if (runtime.lastError) {
          reject(new Error(runtime.lastError.message));
        } else {
          resolve(response);
        }
      });
    } catch (error) {
      reject(error);
    }
  });
}

