/**
 * @file src/commands/moderation/userinfo.js
 * @description /userinfo — account, membership, roles and case summary.
 */

import { SlashCommandBuilder } from 'discord.js';
import { config } from '../../config/config.js';
import { countActiveWarns, getCases, formatCaseId } from '../../managers/caseManager.js';
import { info as infoEmbed } from '../../utils/embedBuilder.js';
import { discordTimestamp } from '../../utils/durations.js';

export const data = new SlashCommandBuilder()
  .setName('userinfo')
  .setDescription('Kullanıcı hakkında hesap, üyelik ve ceza özeti gösterir.')
  .addUserOption((option) =>
    option.setName('user').setDescription('Kullanıcı (boşsa kendiniz)').setRequired(false),
  );

export const cooldown = 2;
export const category = 'Moderation';
export const devOnly = false;
export const moderatorOnly = true;
export const userPermissions = [];
export const botPermissions = [];

export async function execute(interaction) {
  await interaction.deferReply({ ephemeral: true });

  const user = interaction.options.getUser('user') ?? interaction.user;
  const member = interaction.guild.members.cache.get(user.id);
  const warns = countActiveWarns(config.guildId, user.id, config.cases.warnDecayDays);
  const history = getCases({ guildId: config.guildId, userId: user.id, page: 1, limit: 5 });

  const roles = member
    ? member.roles.cache
        .filter((role) => role.id !== interaction.guild.id)
        .sort((a, b) => b.position - a.position)
        .map((role) => `<@&${role.id}>`)
        .slice(0, 10)
        .join(', ') || 'Rol yok'
    : 'Sunucuda değil';

  const cases = history.rows.map(
    (row) =>
      `${formatCaseId(row.id, config.cases.numberPad)} • ${row.type} • ${discordTimestamp(row.created_at, 'R')}`,
  );

  const fields = [
    { name: 'Kullanıcı', value: `${user.tag} (${user.id})`, inline: false },
    {
      name: 'Hesap Oluşturma',
      value: `${discordTimestamp(Math.floor(user.createdTimestamp / 1000), 'F')} (${discordTimestamp(Math.floor(user.createdTimestamp / 1000), 'R')})`,
      inline: false,
    },
    {
      name: 'Sunucuya Katılım',
      value: member?.joinedTimestamp
        ? `${discordTimestamp(Math.floor(member.joinedTimestamp / 1000), 'F')} (${discordTimestamp(Math.floor(member.joinedTimestamp / 1000), 'R')})`
        : 'Bilinmiyor',
      inline: false,
    },
    { name: 'Roller', value: roles, inline: false },
    { name: 'Aktif Uyarı', value: String(warns), inline: true },
    { name: 'Toplam Case', value: String(history.total), inline: true },
    {
      name: 'Son Cezalar',
      value: cases.length > 0 ? cases.join('\n') : 'Kayıt yok',
      inline: false,
    },
  ];

  await interaction.editReply({
    embeds: [infoEmbed('Kullanıcı Bilgisi', '', { fields, footer: 'Moderasyon' })],
  });
}
