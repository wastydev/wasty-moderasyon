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

  const id = Number(result.lastInsertRowid);
  addCaseEvent(id, 'created', moderatorId, reason ? `${type}: ${reason}` : type);
  return getCase(id);
}

/**
 * Appends a lifecycle event to a case timeline.
 * @param {number} caseId
 * @param {'created'|'reason_updated'|'closed'|'removed'} eventType
 * @param {string} actorId
 * @param {string|null} [detail=null]
 * @returns {void}
 */
export function addCaseEvent(caseId, eventType, actorId, detail = null) {
  run(
    `INSERT INTO case_events (case_id, event_type, actor_id, detail)
     VALUES (?, ?, ?, ?)`,
    [caseId, eventType, actorId ?? 'system', detail ?? null],
  );
}

/**
 * Returns the newest events of a case first.
 * @param {number} caseId
 * @param {number} [limit=10]
 * @returns {object[]}
 */
export function getCaseEvents(caseId, limit = 10) {
  return all(
    `SELECT * FROM case_events
     WHERE case_id = ?
     ORDER BY created_at DESC, id DESC
     LIMIT ?`,
    [caseId, Math.max(1, limit)],
  );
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
 * Paginated case history for a user, optionally filtered by type, moderator
 * and active/closed status.
 * @param {{guildId:string,userId:string,page?:number,limit?:number,type?:string,moderatorId?:string,status?:'active'|'closed'}} input
 * @returns {{rows:object[],total:number,pages:number,page:number}}
 */
export function getCases({ guildId, userId, page = 1, limit = 5, type, moderatorId, status }) {
  const safeLimit = Math.max(1, limit);
  const where = ['guild_id = ?', 'user_id = ?'];
  const params = [guildId, userId];

  if (type) {
    where.push('type = ?');
    params.push(type);
  }
  if (moderatorId) {
    where.push('moderator_id = ?');
    params.push(moderatorId);
  }
  if (status === 'active') where.push('active = 1');
  else if (status === 'closed') where.push('active = 0');

  const whereSql = where.join(' AND ');
  const total = get(`SELECT COUNT(*) AS count FROM cases WHERE ${whereSql}`, params).count;
  const pages = Math.max(1, Math.ceil(total / safeLimit));
  const safePage = Math.min(Math.max(1, page), pages);

  const rows = all(
    `SELECT * FROM cases WHERE ${whereSql}
     ORDER BY id DESC LIMIT ? OFFSET ?`,
    [...params, safeLimit, (safePage - 1) * safeLimit],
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
 * Counts active warnings (escalation input). When decayDays is greater than
 * zero, warnings older than that window no longer count.
 * @param {string} guildId
 * @param {string} userId
 * @param {number} [decayDays=0] - 0 disables warn decay
 * @returns {number}
 */
export function countActiveWarns(guildId, userId, decayDays = 0) {
  const days = Number(decayDays) > 0 ? Math.floor(Number(decayDays)) : 0;
  if (days > 0) {
    const cutoff = Math.floor(Date.now() / 1000) - days * 86400;
    return get(
      `SELECT COUNT(*) AS count FROM cases
       WHERE guild_id = ? AND user_id = ? AND type = 'warn' AND active = 1
         AND created_at > ?`,
      [guildId, userId, cutoff],
    ).count;
  }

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
 * Deactivates a single case and records a closed event.
 * @param {number} id
 * @param {{actorId?: string, detail?: string|null}} [options]
 * @returns {void}
 */
export function deactivateCase(id, { actorId = 'system', detail = null } = {}) {
  run('UPDATE cases SET active = 0, updated_at = unixepoch() WHERE id = ?', [id]);
  addCaseEvent(id, 'closed', actorId, detail);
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
 * Updates the reason of a case and records the old/new values in its timeline.
 * @param {number} id
 * @param {string} reason
 * @param {string} [actorId='system']
 * @returns {void}
 */
export function updateCaseReason(id, reason, actorId = 'system') {
  const existing = getCase(id);
  run('UPDATE cases SET reason = ?, updated_at = unixepoch() WHERE id = ?', [reason, id]);
  const oldReason = existing?.reason || 'Sebep belirtilmedi';
  addCaseEvent(id, 'reason_updated', actorId, `Eski: ${oldReason} → Yeni: ${reason}`);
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

/**
 * Finds the earliest future expiry timestamp among active cases.
 * Süresi dolmuş aktif ceza varsa null döner (precise timer hemen çalışmalı).
 * @param {number} nowUnix - current unix seconds
 * @returns {number|null} min(expires_at) unix sec, veya null
 */
export function findNextExpiryAt(nowUnix) {
  const due = getDueCases(nowUnix);
  if (due.length > 0) return null;

  const row = get(
    `SELECT MIN(expires_at) AS t FROM cases
     WHERE active = 1 AND expires_at IS NOT NULL AND expires_at > ?`,
    [nowUnix],
  );
  return row && row.t !== null ? Number(row.t) : null;
}

/**
 * Aggregates case statistics by moderator and/or punishment type.
 * Includes both active and closed cases (statistics over time).
 * @param {string} guildId - Sunucu ID'si
 * @param {{period:'all'|'7d'|'30d', moderatorId?:string}} opts - Filter options
 * @returns {{total:number, byModerator:Record<string,number>, byType:Record<string,number>}}
 */
export function getCaseStats(guildId, { period = 'all', moderatorId } = {}) {
  const sqlWhere = ['guild_id = ?'];
  const params = [guildId];

  if (period === '7d') {
    sqlWhere.push('created_at > ?');
    params.push(Math.floor(Date.now() / 1000) - 7 * 86400);
  } else if (period === '30d') {
    sqlWhere.push('created_at > ?');
    params.push(Math.floor(Date.now() / 1000) - 30 * 86400);
  }
  // 'all': kısıt eklenmez

  if (moderatorId) {
    sqlWhere.push('moderator_id = ?');
    params.push(moderatorId);
  }

  const whereSql = sqlWhere.join(' AND ');

  // Total count
  const totalRow = get(`SELECT COUNT(*) AS count FROM cases WHERE ${whereSql}`, params);
  const total = totalRow?.count ?? 0;

  // By type
  const typeRows = all(
    `SELECT type, COUNT(*) AS count FROM cases WHERE ${whereSql} GROUP BY type`,
    params,
  );
  const byType = {};
  for (const row of typeRows) {
    byType[row.type] = row.count;
  }

  // By moderator
  const modRows = all(
    `SELECT moderator_id, COUNT(*) AS count FROM cases WHERE ${whereSql} GROUP BY moderator_id`,
    params,
  );
  const byModerator = {};
  for (const row of modRows) {
    if (row.moderator_id) {
      byModerator[row.moderator_id] = row.count;
    }
  }

  return { total, byModerator, byType };
}
