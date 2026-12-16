/**
 * @file src/commands/moderation/clear.js
 * @description /clear — bulk deletes messages with optional filters.
 */

import { SlashCommandBuilder, PermissionFlagsBits } from 'discord.js';
import { config } from '../../config/config.js';
import { sendLog } from '../../managers/logManager.js';
import { success, error as errorEmbed, info as infoEmbed } from '../../utils/embedBuilder.js';
import { error as logError } from '../../utils/logger.js';

const TWO_WEEKS_MS = 14 * 24 * 60 * 60 * 1000;

/**
 * Bulk deletion is irreversible; it only runs when the moderator ticks the
 * explicit confirmation option.
 * @param {boolean|null|undefined} confirm - Value of the `confirm` option
 * @returns {boolean}
 */
export function isClearConfirmed(confirm) {
  return confirm === true;
}

export const data = new SlashCommandBuilder()
  .setName('clear')
  .setDescription('Kanaldan toplu mesaj siler.')
  .addIntegerOption((option) =>
    option
      .setName('amount')
      .setDescription('Silinecek mesaj sayısı (1-100)')
      .setMinValue(1)
      .setMaxValue(100)
      .setRequired(true),
  )
  .addUserOption((option) =>
    option.setName('user').setDescription('Yalnızca bu kullanıcının mesajları').setRequired(false),
  )
  .addBooleanOption((option) =>
    option.setName('bots').setDescription('Yalnızca bot mesajları').setRequired(false),
  )
  .addBooleanOption((option) =>
    option
      .setName('confirm')
      .setDescription('Silmeyi onaylıyorum (bu işlem geri alınamaz)')
      .setRequired(true),
  );

export const cooldown = 2;
export const category = 'Moderation';
export const devOnly = false;
export const moderatorOnly = true;
export const userPermissions = [PermissionFlagsBits.ManageMessages];
export const botPermissions = [
  PermissionFlagsBits.ManageMessages,
  PermissionFlagsBits.ReadMessageHistory,
];

export async function execute(interaction) {
  const confirmed = isClearConfirmed(interaction.options.getBoolean('confirm'));
  if (!confirmed) {
    await interaction.reply({
      embeds: [
        errorEmbed(
          'Onay Gerekli',
          'Toplu silme için `confirm` seçeneğini işaretleyerek işlemi onaylamalısınız.',
        ),
      ],
      ephemeral: true,
    });
    return;
  }

  await interaction.deferReply({ ephemeral: true });

  const amount = interaction.options.getInteger('amount');
  const userFilter = interaction.options.getUser('user');
  const botsOnly = interaction.options.getBoolean('bots') ?? false;

  let messages;
  try {
    messages = await interaction.channel.messages.fetch({ limit: amount });
  } catch (err) {
    logError(`Toplu silme: mesajlar alınamadı: ${err.message}`, 'CLEAR');
    await interaction.editReply({
      embeds: [errorEmbed('Hata', 'Mesajlar alınamadı. Ayrıntılar bot loglarına yazıldı.')],
    });
    return;
  }

  const filtered = messages.filter((message) => {
    if (message.pinned) return false;
    if (botsOnly && !message.author.bot) return false;
    if (userFilter && message.author.id !== userFilter.id) return false;
    return true;
  });

  const now = Date.now();
  const recent = filtered.filter((message) => now - message.createdTimestamp < TWO_WEEKS_MS);
  const old = filtered.filter((message) => now - message.createdTimestamp >= TWO_WEEKS_MS);

  let deleted = 0;

  try {
    if (recent.size >= 2) {
      const result = await interaction.channel.bulkDelete(recent, true);
      deleted += result.size;
    } else {
      for (const message of recent.values()) {
        try {
          await message.delete();
          deleted += 1;
        } catch {
          // already gone or missing permissions — do not count
        }
      }
    }

    for (const message of old.values()) {
      try {
        await message.delete();
        deleted += 1;
      } catch {
        // already gone or missing permissions — do not count
      }
    }
  } catch (err) {
    logError(`Toplu silme: mesajlar silinemedi: ${err.message}`, 'CLEAR');
    await interaction.editReply({
      embeds: [errorEmbed('Hata', 'Mesajlar silinemedi. Ayrıntılar bot loglarına yazıldı.')],
    });
    return;
  }

  await sendLog(
    interaction.client,
    config.channels,
    'punishment',
    infoEmbed(
      'Toplu Mesaj Silme',
      [
        `**Kanal:** <#${interaction.channelId}>`,
        `**Yetkili:** <@${interaction.user.id}>`,
        `**İstenen:** ${amount}`,
        `**Silinen:** ${deleted}`,
        userFilter ? `**Filtre:** <@${userFilter.id}>` : null,
        botsOnly ? '**Filtre:** yalnızca botlar' : null,
      ]
        .filter(Boolean)
        .join('\n'),
    ),
  );

  await interaction.editReply({
    embeds: [success('Mesajlar Silindi', `**${deleted}** mesaj silindi.`)],
  });
}
