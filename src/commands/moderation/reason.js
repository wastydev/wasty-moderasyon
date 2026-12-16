/**
 * @file src/commands/moderation/reason.js
 * @description /reason — updates the reason of an existing case.
 */

import { SlashCommandBuilder } from 'discord.js';
import { config } from '../../config/config.js';
import { getCase, updateCaseReason, formatCaseId } from '../../managers/caseManager.js';
import { sendLog } from '../../managers/logManager.js';
import { success, error as errorEmbed, info as infoEmbed } from '../../utils/embedBuilder.js';

export const data = new SlashCommandBuilder()
  .setName('reason')
  .setDescription('Bir cezanın sebebini günceller.')
  .addIntegerOption((option) =>
    option.setName('case_id').setDescription('Case numarası').setRequired(true),
  )
  .addStringOption((option) =>
    option.setName('reason').setDescription('Yeni sebep').setRequired(true),
  );

export const cooldown = 2;
export const category = 'Moderation';
export const devOnly = false;
export const moderatorOnly = true;
export const userPermissions = [];
export const botPermissions = [];

/**
 * Builds the audit log payload for a reason edit.
 * @param {object} row - Original case row
 * @param {string} newReason - New reason text
 * @param {string} moderatorId - Moderator user id
 * @returns {import('discord.js').EmbedBuilder}
 */
export function buildReasonLog(row, newReason, moderatorId) {
  return infoEmbed(
    'Ceza Sebebi Güncellendi',
    [
      `**Case:** ${formatCaseId(row.id, config.cases.numberPad)}`,
      `**Kullanıcı:** <@${row.user_id}>`,
      `**Yetkili:** <@${moderatorId}>`,
      `**Eski sebep:** ${row.reason || 'Sebep belirtilmedi'}`,
      `**Yeni sebep:** ${newReason}`,
    ].join('\n'),
  );
}

export async function execute(interaction) {
  await interaction.deferReply({ ephemeral: true });

  const caseId = interaction.options.getInteger('case_id');
  const reason = interaction.options.getString('reason');

  const row = getCase(caseId);
  if (!row) {
    await interaction.editReply({
      embeds: [
        errorEmbed(
          'Bulunamadı',
          `Case ${formatCaseId(caseId, config.cases.numberPad)} bulunamadı.`,
        ),
      ],
    });
    return;
  }

  updateCaseReason(caseId, reason, interaction.user.id);

  await sendLog(
    interaction.client,
    config.channels,
    'punishment',
    buildReasonLog(row, reason, interaction.user.id),
  );

  await interaction.editReply({
    embeds: [
      success(
        'Sebep Güncellendi',
        `Case **${formatCaseId(caseId, config.cases.numberPad)}** için yeni sebep: ${reason}`,
      ),
    ],
  });
}
