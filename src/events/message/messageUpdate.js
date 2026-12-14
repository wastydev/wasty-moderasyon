/**
 * @file src/events/message/messageUpdate.js
 * @description Logs edited messages and re-runs automod on the new content.
 */

import { config } from '../../config/config.js';
import { sendLog } from '../../managers/logManager.js';
import { info as infoEmbed } from '../../utils/embedBuilder.js';
import { error } from '../../utils/logger.js';

export const name = 'messageUpdate';
export const once = false;

/**
 * @param {import('discord.js').Message|import('discord.js').PartialMessage} oldMessage
 * @param {import('discord.js').Message} newMessage
 * @param {import('discord.js').Client} client
 * @returns {Promise<void>}
 */
export async function execute(oldMessage, newMessage, client) {
  if (!newMessage.guild || newMessage.guild.id !== config.guildId) return;
  if (!newMessage.author || newMessage.author.bot) return;

  const before = oldMessage?.content ?? null;
  const after = newMessage.content ?? null;
  if (before === after) return;

  try {
    await sendLog(
      client,
      config.channels,
      'message',
      infoEmbed(
        'Mesaj Düzenlendi',
        [
          `**Yazar:** ${newMessage.author.tag} (${newMessage.author.id})`,
          `**Kanal:** <#${newMessage.channelId}>`,
          `**Eski:** ${(before ?? '(önbellekte yok)').slice(0, 500)}`,
          `**Yeni:** ${(after ?? '(boş)').slice(0, 500)}`,
          `**Link:** ${newMessage.url}`,
        ].join('\n'),
      ),
    );

    await client.automod?.inspect(newMessage, { edited: true });
  } catch (err) {
    error(`Mesaj düzenleme logu hatası: ${err.message}`, 'MESSAGE_LOG');
  }
}
