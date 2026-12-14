/**
 * @file tests/caseManager.test.js
 * @description Integration tests for the cases schema and case manager
 * against a temporary SQLite database.
 */

import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { initDatabase, closeDatabase } from '../src/database/db.js';
import { migrate } from '../src/database/migrate.js';
import * as cases from '../src/managers/caseManager.js';

const dir = mkdtempSync(join(tmpdir(), 'botdb-'));

before(() => {
  initDatabase(join(dir, 'test.db'));
  migrate();
});

after(() => {
  closeDatabase();
  rmSync(dir, { recursive: true, force: true });
});

test('createCase computes expiry and formatCaseId pads', () => {
  const c = cases.createCase({
    guildId: 'g',
    userId: 'u',
    moderatorId: 'm',
    type: 'timeout',
    reason: 'x',
    durationMs: 60000,
  });
  assert.equal(cases.formatCaseId(c.id), '#0001');
  assert.ok(c.expires_at > Math.floor(Date.now() / 1000));
});

test('warn lifecycle: count, deactivate, escalation count', () => {
  cases.createCase({ guildId: 'g', userId: 'w', moderatorId: 'm', type: 'warn', reason: 'küfür' });
  cases.createCase({ guildId: 'g', userId: 'w', moderatorId: 'm', type: 'warn', reason: 'spam' });
  assert.equal(cases.countActiveWarns('g', 'w'), 2);
  cases.deactivateAllWarns('g', 'w');
  assert.equal(cases.countActiveWarns('g', 'w'), 0);
  cases.createCase({
    guildId: 'g',
    userId: 'w',
    moderatorId: 'm',
    type: 'timeout',
    reason: 'Otomatik eskalasyon (3 uyarı)',
  });
  assert.equal(cases.escalationCount('g', 'w'), 1);
});

test('due cases and manual deactivation', () => {
  const c = cases.createCase({
    guildId: 'g',
    userId: 'd',
    moderatorId: 'm',
    type: 'mute',
    durationMs: 1000,
  });
  assert.ok(cases.getDueCases(Math.floor(Date.now() / 1000) + 5).some((r) => r.id === c.id));
  cases.deactivateActiveCases('g', 'd', ['mute']);
  assert.ok(!cases.getDueCases(Math.floor(Date.now() / 1000) + 5).some((r) => r.id === c.id));
});

test('pagination returns pages', () => {
  for (let i = 0; i < 7; i++) {
    cases.createCase({ guildId: 'g', userId: 'p', moderatorId: 'm', type: 'warn' });
  }
  const page = cases.getCases({ guildId: 'g', userId: 'p', page: 2, limit: 5 });
  assert.equal(page.total, 7);
  assert.equal(page.pages, 2);
  assert.equal(page.rows.length, 2);
});

test('deactivateWarn only affects active warning cases', () => {
  const mute = cases.createCase({
    guildId: 'g',
    userId: 'x',
    moderatorId: 'm',
    type: 'mute',
    durationMs: 60000,
  });
  assert.equal(cases.deactivateWarn(mute.id), false);
  assert.equal(cases.getCase(mute.id).active, 1);

  const warn = cases.createCase({
    guildId: 'g',
    userId: 'x',
    moderatorId: 'm',
    type: 'warn',
    reason: 'test',
  });
  assert.equal(cases.deactivateWarn(warn.id), true);
  assert.equal(cases.getCase(warn.id).active, 0);
  assert.equal(cases.deactivateWarn(warn.id), false);
  assert.equal(cases.deactivateWarn(999999), false);
});

test('hasActiveCases only matches requested active case types', () => {
  const mute = cases.createCase({
    guildId: 'g',
    userId: 'q',
    moderatorId: 'm',
    type: 'mute',
    durationMs: 60000,
  });
  assert.equal(cases.hasActiveCases('g', 'q', ['mute']), true);

  cases.deactivateCase(mute.id);
  assert.equal(cases.hasActiveCases('g', 'q', ['mute']), false);

  cases.createCase({ guildId: 'g', userId: 'q', moderatorId: 'm', type: 'warn', reason: 'test' });
  assert.equal(cases.hasActiveCases('g', 'q', ['mute']), false);
  assert.equal(cases.hasActiveCases('g', 'q', []), false);
});
