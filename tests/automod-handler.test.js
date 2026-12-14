/**
 * @file tests/automod-handler.test.js
 * @description Integration tests for the automod message handler against a
 * temporary database.
 */

import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { initDatabase, closeDatabase, all } from '../src/database/db.js';
import { migrate } from '../src/database/migrate.js';
import { createAutomod } from '../src/managers/automod.js';

const dir = mkdtempSync(join(tmpdir(), 'automoddb-'));
const config = {
  guildId: 'g',
  ownerId: 'owner',
  roles: { moderator: 'R1', admin: 'R2' },
  channels: {},
  automod: {
    enabled: true,
    whitelistChannelIds: [],
    badWords: ['sev'],
    blockInvites: true,
    blockLinks: false,
    maxMentions: 5,
    spamCount: 5,
    spamWindowSeconds: 5,
    spamTimeoutMinutes: 0,
    accountAgeDays: 0,
    quarantine: false,
    raidJoinThreshold: 0,
    raidJoinWindowSeconds: 60,
  },
  cases: { numberPad: 4 },
};

before(() => {
  initDatabase(join(dir, 'test.db'));
  migrate();
});

after(() => {
  closeDatabase();
  rmSync(dir, { recursive: true, force: true });
});

function makeMessage(overrides = {}) {
  return {
    id: 'msg1',
    guild: { id: 'g', ownerId: 'owner' },
    channel: { id: 'c' },
    channelId: 'c',
    content: 'merhaba sev',
    author: { id: 'u1', bot: false },
    member: { id: 'u1', roles: { highest: { position: 0 }, cache: new Map() } },
    mentions: { users: { size: 0 }, roles: { size: 0 } },
    delete: async () => {},
    ...overrides,
  };
}

test('non-staff bad word is deleted and logged as automod case', async () => {
  const client = { user: { id: 'bot' }, channels: { cache: new Map() } };
  const auto = createAutomod(client, config);

  const res = await auto.inspect(makeMessage(), {});
  assert.equal(res.violated, true);
  assert.ok(res.rules.includes('badword'));

  const rows = all("SELECT * FROM cases WHERE type = 'automod'");
  assert.equal(rows.length, 1);
  assert.equal(rows[0].moderator_id, 'bot');
  assert.equal(auto.consumeDeleted('msg1'), true);
  assert.equal(auto.consumeDeleted('msg1'), false);
});

test('staff member is exempt', async () => {
  const client = { user: { id: 'bot' }, channels: { cache: new Map() } };
  const auto = createAutomod(client, config);

  const staff = makeMessage({
    id: 'msg2',
    author: { id: 'mod', bot: false },
    member: { id: 'mod', roles: { highest: { position: 0 }, cache: new Map([['R1', {}]]) } },
  });

  const res = await auto.inspect(staff, {});
  assert.equal(res.violated, false);
  assert.equal(auto.consumeDeleted('msg2'), false);
});

test('administrator permission is exempt even without staff roles', async () => {
  const client = { user: { id: 'bot' }, channels: { cache: new Map() } };
  const auto = createAutomod(client, config);

  const admin = makeMessage({
    id: 'msg3',
    author: { id: 'adm', bot: false },
    member: {
      id: 'adm',
      roles: { highest: { position: 0 }, cache: new Map() },
      permissions: { has: () => true },
    },
  });

  const res = await auto.inspect(admin, {});
  assert.equal(res.violated, false);
  assert.equal(auto.consumeDeleted('msg3'), false);
});
