/**
 * @file src/commands/moderation/unlock.js
 * @description /unlock — restores @everyone SendMessages in a channel.
 */

import { SlashCommandBuilder, PermissionFlagsBits } from 'discord.js';
import { config } from '../../config/config.js';
import { sendLog } from '../../managers/logManager.js';
import { success, info as infoEmbed } from '../../utils/embedBuilder.js';

export const data = new SlashCommandBuilder()
  .setName('unlock')
  .setDescription('Kanalın gönderi kilidini açar.')
  .addChannelOption((option) =>
    option.setName('channel').setDescription('Kanal (boşsa bu kanal)').setRequired(false)
  )
  .addStringOption((option) =>
    option.setName('reason').setDescription('Sebep').setRequired(false)
  );

export const cooldown = 2;
export const category = 'Moderation';
export const devOnly = false;
export const moderatorOnly = true;
export const userPermissions = [PermissionFlagsBits.ManageChannels];
export const botPermissions = [PermissionFlagsBits.ManageChannels];

export async function execute(interaction) {
  await interaction.deferReply({ ephemeral: true });

  const channel = interaction.options.getChannel('channel') ?? interaction.channel;
  const reason = interaction.options.getString('reason');

  await channel.permissionOverwrites.edit(
    interaction.guild.roles.everyone,
    { SendMessages: null },
    { reason: reason ?? `Kanal kilidi açıldı — ${interaction.user.tag}` }
  );

  await sendLog(
    interaction.client,
    config.channels,
    'punishment',
    infoEmbed(
      'Kanal Kilidi Açıldı',
      `**Kanal:** <#${channel.id}>\n**Yetkili:** <@${interaction.user.id}>\n**Sebep:** ${reason || 'Sebep belirtilmedi'}`
    )
  );

  await interaction.editReply({
    embeds: [success('Kanal Kilidi Açıldı', `<#${channel.id}> kanalı gönderilere açıldı.`)],
  });
}
