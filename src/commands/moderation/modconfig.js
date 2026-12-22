/**
 * @file src/commands/moderation/modconfig.js
 * @description /modconfig — bot sahibi (devOnly) moderasyon yapılandırma
 * komutu. Varsayılan (alt komut yok) davranış mevcut env raporudur ve
 * korunur; badwords/whitelist alt komutları DB-backed per-guild ayarları
 * görüntüler ve günceller (add/remove/list).
 */

import { SlashCommandBuilder } from 'discord.js';
import { config } from '../../config/config.js';
import { info as infoEmbed, error as errorEmbed } from '../../utils/embedBuilder.js';
import { getEffectiveBadWords, addBadWord, removeBadWord } from '../../managers/automodSettings.js';
import {
  getEffectiveWhitelistChannelIds,
  addWhitelistChannel,
  removeWhitelistChannel,
} from '../../managers/automodSettings.js';

export const data = new SlashCommandBuilder()
  .setName('modconfig')
  .setDescription('Moderasyon yapılandırmasını gösterir ve düzenler (geliştirici).')
  .addSubcommand((sub) =>
    sub.setName('show').setDescription('Mevcut yapılandırma raporunu gösterir.'),
  )
  .addSubcommand((sub) =>
    sub.setName('badwords-list').setDescription('Yasaklı kelimeleri listeler.'),
  )
  .addSubcommand((sub) =>
    sub
      .setName('badwords-add')
      .setDescription('Yasaklı kelime ekler.')
      .addStringOption((option) =>
        option.setName('word').setDescription('Eklenecek kelime').setRequired(true),
      ),
  )
  .addSubcommand((sub) =>
    sub
      .setName('badwords-remove')
      .setDescription('Yasaklı kelime kaldırır.')
      .addStringOption((option) =>
        option.setName('word').setDescription('Kaldırılacak kelime').setRequired(true),
      ),
  )
  .addSubcommand((sub) => sub.setName('whitelist-list').setDescription('Muaf kanalları listeler.'))
  .addSubcommand((sub) =>
    sub
      .setName('whitelist-add')
      .setDescription('Kanalı otomatik moderasyondan muaf kılar.')
      .addStringOption((option) =>
        option.setName('channel').setDescription('Kanal ID (snowflake)').setRequired(true),
      ),
  )
  .addSubcommand((sub) =>
    sub
      .setName('whitelist-remove')
      .setDescription('Kanalın muafiyetini kaldırır.')
      .addStringOption((option) =>
        option.setName('channel').setDescription('Kanal ID (snowflake)').setRequired(true),
      ),
  );

export const cooldown = 10;
export const category = 'Moderation';
export const devOnly = true;
export const moderatorOnly = false;
export const userPermissions = [];
export const botPermissions = [];

/** Embed alan değerlerinde liste gösterimi için güvenli sınır. */
const LIST_ITEM_LIMIT = 20;

/**
 * Listeyi güvenli, kısaltılmış bir metne çevirir.
 * @param {string[]} items
 * @returns {string}
 */
function formatList(items) {
  if (!Array.isArray(items) || items.length === 0) return '—';
  const shown = items.slice(0, LIST_ITEM_LIMIT).join(', ');
  const extra = items.length > LIST_ITEM_LIMIT ? ` … (+${items.length - LIST_ITEM_LIMIT})` : '';
  return `${shown}${extra}`;
}

/**
 * Mevcut env tabanlı yapılandırma raporunu üretir (eski davranış korunur).
 * @param {import('discord.js').ChatInputCommandInteraction} interaction
 * @returns {Promise<void>}
 */
