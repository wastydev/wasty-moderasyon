/**
 * @file src/database/guildSettings.js
 * @description Typed helpers for the guild_settings key-value store.
 * Values are stored as JSON text, so any serializable value (string,
 * number, boolean, array, object) round-trips safely.
 */

import { run, get, all } from './db.js';

/**
 * Reads a setting for a guild.
 * @param {string} guildId - The guild (server) ID
 * @param {string} key - The setting key
 * @param {*} [defaultValue=null] - Value returned when the key is not set
 * @returns {*} The parsed stored value, or the default
 */
export function getGuildSetting(guildId, key, defaultValue = null) {
  const row = get(
    'SELECT value FROM guild_settings WHERE guild_id = ? AND key = ?',
    [guildId, key]
  );

  if (row === undefined) {
    return defaultValue;
  }

  try {
    return JSON.parse(row.value);
  } catch {
    // Corrupted value in the store: treat it as unset rather than crashing
    return defaultValue;
  }
}

/**
 * Writes a setting for a guild. Null deletes the row to keep the table lean.
 * @param {string} guildId - The guild (server) ID
 * @param {string} key - The setting key
 * @param {*} value - Any JSON-serializable value (null removes the setting)
 * @returns {void}
 */
export function setGuildSetting(guildId, key, value) {
  if (value === null) {
    run('DELETE FROM guild_settings WHERE guild_id = ? AND key = ?', [guildId, key]);
    return;
  }

  run(
    `INSERT INTO guild_settings (guild_id, key, value, updated_at)
     VALUES (?, ?, ?, unixepoch())
     ON CONFLICT (guild_id, key)
     DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`,
    [guildId, key, JSON.stringify(value)]
  );
}

/**
 * Reads every setting of a guild as a plain object.
 * @param {string} guildId - The guild (server) ID
 * @returns {Object<string, *>} Map of key → parsed value
 */
export function getAllGuildSettings(guildId) {
  const rows = all(
    'SELECT key, value FROM guild_settings WHERE guild_id = ?',
    [guildId]
  );

  const settings = {};
  for (const row of rows) {
    try {
      settings[row.key] = JSON.parse(row.value);
    } catch {
      settings[row.key] = null;
    }
  }
  return settings;
}
