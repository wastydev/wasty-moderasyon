/**
 * @file src/commands/moderation/lock.js
 * @description /lock — denies @everyone SendMessages in a channel.
 */

import { SlashCommandBuilder, PermissionFlagsBits } from 'discord.js';
import { config } from '../../config/config.js';
import { sendLog } from '../../managers/logManager.js';
import { success, info as infoEmbed } from '../../utils/embedBuilder.js';

export const data = new SlashCommandBuilder()
  .setName('lock')
  .setDescription('Kanalı gönderilere kapatır.')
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
    { SendMessages: false },
    { reason: reason ?? `Kanal kilitlendi — ${interaction.user.tag}` }
  );

  await sendLog(
    interaction.client,
    config.channels,
    'punishment',
    infoEmbed(
      'Kanal Kilitlendi',
      `**Kanal:** <#${channel.id}>\n**Yetkili:** <@${interaction.user.id}>\n**Sebep:** ${reason || 'Sebep belirtilmedi'}`
    )
  );

  await interaction.editReply({
    embeds: [success('Kanal Kilitlendi', `<#${channel.id}> kanalı gönderilere kapatıldı.`)],
  });
}
