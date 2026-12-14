/**
 * @file src/events/guild/guildCreate.js
 * @description Single-server guard: leaves any guild that is not the main one.
 */

import { config } from '../../config/config.js';
import { warn } from '../../utils/logger.js';

export const name = 'guildCreate';
export const once = false;

/**
 * @param {import('discord.js').Guild} guild
 * @returns {Promise<void>}
 */
export async function execute(guild) {
  if (guild.id === config.guildId) return;

  warn(
    `Bot ana sunucu dışına eklendi (${guild.name} / ${guild.id}); otomatik ayrılıyor.`,
    'GUILD_GUARD',
  );

  await guild.leave().catch(() => {});
}
