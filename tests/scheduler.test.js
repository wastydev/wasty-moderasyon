/**
 * @file tests/scheduler.test.js
 * @description Unit tests for the punishment expiry mapping and retry safety.
 */

import './setup.js';
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { initDatabase, closeDatabase } from '../src/database/db.js';
import { migrate } from '../src/database/migrate.js';
import { createCase, getCase } from '../src/managers/caseManager.js';
import { resolveExpiryAction, resolveCase } from '../src/managers/punishmentScheduler.js';

const dir = mkdtempSync(join(tmpdir(), 'scheduler-'));

before(() => {
  initDatabase(join(dir, 'test.db'));
  migrate();
});

after(() => {
  closeDatabase();
  rmSync(dir, { recursive: true, force: true });
});

test('case type maps to expiry action', () => {
  assert.equal(resolveExpiryAction('ban'), 'unban');
  assert.equal(resolveExpiryAction('tempban'), 'unban');
  assert.equal(resolveExpiryAction('softban'), 'unban');
  assert.equal(resolveExpiryAction('timeout'), 'timeout');
  assert.equal(resolveExpiryAction('mute'), 'mute');
  assert.equal(resolveExpiryAction('warn'), null);
  assert.equal(resolveExpiryAction('automod'), null);
});

/** Runs a scheduler call without printing its expected error/warn lines. */
async function withoutLogs(fn) {
  const original = console.log;
  console.log = () => {};
  try {
    return await fn();
  } finally {
    console.log = original;
  }
}

test('a failed expiry action keeps the case active for the next sweep', async () => {
  const row = createCase({
    guildId: 'g',
    userId: 'u',
    moderatorId: 'm',
    type: 'tempban',
    durationMs: 1000,
  });

  let fail = true;
  let unbanCalls = 0;
  const guild = {
    members: {
      unban: async () => {
        unbanCalls += 1;
        if (fail) {
          const err = new Error('temporary network error');
          err.code = 'ECONNRESET';
          throw err;
        }
      },
    },
  };
  const client = {
    guilds: { cache: new Map([['g', guild]]) },
    channels: { cache: new Map() },
    user: { tag: 'bot#0001' },
  };

  await withoutLogs(() => resolveCase(client, row));
  assert.equal(getCase(row.id).active, 1);

  fail = false;
  await withoutLogs(() => resolveCase(client, row));
  assert.equal(getCase(row.id).active, 0);
  assert.equal(unbanCalls, 2);
});
