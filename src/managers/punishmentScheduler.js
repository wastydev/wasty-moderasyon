/**
 * @file src/managers/punishmentScheduler.js
 * @description Ceza süresi bitirme zamanlayıcısı. İki katman:
 * - Precise timer: en erken `expires_at` için setTimeout, unref'li ve
 *   işleme sonrasında yeniden planlanır (bir sonraki süreye kadar).
 * - 60 sn interval: backstop (taşınabilir / yanlışlanmamış timer'ları yakalar).
 * Restart-safe: açılışta ilk sweep yapılır ve yeni bir next-due timer
 * kurulur. Hata durumunda case aktif kalır (retry backstop ile).
 */

import { config } from '../config/config.js';
import {
  getDueCases,
  deactivateCase,
  getCase,
  formatCaseId,
  findNextExpiryAt,
} from './caseManager.js';
import { sendLog } from './logManager.js';
import { success } from '../utils/embedBuilder.js';
import { info, error } from '../utils/logger.js';
/** @type {NodeJS.Timeout|null} */
let interval = null;

/** @type {NodeJS.Timeout|null} Precise next-due timer handle */
let nextTimer = null;

/** @type {{set: Function, clear: Function, now: Function}|null} Timer API */
let timerApi = null;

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
 * Double-close guard: case DB'den tekrar okunur; yok veya
 * pasifleştirilmişse (manual unban vb.) hiçbir aksiyon yapılmaz.
 * @param {import('discord.js').Client} client
 * @param {object} row - Case row
 * @returns {Promise<void>}
 */
export async function resolveCase(client, row) {
  const current = getCase(row.id);
  if (!current || current.active !== 1) return;

  const action = resolveExpiryAction(current.type);
  if (!action) {
    deactivateCase(current.id);
    return;
  }

  let status = 'applied';
  let resolved = false;

  try {
    const guild = client.guilds.cache.get(current.guild_id);
    if (!guild) throw new Error(`Sunucu bulunamadı: ${current.guild_id}`);

    if (action === 'unban') {
      try {
        await guild.members.unban(current.user_id, 'Ceza süresi doldu');
      } catch (err) {
        // 10026 = Unknown Ban; the punishment was already removed manually
        if (err.code === 10026) status = 'not_needed';
        else throw err;
      }
    } else if (action === 'timeout') {
      const member = await guild.members.fetch(current.user_id).catch(() => null);
      if (!member) status = 'not_needed';
      else await member.timeout(null, 'Ceza süresi doldu');
    } else if (action === 'mute') {
      if (!config.roles.muted) throw new Error('MUTED_ROLE_ID tanımlı değil');
      const member = await guild.members.fetch(current.user_id).catch(() => null);
      if (!member) status = 'not_needed';
      else await member.roles.remove(config.roles.muted, 'Ceza süresi doldu');
    }

    await logExpiry(client, current, action, status);
    resolved = true;
  } catch (err) {
    error(`Süre bitirme hatası (case ${current.id}): ${err.message}`, 'SCHEDULER');
  } finally {
    if (resolved) deactivateCase(current.id);
  }
}

/**
 * Aktif cezalarda süresi dolmuşları (expires_at <= now) işler.
 * @param {import('discord.js').Client} client
 * @param {number} [nowUnix] - override zaman (unix sn); default gerçek saat
 * @returns {Promise<void>}
 */
export async function processDueCases(client, nowUnix) {
  const nowSec = nowUnix ?? Math.floor(getTimerApi().now() / 1000);
  const due = getDueCases(nowSec);
  for (const row of due) {
    await resolveCase(client, row);
  }
}

/**
 * Timer/clock helper. Bir kez oluşturulur; testler ile enjekte edilebilir.
 * @returns {{set: Function, clear: Function, now: Function}}
 */
function getTimerApi() {
  if (!timerApi) {
    timerApi = {
      set: (fn, ms) => setTimeout(fn, ms),
      clear: (handle) => clearTimeout(handle),
      now: () => Date.now(),
    };
  }
  return timerApi;
}

/**
 * Allows tests to inject a clock/timer API (now, setTimeout, clearTimeout).
 * @param {{now?:Function, setTimeout?:Function, clearTimeout?:Function}} options
 */
export function setTimerApi(options = {}) {
  if (!timerApi) getTimerApi();
  if (typeof options.now === 'function') timerApi.now = options.now;
  if (typeof options.setTimeout === 'function') timerApi.set = options.setTimeout;
  if (typeof options.clearTimeout === 'function') timerApi.clear = options.clearTimeout;
}

/**
 * Precise timer: schedules the next-due case resolution at exactly the
 * earliest future `expires_at`. Unref'ed so tests/teardown are not held.
 * @param {import('discord.js').Client} client
 * @returns {void}
 */
function armNextDue(client) {
  const api = getTimerApi();
  if (nextTimer) {
    api.clear(nextTimer);
    nextTimer = null;
  }

  const nowSec = Math.floor(api.now() / 1000);
  const next = findNextExpiryAt(nowSec);
  if (next === null) return;

  let delay = next * 1000 - api.now();
  if (delay < 0) delay = 0;

  nextTimer = api.set(async () => {
    nextTimer = null;
    try {
      await processDueCases(client);
    } catch (err) {
      error(`Precise timer hatası: ${err.message}`, 'SCHEDULER');
    }
    // Reschedule for the following expiry
    armNextDue(client);
  }, delay);

  if (typeof nextTimer?.unref === 'function') nextTimer.unref();
}

/**
 * Runs one expiry sweep over the database (startup scan and backstop).
 * @param {import('discord.js').Client} client
 * @returns {Promise<void>}
 */
export async function sweep(client) {
  await processDueCases(client);
  // Reschedule after every processing run so new/updated cases are honoured
  armNextDue(client);
}

/**
 * Starts the expiry scheduler (precise timer + backstop interval).
 * @param {import('discord.js').Client} client
 * @param {{now?:Function, setTimeout?:Function, clearTimeout?:Function}} [options]
 *   DI for tests: clock + timer handles.
 * @returns {void}
 */
export function startScheduler(client, options = {}) {
  if (interval) return;

  // Allow tests to inject fake clock/timers before the first use
  if (options.now || options.setTimeout || options.clearTimeout) {
    setTimerApi(options);
  }

  const intervalMs = config.cases.expiryCheckIntervalSeconds * 1000;
  info(`Ceza zamanlayıcısı başladı (${config.cases.expiryCheckIntervalSeconds} sn)`, 'SCHEDULER');

  interval = setInterval(() => {
    sweep(client).catch((err) => error(`Tarama hatası: ${err.message}`, 'SCHEDULER'));
  }, intervalMs);

  if (typeof interval.unref === 'function') interval.unref();

  // Precise timer is armed synchronously so a pending expiry is honoured
  // even before the async startup scan settles.
  armNextDue(client);

  // Startup scan: resolve anything due from a previous run
  sweep(client).catch((err) => error(`İlk tarama hatası: ${err.message}`, 'SCHEDULER'));
}

/**
 * Whether the expiry scheduler is currently running.
 * @returns {boolean}
 */
export function isSchedulerRunning() {
  return Boolean(interval);
}

/**
 * Stops the expiry scheduler (both precise timer and backstop interval).
 * @returns {void}
 */
export function stopScheduler() {
  const api = getTimerApi();
  if (nextTimer) {
    api.clear(nextTimer);
    nextTimer = null;
  }
  if (!interval) return;
  clearInterval(interval);
  interval = null;
}
