/**
 * @file src/commands/moderation/unwarn.js
 * @description /unwarn — removes the newest active warning of a user with a
 * required reason, records a timeline event and logs the action.
 */

import { SlashCommandBuilder } from 'discord.js';
import { config } from '../../config/config.js';
import {
  getActiveWarns,
  deactivateWarn,
  addCaseEvent,
  countActiveWarns,
  formatCaseId,
} from '../../managers/caseManager.js';
import { sendLog } from '../../managers/logManager.js';
import { canModerate } from '../../utils/permissions.js';
import { success, error as errorEmbed } from '../../utils/embedBuilder.js';

export const data = new SlashCommandBuilder()
  .setName('unwarn')
  .setDescription('Kullanıcının en yeni aktif uyarısını kaldırır.')
  .addUserOption((option) =>
    option.setName('user').setDescription('Uyarısı kaldırılacak kullanıcı').setRequired(true),
  )
  .addStringOption((option) =>
    option.setName('reason').setDescription('Kaldırma sebebi').setRequired(true),
  );

export const cooldown = 2;
export const category = 'Moderation';
export const devOnly = false;
export const moderatorOnly = true;
export const userPermissions = [];
export const botPermissions = [];

export async function execute(interaction) {
  await interaction.deferReply({ ephemeral: true });

  const user = interaction.options.getUser('user');
  const reason = interaction.options.getString('reason');
  const member = interaction.options.getMember('user');

  // Members still in the server must respect the role hierarchy; historical
  // warnings for members who already left can still be cleaned up.
  if (member) {
    const check = canModerate({
      moderatorMember: interaction.member,
      targetMember: member,
      botMember: interaction.guild.members.me,
      guildOwnerId: interaction.guild.ownerId,
    });
    if (!check.ok) {
      await interaction.editReply({
        embeds: [errorEmbed('İşlem Reddedildi', check.reason)],
      });
      return;
    }
  }

  const warns = getActiveWarns(config.guildId, user.id);
  if (warns.length === 0) {
    await interaction.editReply({
      embeds: [
        errorEmbed(
          'Aktif Uyarı Yok',
          `<@${user.id}> kullanıcısının kaldırılacak aktif uyarısı yok.`,
        ),
      ],
    });
    return;
  }

  const target = warns[0];
  const removed = deactivateWarn(target.id);
  if (!removed) {
    await interaction.editReply({
      embeds: [errorEmbed('İşlem Başarısız', 'Uyarı kaldırılamadı; kayıt değişmiş olabilir.')],
    });
    return;
  }

  addCaseEvent(target.id, 'removed', interaction.user.id, reason);
  const remaining = countActiveWarns(config.guildId, user.id, config.cases.warnDecayDays);
  const caseLabel = formatCaseId(target.id, config.cases.numberPad);

  await sendLog(
    interaction.client,
    config.channels,
    'punishment',
    success(
      'Uyarı Kaldırıldı',
      [
        `**Kullanıcı:** <@${user.id}>`,
        `**Yetkili:** <@${interaction.user.id}>`,
        `**Case:** ${caseLabel}`,
        `**Sebep:** ${reason}`,
        `**Kalan aktif uyarı:** ${remaining}`,
      ].join('\n'),
    ),
  );

  await interaction.editReply({
    embeds: [
      success(
        'Uyarı Kaldırıldı',
        `Case **${caseLabel}** pasifleştirildi. Kalan aktif uyarı: **${remaining}**`,
      ),
    ],
  });
}
