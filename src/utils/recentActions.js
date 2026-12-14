/**
 * @file src/utils/recentActions.js
 * @description Short-lived registry of actions performed by the bot itself.
 * Audit-log handlers consult it so their own actions are not logged twice.
 */

/** @type {Map<string, number>} key → expiry timestamp (ms) */
const recent = new Map();

/**
 * Marks an action as recently performed by the bot.
 * @param {string} key - Action key, e.g. "ban:<userId>"
 * @param {number} [ttlMs=15000] - How long the marker stays valid
 * @returns {void}
 */
export function markRecent(key, ttlMs = 15000) {
  recent.set(key, Date.now() + ttlMs);
}

/**
 * Consumes a recent-action marker. Returns true only if it was still valid.
 * @param {string} key - Action key
 * @returns {boolean}
 */
export function consumeRecent(key) {
  const expiry = recent.get(key);
  if (expiry === undefined) return false;

  recent.delete(key);
  return expiry > Date.now();
}
