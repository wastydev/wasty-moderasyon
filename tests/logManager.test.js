/**
 * @file tests/logManager.test.js
 * @description Unit tests for log channel routing and graceful skipping.
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import {
  LOG_CHANNEL_KEYS,
  resolveChannelId,
  sendLog,
  validateLogConfig,
} from '../src/managers/logManager.js';

test('kind maps to the right channel key', () => {
  assert.equal(LOG_CHANNEL_KEYS.punishment, 'modLog');
  assert.equal(LOG_CHANNEL_KEYS.joinLeave, 'joinLeaveLog');
});

test('automod falls back to modLog', () => {
  const channels = { modLog: '111111111111111111', automodLog: null };
  assert.equal(resolveChannelId(channels, 'automod'), '111111111111111111');
  assert.equal(resolveChannelId(channels, 'message'), null);
});

test('missing channel skips without throwing', async () => {
  const client = { channels: { cache: new Map() } };
  const sent = await sendLog(client, { automodLog: null, modLog: null }, 'automod', {});
  assert.equal(sent, false);
});

test('startup report includes unset channels and roles', async () => {
  const modLog = '111111111111111111';
  const guildId = '123456789012345678';
  const client = {
    channels: { cache: new Map([[modLog, { name: 'mod-log' }]]) },
    guilds: { cache: new Map([[guildId, { roles: { cache: new Map() } }]]) },
  };
  const channels = {
    modLog,
    messageLog: null,
    joinLeaveLog: null,
    voiceLog: null,
    serverLog: null,
    automodLog: null,
  };
  const roles = { moderator: null, admin: null, muted: null };

  const { missing } = await validateLogConfig(client, channels, roles, guildId);

  assert.ok(!missing.includes('modLog'));
  assert.ok(missing.includes('messageLog'));
  assert.ok(missing.includes('role:moderator'));
});
