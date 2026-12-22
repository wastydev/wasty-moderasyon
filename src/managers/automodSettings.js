/**
 * @file src/managers/automodSettings.js
 * @description Per-guild automod ayarlarını (bad words, whitelist kanallar)
 * depolamak ve alınmak için KV store (guild_settings) üzerinden yönetir.
 * Eğer DB'de bir override yoksa env varsayılanları (config.automod) döndürür.
 * İşlemlerde normalize/dedupe/güvenli limitler uygular.
 */

import { config } from '../config/config.js';
import {
  MAX_BAD_WORDS,
  MAX_WHITELIST_CHANNELS,
  normalizeBadWord,
  normalizeChannelId,
  getStoredBadWords,
  getStoredWhitelistChannelIds,
  setStoredBadWords,
  setStoredWhitelistChannelIds,
} from '../database/guildAutomodSettings.js';

/**
 * Geçerli (DB override ?? env default) bad words listesini döner.
 * @param {string} guildId - Sunucu ID'si
 * @returns {string[]}
 */
export function getEffectiveBadWords(guildId) {
  const stored = getStoredBadWords(guildId);
  if (stored !== null) return stored;
  return Array.isArray(config.automod?.badWords) ? config.automod.badWords : [];
}

/**
 * Geçerli (DB override ?? env default) whitelist channel IDs listesini döner.
 * @param {string} guildId - Sunucu ID'si
 * @returns {string[]}
 */
export function getEffectiveWhitelistChannelIds(guildId) {
  const stored = getStoredWhitelistChannelIds(guildId);
  if (stored !== null) return stored;
  return Array.isArray(config.automod?.whitelistChannelIds)
    ? config.automod.whitelistChannelIds
    : [];
}

/**
 * Geçerli automod ayarlarını tek bir nesne olarak döner.
 * @param {string} guildId - Sunucu ID'si
 * @returns {{badWords: string[], whitelistChannelIds: string[]}}
 */
export function resolveAutomodSettings(guildId) {
  return {
    badWords: getEffectiveBadWords(guildId),
    whitelistChannelIds: getEffectiveWhitelistChannelIds(guildId),
  };
}

/**
 * Bad word ekler. Zaten varsa reddedilir; limit aşıldığında hata verir.
 * @param {string} guildId - Sunucu ID'si
 * @param {string} word - Eklenecek bad word
 * @returns {{ok: boolean, words: string[], added: boolean, error?: string}}
 */
export function addBadWord(guildId, word) {
  const normalized = normalizeBadWord(word);
  if (!normalized) {
    return { ok: false, words: [], added: false, error: 'Geçersiz bad word' };
  }

  const effective = getEffectiveBadWords(guildId);
  if (effective.includes(normalized)) {
    return { ok: true, words: effective, added: false };
  }

  if (effective.length >= MAX_BAD_WORDS) {
    return {
      ok: false,
      words: effective,
      added: false,
      error: `En fazla ${MAX_BAD_WORDS} bad word saklanabilir`,
    };
  }

  const next = [...effective, normalized];
  setStoredBadWords(guildId, next);
  return { ok: true, words: next, added: true };
}

/**
 * Bad word'ü kaldırır. Varsa siler; yoksa hatafızasızdan true döner.
 * @param {string} guildId - Sunucu ID'si
 * @param {string} word - Kaldırılacak bad word (normalized olarak da geçebilir)
 * @returns {{ok: boolean, words: string[], removed: boolean, error?: string}}
 */
export function removeBadWord(guildId, word) {
  const normalized = normalizeBadWord(word);
  if (!normalized) {
    return { ok: false, words: [], removed: false, error: 'Geçersiz bad word' };
  }

  const effective = getEffectiveBadWords(guildId);
  if (!effective.includes(normalized)) {
    return { ok: true, words: effective, removed: false };
  }

  const next = effective.filter((w) => w !== normalized);
  setStoredBadWords(guildId, next);
  return { ok: true, words: next, removed: true };
}

/**
 * Whitelist kanalı ekler. Zaten varsa reddedilir; limit aşıldığında hata verir.
 * @param {string} guildId - Sunucu ID'si
 * @param {string} channelId - Snowflake kanal ID'si
 * @returns {{ok: boolean, whitelist: string[], added: boolean, error?: string}}
 */
export function addWhitelistChannel(guildId, channelId) {
  const normalized = normalizeChannelId(channelId);
  if (!normalized) {
    return { ok: false, whitelist: [], added: false, error: 'Geçersiz kanal ID' };
  }

  const effective = getEffectiveWhitelistChannelIds(guildId);
  if (effective.includes(normalized)) {
    return { ok: true, whitelist: effective, added: false };
  }

  if (effective.length >= MAX_WHITELIST_CHANNELS) {
    return {
      ok: false,
      whitelist: effective,
      added: false,
      error: `En fazla ${MAX_WHITELIST_CHANNELS} whitelist kanal saklanabilir`,
    };
  }

  const next = [...effective, normalized];
  setStoredWhitelistChannelIds(guildId, next);
  return { ok: true, whitelist: next, added: true };
}

/**
 * Whitelist kanalı kaldırır. Varsa siler; yoksa hatafızasızdan true döner.
 * @param {string} guildId - Sunucu ID'si
 * @param {string} channelId - Kaldırılacak kanal snowflake
 * @returns {{ok: boolean, whitelist: string[], removed: boolean, error?: string}}
 */
export function removeWhitelistChannel(guildId, channelId) {
  const normalized = normalizeChannelId(channelId);
  if (!normalized) {
    return { ok: false, whitelist: [], removed: false, error: 'Geçersiz kanal ID' };
  }

  const effective = getEffectiveWhitelistChannelIds(guildId);
  if (!effective.includes(normalized)) {
    return { ok: true, whitelist: effective, removed: false };
  }

  const next = effective.filter((id) => id !== normalized);
  setStoredWhitelistChannelIds(guildId, next);
  return { ok: true, whitelist: next, removed: true };
}
