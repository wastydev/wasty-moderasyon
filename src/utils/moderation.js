/**
 * @file src/utils/moderation.js
 * @description Unified punishment flow: validation, Discord action, case
 * record, log entry and warn escalation. All moderation commands funnel
 * through executePunishment so behavior stays consistent.
 */

import { config } from '../config/config.js';
import { canModerate } from './permissions.js';
import { formatDuration, discordTimestamp } from './durations.js';
import { markRecent } from './recentActions.js';
import { error as logError } from './logger.js';
import {
  createCase,
  countActiveWarns,
  escalationCount,
  formatCaseId,
} from '../managers/caseManager.js';
import { sendLog } from '../managers/logManager.js';
import {
  success,
  error as errorEmbed,
  warn as warnEmbed,
  info as infoEmbed,
} from './embedBuilder.js';

/** Escalation timeout duration (1 hour). */
const ESCALATION_TIMEOUT_MS = 60 * 60 * 1000;

/** Human readable labels for punishment types. */
const TYPE_LABELS = {
  ban: 'Yasaklama',
  tempban: 'Süreli Yasaklama',
  softban: 'Softban',
  kick: 'Sunucudan Atma',
  timeout: 'Timeout',
  mute: 'Susturma',
  warn: 'Uyarı',
};

/**
 * Caps a duration at a maximum value.
 * @param {number} ms - Requested duration
 * @param {number} maxMs - Maximum allowed duration
 * @returns {number}
 */
export function capDuration(ms, maxMs) {
  return Math.min(ms, maxMs);
}

/**
 * Picks the escalation action for the current warn count and tier.
 * @param {number} warnCount - Active warning count
 * @param {number} tier - Number of escalation punishments already issued
 * @param {{timeoutAt:number,kickAt:number,banAt:number}} thresholds
 * @returns {'ban'|'kick'|'timeout'|null}
 */
export function pickEscalationAction(warnCount, tier, thresholds = {}) {
  const { timeoutAt = 0, kickAt = 0, banAt = 0 } = thresholds;

  if (banAt > 0 && warnCount >= banAt && tier < 3) return 'ban';
  if (kickAt > 0 && warnCount >= kickAt && tier < 2) return 'kick';
  if (timeoutAt > 0 && warnCount >= timeoutAt && tier < 1) return 'timeout';
  return null;
}

/**
 * Sends a DM to a user, ignoring closed DMs.
 * @param {import('discord.js').User} user - Target user
 * @param {import('discord.js').EmbedBuilder} embed - Embed to send
 * @returns {Promise<void>}
 */
export async function notifyTarget(user, embed) {
  try {
    await user.send({ embeds: [embed] });
  } catch {
    // DMs closed — punishment still applies
  }
}

/**
 * Builds a consistent punishment log embed.
 * @param {object} input
 * @returns {import('discord.js').EmbedBuilder}
 */
function punishmentEmbed({ type, userId, moderatorId, reason, durationMs, caseId, botTag }) {
  const fields = [
    { name: 'Kullanıcı', value: `<@${userId}>`, inline: true },
    { name: 'Yetkili', value: `<@${moderatorId}>`, inline: true },
    { name: 'Tür', value: TYPE_LABELS[type] ?? type, inline: true },
    { name: 'Sebep', value: reason || 'Sebep belirtilmedi', inline: false },
  ];

  if (durationMs) {
    fields.push({ name: 'Süre', value: formatDuration(durationMs), inline: true });
  }

  const yellow = ['warn', 'timeout', 'mute', 'automod'].includes(type);
  const embed = yellow ? warnEmbed : errorEmbed;
  const caseLabel = formatCaseId(caseId, config.cases.numberPad);

  return embed(`${TYPE_LABELS[type] ?? type} — ${caseLabel}`, '', {
    fields,
    footer: `Case ${caseLabel}${botTag ? ` • ${botTag}` : ''}`,
  });
}

/**
 * Applies a punishment, records a case and logs it.
 * @param {import('discord.js').ChatInputCommandInteraction} interaction
 * @param {object} options
 * @param {'ban'|'tempban'|'softban'|'kick'|'timeout'|'mute'|'warn'} options.type
 * @param {import('discord.js').GuildMember} options.target
 * @param {string|null} [options.reason]
 * @param {number|null} [options.durationMs]
 * @param {number} [options.deleteSeconds]
 * @param {boolean} [options.notify]
 * @returns {Promise<{caseId:number|null}>}
 */
