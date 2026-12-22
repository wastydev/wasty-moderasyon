/**
 * @file src/managers/automod.js
 * @description Automatic moderation. Pure rule matchers live at the top so
 * they can be unit tested; createAutomod() wires them into the message
 * pipeline with case logging, spam timeouts, quarantine and raid alarms.
 * Bad words ve whitelist kanalları DB-backed (guild_settings) olup env
 * default'ları fallback'tir; değişiklikler restart gerektirmeden uygulanır.
 */

import { createCase } from './caseManager.js';
import { sendLog } from './logManager.js';
import { isAllowedStaff } from '../utils/permissions.js';
import { error as errorEmbed, warn as warnEmbed } from '../utils/embedBuilder.js';
import {
  getStoredBadWords,
  getStoredWhitelistChannelIds,
} from '../database/guildAutomodSettings.js';

/**
 * Lowercases text using Turkish casing rules.
 * @param {*} text - Input text
 * @returns {string} Normalized text
 */
export function normalizeTurkish(text) {
  return String(text ?? '').toLocaleLowerCase('tr');
}

/**
 * Checks whether content contains any configured bad word.
 * @param {string} content - Message content
 * @param {string[]} words - Configured bad words
 * @returns {boolean}
 */
export function containsBadWord(content, words = []) {
  const normalized = normalizeTurkish(content);
  return words.some((word) => word && normalized.includes(normalizeTurkish(word)));
}

/**
 * Checks whether content contains a Discord invite link.
 * @param {string} content - Message content
 * @returns {boolean}
 */
export function containsInvite(content) {
  return /(discord\.(gg|com\/invite)|discordapp\.com\/invite|dsc\.gg)\//i.test(
    String(content ?? ''),
  );
}

/**
 * Checks whether content contains any link.
 * @param {string} content - Message content
 * @returns {boolean}
 */
export function containsLink(content) {
  return /(https?:\/\/|www\.)/i.test(String(content ?? ''));
}

/**
 * Checks the mention count against the configured limit.
 * @param {number} count - Total user + role mentions
 * @param {number} max - Configured maximum (0 disables the rule)
 * @returns {boolean}
 */
export function exceedsMentionLimit(count, max) {
  return max > 0 && count > max;
}

/**
 * Checks a message timestamp window for spam.
 * @param {number[]} timestamps - Previous message times (ms)
 * @param {number} now - Current time (ms)
 * @param {{count:number,windowMs:number}} options
 * @returns {boolean}
 */
export function isSpamming(timestamps, now, { count, windowMs }) {
  if (!count || count <= 0) return false;
  const recent = (timestamps ?? []).filter((time) => now - time < windowMs);
  return recent.length >= count;
}

/**
 * Checks whether a message should bypass all automod rules.
 * @param {{isBot?:boolean,isStaff?:boolean,isOwner?:boolean,channelId?:string|null}} subject
 * @param {{whitelist?:string[],enabled?:boolean}} options
 * @returns {boolean}
 */
export function isExempt(subject = {}, options = {}) {
  const { whitelist = [], enabled = true } = options;
  if (!enabled) return true;
  if (subject.isBot || subject.isStaff || subject.isOwner) return true;
  if (subject.channelId && whitelist.includes(subject.channelId)) return true;
  return false;
}

/**
 * Creates the stateful automod handler.
 * @param {import('discord.js').Client} client - Discord client
 * @param {object} config - Application config
 * @returns {object} Handler with inspect/registerJoin/markDeleted/consumeDeleted/cleanup
 */
