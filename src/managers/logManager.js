/**
 * @file src/managers/logManager.js
 * @description Single delivery point for all audit logs. Missing or broken
 * channels never crash the bot: each problem is warned once per session.
 */

import { info, warn, error } from '../utils/logger.js';

/**
 * Maps a log kind to the config.channels key that holds its channel ID.
 * @readonly
 */
export const LOG_CHANNEL_KEYS = {
  punishment: 'modLog',
  message: 'messageLog',
  joinLeave: 'joinLeaveLog',
  voice: 'voiceLog',
  server: 'serverLog',
  automod: 'automodLog',
};

/** Keys already warned about in this session (avoids log spam). */
const warnedKeys = new Set();

/**
 * Logs a warning once per key.
 * @param {string} key - Dedupe key
 * @param {string} message - Message to log
 * @returns {void}
 */
function warnOnce(key, message) {
  if (warnedKeys.has(key)) return;
  warnedKeys.add(key);
  warn(message, 'LOG');
}

/**
 * Resolves the channel ID for a log kind, with automod falling back to modLog.
 * @param {object} channels - config.channels
 * @param {string} kind - Log kind
 * @returns {string|null} Channel ID or null when unconfigured
 */
export function resolveChannelId(channels, kind) {
  const key = LOG_CHANNEL_KEYS[kind];
  if (!key) return null;

  const id = channels?.[key] ?? null;
  if (!id && kind === 'automod') {
    return channels?.modLog ?? null;
  }
  return id ?? null;
}

/**
 * Sends an embed to the channel configured for a log kind.
 * @param {import('discord.js').Client} client - Discord client
 * @param {object} channels - config.channels
 * @param {string} kind - Log kind
 * @param {import('discord.js').EmbedBuilder} embed - Embed to send
 * @returns {Promise<boolean>} True when delivered
 */
export async function sendLog(client, channels, kind, embed) {
  const id = resolveChannelId(channels, kind);
  if (!id) {
    warnOnce(`missing:${kind}`, `Log kanalı yapılandırılmadı: ${kind}`);
    return false;
  }

  let channel = client?.channels?.cache?.get(id) ?? null;
  if (!channel && typeof client?.channels?.fetch === 'function') {
    try {
      channel = await client.channels.fetch(id);
    } catch {
      channel = null;
    }
  }

  if (!channel) {
    warnOnce(`notfound:${kind}`, `Log kanalı bulunamadı: ${kind} (${id})`);
    return false;
  }

  if (typeof channel.isTextBased === 'function' && !channel.isTextBased()) {
    warnOnce(`nottext:${kind}`, `Log kanalı metin kanalı değil: ${kind} (${id})`);
    return false;
  }

  try {
    await channel.send({ embeds: [embed] });
    return true;
  } catch (err) {
    warnOnce(`send:${kind}`, `Log gönderilemedi: ${kind} (${id}) — ${err.message}`);
    return false;
  }
}

/**
 * Validates configured log channels and roles at startup and prints a report.
 * Unset channels/roles are reported too, so missing configuration is never
 * silent.
 * @param {import('discord.js').Client} client - Discord client
 * @param {object} channels - config.channels
 * @param {object} roles - config.roles
 * @param {string} [guildId] - Guild to resolve roles in
 * @returns {Promise<{ok: string[], missing: string[]}>}
 */
export async function validateLogConfig(client, channels, roles, guildId) {
  const ok = [];
  const missing = [];

  for (const key of Object.values(LOG_CHANNEL_KEYS)) {
    const id = channels?.[key];
    if (!id) {
      missing.push(key);
      warn(`[CONFIG] ${key} ❌ ayarlanmadı`, 'CONFIG');
      continue;
    }

    const channel = client.channels?.cache?.get(id);
    if (channel) {
      ok.push(key);
      info(`[CONFIG] ${key} ✅ #${channel.name ?? id}`, 'CONFIG');
    } else {
      missing.push(key);
      warn(`[CONFIG] ${key} ❌ kanal bulunamadı (${id})`, 'CONFIG');
    }
  }

  const guild = guildId ? client.guilds?.cache?.get(guildId) : client.guilds?.cache?.first();

  if (guild) {
    for (const [name, id] of Object.entries(roles ?? {})) {
      if (!id) {
        missing.push(`role:${name}`);
        warn(`[CONFIG] ${name.toUpperCase()}_ROLE_ID ❌ ayarlanmadı`, 'CONFIG');
        continue;
      }
      if (guild.roles.cache.has(id)) {
        ok.push(`role:${name}`);
        info(
          `[CONFIG] ${name.toUpperCase()}_ROLE_ID ✅ @${guild.roles.cache.get(id)?.name ?? id}`,
          'CONFIG',
        );
      } else {
        missing.push(`role:${name}`);
        warn(`[CONFIG] ${name.toUpperCase()}_ROLE_ID ❌ rol bulunamadı (${id})`, 'CONFIG');
      }
    }
  }

  if (missing.length > 0) {
    error(
      `${missing.length} yapılandırma hedefi eksik/bulunamadı; ilgili log ve özellikler atlanacak.`,
      'CONFIG',
    );
  }

  return { ok, missing };
}
