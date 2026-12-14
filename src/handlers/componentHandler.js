/**
 * @file src/handlers/componentHandler.js
 * @description Modular handlers for Buttons, Select Menus, and Modals with
 * customId prefix routing. Future interactive components work out of the box.
 */

import { Collection } from 'discord.js';

/**
 * Registry for button handlers keyed by customId.
 * @type {Collection<string, Object>}
 */
export const buttons = new Collection();

/**
 * Registry for select menu handlers keyed by customId.
 * @type {Collection<string, Object>}
 */
export const selectMenus = new Collection();

/**
 * Registry for modal handlers keyed by customId.
 * @type {Collection<string, Object>}
 */
export const modals = new Collection();

/**
 * Registers a button handler.
 * @param {string} customId - The customId to match (exact match)
 * @param {Object} handler - Handler object with an execute method
 * @returns {void}
 */
export function registerButton(customId, handler) {
  buttons.set(customId, handler);
}

/**
 * Registers a select menu handler.
 * @param {string} customId - The customId to match (exact match)
 * @param {Object} handler - Handler object with an execute method
 * @returns {void}
 */
export function registerSelectMenu(customId, handler) {
  selectMenus.set(customId, handler);
}

/**
 * Registers a modal handler.
 * @param {string} customId - The customId to match (exact match)
 * @param {Object} handler - Handler object with an execute method
 * @returns {void}
 */
export function registerModal(customId, handler) {
  modals.set(customId, handler);
}

/**
 * Resolves a handler by customId using prefix matching.
 * Falls back to exact match if no prefix match is found.
 * @param {Collection} registry - The handler collection to search
 * @param {string} customId - The customId to resolve
 * @returns {Object|null} The matching handler or null
 */
export function resolveHandler(registry, customId) {
  // Try exact match first
  if (registry.has(customId)) {
    return registry.get(customId);
  }

  // Try prefix match (e.g., "button:settings" matches "button:")
  for (const [id, handler] of registry.entries()) {
    if (customId.startsWith(id)) {
      return handler;
    }
  }

  return null;
}
