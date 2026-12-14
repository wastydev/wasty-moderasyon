/**
 * @file src/commands/moderation/tempban.js
 * @description /tempban — bans a user for a duration; the scheduler unbans.
 */

import { SlashCommandBuilder, PermissionFlagsBits } from 'discord.js';
import { executePunishment, capDuration } from '../../utils/moderation.js';
import { parseDuration } from '../../utils/durations.js';
import { error as errorEmbed } from '../../utils/embedBuilder.js';

const MAX_TEMPBAN_MS = 365 * 24 * 60 * 60 * 1000;

export const data = new SlashCommandBuilder()
  .setName('tempban')
  .setDescription('Kullanıcıyı belirtilen süre boyunca yasaklar.')
  .addUserOption((option) =>
    option.setName('user').setDescription('Yasaklanacak kullanıcı').setRequired(true)
  )
  .addStringOption((option) =>
    option
      .setName('duration')
      .setDescription('Süre (örn: 1h, 2d, 1w)')
      .setRequired(true)
  )
  .addStringOption((option) =>
    option.setName('reason').setDescription('Yasaklama sebebi').setRequired(false)
  )
  .addBooleanOption((option) =>
    option.setName('notify').setDescription('Kullanıcıya DM gönderilsin mi?').setRequired(false)
  );

export const cooldown = 2;
export const category = 'Moderation';
export const devOnly = false;
export const moderatorOnly = true;
export const userPermissions = [PermissionFlagsBits.BanMembers];
export const botPermissions = [PermissionFlagsBits.BanMembers];

export async function execute(interaction) {
  await interaction.deferReply({ ephemeral: true });

  const parsed = parseDuration(interaction.options.getString('duration'));
  if (!parsed) {
    await interaction.editReply({
      embeds: [errorEmbed('Geçersiz Süre', 'Örnek biçim: `30m`, `2h`, `1h30m`, `7d`, `1w`.')],
    });
    return;
  }

  const member = interaction.options.getMember('user');
  const user = interaction.options.getUser('user');
  const target = member ?? {
    id: user.id,
    user,
    roles: { highest: { position: 0 }, cache: new Map() },
  };

  await executePunishment(interaction, {
    type: 'tempban',
    target,
    reason: interaction.options.getString('reason'),
    durationMs: capDuration(parsed, MAX_TEMPBAN_MS),
    deleteSeconds: 0,
    notify: interaction.options.getBoolean('notify') ?? true,
  });
}
