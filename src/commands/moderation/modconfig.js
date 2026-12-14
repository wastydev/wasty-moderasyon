/**
 * @file src/commands/moderation/modconfig.js
 * @description /modconfig — developer-only environment report (token masked).
 */

import { SlashCommandBuilder } from 'discord.js';
import { config } from '../../config/config.js';
import { info as infoEmbed } from '../../utils/embedBuilder.js';

export const data = new SlashCommandBuilder()
  .setName('modconfig')
  .setDescription('Moderasyon yapılandırmasının durumunu gösterir (geliştirici).');

export const cooldown = 10;
export const category = 'Moderation';
export const devOnly = true;
export const moderatorOnly = false;
export const userPermissions = [];
export const botPermissions = [];

export async function execute(interaction) {
  await interaction.deferReply({ ephemeral: true });

  const channelLine = (name, id) => {
    if (!id) return `**${name}:** ayarlanmadı`;
    const channel = interaction.client.channels.cache.get(id);
    return `**${name}:** ${channel ? `✅ #${channel.name}` : `❌ bulunamadı (${id})`}`;
  };

  const roleLine = (name, id) => {
    if (!id) return `**${name}:** ayarlanmadı`;
    const role = interaction.guild.roles.cache.get(id);
    return `**${name}:** ${role ? `✅ @${role.name}` : `❌ bulunamadı (${id})`}`;
  };

  const fields = [
    {
      name: 'Sunucu',
      value: [`**GUILD_ID:** ${config.guildId}`, `**Ortam:** ${config.nodeEnv}`].join('\n'),
    },
    {
      name: 'Roller',
      value: [
        roleLine('Moderatör', config.roles.moderator),
        roleLine('Admin', config.roles.admin),
        roleLine('Muted', config.roles.muted),
        roleLine('Quarantine', config.roles.quarantine),
      ].join('\n'),
    },
    {
      name: 'Log Kanalları',
      value: [
        channelLine('MOD_LOG', config.channels.modLog),
        channelLine('MESSAGE_LOG', config.channels.messageLog),
        channelLine('JOIN_LEAVE_LOG', config.channels.joinLeaveLog),
        channelLine('VOICE_LOG', config.channels.voiceLog),
        channelLine('SERVER_LOG', config.channels.serverLog),
        channelLine('AUTOMOD_LOG', config.channels.automodLog),
      ].join('\n'),
    },
    {
      name: 'Otomatik Moderasyon',
      value: [
        `**Durum:** ${config.automod.enabled ? 'açık' : 'kapalı'}`,
        `**Yasaklı kelime:** ${config.automod.badWords.length}`,
        `**Davet engeli:** ${config.automod.blockInvites ? 'açık' : 'kapalı'}`,
        `**Link engeli:** ${config.automod.blockLinks ? 'açık' : 'kapalı'}`,
        `**Maks mention:** ${config.automod.maxMentions}`,
        `**Spam:** ${config.automod.spamCount}/${config.automod.spamWindowSeconds}sn`,
        `**Hesap yaşı:** ${config.automod.accountAgeDays} gün`,
        `**Raid eşiği:** ${config.automod.raidJoinThreshold}/${config.automod.raidJoinWindowSeconds}sn`,
      ].join('\n'),
    },
    {
      name: 'Eskalasyon',
      value: `timeout: ${config.cases.escalationTimeoutAt} • kick: ${config.cases.escalationKickAt} • ban: ${config.cases.escalationBanAt}`,
    },
  ];

  await interaction.editReply({
    embeds: [infoEmbed('Moderasyon Yapılandırması', '', { fields, footer: 'Token gizlendi' })],
  });
}
