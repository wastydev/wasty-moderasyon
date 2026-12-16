/**
 * @file src/commands/moderation/untimeout.js
 * @description /untimeout — removes a native timeout and closes the case.
 */

import { SlashCommandBuilder, PermissionFlagsBits } from 'discord.js';
import { config } from '../../config/config.js';
import { deactivateActiveCases } from '../../managers/caseManager.js';
import { sendLog } from '../../managers/logManager.js';
import { canModerate } from '../../utils/permissions.js';
import { success, error as errorEmbed } from '../../utils/embedBuilder.js';
import { error as logError } from '../../utils/logger.js';

export const data = new SlashCommandBuilder()
  .setName('untimeout')
  .setDescription('Kullanıcının timeout cezasını kaldırır.')
  .addUserOption((option) =>
    option.setName('user').setDescription('Timeout kaldırılacak kullanıcı').setRequired(true),
  )
  .addStringOption((option) => option.setName('reason').setDescription('Sebep').setRequired(false));

export const cooldown = 2;
export const category = 'Moderation';
export const devOnly = false;
export const moderatorOnly = true;
export const userPermissions = [PermissionFlagsBits.ModerateMembers];
export const botPermissions = [PermissionFlagsBits.ModerateMembers];

export async function execute(interaction) {
  await interaction.deferReply({ ephemeral: true });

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

  const reason = interaction.options.getString('reason');

  try {
    await member.timeout(null, reason ?? 'Timeout kaldırıldı');
  } catch (err) {
    logError(`Timeout kaldırılamadı: ${err.message}`, 'UNTIMEOUT');
    await interaction.editReply({
      embeds: [
        errorEmbed('İşlem Başarısız', 'Timeout kaldırılamadı. Ayrıntılar bot loglarına yazıldı.'),
      ],
    });
    return;
  }

  deactivateActiveCases(config.guildId, member.id, ['timeout']);

  await sendLog(
    interaction.client,
    config.channels,
    'punishment',
    success(
      'Timeout Kaldırıldı',
      [
        `**Kullanıcı:** <@${member.id}>`,
        `**Yetkili:** <@${interaction.user.id}>`,
        `**Sebep:** ${reason || 'Sebep belirtilmedi'}`,
      ].join('\n'),
    ),
  );

  await interaction.editReply({
    embeds: [
      success('Timeout Kaldırıldı', `<@${member.id}> kullanıcısının timeout cezası kaldırıldı.`),
    ],
  });
}
