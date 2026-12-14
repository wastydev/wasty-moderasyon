/**
 * @file src/commands/moderation/warn.js
 * @description /warn — records a warning, DMs the target and checks escalation.
 */

import { SlashCommandBuilder } from 'discord.js';
import { executePunishment } from '../../utils/moderation.js';
import { error as errorEmbed } from '../../utils/embedBuilder.js';

export const data = new SlashCommandBuilder()
  .setName('warn')
  .setDescription('Kullanıcıya uyarı verir.')
  .addUserOption((option) =>
    option.setName('user').setDescription('Uyarılacak kullanıcı').setRequired(true),
  )
  .addStringOption((option) =>
    option.setName('reason').setDescription('Uyarı sebebi').setRequired(true),
  );

export const cooldown = 2;
export const category = 'Moderation';
export const devOnly = false;
export const moderatorOnly = true;
export const userPermissions = [];
export const botPermissions = [];

export async function execute(interaction) {
  await interaction.deferReply({ ephemeral: true });

  const member = interaction.options.getMember('user');
  if (!member) {
    await interaction.editReply({
      embeds: [errorEmbed('Bulunamadı', 'Bu kullanıcı sunucuda bulunmuyor.')],
    });
    return;
  }

  await executePunishment(interaction, {
    type: 'warn',
    target: member,
    reason: interaction.options.getString('reason'),
    notify: true,
  });
}
