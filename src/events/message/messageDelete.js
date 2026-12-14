/**
 * @file src/events/message/messageDelete.js
 * @description Logs deleted messages (automod deletions are skipped).
 */

import { AuditLogEvent } from 'discord.js';
import { config } from '../../config/config.js';
import { sendLog } from '../../managers/logManager.js';
import { warn as warnEmbed } from '../../utils/embedBuilder.js';
import { discordTimestamp } from '../../utils/durations.js';
import { error } from '../../utils/logger.js';

export const name = 'messageDelete';
export const once = false;

/**
 * Resolves who deleted the message from the audit log, when possible.
 * @param {import('discord.js').Message} message
 * @returns {Promise<string>} Executor tag or fallback text
 */
async function resolveExecutor(message) {
  try {
    const logs = await message.guild.fetchAuditLogs({
      type: AuditLogEvent.MessageDelete,
      limit: 5,
    });
    const entry = logs.entries.find((item) => item.targetId === message.id);
    return entry ? `${entry.executor?.tag ?? entry.executorId}` : 'Bilinmiyor';
  } catch {
    return 'Bilinmiyor';
  }
}

/**
 * @param {import('discord.js').Message|import('discord.js').PartialMessage} message
 * @param {import('discord.js').Client} client
 * @returns {Promise<void>}
 */
export async function execute(message, client) {
  if (!message.guild || message.guild.id !== config.guildId) return;
  if (client.automod?.consumeDeleted(message.id)) return;

  try {
    const author = message.author ? `${message.author.tag} (${message.author.id})` : 'Bilinmiyor';
    const content = (message.content ?? '').slice(0, 500) || '(içerik önbellekte yok)';
    const executor = await resolveExecutor(message);
    const attachments = message.attachments?.size ?? 0;

    await sendLog(
      client,
      config.channels,
      'message',
      warnEmbed(
        'Mesaj Silindi',
        [
          `**Yazar:** ${author}`,
          `**Kanal:** <#${message.channelId}>`,
          `**Silen:** ${executor}`,
          `**Tarih:** ${discordTimestamp(Math.floor((message.createdTimestamp ?? Date.now()) / 1000), 'R')}`,
          attachments > 0 ? `**Ek dosya:** ${attachments}` : null,
          `**İçerik:** ${content}`,
        ]
          .filter(Boolean)
          .join('\n'),
      ),
    );
  } catch (err) {
    error(`Mesaj silme logu hatası: ${err.message}`, 'MESSAGE_LOG');
  }
}
