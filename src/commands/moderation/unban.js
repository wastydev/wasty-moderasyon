/**
 * @file src/commands/moderation/unban.js
 * @description /unban — removes a ban and closes matching active cases.
 */

import { SlashCommandBuilder, PermissionFlagsBits } from 'discord.js';
import { config } from '../../config/config.js';
import { deactivateActiveCases } from '../../managers/caseManager.js';
import { sendLog } from '../../managers/logManager.js';
import { markRecent } from '../../utils/recentActions.js';
import { success, error as errorEmbed } from '../../utils/embedBuilder.js';
import { error as logError } from '../../utils/logger.js';

export const data = new SlashCommandBuilder()
  .setName('unban')
  .setDescription('Yasaklı bir kullanıcının yasağını kaldırır.')
  .addStringOption((option) =>
    option
      .setName('user_id')
      .setDescription("Yasaklı kullanıcının ID'si")
      .setRequired(true)
      .setAutocomplete(true),
  )
  .addStringOption((option) => option.setName('reason').setDescription('Sebep').setRequired(false));

export const cooldown = 2;
export const category = 'Moderation';
export const devOnly = false;
export const moderatorOnly = true;
export const userPermissions = [PermissionFlagsBits.BanMembers];
export const botPermissions = [PermissionFlagsBits.BanMembers];

/**
 * Autocompletes banned users by tag or ID.
 * @param {import('discord.js').AutocompleteInteraction} interaction
 * @returns {Promise<void>}
 */
export async function autocomplete(interaction) {
  const query = interaction.options.getFocused().toLowerCase();

  let bans;
  try {
    bans = await interaction.guild.bans.fetch();
  } catch {
    await interaction.respond([]);
    return;
  }

  const choices = [...bans.values()]
    .filter((ban) => ban.user.tag.toLowerCase().includes(query) || ban.user.id.includes(query))
    .slice(0, 25)
    .map((ban) => ({ name: `${ban.user.tag} (${ban.user.id})`, value: ban.user.id }));

  await interaction.respond(choices);
}

export async function execute(interaction) {
  await interaction.deferReply({ ephemeral: true });

  const userId = interaction.options.getString('user_id').trim();
  const reason = interaction.options.getString('reason');

  if (!/^\d{15,25}$/.test(userId)) {
    await interaction.editReply({
      embeds: [errorEmbed('Geçersiz ID', "Geçerli bir kullanıcı ID'si girin.")],
    });
    return;
  }

  try {
    await interaction.guild.members.unban(userId, reason ?? undefined);
  } catch (err) {
    logError(`Yasak kaldırılamadı: ${err.message}`, 'UNBAN');
    await interaction.editReply({
      embeds: [
        errorEmbed('İşlem Başarısız', 'Yasak kaldırılamadı. Ayrıntılar bot loglarına yazıldı.'),
      ],
    });
    return;
  }

  deactivateActiveCases(config.guildId, userId, ['ban', 'tempban', 'softban']);
  markRecent(`unban:${userId}`);

  await sendLog(
    interaction.client,
    config.channels,
    'punishment',
    success(
      'Ceza Kaldırıldı',
      [
        `**Kullanıcı:** <@${userId}>`,
        `**Yetkili:** <@${interaction.user.id}>`,
        `**Sebep:** ${reason || 'Sebep belirtilmedi'}`,
      ].join('\n'),
    ),
  );

  await interaction.editReply({
    embeds: [success('Yasak Kaldırıldı', `<@${userId}> kullanıcısının yasağı kaldırıldı.`)],
  });
}
