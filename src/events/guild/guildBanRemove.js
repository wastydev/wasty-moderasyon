/**
 * @file src/events/guild/guildBanRemove.js
 * @description Logs manual unbans; bot unbans are already logged.
 */

import { AuditLogEvent } from 'discord.js';
import { config } from '../../config/config.js';
import { sendLog } from '../../managers/logManager.js';
import { consumeRecent } from '../../utils/recentActions.js';
import { success } from '../../utils/embedBuilder.js';
import { error } from '../../utils/logger.js';

export const name = 'guildBanRemove';
export const once = false;

/**
 * @param {import('discord.js').GuildBan} ban
 * @param {import('discord.js').Client} client
 * @returns {Promise<void>}
 */
export async function execute(ban, client) {
  if (ban.guild.id !== config.guildId) return;
  if (consumeRecent(`unban:${ban.user.id}`)) return;

  try {
    const logs = await ban.guild.fetchAuditLogs({ type: AuditLogEvent.MemberBanRemove, limit: 5 });
    const entry = logs.entries.find((item) => item.targetId === ban.user.id);

    if (entry && entry.executorId === client.user.id) return;

    await sendLog(
      client,
      config.channels,
      'punishment',
      success(
        'Yasak Kaldırıldı',
        [
          `**Kullanıcı:** ${ban.user.tag} (${ban.user.id})`,
          `**Uygulayan:** ${entry?.executor?.tag ?? 'Bilinmiyor'}`,
        ].join('\n'),
      ),
    );
  } catch (err) {
    error(`Unban logu hatası: ${err.message}`, 'PUNISHMENT_LOG');
  }
}
