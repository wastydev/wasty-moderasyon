/**
 * @file src/commands/moderation/timeout.js
 * @description /timeout — applies a native Discord timeout.
 */

import { SlashCommandBuilder, PermissionFlagsBits } from 'discord.js';
import { executePunishment, capDuration } from '../../utils/moderation.js';
import { parseDuration } from '../../utils/durations.js';
import { error as errorEmbed } from '../../utils/embedBuilder.js';

const MAX_TIMEOUT_MS = 28 * 24 * 60 * 60 * 1000;

export const data = new SlashCommandBuilder()
  .setName('timeout')
  .setDescription('Kullanıcıya süreli timeout uygular (maksimum 28 gün).')
  .addUserOption((option) =>
    option.setName('user').setDescription('Timeout uygulanacak kullanıcı').setRequired(true)
  )
  .addStringOption((option) =>
    option.setName('duration').setDescription('Süre (örn: 10m, 1h, 2d)').setRequired(true)
  )
  .addStringOption((option) =>
    option.setName('reason').setDescription('Sebep').setRequired(false)
  );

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

  const parsed = parseDuration(interaction.options.getString('duration'));
  if (!parsed) {
    await interaction.editReply({
      embeds: [errorEmbed('Geçersiz Süre', 'Örnek biçim: `10m`, `1h`, `1h30m`, `2d`.')],
    });
    return;
  }

  await executePunishment(interaction, {
    type: 'timeout',
    target: member,
    reason: interaction.options.getString('reason'),
    durationMs: capDuration(parsed, MAX_TIMEOUT_MS),
    notify: false,
  });
}