export async function executePunishment(interaction, options) {
  const {
    type,
    target,
    reason = null,
    durationMs = null,
    deleteSeconds = 0,
    notify = true,
  } = options;
  const guild = interaction.guild;
  const targetMember = target;
  const targetUser = target.user ?? target;

  const check = canModerate({
    moderatorMember: interaction.member,
    targetMember,
    botMember: guild.members.me,
    guildOwnerId: guild.ownerId,
  });

  if (!check.ok) {
    await interaction.editReply({ embeds: [errorEmbed('İşlem Reddedildi', check.reason)] });
    return { caseId: null };
  }

  // Notify before the action so ban/kick still reaches the user's DMs
  if (notify) {
    const dm = warnEmbed(
      `${guild.name} — ${TYPE_LABELS[type] ?? type}`,
      [
        `**Sebep:** ${reason || 'Sebep belirtilmedi'}`,
        durationMs ? `**Süre:** ${formatDuration(durationMs)}` : null,
      ]
        .filter(Boolean)
        .join('\n'),
    );
    await notifyTarget(targetUser, dm);
  }

  try {
    if (type === 'ban' || type === 'tempban') {
      await guild.members.ban(targetUser.id, {
        reason: reason ?? undefined,
        deleteMessageSeconds: deleteSeconds,
      });
    } else if (type === 'softban') {
      await guild.members.ban(targetUser.id, {
        reason: reason ?? undefined,
        deleteMessageSeconds: deleteSeconds,
      });
      await guild.members.unban(targetUser.id, reason ?? 'Softban');
    } else if (type === 'kick') {
      await targetMember.kick(reason ?? undefined);
    } else if (type === 'timeout') {
      await targetMember.timeout(durationMs, reason ?? undefined);
    } else if (type === 'mute') {
      if (!config.roles.muted) throw new Error('MUTED_ROLE_ID tanımlı değil.');
      await targetMember.roles.add(config.roles.muted, reason ?? undefined);
    }
    // warn has no Discord-side action
  } catch (err) {
    logError(`Discord aksiyonu uygulanamadı (${type}): ${err.message}`, 'PUNISHMENT');
    await interaction.editReply({
      embeds: [
        errorEmbed(
          'İşlem Başarısız',
          'Discord aksiyonu uygulanamadı. Ayrıntılar bot loglarına yazıldı.',
        ),
      ],
    });
    return { caseId: null };
  }

  if (type === 'ban' || type === 'tempban') {
    markRecent(`ban:${targetUser.id}`);
  } else if (type === 'softban') {
    markRecent(`ban:${targetUser.id}`);
    markRecent(`unban:${targetUser.id}`);
  }

  const row = createCase({
    guildId: guild.id,
    userId: targetUser.id,
    moderatorId: interaction.user.id,
    type,
    reason,
    durationMs,
  });

  await sendLog(
    interaction.client,
    config.channels,
    'punishment',
    punishmentEmbed({
      type,
      userId: targetUser.id,
      moderatorId: interaction.user.id,
      reason,
      durationMs,
      caseId: row.id,
      botTag: interaction.client.user?.tag,
    }),
  );

  if (type === 'warn') {
    await maybeEscalate(targetMember, interaction.client);
  }

  await interaction.editReply({
    embeds: [
      success(
        'İşlem Uygulandı',
        [
          `**Kullanıcı:** <@${targetUser.id}>`,
          `**Tür:** ${TYPE_LABELS[type] ?? type}`,
          `**Case:** ${formatCaseId(row.id, config.cases.numberPad)}`,
          durationMs
            ? `**Bitiş:** ${discordTimestamp(Math.floor(Date.now() / 1000) + Math.ceil(durationMs / 1000), 'R')}`
            : null,
        ]
          .filter(Boolean)
          .join('\n'),
      ),
    ],
  });

  return { caseId: row.id };
}

/**
 * Checks warn thresholds and applies the next escalation action.
 * @param {import('discord.js').GuildMember} member - Warning target
 * @param {import('discord.js').Client} client - Discord client
 * @returns {Promise<void>}
 */
export async function maybeEscalate(member, client) {
  if (!member?.guild) return;

  const guild = member.guild;
  const warnCount = countActiveWarns(guild.id, member.id);
  const tier = escalationCount(guild.id, member.id);

  const action = pickEscalationAction(warnCount, tier, {
    timeoutAt: config.cases.escalationTimeoutAt,
    kickAt: config.cases.escalationKickAt,
    banAt: config.cases.escalationBanAt,
  });

  if (!action) return;

  const botMember = guild.members.me;
  const check = canModerate({
    moderatorMember: botMember,
    targetMember: member,
    botMember,
    guildOwnerId: guild.ownerId,
  });

  if (!check.ok) {
    await sendLog(
      client,
      config.channels,
      'punishment',
      warnEmbed(
        'Eskalasyon Atlandı',
        `**Kullanıcı:** <@${member.id}>\n**Sebep:** ${check.reason}\n**Uyarı:** ${warnCount}`,
      ),
    );
    return;
  }

  const reason = `Otomatik eskalasyon (${warnCount} uyarı)`;

  try {
    if (action === 'ban') {
      await guild.members.ban(member.id, { reason });
    } else if (action === 'kick') {
      await member.kick(reason);
    } else {
      await member.timeout(ESCALATION_TIMEOUT_MS, reason);
    }
  } catch (err) {
    logError(`Eskalasyon aksiyonu uygulanamadı (${action}): ${err.message}`, 'ESCALATION');
    await sendLog(
      client,
      config.channels,
      'punishment',
      errorEmbed(
        'Eskalasyon Hatası',
        `**Kullanıcı:** <@${member.id}>\n**Hata:** Aksiyon uygulanamadı; ayrıntılar bot loglarına yazıldı.`,
      ),
    );
    return;
  }

  const row = createCase({
    guildId: guild.id,
    userId: member.id,
    moderatorId: client.user?.id ?? 'automod',
    type: action,
    reason,
    durationMs: action === 'timeout' ? ESCALATION_TIMEOUT_MS : null,
  });

  // Escalation punishment is logged with the bot tag in the footer
  await sendLog(
    client,
    config.channels,
    'punishment',
    infoEmbed(
      'Otomatik Eskalasyon',
      [
        `**Kullanıcı:** <@${member.id}>`,
        `**Uygulanan:** ${TYPE_LABELS[action] ?? action}`,
        `**Uyarı:** ${warnCount}`,
        `**Case:** ${formatCaseId(row.id, config.cases.numberPad)}`,
      ].join('\n'),
      {
        footer: `Case ${formatCaseId(row.id, config.cases.numberPad)} • ${client.user?.tag ?? 'Moderasyon'}`,
      },
    ),
  );
}
