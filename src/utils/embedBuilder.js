/**
 * @file src/utils/embedBuilder.js
 * @description Standardized embed helper factory for consistent UI across the bot.
 * Provides success, error, warn, and info embed constructors.
 */

import { EmbedBuilder } from 'discord.js';

/**
 * Color palette for embeds.
 * @readonly
 * @enum {number}
 */
const EmbedColor = {
  SUCCESS: 0x57F287, // Green
  ERROR: 0xED4245,   // Red
  WARN: 0xFEE75C,    // Yellow
  INFO: 0x5865F2,    // Blurple (Discord brand)
};

/**
 * Creates a standardized embed with common properties.
 * @param {object} options - Embed options
 * @param {string} options.title - Embed title
 * @param {string} options.description - Embed description
 * @param {number} [options.color] - Embed color (hex)
 * @param {string} [options.timestamp] - Whether to include timestamp (default true)
 * @param {string} [options.footer] - Footer text
 * @param {Array<{name: string, value: string, inline?: boolean}>} [options.fields] - Embed fields
 * @returns {EmbedBuilder} A configured EmbedBuilder instance
 */
function createEmbed({ title, description, color, timestamp = true, footer, fields } = {}) {
  const embed = new EmbedBuilder();

  if (title) embed.setTitle(title);
  if (description) embed.setDescription(description);
  if (color) embed.setColor(color);
  if (timestamp) embed.setTimestamp();
  if (footer) embed.setFooter({ text: footer });
  if (Array.isArray(fields) && fields.length > 0) embed.addFields(fields);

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
  return createEmbed({
    title,
    description,
    color: EmbedColor.SUCCESS,
    ...options,
  });
}

/**
 * Creates an error embed (red).
 * @param {string} title - Embed title
 * @param {string} description - Embed description
 * @param {object} [options] - Additional options
 * @returns {EmbedBuilder} An error EmbedBuilder instance
 */
function error(title, description, options = {}) {
  return createEmbed({
    title,
    description,
    color: EmbedColor.ERROR,
    ...options,
  });
}

/**
 * Creates a warning embed (yellow).
 * @param {string} title - Embed title
 * @param {string} description - Embed description
 * @param {object} [options] - Additional options
 * @returns {EmbedBuilder} A warning EmbedBuilder instance
 */
function warn(title, description, options = {}) {
  return createEmbed({
    title,
    description,
    color: EmbedColor.WARN,
    ...options,
  });
}

/**
 * Creates an info embed (blurple).
 * @param {string} title - Embed title
 * @param {string} description - Embed description
 * @param {object} [options] - Additional options
 * @returns {EmbedBuilder} An info EmbedBuilder instance
 */
function info(title, description, options = {}) {
  return createEmbed({
    title,
    description,
    color: EmbedColor.INFO,
    ...options,
  });
}

export { createEmbed, success, error, warn, info, EmbedColor };