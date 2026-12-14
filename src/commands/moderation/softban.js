/**
 * @file src/commands/moderation/softban.js
 * @description /softban — bans and immediately unbans to purge recent messages.
 */

import { SlashCommandBuilder, PermissionFlagsBits } from 'discord.js';
import { executePunishment } from '../../utils/moderation.js';

export const data = new SlashCommandBuilder()
  .setName('softban')
  .setDescription('Kullanıcıyı yasaklayıp anında kaldırır (mesajlarını temizler).')
  .addUserOption((option) =>
    option.setName('user').setDescription('Softban uygulanacak kullanıcı').setRequired(true)
  )
  .addStringOption((option) =>
    option.setName('reason').setDescription('Sebep').setRequired(false)
  )
  .addIntegerOption((option) =>
    option
      .setName('delete_days')
      .setDescription('Silinecek mesaj günü (varsayılan 7)')
      .setMinValue(0)
      .setMaxValue(7)
      .setRequired(false)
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
    type: 'softban',
    target,
    reason: interaction.options.getString('reason'),
    deleteSeconds: (interaction.options.getInteger('delete_days') ?? 7) * 86400,
    notify: false,
  });
}
