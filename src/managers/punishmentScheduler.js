/**
 * @file src/managers/punishmentScheduler.js
 * @description Polling scheduler that resolves expired timed punishments.
 * Driven by the database, so it survives restarts and has no timer limits.
 */

import { config } from '../config/config.js';
import { getDueCases, deactivateCase, formatCaseId } from './caseManager.js';
import { sendLog } from './logManager.js';
import { success } from '../utils/embedBuilder.js';
import { info, error } from '../utils/logger.js';

/** @type {NodeJS.Timeout|null} */
let interval = null;

/**
 * Maps a case type to the action that removes the punishment.
 * @param {string} type - Case type
 * @returns {'unban'|'timeout'|'mute'|null}
 */
export function resolveExpiryAction(type) {
  switch (type) {
    case 'ban':
    case 'tempban':
    case 'softban':
      return 'unban';
    case 'timeout':
      return 'timeout';
    case 'mute':
      return 'mute';
    default:
      return null;
  }
}

/**
 * Sends the expiry notice to the mod log.
 * @param {import('discord.js').Client} client
 * @param {object} row - Case row
 * @param {string} action - Applied action
 * @param {'applied'|'not_needed'} status - Whether the action was necessary
 * @returns {Promise<void>}
 */
async function logExpiry(client, row, action, status) {
  await sendLog(
    client,
    config.channels,
    'punishment',
    success(
      'Ceza Süresi Doldu',
      [
        `**Case:** ${formatCaseId(row.id, config.cases.numberPad)}`,
        `**Kullanıcı:** <@${row.user_id}>`,
        `**Tür:** ${row.type}`,
        status === 'applied'
          ? `**Uygulanan:** ${action}`
          : '**Durum:** aksiyon gerekmedi (üye veya kayıt yok)',
      ].join('\n'),
      {
        footer: `Case ${formatCaseId(row.id, config.cases.numberPad)} • ${client.user?.tag ?? 'Moderasyon'}`,
      },
    ),
  );
}

/**
 * Resolves one expired case. The case is deactivated only after a
 * successful or unnecessary action; a transient Discord error leaves it
 * active so the next sweep retries instead of losing the punishment.
 * @param {import('discord.js').Client} client
 * @param {object} row - Case row
 * @returns {Promise<void>}
 */
export async function resolveCase(client, row) {
  const action = resolveExpiryAction(row.type);
  if (!action) {
    deactivateCase(row.id);
    return;
  }

  let status = 'applied';
  let resolved = false;

  try {
    const guild = client.guilds.cache.get(row.guild_id);
    if (!guild) throw new Error(`Sunucu bulunamadı: ${row.guild_id}`);

    if (action === 'unban') {
      try {
        await guild.members.unban(row.user_id, 'Ceza süresi doldu');
      } catch (err) {
        // 10026 = Unknown Ban; the punishment was already removed manually
        if (err.code === 10026) status = 'not_needed';
        else throw err;
      }
    } else if (action === 'timeout') {
      const member = await guild.members.fetch(row.user_id).catch(() => null);
      if (!member) status = 'not_needed';
      else await member.timeout(null, 'Ceza süresi doldu');
    } else if (action === 'mute') {
      if (!config.roles.muted) throw new Error('MUTED_ROLE_ID tanımlı değil');
      const member = await guild.members.fetch(row.user_id).catch(() => null);
      if (!member) status = 'not_needed';
      else await member.roles.remove(config.roles.muted, 'Ceza süresi doldu');
    }

    await logExpiry(client, row, action, status);
    resolved = true;
  } catch (err) {
    error(`Süre bitirme hatası (case ${row.id}): ${err.message}`, 'SCHEDULER');
  } finally {
    if (resolved) deactivateCase(row.id);
  }
}

/**
 * Runs one expiry sweep over the database.
 * @param {import('discord.js').Client} client
 * @returns {Promise<void>}
 */
async function sweep(client) {
  const due = getDueCases(Math.floor(Date.now() / 1000));
  for (const row of due) {
    await resolveCase(client, row);
  }
}

/**
 * Starts the expiry scheduler.
 * @param {import('discord.js').Client} client
 * @returns {void}
 */
export function startScheduler(client) {
  if (interval) return;

  const intervalMs = config.cases.expiryCheckIntervalSeconds * 1000;
  info(`Ceza zamanlayıcısı başladı (${config.cases.expiryCheckIntervalSeconds} sn)`, 'SCHEDULER');

  sweep(client).catch((err) => error(`İlk tarama hatası: ${err.message}`, 'SCHEDULER'));

  interval = setInterval(() => {
    sweep(client).catch((err) => error(`Tarama hatası: ${err.message}`, 'SCHEDULER'));
  }, intervalMs);

  if (typeof interval.unref === 'function') interval.unref();
}

/**
 * Whether the expiry scheduler interval is currently running.
 * @returns {boolean}
 */
export function isSchedulerRunning() {
  return Boolean(interval);
}

/**
 * Stops the expiry scheduler.
 * @returns {void}
 */
export function stopScheduler() {
  if (!interval) return;
  clearInterval(interval);
  interval = null;
}
