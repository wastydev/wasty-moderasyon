/**
 * @file tests/automod-db-settings.test.js
 * @description DB-backed automod ayarlarının (bad words / whitelist) mesaj
 * pipeline'ında kullanıldığını, restart gerektirmeden canlı etkin olduğunu
 * ve env fallback'ının korunduğunu doğrular.
 */

import './setup.js';
import test, { before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { initDatabase, closeDatabase, run } from '../src/database/db.js';
import { migrate } from '../src/database/migrate.js';
import { createAutomod } from '../src/managers/automod.js';
import {
  addBadWord,
  removeBadWord,
  addWhitelistChannel,
  removeWhitelistChannel,
} from '../src/managers/automodSettings.js';

const dir = mkdtempSync(join(tmpdir(), 'automoddbs-'));

before(() => {
  initDatabase(join(dir, 'test.db'));
  migrate();
});

beforeEach(() => {
  run('DELETE FROM guild_settings');
  run('DELETE FROM case_events');
  run('DELETE FROM cases');
});

after(() => {
  closeDatabase();
  rmSync(dir, { recursive: true, force: true });
});

const GUILD = '123456789012345678';

const config = {
  guildId: GUILD,
  ownerId: 'owner',
  roles: { moderator: 'R1', admin: 'R2' },
  channels: {},
  automod: {
    enabled: true,
    whitelistChannelIds: [],
    badWords: ['sev'],
    blockInvites: false,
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

function makeMessage(overrides = {}) {
  return {
    id: 'msg1',
    guild: { id: GUILD, ownerId: 'owner' },
    channel: { id: 'c1' },
    channelId: 'c1',
    content: 'merhaba',
    author: { id: 'u1', bot: false },
    member: { id: 'u1', roles: { highest: { position: 0 }, cache: new Map() } },
    mentions: { users: { size: 0 }, roles: { size: 0 } },
    delete: async () => {},
    ...overrides,
  };
}

test('automod uses env fallback when no DB override exists', async () => {
  const client = { user: { id: 'bot' }, channels: { cache: new Map() } };
  const auto = createAutomod(client, config);

  const res = await auto.inspect(makeMessage({ content: 'seni çok seviyorum' }));
  assert.equal(res.violated, true);
  assert.ok(res.rules.includes('badword'));
});

test('automod uses DB-backed bad words immediately (no restart)', async () => {
  const client = { user: { id: 'bot' }, channels: { cache: new Map() } };
  const auto = createAutomod(client, config);

  const add = addBadWord(GUILD, 'argo');
  assert.equal(add.ok, true);

  const res = await auto.inspect(makeMessage({ id: 'msg2', content: 'bu tamamen argo' }));
  assert.equal(res.violated, true);
  assert.ok(res.rules.includes('badword'));

  // Removing via the service also applies live
  const removal = removeBadWord(GUILD, 'argo');
  assert.equal(removal.ok, true);
  const second = await auto.inspect(makeMessage({ id: 'msg3', content: 'bu tamamen argo' }));
  assert.equal(second.violated, false);
});

test('automod exempts DB-backed whitelist channels', async () => {
  const client = { user: { id: 'bot' }, channels: { cache: new Map() } };
  const auto = createAutomod(client, config);
  const whitelistChannelId = '111122223333444455';

  addBadWord(GUILD, 'argo');
  const violation = await auto.inspect(
    makeMessage({ id: 'msg4', channelId: 'c1', content: 'argo' }),
  );
  assert.equal(violation.violated, true);

  const added = addWhitelistChannel(GUILD, whitelistChannelId);
  assert.equal(added.ok, true);

  const exempt = await auto.inspect(
    makeMessage({ id: 'msg5', channelId: whitelistChannelId, content: 'argo' }),
  );
  assert.equal(exempt.violated, false);
  assert.equal(exempt.rules.length, 0);

  removeWhitelistChannel(GUILD, whitelistChannelId);
  const again = await auto.inspect(
    makeMessage({ id: 'msg6', channelId: whitelistChannelId, content: 'argo' }),
  );
  assert.equal(again.violated, true);
});
