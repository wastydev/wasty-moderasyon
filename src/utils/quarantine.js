/**
 * @file src/utils/quarantine.js
 * @description Pure role-selection helper for suspicious-account quarantine.
 * A dedicated role keeps /unmute from releasing a quarantined account;
 * MUTED_ROLE_ID remains a backward-compatible fallback.
 */

/**
 * @param {{quarantine?: string|null, muted?: string|null}} roles
 * @returns {string|null}
 */
export function resolveQuarantineRoleId(roles = {}) {
  return roles.quarantine || roles.muted || null;
}
