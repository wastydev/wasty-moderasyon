/**
 * @file src/utils/durations.js
 * @description Duration parsing and Turkish formatting helpers used by
 * punishment commands and logs.
 */

const UNIT_SECONDS = {
  w: 7 * 24 * 60 * 60,
  d: 24 * 60 * 60,
  h: 60 * 60,
  m: 60,
  s: 1,
};

/**
 * Parses a compact duration string into milliseconds.
 * Supports combined units such as "1h30m", "7d", "1w".
 * @param {string} input - Duration expression
 * @returns {number|null} Milliseconds, or null when invalid/zero
 */
export function parseDuration(input) {
  if (typeof input !== 'string') return null;

  const pattern = /(\d+)\s*(w|d|h|m|s)/gi;
  let total = 0;
  let matched = false;

  for (const match of input.matchAll(pattern)) {
    matched = true;
    total += Number(match[1]) * UNIT_SECONDS[match[2].toLowerCase()] * 1000;
  }

  if (!matched || total <= 0) return null;
  return total;
}

/**
 * Formats milliseconds into a Turkish human-readable duration.
 * @param {number} ms - Duration in milliseconds
 * @returns {string} e.g. "1 gün 2 saat"
 */
export function formatDuration(ms) {
  let seconds = Math.max(0, Math.floor((Number(ms) || 0) / 1000));

  const week = Math.floor(seconds / (7 * 24 * 60 * 60));
  seconds -= week * 7 * 24 * 60 * 60;

  const day = Math.floor(seconds / (24 * 60 * 60));
  seconds -= day * 24 * 60 * 60;

  const hour = Math.floor(seconds / (60 * 60));
  seconds -= hour * 60 * 60;

  const minute = Math.floor(seconds / 60);
  seconds -= minute * 60;

  const parts = [];
  if (week > 0) parts.push(`${week} hafta`);
  if (day > 0) parts.push(`${day} gün`);
  if (hour > 0) parts.push(`${hour} saat`);
  if (minute > 0) parts.push(`${minute} dakika`);
  if (seconds > 0) parts.push(`${seconds} saniye`);

  return parts.length > 0 ? parts.join(' ') : '0 saniye';
}

/**
 * Builds a Discord relative timestamp.
 * @param {number} unixSeconds - Unix timestamp in seconds
 * @param {string} [style='R'] - Discord timestamp style
 * @returns {string} e.g. "<t:1700000000:R>"
 */
export function discordTimestamp(unixSeconds, style = 'R') {
  return `<t:${Math.floor(unixSeconds)}:${style}>`;
}
