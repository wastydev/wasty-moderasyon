/**
 * @file tests/modstats.test.js
 * @description /modstats komutunu test eder: toplanma (moderator / ceza
 * türü / periyot), izin koruması, boş veri davranışı ve embed footer.
 */

import './setup.js';
import test, { before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { initDatabase, closeDatabase, run } from '../src/database/db.js';
import { migrate } from '../src/database/migrate.js';
import { createCase, getCaseStats } from '../src/managers/caseManager.js';
import * as modstatsCmd from '../src/commands/moderation/modstats.js';
import { makeInteraction, embedOf, embedText } from './helpers/fakeInteraction.js';
import { BRAND } from '../src/utils/embedBuilder.js';

const dir = mkdtempSync(join(tmpdir(), 'modstats-'));
const GUILD = '123456789012345678';

before(() => {
  initDatabase(join(dir, 'test.db'));
  migrate();
});

beforeEach(() => {
  run('DELETE FROM case_events');
  run('DELETE FROM cases');
});

after(() => {
  closeDatabase();
  rmSync(dir, { recursive: true, force: true });
});

const STAFF_MEMBER = {
  id: 'mod',
  permissions: { has: () => true },
  roles: { highest: { position: 50 }, cache: new Map() },
};

test('/modstats metadata is staff-only', () => {
  assert.equal(modstatsCmd.data.name, 'modstats');
  assert.equal(modstatsCmd.moderatorOnly, true);
  assert.equal(modstatsCmd.devOnly, false);
  assert.equal(modstatsCmd.category, 'Moderation');
});

test('getCaseStats aggregates by moderator and type (all)', () => {
  createCase({ guildId: GUILD, userId: 'u1', moderatorId: 'm1', type: 'warn', reason: 'x' });
  createCase({ guildId: GUILD, userId: 'u2', moderatorId: 'm1', type: 'ban', reason: 'y' });
  createCase({ guildId: GUILD, userId: 'u3', moderatorId: 'm2', type: 'timeout', reason: 'z' });

  const stats = getCaseStats(GUILD, { period: 'all' });
  assert.equal(stats.total, 3);
  assert.equal(stats.byModerator.m1, 2);
  assert.equal(stats.byModerator.m2, 1);
  assert.equal(stats.byType.warn, 1);
  assert.equal(stats.byType.ban, 1);
  assert.equal(stats.byType.timeout, 1);
});

test('getCaseStats respects 7d/30d period filter', () => {
  const oldCase = createCase({
    guildId: GUILD,
    userId: 'u1',
    moderatorId: 'm1',
    type: 'warn',
    reason: 'eski',
  });
  run('UPDATE cases SET created_at = ? WHERE id = ?', [
    Math.floor(Date.now() / 1000) - 20 * 86400,
    oldCase.id,
  ]);
  createCase({ guildId: GUILD, userId: 'u2', moderatorId: 'm1', type: 'warn', reason: 'yeni' });

  const all = getCaseStats(GUILD, { period: 'all' });
  assert.equal(all.total, 2);

  const last30 = getCaseStats(GUILD, { period: '30d' });
  assert.equal(last30.total, 2);

  const last7 = getCaseStats(GUILD, { period: '7d' });
  assert.equal(last7.total, 1);
  assert.equal(last7.byModerator.m1, 1);
});

test('getCaseStats returns empty structure for unknown guild', () => {
  const stats = getCaseStats('999999999999999999', { period: 'all' });
  assert.equal(stats.total, 0);
  assert.deepEqual(stats.byModerator, {});
  assert.deepEqual(stats.byType, {});
});

test('/modstats rejects invalid period', async () => {
  const interaction = makeInteraction({
    commandName: 'modstats',
    member: STAFF_MEMBER,
    options: { strings: { period: '13y' } },
  });
  await modstatsCmd.execute(interaction, {});

  const embed = embedOf(interaction.calls.edits[0]);
  assert.ok(embed.title.includes('Geçersiz'));
});

test('/modstats rejects invalid moderator id filter', async () => {
  const interaction = makeInteraction({
    commandName: 'modstats',
    member: STAFF_MEMBER,
    options: { strings: { period: 'all', moderator: 'not-a-snowflake' } },
  });
  await modstatsCmd.execute(interaction, {});

  const embed = embedOf(interaction.calls.edits[0]);
  assert.ok(embed.title.includes('Geçersiz'));
});

test('/modstats shows empty state when no cases in period', async () => {
  const interaction = makeInteraction({
    commandName: 'modstats',
    member: STAFF_MEMBER,
    options: { strings: { period: '7d' } },
  });
  await modstatsCmd.execute(interaction, {});

  const text = embedText(interaction.calls.edits[0]);
  assert.ok(text.includes('Bu periyotta kayıtlı ceza bulunmuyor'));
});

test('/modstats aggregates by moderator, type and shows brand footer', async () => {
  createCase({ guildId: GUILD, userId: 'u1', moderatorId: 'm1', type: 'warn', reason: 'x' });
  createCase({ guildId: GUILD, userId: 'u2', moderatorId: 'm2', type: 'ban', reason: 'y' });

  const interaction = makeInteraction({
    commandName: 'modstats',
    member: STAFF_MEMBER,
    options: { strings: { period: 'all' } },
  });
  await modstatsCmd.execute(interaction, {});

  const embed = embedOf(interaction.calls.edits[0]);
  assert.ok(embed.footer.text.endsWith(BRAND));
  assert.ok(embed.title.includes('Moderasyon İstatistikleri'));

  const text = embedText(interaction.calls.edits[0]);
  assert.match(text, /Toplam ceza:\s*\*{0,2}\s*2/);
  assert.ok(text.includes('<@m1>'));
  assert.ok(text.includes('warn'));
});

test('/modstats honours moderator filter', async () => {
  const modA = '111111111111111111';
  const modB = '222222222222222222';
  createCase({ guildId: GUILD, userId: 'u1', moderatorId: modA, type: 'warn', reason: 'x' });
  createCase({ guildId: GUILD, userId: 'u2', moderatorId: modB, type: 'ban', reason: 'y' });

  const interaction = makeInteraction({
    commandName: 'modstats',
    member: STAFF_MEMBER,
    options: { strings: { period: 'all', moderator: modB } },
  });
  await modstatsCmd.execute(interaction, {});

  const text = embedText(interaction.calls.edits[0]);
  assert.match(text, /Toplam ceza:\s*\*{0,2}\s*1/);
  assert.ok(text.includes(`<@${modB}>`));
  assert.ok(text.includes(`<@${modA}>`) === false);
});
