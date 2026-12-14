/**
 * @file src/events/guild/guildBanAdd.js
 * @description Logs manual bans; bans issued by the bot are already logged.
 */

import { AuditLogEvent } from 'discord.js';
import { config } from '../../config/config.js';
import { sendLog } from '../../managers/logManager.js';
import { consumeRecent } from '../../utils/recentActions.js';
import { error as errorEmbed } from '../../utils/embedBuilder.js';
import { error } from '../../utils/logger.js';

export const name = 'guildBanAdd';
export const once = false;

/**
 * @param {import('discord.js').GuildBan} ban
 * @param {import('discord.js').Client} client
 * @returns {Promise<void>}
 */
export async function execute(ban, client) {
  if (ban.guild.id !== config.guildId) return;
  if (consumeRecent(`ban:${ban.user.id}`)) return;

  try {
    const logs = await ban.guild.fetchAuditLogs({ type: AuditLogEvent.MemberBanAdd, limit: 5 });
    const entry = logs.entries.find((item) => item.targetId === ban.user.id);

    if (entry && entry.executorId === client.user.id) return;

    await sendLog(
      client,
      config.channels,
      'punishment',
      errorEmbed(
        'Manuel Yasaklama',
        [
          `**Kullanıcı:** ${ban.user.tag} (${ban.user.id})`,
          `**Uygulayan:** ${entry?.executor?.tag ?? 'Bilinmiyor'}`,
          `**Sebep:** ${ban.reason || entry?.reason || 'Sebep belirtilmedi'}`,
        ].join('\n'),
      ),
    );
  } catch (err) {
    error(`Ban logu hatası: ${err.message}`, 'PUNISHMENT_LOG');
  }
}
