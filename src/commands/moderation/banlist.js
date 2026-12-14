/**
 * @file src/commands/moderation/banlist.js
 * @description /banlist — paginated guild ban list.
 */

import { SlashCommandBuilder, PermissionFlagsBits } from 'discord.js';
import { buildBanlistPayload } from '../../components/pager.js';
import { error as errorEmbed } from '../../utils/embedBuilder.js';

export const data = new SlashCommandBuilder()
  .setName('banlist')
  .setDescription('Sunucudaki yasaklı kullanıcıları listeler.')
  .addIntegerOption((option) =>
    option.setName('page').setDescription('Sayfa').setMinValue(1).setRequired(false),
  );

export const cooldown = 2;
export const category = 'Moderation';
export const devOnly = false;
export const moderatorOnly = true;
export const userPermissions = [PermissionFlagsBits.BanMembers];
export const botPermissions = [PermissionFlagsBits.BanMembers];

export async function execute(interaction) {
  await interaction.deferReply({ ephemeral: true });

  let bans;
  try {
    bans = await interaction.guild.bans.fetch();
  } catch (err) {
    await interaction.editReply({
      embeds: [errorEmbed('Ban Listesi', `Ban listesi alınamadı: ${err.message}`)],
    });
    return;
  }

  const page = interaction.options.getInteger('page') ?? 1;
  await interaction.editReply(buildBanlistPayload([...bans.values()], page));
}
