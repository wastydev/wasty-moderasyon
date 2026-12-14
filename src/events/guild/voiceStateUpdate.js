/**
 * @file src/events/guild/voiceStateUpdate.js
 * @description Logs voice channel activity and state changes.
 */

import { config } from '../../config/config.js';
import { sendLog } from '../../managers/logManager.js';
import { info as infoEmbed } from '../../utils/embedBuilder.js';
import { error } from '../../utils/logger.js';

export const name = 'voiceStateUpdate';
export const once = false;

/**
 * @param {import('discord.js').VoiceState} oldState
 * @param {import('discord.js').VoiceState} newState
 * @param {import('discord.js').Client} client
 * @returns {Promise<void>}
 */
export async function execute(oldState, newState, client) {
  if (newState.guild.id !== config.guildId) return;

  try {
    const events = [];
    const member = newState.member ?? oldState.member;

    if (!oldState.channelId && newState.channelId) {
      events.push(`**Katıldı:** <#${newState.channelId}>`);
    } else if (oldState.channelId && !newState.channelId) {
      events.push(`**Ayrıldı:** <#${oldState.channelId}>`);
    } else if (
      oldState.channelId &&
      newState.channelId &&
      oldState.channelId !== newState.channelId
    ) {
      events.push(`**Taşındı:** <#${oldState.channelId}> → <#${newState.channelId}>`);
    }

    if (oldState.serverMute !== newState.serverMute) {
      events.push(`**Sunucu susturma:** ${newState.serverMute ? 'açık' : 'kapalı'}`);
    }
    if (oldState.serverDeaf !== newState.serverDeaf) {
      events.push(`**Sunucu sağırlaştırma:** ${newState.serverDeaf ? 'açık' : 'kapalı'}`);
    }
    if (oldState.selfMute !== newState.selfMute) {
      events.push(`**Kendi susturma:** ${newState.selfMute ? 'açık' : 'kapalı'}`);
    }
    if (oldState.selfDeaf !== newState.selfDeaf) {
      events.push(`**Kendi sağırlaştırma:** ${newState.selfDeaf ? 'açık' : 'kapalı'}`);
    }
    if (oldState.streaming !== newState.streaming) {
      events.push(`**Yayın:** ${newState.streaming ? 'başladı' : 'bitti'}`);
    }
    if (oldState.selfVideo !== newState.selfVideo) {
      events.push(`**Kamera:** ${newState.selfVideo ? 'açık' : 'kapalı'}`);
    }

    if (events.length === 0) return;

    await sendLog(
      client,
      config.channels,
      'voice',
      infoEmbed(
        'Ses Hareketi',
        [`**Kullanıcı:** <@${member?.id ?? newState.id}>`, ...events].join('\n'),
      ),
    );
  } catch (err) {
    error(`Ses logu hatası: ${err.message}`, 'VOICE_LOG');
  }
}