async function showOverview(interaction) {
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

  const guildId = config.guildId;
  const badWords = getEffectiveBadWords(guildId);
  const whitelist = getEffectiveWhitelistChannelIds(guildId);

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
        `**Yasaklı kelime:** ${badWords.length}`,
        `**Yasaklı kelimeler:** ${formatList(badWords)}`,
        `**Muaf kanallar:** ${formatList(whitelist)}`,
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

/**
 * Bad words alt komutlarını işler.
 * @param {import('discord.js').ChatInputCommandInteraction} interaction
 * @param {'badwords-list'|'badwords-add'|'badwords-remove'} subcommand
 * @returns {Promise<void>}
 */
async function handleBadWords(interaction, subcommand) {
  const guildId = interaction.guildId ?? config.guildId;

  if (subcommand === 'badwords-list') {
    await interaction.editReply({
      embeds: [
        infoEmbed('Yasaklı Kelimeler', `**Toplam:** ${getEffectiveBadWords(guildId).length}`, {
          fields: [{ name: 'Kelimeler', value: formatList(getEffectiveBadWords(guildId)) }],
          footer: 'Otomatik Moderasyon',
        }),
      ],
    });
    return;
  }

  const word = interaction.options.getString('word');
  if (!word || !word.trim()) {
    await interaction.editReply({
      embeds: [errorEmbed('Geçersiz Kelime', 'Lütfen geçerli bir kelime girin.')],
    });
    return;
  }

  if (subcommand === 'badwords-add') {
    const result = addBadWord(guildId, word);
    if (!result.ok) {
      await interaction.editReply({
        embeds: [errorEmbed('Eklenemedi', result.error ?? 'Bilinmeyen hata.')],
      });
      return;
    }
    await interaction.editReply({
      embeds: [
        infoEmbed(
          result.added ? 'Kelime Eklendi' : 'Kelime Zaten Mevcut',
          `**Kelime:** ${word.trim()}`,
          {
            fields: [
              { name: 'Güncel Liste', value: formatList(result.words) },
              { name: 'Toplam', value: String(result.words.length) },
            ],
            footer: 'Otomatik Moderasyon',
          },
        ),
      ],
    });
    return;
  }

  // badwords-remove
  const result = removeBadWord(guildId, word);
  if (!result.ok) {
    await interaction.editReply({
      embeds: [errorEmbed('Kaldırılamadı', result.error ?? 'Bilinmeyen hata.')],
    });
    return;
  }
  await interaction.editReply({
    embeds: [
      infoEmbed(
        result.removed ? 'Kelime Kaldırıldı' : 'Kelime Listedeydi Değil',
        `**Kelime:** ${word.trim()}`,
        {
          fields: [
            { name: 'Güncel Liste', value: formatList(result.words) },
            { name: 'Toplam', value: String(result.words.length) },
          ],
          footer: 'Otomatik Moderasyon',
        },
      ),
    ],
  });
}

/**
 * Whitelist alt komutlarını işler.
 * @param {import('discord.js').ChatInputCommandInteraction} interaction
 * @param {'whitelist-list'|'whitelist-add'|'whitelist-remove'} subcommand
 * @returns {Promise<void>}
 */
async function handleWhitelist(interaction, subcommand) {
  const guildId = interaction.guildId ?? config.guildId;

  if (subcommand === 'whitelist-list') {
    await interaction.editReply({
      embeds: [
        infoEmbed(
          'Muaf Kanallar',
          `**Toplam:** ${getEffectiveWhitelistChannelIds(guildId).length}`,
          {
            fields: [
              {
                name: 'Kanallar',
                value: formatList(getEffectiveWhitelistChannelIds(guildId)),
              },
            ],
            footer: 'Otomatik Moderasyon',
          },
        ),
      ],
    });
    return;
  }

  const channelId = interaction.options.getString('channel');
  if (!channelId || !channelId.trim()) {
    await interaction.editReply({
      embeds: [errorEmbed('Geçersiz Kanal', 'Lütfen geçerli bir kanal ID girin.')],
    });
    return;
  }

  if (subcommand === 'whitelist-add') {
    const result = addWhitelistChannel(guildId, channelId);
    if (!result.ok) {
      await interaction.editReply({
        embeds: [errorEmbed('Eklenemedi', result.error ?? 'Bilinmeyen hata.')],
      });
      return;
    }
    await interaction.editReply({
      embeds: [
        infoEmbed(
          result.added ? 'Kanal Muaf Edildi' : 'Kanal Zaten Muaf',
          `**Kanal:** <#${channelId.trim()}>`,
          {
            fields: [
              { name: 'Güncel Liste', value: formatList(result.whitelist) },
              { name: 'Toplam', value: String(result.whitelist.length) },
            ],
            footer: 'Otomatik Moderasyon',
          },
        ),
      ],
    });
    return;
  }

  // whitelist-remove
  const result = removeWhitelistChannel(guildId, channelId);
  if (!result.ok) {
    await interaction.editReply({
      embeds: [errorEmbed('Kaldırılamadı', result.error ?? 'Bilinmeyen hata.')],
    });
    return;
  }
  await interaction.editReply({
    embeds: [
      infoEmbed(
        result.removed ? 'Muafiyet Kaldırıldı' : 'Kanal Zaten Muaf Değil',
        `**Kanal ID:** ${channelId.trim()}`,
        {
          fields: [
            { name: 'Güncel Liste', value: formatList(result.whitelist) },
            { name: 'Toplam', value: String(result.whitelist.length) },
          ],
          footer: 'Otomatik Moderasyon',
        },
      ),
    ],
  });
}

export async function execute(interaction) {
  await interaction.deferReply({ ephemeral: true });

  // Router zaten devOnly (bot sahibi) kontrolü yapar; burada ikinci katman olarak korunur.
  if (config.ownerId && interaction.user?.id !== config.ownerId) {
    await interaction.editReply({
      embeds: [errorEmbed('Yetkisiz', 'Bu komut yalnızca bot geliştiricilerine açıktır.')],
    });
    return;
  }

  const subcommand = interaction.options.getSubcommand() ?? '';

  switch (subcommand) {
    case '':
    case 'show':
      await showOverview(interaction);
      return;
    case 'badwords-list':
    case 'badwords-add':
    case 'badwords-remove':
      await handleBadWords(interaction, subcommand);
      return;
    case 'whitelist-list':
    case 'whitelist-add':
    case 'whitelist-remove':
      await handleWhitelist(interaction, subcommand);
      return;
    default:
      await showOverview(interaction);
  }
}
