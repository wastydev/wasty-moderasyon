/**
 * @file src/commands/moderation/modstats.js
 * @description /modstats — yetkili ve ceza türüne göre istatistik komutu.
 * Periyot filtresi (7d/30d/all) destekler; marka footer'ı ve güvenli alan
 * sınırlarıyla embed döner. Veri boşken anlamlı yanıt üretir.
 */

import { SlashCommandBuilder } from 'discord.js';
import { config } from '../../config/config.js';
import { info as infoEmbed, error as errorEmbed } from '../../utils/embedBuilder.js';
import { error } from '../../utils/logger.js';
import { getCaseStats } from '../../managers/caseManager.js';

export const data = new SlashCommandBuilder()
  .setName('modstats')
  .setDescription('Sunucu istatistiklerini ve yetkili performansını gösterir.')
  .addStringOption((opt) =>
    opt
      .setName('period')
      .setDescription('Filtreleme periyodu')
      .setRequired(false)
      .addChoices(
        { name: 'Tüm Zamanlar', value: 'all' },
        { name: 'Son 7 Gün', value: '7d' },
        { name: 'Son 30 Gün', value: '30d' },
      ),
  )
  .addStringOption((opt) =>
    opt.setName('moderator').setDescription('Yetkili ID filtresi (snowflake)').setRequired(false),
  );

export const cooldown = 5;
export const category = 'Moderation';
export const devOnly = false;
export const moderatorOnly = true;
export const userPermissions = [];
export const botPermissions = [];

/**
 * Gets the human-readable label for a period.
 * @param {string} period - 'all' | '7d' | '30d'
 * @returns {string}
 */
function periodLabel(period) {
  switch (period) {
    case '7d':
      return 'Son 7 gün';
    case '30d':
      return 'Son 30 gün';
    default:
      return 'Tüm zamanlar';
  }
}

/**
 * Safely renders a moderator list to embed field values (top 5).
 * @param {Record<string,number>} byModerator
 * @returns {string[]}
 */
function moderatorLines(byModerator) {
  const entries = Object.entries(byModerator)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5);

  if (entries.length === 0) return ['—'];

  return entries.map(([modId, count], index) => `${index + 1}. <@${modId}>: **${count}** ceza`);
}

/**
 * Safely renders a type list to embed field values.
 * @param {Record<string,number>} byType
 * @returns {string[]}
 */
function typeLines(byType) {
  const entries = Object.entries(byType).sort((a, b) => b[1] - a[1]);
  if (entries.length === 0) return ['—'];
  return entries.map(([type, count]) => `${type}: **${count}**`);
}

export async function execute(interaction) {
  await interaction.deferReply({ ephemeral: true });

  const period = interaction.options.getString('period') ?? 'all';
  const moderatorRaw = interaction.options.getString('moderator') ?? null;

  const validPeriods = ['all', '7d', '30d'];
  if (!validPeriods.includes(period)) {
    await interaction.editReply({
      embeds: [errorEmbed('Geçersiz Periyot', 'Lütfen geçerli bir periyot seçin: all, 7d, 30d.')],
    });
    return;
  }

  // Moderator ID doğrulama (snowflake kontrolü, boş geçilebilir)
  let moderatorId = null;
  if (moderatorRaw) {
    moderatorId = /^\d{15,25}$/.test(moderatorRaw.trim()) ? moderatorRaw.trim() : null;
    if (!moderatorId) {
      await interaction.editReply({
        embeds: [
          errorEmbed(
            'Geçersiz Yetkili ID',
            'Lütfen geçerli bir yetkili ID girin (15-25 haneli sayı).',
          ),
        ],
      });
      return;
    }
  }

  let stats;
  try {
    stats = getCaseStats(interaction.guildId ?? config.guildId, { period, moderatorId });
  } catch (err) {
    error(`Modstats hatası: ${err.message}`, 'MODSTATS');
    await interaction.editReply({
      embeds: [errorEmbed('Hata', 'İstatistikler alınırken bir hata oluştu.')],
    });
    return;
  }

  const totalCases = stats?.total ?? 0;

  if (totalCases === 0) {
    await interaction.editReply({
      embeds: [
        infoEmbed('Moderasyon İstatistikleri', 'Bu periyotta kayıtlı ceza bulunmuyor.', {
          footer: `Periyot: ${periodLabel(period)}`,
        }),
      ],
    });
    return;
  }

  const modText = moderatorLines(stats.byModerator).join('\n');
  const typeText = typeLines(stats.byType).join('\n');

  await interaction.editReply({
    embeds: [
      infoEmbed('Moderasyon İstatistikleri', `**Toplam ceza:** ${totalCases}`, {
        fields: [
          { name: '🎯 Periyot', value: periodLabel(period), inline: true },
          { name: '👥 Yetkililere Göre (İlk 5)', value: modText || '—' },
          { name: '⚖️ Ceza Türlerine Göre', value: typeText || '—' },
        ],
        footer: `Moderasyon • ${interaction.user.tag}`,
      }),
    ],
  });
}
