/**
 * @file src/managers/caseManager.js
 * @description Persistence helpers for moderation cases. All queries are
 * parameterized and scoped to a guild.
 */

import { run, get, all } from '../database/db.js';

/**
 * Creates a punishment case.
 * @param {object} input - Case fields
 * @param {string} input.guildId
 * @param {string} input.userId
 * @param {string} input.moderatorId
 * @param {string} input.type - ban|tempban|softban|kick|timeout|mute|warn|automod
 * @param {string|null} [input.reason]
 * @param {number|null} [input.durationMs]
 * @returns {object} The created case row
 */
export function createCase({
  guildId,
  userId,
  moderatorId,
  type,
  reason = null,
  durationMs = null,
}) {
  const now = Math.floor(Date.now() / 1000);
  const expiresAt = durationMs ? now + Math.ceil(durationMs / 1000) : null;

  const result = run(
    `INSERT INTO cases (guild_id, user_id, moderator_id, type, reason, duration_ms, expires_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
    [guildId, userId, moderatorId, type, reason, durationMs, expiresAt],
  );

  return getCase(Number(result.lastInsertRowid));
}

/**
 * Fetches a single case.
 * @param {number} id - Case id
 * @returns {object|undefined}
 */
export function getCase(id) {
  return get('SELECT * FROM cases WHERE id = ?', [id]);
}

/**
 * Paginated case history for a user.
 * @param {{guildId:string,userId:string,page?:number,limit?:number}} input
 * @returns {{rows:object[],total:number,pages:number}}
 */
export function getCases({ guildId, userId, page = 1, limit = 5 }) {
  const safeLimit = Math.max(1, limit);
  const total = get('SELECT COUNT(*) AS count FROM cases WHERE guild_id = ? AND user_id = ?', [
    guildId,
    userId,
  ]).count;
  const pages = Math.max(1, Math.ceil(total / safeLimit));
  const safePage = Math.min(Math.max(1, page), pages);

  const rows = all(
    `SELECT * FROM cases WHERE guild_id = ? AND user_id = ?
     ORDER BY id DESC LIMIT ? OFFSET ?`,
    [guildId, userId, safeLimit, (safePage - 1) * safeLimit],
  );

  return { rows, total, pages, page: safePage };
}

/**
 * Active warnings for a user, newest first.
 * @param {string} guildId
 * @param {string} userId
 * @returns {object[]}
 */
export function getActiveWarns(guildId, userId) {
  return all(
    `SELECT * FROM cases
     WHERE guild_id = ? AND user_id = ? AND type = 'warn' AND active = 1
     ORDER BY id DESC`,
    [guildId, userId],
  );
}

/**
 * Counts active warnings (escalation input).
 * @param {string} guildId
 * @param {string} userId
 * @returns {number}
 */
export function countActiveWarns(guildId, userId) {
  return get(
    `SELECT COUNT(*) AS count FROM cases
     WHERE guild_id = ? AND user_id = ? AND type = 'warn' AND active = 1`,
    [guildId, userId],
  ).count;
}

/**
 * Counts escalation punishments ever issued to a user. Tiers are permanent:
 * they do not reset when a punishment expires, so each threshold fires once.
 * @param {string} guildId
 * @param {string} userId
 * @returns {number}
 */
export function escalationCount(guildId, userId) {
  return get(
    `SELECT COUNT(*) AS count FROM cases
     WHERE guild_id = ? AND user_id = ?
       AND type IN ('timeout','kick','ban')
       AND reason LIKE 'Otomatik eskalasyon%'`,
    [guildId, userId],
  ).count;
}

/**
 * Deactivates a single case.
 * @param {number} id
 * @returns {void}
 */
export function deactivateCase(id) {
  run('UPDATE cases SET active = 0, updated_at = unixepoch() WHERE id = ?', [id]);
}

/**
 * Deactivates a single warning case. Refuses non-warn and inactive rows so a
 * wrong case id can never disable a live mute/tempban.
 * @param {number} id
 * @returns {boolean} True when an active warning was deactivated
 */
export function deactivateWarn(id) {
  const result = run(
    `UPDATE cases SET active = 0, updated_at = unixepoch()
     WHERE id = ? AND type = 'warn' AND active = 1`,
    [id],
  );
  return result.changes > 0;
}

/**
 * Deactivates all active warnings of a user.
 * @param {string} guildId
 * @param {string} userId
 * @returns {void}
 */
export function deactivateAllWarns(guildId, userId) {
  run(
    `UPDATE cases SET active = 0, updated_at = unixepoch()
     WHERE guild_id = ? AND user_id = ? AND type = 'warn' AND active = 1`,
    [guildId, userId],
  );
}

/**
 * Deactivates active cases of the given types (e.g. manual unban).
 * @param {string} guildId
 * @param {string} userId
 * @param {string[]} types
 * @returns {void}
 */
export function deactivateActiveCases(guildId, userId, types) {
  if (!Array.isArray(types) || types.length === 0) return;

  const placeholders = types.map(() => '?').join(',');
  run(
    `UPDATE cases SET active = 0, updated_at = unixepoch()
     WHERE guild_id = ? AND user_id = ? AND active = 1 AND type IN (${placeholders})`,
    [guildId, userId, ...types],
  );
}

/**
 * Checks whether a user has at least one active case of the given types.
 * Used by /unmute so it cannot clear an unrelated quarantine role.
 * @param {string} guildId
 * @param {string} userId
 * @param {string[]} types
 * @returns {boolean}
 */
export function hasActiveCases(guildId, userId, types) {
  if (!Array.isArray(types) || types.length === 0) return false;

  const placeholders = types.map(() => '?').join(',');
  const row = get(
    `SELECT 1 AS found FROM cases
     WHERE guild_id = ? AND user_id = ? AND active = 1 AND type IN (${placeholders})
     LIMIT 1`,
    [guildId, userId, ...types],
  );
  return Boolean(row);
}

/**
 * Updates the reason of a case.
 * @param {number} id
 * @param {string} reason
 * @returns {void}
 */
export function updateCaseReason(id, reason) {
  run('UPDATE cases SET reason = ?, updated_at = unixepoch() WHERE id = ?', [reason, id]);
}

/**
 * Cases whose timed punishment has expired and still need resolving.
 * @param {number} nowUnix - Current unix time in seconds
 * @returns {object[]}
 */
export function getDueCases(nowUnix) {
  return all(
    `SELECT * FROM cases
     WHERE active = 1 AND expires_at IS NOT NULL AND expires_at <= ?
     ORDER BY expires_at ASC`,
    [nowUnix],
  );
}

/**
 * Formats a case id with zero padding.
 * @param {number} id
 * @param {number} [pad=4]
 * @returns {string} e.g. "#0007"
 */
export function formatCaseId(id, pad = 4) {
  return `#${String(id).padStart(pad, '0')}`;
}
