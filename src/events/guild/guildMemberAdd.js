/**
 * @file src/events/guild/guildMemberAdd.js
 * @description Join log, suspicious-account quarantine and raid tracking.
 */

import { config } from '../../config/config.js';
import { sendLog } from '../../managers/logManager.js';
import { notifyTarget } from '../../utils/moderation.js';
import { info as infoEmbed, warn as warnEmbed } from '../../utils/embedBuilder.js';
import { discordTimestamp } from '../../utils/durations.js';
import { resolveQuarantineRoleId } from '../../utils/quarantine.js';
import { error } from '../../utils/logger.js';

export const name = 'guildMemberAdd';
export const once = false;

/**
 * @param {import('discord.js').GuildMember} member
 * @param {import('discord.js').Client} client
 * @returns {Promise<void>}
 */
export async function execute(member, client) {
  if (member.guild.id !== config.guildId) return;

  const accountUnix = Math.floor(member.user.createdTimestamp / 1000);
  const accountAgeDays = Math.floor((Date.now() - member.user.createdTimestamp) / 86400000);

  await sendLog(
    client,
    config.channels,
    'joinLeave',
    infoEmbed(
      'Üye Katıldı',
      [
        `**Kullanıcı:** ${member.user.tag} (<@${member.id}>)`,
        `**Hesap:** ${discordTimestamp(accountUnix, 'F')} (${accountUnix ? discordTimestamp(accountUnix, 'R') : ''})`,
        `**Hesap yaşı:** ${accountAgeDays} gün`,
        `**Üye sayısı:** ${member.guild.memberCount}`,
        member.user.bot ? '**Not:** bot hesabı' : null,
      ]
        .filter(Boolean)
        .join('\n'),
    ),
  );

  if (!member.user.bot) {
    client.automod?.registerJoin(member.guild.id);
  }

  const quarantineRoleId = resolveQuarantineRoleId(config.roles);

  const suspicious =
    !member.user.bot &&
    config.automod.accountAgeDays > 0 &&
    config.automod.quarantine &&
    accountAgeDays < config.automod.accountAgeDays &&
    quarantineRoleId;

  if (suspicious) {
    try {
      await member.roles.add(quarantineRoleId, 'Şüpheli hesap karantinası');
      await notifyTarget(
        member.user,
        warnEmbed(
          `${member.guild.name} — Karantina`,
          `Hesabınız yeni olduğu için otomatik olarak karantinaya alındı. Yetkililerle iletişime geçin.`,
        ),
      );
      await sendLog(
        client,
        config.channels,
        'punishment',
        warnEmbed(
          'Şüpheli Hesap Karantinası',
          `**Kullanıcı:** <@${member.id}>\n**Hesap yaşı:** ${accountAgeDays} gün\n**Eşik:** ${config.automod.accountAgeDays} gün`,
        ),
      );
    } catch (err) {
      error(`Karantina rolü verilemedi: ${err.message}`, 'AUTOMOD');
    }
  }
}
