/**
 * @file tests/case-events.test.js
 * @description Case lifecycle timeline: automatic events on create, reason
 * change and close, plus the /case timeline field.
 */

import './setup.js';
import test, { before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { initDatabase, closeDatabase, run } from '../src/database/db.js';
import { migrate } from '../src/database/migrate.js';
import {
  createCase,
  getCase,
  getCaseEvents,
  updateCaseReason,
  deactivateCase,
} from '../src/managers/caseManager.js';
import { config } from '../src/config/config.js';
import * as caseCmd from '../src/commands/moderation/case.js';
import * as warningsCmd from '../src/commands/moderation/warnings.js';
import { makeInteraction, embedOf } from './helpers/fakeInteraction.js';
import { BRAND } from '../src/utils/embedBuilder.js';

const dir = mkdtempSync(join(tmpdir(), 'case-events-'));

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

test('createCase records a created event automatically', () => {
  const row = createCase({
    guildId: 'g',
    userId: 'u1',
    moderatorId: 'm1',
    type: 'warn',
    reason: 'spam',
  });

  const events = getCaseEvents(row.id);
  assert.equal(events.length, 1);
  assert.equal(events[0].event_type, 'created');
  assert.equal(events[0].actor_id, 'm1');
  assert.match(events[0].detail, /spam/);
});

test('updateCaseReason records old and new reason', () => {
  const row = createCase({
    guildId: 'g',
    userId: 'u1',
    moderatorId: 'm1',
    type: 'warn',
    reason: 'eski sebep',
  });

  updateCaseReason(row.id, 'yeni sebep', 'm2');

  assert.equal(getCase(row.id).reason, 'yeni sebep');
  const events = getCaseEvents(row.id);
  assert.equal(events[0].event_type, 'reason_updated');
  assert.equal(events[0].actor_id, 'm2');
  assert.match(events[0].detail, /eski sebep/);
  assert.match(events[0].detail, /yeni sebep/);
});

test('deactivateCase records a closed event and respects the limit order', () => {
  const row = createCase({
    guildId: 'g',
    userId: 'u1',
    moderatorId: 'm1',
    type: 'timeout',
    reason: 'x',
    durationMs: 60000,
  });

  deactivateCase(row.id, { actorId: 'm2', detail: 'Süre doldu' });

  const events = getCaseEvents(row.id);
  assert.equal(events.length, 2);
  assert.equal(events[0].event_type, 'closed');
  assert.equal(events[0].actor_id, 'm2');
  assert.equal(events[0].detail, 'Süre doldu');
  assert.equal(getCaseEvents(row.id, 1).length, 1);
});

test('/case shows the case timeline field with Turkish labels', async () => {
  const row = createCase({
    guildId: 'g',
    userId: 'u1',
    moderatorId: 'm1',
    type: 'warn',
    reason: 'ilk',
  });
  updateCaseReason(row.id, 'düzeltildi', 'm2');

  const interaction = makeInteraction({ options: { integers: { case_id: row.id } } });
  await caseCmd.execute(interaction, {});

  assert.equal(interaction.calls.edits.length, 1);
  const embed = embedOf(interaction.calls.edits[0]);
  assert.ok(embed.footer.text.endsWith(BRAND));
  const timeline = embed.fields.find((f) => f.name.includes('Zaman Çizelgesi'));
  assert.ok(timeline);
  assert.match(timeline.value, /Oluşturuldu/);
  assert.match(timeline.value, /Sebep güncellendi/);
  assert.match(timeline.value, /<@m2>/);
});

test('/warnings remove and clear record removed events', async () => {
  const first = createCase({
    guildId: config.guildId,
    userId: 'u9',
    moderatorId: 'm1',
    type: 'warn',
    reason: 'bir',
  });
  const second = createCase({
    guildId: config.guildId,
    userId: 'u9',
    moderatorId: 'm1',
    type: 'warn',
    reason: 'iki',
  });

  const removeInteraction = makeInteraction({
    options: { subcommand: 'remove', integers: { case_id: first.id } },
  });
  await warningsCmd.execute(removeInteraction, {});
  assert.equal(getCaseEvents(first.id)[0].event_type, 'removed');

  const clearInteraction = makeInteraction({
    options: { subcommand: 'clear', users: { user: { id: 'u9', tag: 'U9#0001' } } },
  });
  await warningsCmd.execute(clearInteraction, {});
  const clearedEvents = getCaseEvents(second.id);
  assert.equal(clearedEvents[0].event_type, 'removed');
  assert.equal(clearedEvents[0].detail, 'Toplu temizleme');
});

test('/case handles legacy cases without events', async () => {
  const row = createCase({
    guildId: 'g',
    userId: 'u1',
    moderatorId: 'm1',
    type: 'warn',
    reason: 'legacy',
  });
  run('DELETE FROM case_events WHERE case_id = ?', [row.id]);

  const interaction = makeInteraction({ options: { integers: { case_id: row.id } } });
  await caseCmd.execute(interaction, {});

  const embed = embedOf(interaction.calls.edits[0]);
  const timeline = embed.fields.find((f) => f.name.includes('Zaman Çizelgesi'));
  assert.equal(timeline.value, '—');
});
