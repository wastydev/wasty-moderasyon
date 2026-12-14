/**
 * @file src/utils/unmuteGuard.js
 * @description Pure guard for /unmute. Kept separate so the quarantine and
 * active-case rules are testable without Discord interaction objects.
 */

/**
 * @param {{isQuarantined: boolean, hasActiveMute: boolean}} input
 * @returns {'quarantined'|'no-active-mute'|null}
 */
export function getUnmuteBlockReason({ isQuarantined, hasActiveMute }) {
  if (isQuarantined) return 'quarantined';
  if (!hasActiveMute) return 'no-active-mute';
  return null;
}
