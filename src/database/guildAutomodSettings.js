/**
 * @file src/database/guildAutomodSettings.js
 * @description Data access for the per-guild automod overrides stored in
 * the `guild_settings` key-value store (JSON values). Keys:
 * - `automod.badWords`
 * - `automod.whitelistChannelIds`
 * Values are stored as JSON text; a missing row means "no override" and
 * callers fall back to the env defaults.
 */

import { getGuildSetting, setGuildSetting } from './guildSettings.js';
import { toId } from '../utils/env.js';

/** Setting key for the bad words list. */
export const BAD_WORDS_KEY = 'automod.badWords';

/** Setting key for the whitelist channel IDs list. */
export const WHITELIST_CHANNEL_IDS_KEY = 'automod.whitelistChannelIds';

/** Safe upper bound for the number of bad words. */
export const MAX_BAD_WORDS = 100;

/** Safe upper bound for the length of a single bad word. */
export const MAX_BAD_WORD_LENGTH = 100;

/** Safe upper bound for the number of whitelist channel IDs. */
export const MAX_WHITELIST_CHANNELS = 50;

/**
 * Normalizes a single bad word: trims it and applies Turkish casing rules.
 * @param {*} word - Raw input
 * @returns {string|null} Normalized word, or null when invalid
 */
export function normalizeBadWord(word) {
  if (typeof word !== 'string') return null;
  const trimmed = word.trim();
  if (!trimmed || trimmed.length > MAX_BAD_WORD_LENGTH) return null;
  return trimmed.toLocaleLowerCase('tr');
}

/**
 * Validates and normalizes a channel ID.
 * @param {*} id - Raw input
 * @returns {string|null} Valid snowflake, or null when invalid
 */
export function normalizeChannelId(id) {
  if (typeof id !== 'string') return null;
  return toId(id);
}

/**
 * Reads the stored bad words for a guild. Returns null when the guild has
 * no override stored (callers fall back to the env default).
 * @param {string} guildId
 * @returns {string[]|null}
 */
export function getStoredBadWords(guildId) {
  try {
    const stored = getGuildSetting(guildId, BAD_WORDS_KEY);
    if (stored === null || stored === undefined) return null;
    if (!Array.isArray(stored)) return null;
    return stored.filter((word) => typeof word === 'string' && word.length > 0);
  } catch {
    // Database not initialized yet: treat as no override
    return null;
  }
}

/**
 * Reads the stored whitelist channel IDs for a guild. Returns null when
 * the guild has no override stored.
 * @param {string} guildId
 * @returns {string[]|null}
 */
export function getStoredWhitelistChannelIds(guildId) {
  try {
    const stored = getGuildSetting(guildId, WHITELIST_CHANNEL_IDS_KEY);
    if (stored === null || stored === undefined) return null;
    if (!Array.isArray(stored)) return null;
    return stored.filter((id) => typeof id === 'string' && id.length > 0);
  } catch {
    // Database not initialized yet: treat as no override
    return null;
  }
}

/**
 * Persists a bad words list. The list is re-normalized and de-duplicated;
 * values that are not valid bad words are dropped.
 * @param {string} guildId
 * @param {string[]} words
 * @returns {string[]} The persisted, normalized list
 */
export function setStoredBadWords(guildId, words) {
  const persisted = [];
  for (const word of Array.isArray(words) ? words : []) {
    const normalized = normalizeBadWord(word);
    if (normalized && !persisted.includes(normalized)) persisted.push(normalized);
  }
  setGuildSetting(guildId, BAD_WORDS_KEY, persisted);
  return persisted;
}

/**
 * Persists a whitelist channel ID list. Invalid IDs are dropped.
 * @param {string} guildId
 * @param {string[]} ids
 * @returns {string[]} The persisted, normalized list
 */
export function setStoredWhitelistChannelIds(guildId, ids) {
  const persisted = [];
  for (const id of Array.isArray(ids) ? ids : []) {
    const normalized = normalizeChannelId(id);
    if (normalized && !persisted.includes(normalized)) persisted.push(normalized);
  }
  setGuildSetting(guildId, WHITELIST_CHANNEL_IDS_KEY, persisted);
  return persisted;
}
