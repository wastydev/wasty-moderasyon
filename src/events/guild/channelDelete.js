/**
 * @file src/events/guild/channelDelete.js
 * @description Logs channel deletion.
 */

import { config } from '../../config/config.js';
import { sendLog } from '../../managers/logManager.js';
import { warn as warnEmbed } from '../../utils/embedBuilder.js';

export const name = 'channelDelete';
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
    warnEmbed(
      'Kanal Silindi',
      `**Ad:** ${channel.name}\n**Tür:** ${channel.type}\n**ID:** ${channel.id}`,
    ),
  );
}
