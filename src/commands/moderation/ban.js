/**
 * @file src/commands/moderation/ban.js
 * @description /ban — permanently bans a user and records a case.
 */

import { SlashCommandBuilder, PermissionFlagsBits } from 'discord.js';
import { executePunishment } from '../../utils/moderation.js';

export const data = new SlashCommandBuilder()
  .setName('ban')
  .setDescription('Kullanıcıyı sunucudan kalıcı olarak yasaklar.')
  .addUserOption((option) =>
    option.setName('user').setDescription('Yasaklanacak kullanıcı').setRequired(true),
  )
  .addStringOption((option) =>
    option.setName('reason').setDescription('Yasaklama sebebi').setRequired(false),
  )
  .addIntegerOption((option) =>
    option
      .setName('delete_days')
      .setDescription('Silinecek son mesaj günü (0-7)')
      .setMinValue(0)
      .setMaxValue(7)
      .setRequired(false),
  )
  .addBooleanOption((option) =>
    option.setName('notify').setDescription('Kullanıcıya DM gönderilsin mi?').setRequired(false),
  );

export const cooldown = 2;
export const category = 'Moderation';
export const devOnly = false;
export const moderatorOnly = true;
export const userPermissions = [PermissionFlagsBits.BanMembers];
export const botPermissions = [PermissionFlagsBits.BanMembers];

export async function execute(interaction) {
  await interaction.deferReply({ ephemeral: true });

  const member = interaction.options.getMember('user');
  const user = interaction.options.getUser('user');
  const target = member ?? {
    id: user.id,
    user,
    roles: { highest: { position: 0 }, cache: new Map() },
  };

  await executePunishment(interaction, {
    type: 'ban',
    target,
    reason: interaction.options.getString('reason'),
    deleteSeconds: (interaction.options.getInteger('delete_days') ?? 0) * 86400,
    notify: interaction.options.getBoolean('notify') ?? true,
  });
}
