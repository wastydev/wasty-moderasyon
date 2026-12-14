/**
 * @file src/commands/moderation/mute.js
 * @description /mute — applies the configured muted role.
 */

import { SlashCommandBuilder, PermissionFlagsBits } from 'discord.js';
import { config } from '../../config/config.js';
import { executePunishment } from '../../utils/moderation.js';
import { parseDuration } from '../../utils/durations.js';
import { error as errorEmbed } from '../../utils/embedBuilder.js';

export const data = new SlashCommandBuilder()
  .setName('mute')
  .setDescription('Kullanıcıya susturulmuş rolü verir.')
  .addUserOption((option) =>
    option.setName('user').setDescription('Susturulacak kullanıcı').setRequired(true),
  )
  .addStringOption((option) =>
    option
      .setName('duration')
      .setDescription('Süre (boşsa kalıcı, örn: 1h, 1d)')
      .setRequired(false),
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

  const rawDuration = interaction.options.getString('duration');
  let durationMs = null;
  if (rawDuration) {
    durationMs = parseDuration(rawDuration);
    if (!durationMs) {
      await interaction.editReply({
        embeds: [errorEmbed('Geçersiz Süre', 'Örnek biçim: `30m`, `2h`, `1d`.')],
      });
      return;
    }
  }

  await executePunishment(interaction, {
    type: 'mute',
    target: member,
    reason: interaction.options.getString('reason'),
    durationMs,
    notify: false,
  });
}
