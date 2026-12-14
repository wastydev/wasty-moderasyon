/**
 * @file tests/permissions.test.js
 * @description Unit tests for staff detection and hierarchy rules.
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import { PermissionFlagsBits } from 'discord.js';
import { isStaff, canModerate, isAllowedStaff } from '../src/utils/permissions.js';

const member = (id, position, roleIds = []) => ({
  id,
  roles: {
    highest: { position },
    cache: new Map(roleIds.map((roleId) => [roleId, {}])),
  },
});

test('isStaff checks configured roles and owner', () => {
  const cfg = { moderatorRoleId: 'R1', adminRoleId: 'R2', ownerId: 'O' };
  assert.equal(isStaff(member('O', 0), cfg), true);
  assert.equal(isStaff(member('x', 0, ['R1']), cfg), true);
  assert.equal(isStaff(member('x', 0, ['R2']), cfg), true);
  assert.equal(isStaff(member('x', 0, []), cfg), false);
});

test('canModerate rejects self, bot, owner and higher targets', () => {
  const mod = member('mod', 10, ['R1']);
  const ok = canModerate({
    moderatorMember: mod,
    targetMember: member('t', 5),
    botMember: member('bot', 20),
    guildOwnerId: 'owner',
  });
  assert.equal(ok.ok, true);

  assert.match(
    canModerate({
      moderatorMember: mod,
      targetMember: mod,
      botMember: member('bot', 20),
      guildOwnerId: 'owner',
    }).reason,
    /kendini/i,
  );
  assert.match(
    canModerate({
      moderatorMember: mod,
      targetMember: member('owner', 99),
      botMember: member('bot', 20),
      guildOwnerId: 'owner',
    }).reason,
    /sahibi/i,
  );
  assert.match(
    canModerate({
      moderatorMember: mod,
      targetMember: member('t', 10),
      botMember: member('bot', 20),
      guildOwnerId: 'owner',
    }).reason,
    /rol/i,
  );
  assert.match(
    canModerate({
      moderatorMember: mod,
      targetMember: member('t', 5),
      botMember: member('bot', 4),
      guildOwnerId: 'owner',
    }).reason,
    /bot/i,
  );
});

test('isAllowedStaff accepts administrators and managers without configured roles', () => {
  const cfg = { moderatorRoleId: 'R1', adminRoleId: 'R2', ownerId: 'O' };

  const admin = {
    id: 'a',
    roles: { highest: { position: 0 }, cache: new Map() },
    permissions: { has: (flag) => flag === PermissionFlagsBits.Administrator },
  };
  const manager = {
    id: 'm',
    roles: { highest: { position: 0 }, cache: new Map() },
    permissions: { has: (flag) => flag === PermissionFlagsBits.ManageGuild },
  };
  const plain = {
    id: 'p',
    roles: { highest: { position: 0 }, cache: new Map() },
    permissions: { has: () => false },
  };

  assert.equal(isAllowedStaff(admin, cfg), true);
  assert.equal(isAllowedStaff(manager, cfg), true);
  assert.equal(isAllowedStaff(plain, cfg), false);
  assert.equal(isAllowedStaff(member('x', 0, ['R1']), cfg), true);
});

test('isStaff falls back to raw role ids when cache is unavailable', () => {
  const raw = { id: 'r', roles: { highest: { position: 0 } }, _roles: ['R1'] };
  assert.equal(isStaff(raw, { moderatorRoleId: 'R1' }), true);
  assert.equal(
    isStaff(
      { id: 'r', roles: { highest: { position: 0 } }, _roles: [] },
      { moderatorRoleId: 'R1' },
    ),
    false,
  );
});
