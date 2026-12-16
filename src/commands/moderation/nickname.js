/**
 * @file src/commands/moderation/nickname.js
 * @description /nickname — changes a member's nickname.
 */

import { SlashCommandBuilder, PermissionFlagsBits } from 'discord.js';
import { config } from '../../config/config.js';
import { sendLog } from '../../managers/logManager.js';
import { success, error as errorEmbed, info as infoEmbed } from '../../utils/embedBuilder.js';
import { error as logError } from '../../utils/logger.js';

export const data = new SlashCommandBuilder()
  .setName('nickname')
  .setDescription('Kullanıcının takma adını değiştirir.')
  .addUserOption((option) => option.setName('user').setDescription('Kullanıcı').setRequired(true))
  .addStringOption((option) =>
    option
      .setName('nickname')
      .setDescription('Yeni takma ad (boşsa sıfırlanır)')
      .setRequired(false),
  )
  .addStringOption((option) => option.setName('reason').setDescription('Sebep').setRequired(false));

export const cooldown = 2;
export const category = 'Moderation';
export const devOnly = false;
export const moderatorOnly = true;
export const userPermissions = [PermissionFlagsBits.ManageNicknames];
export const botPermissions = [PermissionFlagsBits.ManageNicknames];

export async function execute(interaction) {
  await interaction.deferReply({ ephemeral: true });

  const member = interaction.options.getMember('user');
  if (!member) {
    await interaction.editReply({
      embeds: [errorEmbed('Bulunamadı', 'Bu kullanıcı sunucuda bulunmuyor.')],
    });
    return;
  }

  const nickname = interaction.options.getString('nickname');
  const reason = interaction.options.getString('reason');

  try {
    await member.setNickname(nickname ?? null, reason ?? `Yetkili: ${interaction.user.tag}`);
  } catch (err) {
    logError(`Takma ad değiştirilemedi: ${err.message}`, 'NICKNAME');
    await interaction.editReply({
      embeds: [
        errorEmbed(
          'İşlem Başarısız',
          'Takma ad değiştirilemedi. Ayrıntılar bot loglarına yazıldı.',
        ),
      ],
    });
    return;
  }

  await sendLog(
    interaction.client,
    config.channels,
    'server',
    infoEmbed(
      'Takma Ad Değişti',
      `**Kullanıcı:** <@${member.id}>\n**Yetkili:** <@${interaction.user.id}>\n**Yeni:** ${nickname || '(sıfırlandı)'}`,
    ),
  );

  await interaction.editReply({
    embeds: [
      success(
        'Takma Ad Güncellendi',
        `<@${member.id}> için takma ad ${nickname ? `**${nickname}**` : 'sıfırlandı'}.`,
      ),
    ],
  });
}
