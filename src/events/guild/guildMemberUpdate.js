/**
 * @file src/events/guild/guildMemberUpdate.js
 * @description Logs nickname, role and timeout changes.
 */

import { config } from '../../config/config.js';
import { sendLog } from '../../managers/logManager.js';
import { info as infoEmbed } from '../../utils/embedBuilder.js';
import { discordTimestamp } from '../../utils/durations.js';
import { error } from '../../utils/logger.js';

export const name = 'guildMemberUpdate';
export const once = false;

/**
 * @param {import('discord.js').GuildMember} oldMember
 * @param {import('discord.js').GuildMember} newMember
 * @param {import('discord.js').Client} client
 * @returns {Promise<void>}
 */
export async function execute(oldMember, newMember, client) {
  if (newMember.guild.id !== config.guildId) return;

  try {
    const changes = [];

    if (oldMember.nickname !== newMember.nickname) {
      changes.push(
        `**Takma ad:** ${oldMember.nickname ?? '(yok)'} → ${newMember.nickname ?? '(yok)'}`,
      );
    }

    const added = newMember.roles.cache.filter((role) => !oldMember.roles.cache.has(role.id));
    const removed = oldMember.roles.cache.filter((role) => !newMember.roles.cache.has(role.id));

    if (added.size > 0)
      changes.push(`**Eklenen roller:** ${added.map((role) => `<@&${role.id}>`).join(', ')}`);
    if (removed.size > 0)
      changes.push(`**Kaldırılan roller:** ${removed.map((role) => `<@&${role.id}>`).join(', ')}`);

    const oldTimeout = oldMember.communicationDisabledUntilTimestamp;
    const newTimeout = newMember.communicationDisabledUntilTimestamp;
    if (oldTimeout !== newTimeout) {
      changes.push(
        newTimeout
          ? `**Timeout:** ${discordTimestamp(Math.floor(newTimeout / 1000), 'R')} bitiyor`
          : '**Timeout:** kaldırıldı',
      );
    }

    if (changes.length === 0) return;

    await sendLog(
      client,
      config.channels,
      'server',
      infoEmbed('Üye Güncellendi', [`**Kullanıcı:** <@${newMember.id}>`, ...changes].join('\n')),
    );
  } catch (err) {
    error(`Üye güncelleme logu hatası: ${err.message}`, 'SERVER_LOG');
  }
}
