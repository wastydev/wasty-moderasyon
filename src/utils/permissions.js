/**
 * @file src/utils/permissions.js
 * @description Staff detection and role hierarchy checks shared by the router,
 * pager and automod. Kept free of direct config imports for testability.
 */

import { PermissionFlagsBits } from 'discord.js';

/**
 * Checks whether a member has a configured staff role or is the owner.
 * @param {import('discord.js').GuildMember} member - Member to check
 * @param {{moderatorRoleId?: string|null, adminRoleId?: string|null, ownerId?: string|null}} roles
 * @returns {boolean} True when the member may use moderation commands
 */
export function isStaff(member, roles = {}) {
  if (!member) return false;

  const { moderatorRoleId, adminRoleId, ownerId } = roles;
  if (ownerId && member.id === ownerId) return true;

  const cache = member.roles?.cache;
  if (cache) {
    if (moderatorRoleId && cache.has(moderatorRoleId)) return true;
    if (adminRoleId && cache.has(adminRoleId)) return true;
  } else if (Array.isArray(member._roles)) {
    // Fallback for members whose role cache is not populated yet
    if (moderatorRoleId && member._roles.includes(moderatorRoleId)) return true;
    if (adminRoleId && member._roles.includes(adminRoleId)) return true;
  }

  return false;
}

/**
 * Checks whether a member may use moderation features: configured staff roles,
 * bot owner, or the Administrator/ManageGuild permissions.
 * @param {import('discord.js').GuildMember|null} member - Member to check
 * @param {{moderatorRoleId?: string|null, adminRoleId?: string|null, ownerId?: string|null}} roles
 * @returns {boolean}
 */
export function isAllowedStaff(member, roles = {}) {
  if (!member) return false;
  if (isStaff(member, roles)) return true;

  const permissions = member.permissions;
  if (!permissions || typeof permissions.has !== 'function') return false;

  return (
    permissions.has(PermissionFlagsBits.Administrator) ||
    permissions.has(PermissionFlagsBits.ManageGuild)
  );
}

/**
 * Derives Discord's `default_member_permissions` for a slash command from its
 * metadata so the command is hidden from members who cannot use it anyway.
 * @param {{moderatorOnly?: boolean, userPermissions?: bigint[]}} command - Command metadata
 * @returns {bigint|null} Permission bitfield, or null for no restriction
 */
export function resolveDefaultMemberPermissions({ moderatorOnly, userPermissions } = {}) {
  if (Array.isArray(userPermissions) && userPermissions.length > 0) {
    return userPermissions.reduce((bits, perm) => bits | perm, 0n);
  }

  if (moderatorOnly) {
    return PermissionFlagsBits.ModerateMembers;
  }

  return null;
}

/**
 * Validates whether a moderator may act on a target member.
 * @param {object} input
 * @param {import('discord.js').GuildMember} input.moderatorMember
 * @param {import('discord.js').GuildMember} input.targetMember
 * @param {import('discord.js').GuildMember} input.botMember
 * @param {string} input.guildOwnerId
 * @returns {{ok: boolean, reason: string|null}}
 */
export function canModerate({ moderatorMember, targetMember, botMember, guildOwnerId }) {
  if (!targetMember) {
    return { ok: false, reason: 'Hedef üye sunucuda bulunamadı.' };
  }

  if (targetMember.id === botMember?.id) {
    return { ok: false, reason: 'Botun kendisine işlem uygulanamaz.' };
  }

  if (targetMember.id === guildOwnerId) {
    return { ok: false, reason: 'Sunucu sahibine işlem uygulanamaz.' };
  }

  if (targetMember.id === moderatorMember?.id) {
    return { ok: false, reason: 'Kendinize işlem uygulayamazsınız.' };
  }

  const targetPos = targetMember.roles?.highest?.position ?? 0;
  const modPos = moderatorMember?.roles?.highest?.position ?? 0;
  const botPos = botMember?.roles?.highest?.position ?? 0;

  if (targetPos >= modPos) {
    return { ok: false, reason: 'Hedefin rolü sizinkinden yüksek veya eşit.' };
  }

  if (targetPos >= botPos) {
    return { ok: false, reason: 'Botun rolü hedefin rolünden yukarıda olmalı.' };
  }

  return { ok: true, reason: null };
}
