/**
 * @file src/commands/moderation/modlogs.js
 * @description /modlogs — paginated case history for a user.
 */

import { SlashCommandBuilder } from 'discord.js';
import { buildModlogsPayload } from '../../components/pager.js';

export const data = new SlashCommandBuilder()
  .setName('modlogs')
  .setDescription('Kullanıcının ceza geçmişini gösterir.')
  .addUserOption((option) =>
    option.setName('user').setDescription('Kullanıcı').setRequired(true)
  )
  .addIntegerOption((option) =>
    option.setName('page').setDescription('Sayfa').setMinValue(1).setRequired(false)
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
  const page = interaction.options.getInteger('page') ?? 1;

  await interaction.editReply(buildModlogsPayload(user.id, page));
}
