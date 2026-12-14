/**
 * @file src/events/guild/channelCreate.js
 * @description Logs channel creation.
 */

import { config } from '../../config/config.js';
import { sendLog } from '../../managers/logManager.js';
import { info as infoEmbed } from '../../utils/embedBuilder.js';

export const name = 'channelCreate';
export const once = false;

/**
 * @param {import('discord.js').GuildChannel} channel
 * @param {import('discord.js').Client} client
 * @returns {Promise<void>}
 */
export async function execute(channel, client) {
  if (!channel.guild || channel.guild.id !== config.guildId) return;

  await sendLog(
    client,
    config.channels,
    'server',
    infoEmbed(
      'Kanal Oluşturuldu',
      `**Ad:** ${channel.name}\n**Tür:** ${channel.type}\n**ID:** ${channel.id}`,
    ),
  );
}
