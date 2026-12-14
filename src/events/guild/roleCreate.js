/**
 * @file src/events/guild/roleCreate.js
 * @description Logs role creation.
 */

import { config } from '../../config/config.js';
import { sendLog } from '../../managers/logManager.js';
import { info as infoEmbed } from '../../utils/embedBuilder.js';

export const name = 'roleCreate';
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
    infoEmbed(
      'Rol Oluşturuldu',
      `**Ad:** ${role.name}\n**Renk:** ${role.hexColor}\n**ID:** ${role.id}`,
    ),
  );
}
