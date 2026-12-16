/**
 * @file src/commands/moderation/modlogs.js
 * @description /modlogs — paginated case history for a user with optional
 * type, moderator and status filters.
 */

import { SlashCommandBuilder } from 'discord.js';
import { buildModlogsPayload } from '../../components/pager.js';

const CASE_TYPES = [
  { name: 'Ban', value: 'ban' },
  { name: 'Süreli Ban', value: 'tempban' },
  { name: 'Softban', value: 'softban' },
  { name: 'Kick', value: 'kick' },
  { name: 'Timeout', value: 'timeout' },
  { name: 'Mute', value: 'mute' },
  { name: 'Uyarı', value: 'warn' },
  { name: 'Automod', value: 'automod' },
];

export const data = new SlashCommandBuilder()
  .setName('modlogs')
  .setDescription('Kullanıcının ceza geçmişini gösterir.')
  .addUserOption((option) => option.setName('user').setDescription('Kullanıcı').setRequired(true))
  .addIntegerOption((option) =>
    option.setName('page').setDescription('Sayfa').setMinValue(1).setRequired(false),
  )
  .addStringOption((option) =>
    option
      .setName('type')
      .setDescription('Ceza türüne göre filtrele')
      .setRequired(false)
      .addChoices(...CASE_TYPES),
  )
  .addUserOption((option) =>
    option.setName('moderator').setDescription('Yetkiliye göre filtrele').setRequired(false),
  )
  .addStringOption((option) =>
    option
      .setName('status')
      .setDescription('Duruma göre filtrele')
      .setRequired(false)
      .addChoices({ name: 'Aktif', value: 'active' }, { name: 'Kapanmış', value: 'closed' }),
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
  const type = interaction.options.getString('type') ?? undefined;
  const moderator = interaction.options.getUser('moderator');
  const status = interaction.options.getString('status') ?? undefined;

  await interaction.editReply(
    buildModlogsPayload(user.id, page, { type, moderatorId: moderator?.id, status }),
  );
}
