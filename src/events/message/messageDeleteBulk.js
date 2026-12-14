/**
 * @file src/events/message/messageDeleteBulk.js
 * @description Logs bulk message deletions with a short summary.
 */

import { config } from '../../config/config.js';
import { sendLog } from '../../managers/logManager.js';
import { warn as warnEmbed } from '../../utils/embedBuilder.js';
import { error } from '../../utils/logger.js';

export const name = 'messageDeleteBulk';
export const once = false;

/**
 * @param {import('discord.js').Collection<string, import('discord.js').Message|import('discord.js').PartialMessage>} messages
 * @param {import('discord.js').TextBasedChannel} channel
 * @param {import('discord.js').Client} client
 * @returns {Promise<void>}
 */
export async function execute(messages, channel, client) {
  if (!channel.guild || channel.guild.id !== config.guildId) return;

  try {
    const remaining = messages.filter((message) => !client.automod?.consumeDeleted(message.id));
    if (remaining.size === 0) return;

    const preview = [...remaining.values()]
      .slice(0, 10)
      .map((message) => `• **${message.author?.tag ?? 'Bilinmiyor'}**: ${(message.content ?? '').slice(0, 80) || '(içerik yok)'}`)
      .join('\n');

    await sendLog(
      client,
      config.channels,
      'message',
      warnEmbed(
        'Toplu Mesaj Silme',
        [
          `**Kanal:** <#${channel.id}>`,
          `**Adet:** ${remaining.size}`,
          preview,
        ].join('\n')
      )
    );
  } catch (err) {
    error(`Toplu silme logu hatası: ${err.message}`, 'MESSAGE_LOG');
  }
}
