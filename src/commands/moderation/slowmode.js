/**
 * @file src/commands/moderation/slowmode.js
 * @description /slowmode — sets the channel slow mode.
 */

import { SlashCommandBuilder, PermissionFlagsBits } from 'discord.js';
import { config } from '../../config/config.js';
import { sendLog } from '../../managers/logManager.js';
import { success, info as infoEmbed } from '../../utils/embedBuilder.js';

export const data = new SlashCommandBuilder()
  .setName('slowmode')
  .setDescription('Kanalın yavaş mod süresini ayarlar.')
  .addIntegerOption((option) =>
    option
      .setName('seconds')
      .setDescription('Saniye (0 = kapalı, maks 21600)')
      .setMinValue(0)
      .setMaxValue(21600)
      .setRequired(true),
  )
  .addChannelOption((option) =>
    option.setName('channel').setDescription('Kanal (boşsa bu kanal)').setRequired(false),
  );

export const cooldown = 2;
export const category = 'Moderation';
export const devOnly = false;
export const moderatorOnly = true;
export const userPermissions = [PermissionFlagsBits.ManageChannels];
export const botPermissions = [PermissionFlagsBits.ManageChannels];

export async function execute(interaction) {
  await interaction.deferReply({ ephemeral: true });

  const seconds = interaction.options.getInteger('seconds');
  const channel = interaction.options.getChannel('channel') ?? interaction.channel;

  await channel.setRateLimitPerUser(seconds, `Yetkili: ${interaction.user.tag}`);

  await sendLog(
    interaction.client,
    config.channels,
    'punishment',
    infoEmbed(
      'Yavaş Mod Ayarlandı',
      `**Kanal:** <#${channel.id}>\n**Süre:** ${seconds} sn\n**Yetkili:** <@${interaction.user.id}>`,
    ),
  );

  await interaction.editReply({
    embeds: [
      success(
        'Yavaş Mod',
        `<#${channel.id}> kanalı için yavaş mod **${seconds} saniye** olarak ayarlandı.`,
      ),
    ],
  });
}
