/**
 * @file src/events/guild/guildMemberRemove.js
 * @description Leave log with roles, join date, warns and kick attribution.
 */

import { AuditLogEvent } from 'discord.js';
import { config } from '../../config/config.js';
import { sendLog } from '../../managers/logManager.js';
import { countActiveWarns } from '../../managers/caseManager.js';
import { info as infoEmbed } from '../../utils/embedBuilder.js';
import { discordTimestamp } from '../../utils/durations.js';
import { error } from '../../utils/logger.js';

export const name = 'guildMemberRemove';
export const once = false;

/**
 * Resolves the moderator for a recent kick, when possible.
 * @param {import('discord.js').GuildMember} member
 * @returns {Promise<string|null>}
 */
async function resolveKicker(member) {
  try {
    const logs = await member.guild.fetchAuditLogs({ type: AuditLogEvent.MemberKick, limit: 5 });
    const entry = logs.entries.find(
      (item) => item.targetId === member.id && Date.now() - item.createdTimestamp < 10000,
    );
    return entry ? `${entry.executor?.tag ?? entry.executorId}` : null;
  } catch {
    return null;
  }
}

/**
 * @param {import('discord.js').GuildMember|import('discord.js').PartialGuildMember} member
 * @param {import('discord.js').Client} client
 * @returns {Promise<void>}
 */
export async function execute(member, client) {
  if (member.guild.id !== config.guildId) return;

  try {
    const kicker = await resolveKicker(member);
    const roles = member.roles?.cache
      ? [...member.roles.cache.values()]
          .filter((role) => role.id !== member.guild.id)
          .map((role) => `<@&${role.id}>`)
          .join(', ') || 'Rol yok'
      : 'Bilinmiyor';

    await sendLog(
      client,
      config.channels,
      'joinLeave',
      infoEmbed(
        'Üye Ayrıldı',
        [
          `**Kullanıcı:** ${member.user?.tag ?? member.id} (${member.id})`,
          `**Katılım:** ${member.joinedTimestamp ? discordTimestamp(Math.floor(member.joinedTimestamp / 1000), 'R') : 'Bilinmiyor'}`,
          `**Roller:** ${roles}`,
          `**Aktif uyarı:** ${countActiveWarns(config.guildId, member.id, config.cases.warnDecayDays)}`,
          kicker ? `**Atan yetkili:** ${kicker}` : null,
        ]
          .filter(Boolean)
          .join('\n'),
      ),
    );
  } catch (err) {
    error(`Üye ayrılma logu hatası: ${err.message}`, 'JOIN_LEAVE_LOG');
  }
}
