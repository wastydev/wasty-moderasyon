/**
 * @file tests/default-permissions.test.js
 * @description Discord-side default member permissions are derived from the
 * command metadata and applied to the slash command data during loading.
 */

import './setup.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { PermissionFlagsBits } from 'discord.js';

import { resolveDefaultMemberPermissions } from '../src/utils/permissions.js';
import { loadCommands, commands } from '../src/handlers/commandHandler.js';

test('command with required user permissions restricts visibility to those bits', () => {
  assert.equal(
    resolveDefaultMemberPermissions({ userPermissions: [PermissionFlagsBits.BanMembers] }),
    PermissionFlagsBits.BanMembers,
  );
});

test('multiple required permissions are combined', () => {
  assert.equal(
    resolveDefaultMemberPermissions({
      userPermissions: [PermissionFlagsBits.BanMembers, PermissionFlagsBits.ManageMessages],
    }),
    PermissionFlagsBits.BanMembers | PermissionFlagsBits.ManageMessages,
  );
});

test('moderator-only command without explicit permissions falls back to ModerateMembers', () => {
  assert.equal(
    resolveDefaultMemberPermissions({ moderatorOnly: true, userPermissions: [] }),
    PermissionFlagsBits.ModerateMembers,
  );
});

test('non-moderator command keeps default Discord visibility', () => {
  assert.equal(resolveDefaultMemberPermissions({ userPermissions: [] }), null);
});

test('loader applies default member permissions to moderation commands', async () => {
  await loadCommands();

  const clear = commands.get('clear')?.data.toJSON();
  assert.equal(clear.default_member_permissions, String(PermissionFlagsBits.ManageMessages));

  const warn = commands.get('warn')?.data.toJSON();
  assert.equal(warn.default_member_permissions, String(PermissionFlagsBits.ModerateMembers));

  const ping = commands.get('ping')?.data.toJSON();
  assert.equal(ping.default_member_permissions, undefined);
});
