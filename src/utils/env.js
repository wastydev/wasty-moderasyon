/**
 * @file src/utils/env.js
 * @description Pure helpers for parsing environment values safely.
 * Kept free of config/discord imports so they can be unit tested.
 */

/** Discord snowflakes are numeric strings; 15-25 digits covers current IDs. */
const ID_PATTERN = /^\d{15,25}$/;

/**
 * Normalizes a single ID value from .env.
 * @param {*} value - Raw environment value
 * @returns {string|null} A valid snowflake, or null for empty/placeholder/junk
 */
export function toId(value) {
  if (typeof value !== 'string') return null;

  const trimmed = value.trim();
  if (!trimmed) return null;
  if (/^your_.*_here$/i.test(trimmed)) return null;
  if (!ID_PATTERN.test(trimmed)) return null;

  return trimmed;
}

/**
 * Splits a comma-separated list into valid, de-duplicated IDs.
 * @param {*} value - Raw environment value
 * @returns {string[]} Valid snowflakes in input order
 */
export function toIdList(value) {
  if (typeof value !== 'string') return [];

  const seen = new Set();
  const ids = [];
  for (const part of value.split(',')) {
    const id = toId(part);
    if (id && !seen.has(id)) {
      seen.add(id);
      ids.push(id);
    }
  }
  return ids;
}

/**
 * Splits a comma-separated list into trimmed, lowercase, de-duplicated strings.
 * @param {*} value - Raw environment value
 * @returns {string[]} Normalized list
 */
export function toStringList(value) {
  if (typeof value !== 'string') return [];

  const seen = new Set();
  const items = [];
  for (const part of value.split(',')) {
    const item = part.trim().toLocaleLowerCase('tr');
    if (item && !seen.has(item)) {
      seen.add(item);
      items.push(item);
    }
  }
  return items;
}

/**
 * Parses an integer with a fallback and optional clamping.
 * @param {*} value - Raw environment value
 * @param {number} fallback - Value used when parsing fails
 * @param {{min?: number, max?: number}} [bounds] - Optional clamp bounds
 * @returns {number} Parsed and clamped integer
 */
export function toInt(value, fallback, bounds = {}) {
  const parsed = Number.parseInt(String(value ?? '').trim(), 10);
  let result = Number.isNaN(parsed) ? fallback : parsed;

  if (typeof bounds.min === 'number') result = Math.max(bounds.min, result);
  if (typeof bounds.max === 'number') result = Math.min(bounds.max, result);

  return result;
}

/**
 * Parses a boolean with a fallback.
 * @param {*} value - Raw environment value
 * @param {boolean} fallback - Value used when the input is undefined/unknown
 * @returns {boolean} Parsed boolean
 */
export function toBool(value, fallback) {
  if (value === undefined || value === null || String(value).trim() === '') {
    return fallback;
  }

  const normalized = String(value).trim().toLowerCase();
  if (['1', 'true', 'yes', 'on'].includes(normalized)) return true;
  if (['0', 'false', 'no', 'off'].includes(normalized)) return false;

  return fallback;
}
