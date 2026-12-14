/**
 * @file src/events/message/messageCreate.js
 * @description Runs the automod pipeline for new messages.
 */

import { config } from '../../config/config.js';
import { error } from '../../utils/logger.js';

export const name = 'messageCreate';
export const once = false;

/**
 * @param {import('discord.js').Message} message
 * @param {import('discord.js').Client} client
 * @returns {Promise<void>}
 */
export async function execute(message, client) {
  if (!message.guild || message.guild.id !== config.guildId) return;
  if (message.author?.bot) return;

  try {
    await client.automod?.inspect(message);
  } catch (err) {
    error(`Automod hattı hatası: ${err.message}`, 'AUTOMOD');
  }
}