export function createAutomod(client, config) {
  const spamWindows = new Map();
  const deletedLedger = new Map();
  const raidWindows = new Map();
  const raidAlarms = new Map();

  const staffRoles = {
    moderatorRoleId: config.roles?.moderator,
    adminRoleId: config.roles?.admin,
    ownerId: config.ownerId,
  };

  const automodConfig = config.automod ?? {};

  /**
   * DB-backed (guild_settings) bad words / whitelist kanallarını çözer;
   * DB override yoksa bu otomoda verilen config (env default) döner.
   * Her mesajda taze okunur, böylece /modconfig değişiklikleri restart'sız
   * uygulanır.
   * @param {string} guildId
   * @returns {{badWords: string[], whitelistChannelIds: string[]}}
   */
  function resolveGuildRules(guildId) {
    return {
      badWords: getStoredBadWords(guildId) ?? automodConfig.badWords ?? [],
      whitelistChannelIds:
        getStoredWhitelistChannelIds(guildId) ?? automodConfig.whitelistChannelIds ?? [],
    };
  }

  function markDeleted(messageId) {
    deletedLedger.set(messageId, Date.now() + 30000);
  }

  function consumeDeleted(messageId) {
    const expiry = deletedLedger.get(messageId);
    deletedLedger.delete(messageId);
    return typeof expiry === 'number' && expiry > Date.now();
  }

  function trackSpam(guildId, authorId) {
    const key = `${guildId}:${authorId}`;
    const now = Date.now();
    const windowMs = automodConfig.spamWindowSeconds * 1000;
    const timestamps = (spamWindows.get(key) ?? []).filter((time) => now - time < windowMs);
    timestamps.push(now);
    spamWindows.set(key, timestamps);
    return isSpamming(timestamps, now, {
      count: automodConfig.spamCount,
      windowMs,
    });
  }

  async function deleteMessage(message, rules) {
    // Mark before deleting so the gateway messageDelete event skips it
    markDeleted(message.id);

    try {
      await message.delete();
    } catch (err) {
      console.error(`[AUTOMOD] Mesaj silinemedi: ${err.message}`);
    }

    await sendLog(
      client,
      config.channels,
      'automod',
      warnEmbed(
        'Otomatik Moderasyon',
        `**Kullanıcı:** <@${message.author.id}>\n**Kanal:** <#${message.channelId}>\n**Kural:** ${rules.join(', ')}\n**İçerik:** ${String(message.content ?? '').slice(0, 300) || '(boş)'}`,
      ),
    );

    try {
      createCase({
        guildId: message.guild.id,
        userId: message.author.id,
        moderatorId: client.user?.id ?? 'automod',
        type: 'automod',
        reason: `Otomatik: ${rules.join(', ')}`,
      });
    } catch (err) {
      console.error(`[AUTOMOD] Case kaydı başarısız: ${err.message}`);
    }
  }

  async function inspect(message, { edited = false } = {}) {
    const rules = [];

    if (!message?.guild || message.guild.id !== config.guildId) {
      return { violated: false, rules };
    }

    const guildRules = resolveGuildRules(message.guild.id);
    const member = message.member;
    const channelId = message.channelId ?? message.channel?.id;
    const exempt = isExempt(
      {
        isBot: message.author?.bot,
        isStaff: member ? isAllowedStaff(member, staffRoles) : false,
        isOwner: message.guild.ownerId === message.author?.id,
        channelId,
      },
      {
        whitelist: guildRules.whitelistChannelIds,
        enabled: automodConfig.enabled,
      },
    );

    if (exempt) return { violated: false, rules };

    if (containsBadWord(message.content, guildRules.badWords)) rules.push('badword');
    if (automodConfig.blockInvites && containsInvite(message.content)) rules.push('invite');
    if (automodConfig.blockLinks && containsLink(message.content)) rules.push('link');

    const mentionCount =
      (message.mentions?.users?.size ?? 0) + (message.mentions?.roles?.size ?? 0);
    if (exceedsMentionLimit(mentionCount, automodConfig.maxMentions)) rules.push('mention');

    const spamming = !edited && trackSpam(message.guild.id, message.author.id);
    if (spamming) rules.push('spam');

    if (rules.length === 0) return { violated: false, rules };

    await deleteMessage(message, rules);

    if (spamming && automodConfig.spamTimeoutMinutes > 0 && member) {
      const durationMs = automodConfig.spamTimeoutMinutes * 60 * 1000;
      try {
        await member.timeout(durationMs, 'Otomatik moderasyon: spam');
        createCase({
          guildId: message.guild.id,
          userId: message.author.id,
          moderatorId: client.user?.id ?? 'automod',
          type: 'timeout',
          reason: 'Otomatik: spam',
          durationMs,
        });
      } catch (err) {
        console.error(`[AUTOMOD] Spam timeout uygulanamadı: ${err.message}`);
      }
    }

    return { violated: true, rules };
  }

  function registerJoin(guildId) {
    if (!automodConfig.raidJoinThreshold || automodConfig.raidJoinThreshold <= 0) return 0;

    const now = Date.now();
    const windowMs = automodConfig.raidJoinWindowSeconds * 1000;
    const timestamps = (raidWindows.get(guildId) ?? []).filter((time) => now - time < windowMs);
    timestamps.push(now);
    raidWindows.set(guildId, timestamps);

    if (timestamps.length >= automodConfig.raidJoinThreshold) {
      const lastAlarm = raidAlarms.get(guildId) ?? 0;
      if (now - lastAlarm > 5 * 60 * 1000) {
        raidAlarms.set(guildId, now);
        const embed = errorEmbed(
          'Raid Alarmı',
          `**${timestamps.length}** üye son ${automodConfig.raidJoinWindowSeconds} saniyede katıldı. Sunucuyu kontrol edin.`,
        );
        sendLog(client, config.channels, 'joinLeave', embed);
        sendLog(client, config.channels, 'punishment', embed);
      }
    }

    return timestamps.length;
  }

  function cleanup() {
    const now = Date.now();

    for (const [key, timestamps] of spamWindows.entries()) {
      const windowMs = automodConfig.spamWindowSeconds * 1000;
      const fresh = timestamps.filter((time) => now - time < windowMs);
      if (fresh.length === 0) spamWindows.delete(key);
      else spamWindows.set(key, fresh);
    }

    for (const [messageId, expiry] of deletedLedger.entries()) {
      if (expiry <= now) deletedLedger.delete(messageId);
    }

    for (const [guildId, timestamps] of raidWindows.entries()) {
      const windowMs = automodConfig.raidJoinWindowSeconds * 1000;
      const fresh = timestamps.filter((time) => now - time < windowMs);
      if (fresh.length === 0) raidWindows.delete(guildId);
      else raidWindows.set(guildId, fresh);
    }

    for (const [guildId, time] of raidAlarms.entries()) {
      if (now - time > 60 * 60 * 1000) raidAlarms.delete(guildId);
    }
  }

  const interval = setInterval(cleanup, 60000);
  if (typeof interval.unref === 'function') interval.unref();

  return { inspect, registerJoin, markDeleted, consumeDeleted, cleanup };
}
