/**
 * @file src/events/guild/roleDelete.js
 * @description Logs role deletion.
 */

import { config } from '../../config/config.js';
import { sendLog } from '../../managers/logManager.js';
import { warn as warnEmbed } from '../../utils/embedBuilder.js';

export const name = 'roleDelete';
export const once = false;

/**
 * @param {import('discord.js').Role} role
 * @param {import('discord.js').Client} client
 * @returns {Promise<void>}
 */
export async function execute(role, client) {
  if (role.guild.id !== config.guildId) return;

  await sendLog(
    client,
    config.channels,
    'server',
    warnEmbed('Rol Silindi', `**Ad:** ${role.name}\n**ID:** ${role.id}`),
  );
}
