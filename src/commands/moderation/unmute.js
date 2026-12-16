/**
 * @file src/commands/moderation/unmute.js
 * @description /unmute — removes the muted role and closes the case.
 */

import { SlashCommandBuilder, PermissionFlagsBits } from 'discord.js';
import { config } from '../../config/config.js';
import { deactivateActiveCases, hasActiveCases } from '../../managers/caseManager.js';
import { sendLog } from '../../managers/logManager.js';
import { canModerate } from '../../utils/permissions.js';
import { getUnmuteBlockReason } from '../../utils/unmuteGuard.js';
import { success, error as errorEmbed } from '../../utils/embedBuilder.js';
import { error as logError } from '../../utils/logger.js';

export const data = new SlashCommandBuilder()
  .setName('unmute')
  .setDescription('Kullanıcının susturulmuş rolünü kaldırır.')
  .addUserOption((option) =>
    option.setName('user').setDescription('Susturması kaldırılacak kullanıcı').setRequired(true),
  )
  .addStringOption((option) => option.setName('reason').setDescription('Sebep').setRequired(false));

export const cooldown = 2;
export const category = 'Moderation';
export const devOnly = false;
export const moderatorOnly = true;
export const userPermissions = [PermissionFlagsBits.ManageRoles];
export const botPermissions = [PermissionFlagsBits.ManageRoles];

export async function execute(interaction) {
  await interaction.deferReply({ ephemeral: true });

  if (!config.roles.muted) {
    await interaction.editReply({
      embeds: [errorEmbed('Yapılandırma Eksik', 'MUTED_ROLE_ID tanımlı değil.')],
    });
    return;
  }

  const member = interaction.options.getMember('user');
  if (!member) {
    await interaction.editReply({
      embeds: [errorEmbed('Bulunamadı', 'Bu kullanıcı sunucuda bulunmuyor.')],
    });
    return;
  }

  const check = canModerate({
    moderatorMember: interaction.member,
    targetMember: member,
    botMember: interaction.guild.members.me,
    guildOwnerId: interaction.guild.ownerId,
  });
  if (!check.ok) {
    await interaction.editReply({ embeds: [errorEmbed('İşlem Reddedildi', check.reason)] });
    return;
  }

  const blockReason = getUnmuteBlockReason({
    isQuarantined: Boolean(
      config.roles.quarantine && member.roles.cache.has(config.roles.quarantine),
    ),
    hasActiveMute: hasActiveCases(config.guildId, member.id, ['mute']),
  });

  if (blockReason === 'quarantined') {
    await interaction.editReply({
      embeds: [
        errorEmbed(
          'Karantina Aktif',
          'Bu üye karantinada. `/unmute` karantinayı kaldırmaz; yetkili karantina akışını kullanın.',
        ),
      ],
    });
    return;
  }

  if (blockReason === 'no-active-mute') {
    await interaction.editReply({
      embeds: [
        errorEmbed(
          'Aktif Susturma Yok',
          "Bu üyenin bot tarafından kaydedilmiş aktif bir susturma case'i yok. Rol elle kaldırılmadı.",
        ),
      ],
    });
    return;
  }

  const reason = interaction.options.getString('reason');

  try {
    await member.roles.remove(config.roles.muted, reason ?? 'Susturma kaldırıldı');
  } catch (err) {
    logError(`Susturma kaldırılamadı: ${err.message}`, 'UNMUTE');
    await interaction.editReply({
      embeds: [
        errorEmbed('İşlem Başarısız', 'Susturma kaldırılamadı. Ayrıntılar bot loglarına yazıldı.'),
      ],
    });
    return;
  }

  deactivateActiveCases(config.guildId, member.id, ['mute']);

  await sendLog(
    interaction.client,
    config.channels,
    'punishment',
    success(
      'Susturma Kaldırıldı',
      [
        `**Kullanıcı:** <@${member.id}>`,
        `**Yetkili:** <@${interaction.user.id}>`,
        `**Sebep:** ${reason || 'Sebep belirtilmedi'}`,
      ].join('\n'),
    ),
  );

  await interaction.editReply({
    embeds: [
      success('Susturma Kaldırıldı', `<@${member.id}> kullanıcısının susturması kaldırıldı.`),
    ],
  });
}
