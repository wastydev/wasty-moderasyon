/**
 * @file tests/moderation-flow.test.js
 * @description Integration test for executePunishment ordering: the target
 * must receive the DM before the ban/kick action removes the shared guild.
 */

import './setup.js';
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { initDatabase, closeDatabase } from '../src/database/db.js';
import { migrate } from '../src/database/migrate.js';
import { executePunishment } from '../src/utils/moderation.js';

const dir = mkdtempSync(join(tmpdir(), 'modflow-'));

before(() => {
  initDatabase(join(dir, 'test.db'));
  migrate();
});

after(() => {
  closeDatabase();
  rmSync(dir, { recursive: true, force: true });
});

function makeMember(id, position) {
  return {
    id,
    roles: { highest: { position }, cache: new Map() },
    permissions: { has: () => false },
  };
}

test('DM is sent before the ban action', async () => {
  const calls = [];

  const target = makeMember('target', 5);
  target.user = {
    id: 'target',
    send: async () => {
      calls.push('dm');
    },
  };

  const guild = {
    id: 'g',
    ownerId: 'owner',
    members: {
      me: makeMember('bot', 20),
      ban: async () => {
        calls.push('ban');
      },
      unban: async () => {},
    },
  };

  const interaction = {
    guild,
    member: makeMember('mod', 10),
    user: { id: 'mod' },
    client: { channels: { cache: new Map() } },
    deferred: true,
    replied: false,
    editReply: async () => {},
  };

  const result = await executePunishment(interaction, {
    type: 'ban',
    target,
    reason: 'test',
    notify: true,
  });

  assert.ok(result.caseId);
  assert.deepEqual(calls.slice(0, 2), ['dm', 'ban']);
});

test('softban honours an explicit zero delete-days value', async () => {
  let banOptions = null;

  const target = makeMember('target2', 5);
  target.user = { id: 'target2', send: async () => {} };

  const guild = {
    id: 'g',
    ownerId: 'owner',
    members: {
      me: makeMember('bot', 20),
      ban: async (_id, options) => {
        banOptions = options;
      },
      unban: async () => {},
    },
  };

  const interaction = {
    guild,
    member: makeMember('mod', 10),
    user: { id: 'mod' },
    client: { channels: { cache: new Map() } },
    deferred: true,
    replied: false,
    editReply: async () => {},
  };

  await executePunishment(interaction, {
    type: 'softban',
    target,
    reason: 'test',
    deleteSeconds: 0,
    notify: false,
  });

  assert.equal(banOptions.deleteMessageSeconds, 0);
});
