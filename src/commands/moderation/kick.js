/**
 * @file src/commands/moderation/kick.js
 * @description /kick — kicks a member and records a case.
 */

import { SlashCommandBuilder, PermissionFlagsBits } from 'discord.js';
import { executePunishment } from '../../utils/moderation.js';
import { error as errorEmbed } from '../../utils/embedBuilder.js';

export const data = new SlashCommandBuilder()
  .setName('kick')
  .setDescription('Kullanıcıyı sunucudan atar.')
  .addUserOption((option) =>
    option.setName('user').setDescription('Atılacak kullanıcı').setRequired(true),
  )
  .addStringOption((option) =>
    option.setName('reason').setDescription('Atılma sebebi').setRequired(false),
  )
  .addBooleanOption((option) =>
    option.setName('notify').setDescription('Kullanıcıya DM gönderilsin mi?').setRequired(false),
  );

export const cooldown = 2;
export const category = 'Moderation';
export const devOnly = false;
export const moderatorOnly = true;
export const userPermissions = [PermissionFlagsBits.KickMembers];
export const botPermissions = [PermissionFlagsBits.KickMembers];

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
    type: 'kick',
    target: member,
    reason: interaction.options.getString('reason'),
    notify: interaction.options.getBoolean('notify') ?? true,
  });
}
