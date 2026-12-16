/**
 * @file src/utils/embedBuilder.js
 * @description Standardized, branded embed helper factory for consistent UI.
 * All embeds share the Moderasyon palette, brand footer and safe Discord limits.
 */

import { EmbedBuilder } from 'discord.js';

/** Brand shown at the end of every embed footer. */
export const BRAND = 'Moderasyon';

export const MAX_TITLE = 256;
export const MAX_DESCRIPTION = 4096;
export const MAX_FIELD_NAME = 256;
export const MAX_FIELD_VALUE = 1024;
export const MAX_FOOTER = 2048;

/**
 * Color palette for embeds.
 * @readonly
 * @enum {number}
 */
const EmbedColor = {
  SUCCESS: 0x57f287, // Green
  ERROR: 0xed4245, // Red
  WARN: 0xfee75c, // Yellow
  INFO: 0x5865f2, // Blurple (Discord brand)
  PRIMARY: 0x5865f2,
  ACCENT: 0x7c5cff,
  NEUTRAL: 0x99aab5,
};

/**
 * Truncates text to a Discord field limit.
 * @param {unknown} value
 * @param {number} [max=MAX_FIELD_VALUE]
 * @returns {string}
 */
function truncate(value, max = MAX_FIELD_VALUE) {
  const text = value === null || value === undefined ? '' : String(value);
  if (text.length <= max) return text;
  if (max <= 0) return '';
  if (max === 1) return '…';
  return `${text.slice(0, max - 1)}…`;
}

/**
 * Builds a safe embed field: empty values become — and long values are truncated.
 * @param {string} name
 * @param {unknown} value
 * @param {boolean} [inline=false]
 * @returns {{name: string, value: string, inline: boolean}}
 */
function field(name, value, inline = false) {
  const raw =
    value === null || value === undefined || String(value).trim() === '' ? '—' : String(value);
  return {
    name: truncate(name || '—', MAX_FIELD_NAME) || '—',
    value: truncate(raw, MAX_FIELD_VALUE) || '—',
    inline: Boolean(inline),
  };
}

function brandFooter(text) {
  const suffix = ` • ${BRAND}`;
  const label = text === null || text === undefined ? '' : String(text).trim();
  if (!label) return { text: BRAND };
  return { text: `${truncate(label, MAX_FOOTER - suffix.length)}${suffix}` };
}

/**
 * Creates a standardized embed with common properties.
 * @param {object} options - Embed options
 * @param {string} [options.title] - Embed title
 * @param {string} [options.description] - Embed description
 * @param {number} [options.color] - Embed color (hex)
 * @param {boolean} [options.timestamp=true] - Whether to include timestamp
 * @param {string} [options.footer] - Footer text (Moderasyon brand is appended automatically)
 * @param {Array<{name: string, value: string, inline?: boolean}>} [options.fields] - Embed fields
 * @returns {EmbedBuilder} A configured EmbedBuilder instance
 */
function createEmbed({ title, description, color, timestamp = true, footer, fields } = {}) {
  const embed = new EmbedBuilder().setColor(color ?? EmbedColor.INFO);

  if (title) embed.setTitle(truncate(title, MAX_TITLE));
  if (description) embed.setDescription(truncate(description, MAX_DESCRIPTION));
  if (timestamp) embed.setTimestamp();

  if (Array.isArray(fields) && fields.length > 0) {
    embed.addFields(
      fields.slice(0, 25).map((f) => ({
        name: truncate(f.name || '—', MAX_FIELD_NAME) || '—',
        value: truncate(f.value || '—', MAX_FIELD_VALUE) || '—',
        inline: Boolean(f.inline),
      })),
    );
  }

  embed.setFooter(brandFooter(footer));
  return embed;
}

/**
 * Creates a success embed (green).
 * @param {string} title - Embed title
 * @param {string} description - Embed description
 * @param {object} [options] - Additional options
 * @returns {EmbedBuilder} A success EmbedBuilder instance
 */
function success(title, description, options = {}) {
  return createEmbed({ title, description, color: EmbedColor.SUCCESS, ...options });
}

/**
 * Creates an error embed (red).
 * @param {string} title - Embed title
 * @param {string} description - Embed description
 * @param {object} [options] - Additional options
 * @returns {EmbedBuilder} An error EmbedBuilder instance
 */
function error(title, description, options = {}) {
  return createEmbed({ title, description, color: EmbedColor.ERROR, ...options });
}

/**
 * Creates a warning embed (yellow).
 * @param {string} title - Embed title
 * @param {string} description - Embed description
 * @param {object} [options] - Additional options
 * @returns {EmbedBuilder} A warning EmbedBuilder instance
 */
function warn(title, description, options = {}) {
  return createEmbed({ title, description, color: EmbedColor.WARN, ...options });
}

/**
 * Creates an info embed (blurple).
 * @param {string} title - Embed title
 * @param {string} description - Embed description
 * @param {object} [options] - Additional options
 * @returns {EmbedBuilder} An info EmbedBuilder instance
 */
function info(title, description, options = {}) {
  return createEmbed({ title, description, color: EmbedColor.INFO, ...options });
}

export { createEmbed, success, error, warn, info, EmbedColor, truncate, field };
