/**
 * @file tests/unwarn.test.js
 * @description /unwarn shortcut (newest active warning), hierarchy guard and
 * warn decay counting.
 */

import './setup.js';
import test, { before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { initDatabase, closeDatabase, run } from '../src/database/db.js';
import { migrate } from '../src/database/migrate.js';
import { config } from '../src/config/config.js';
import {
  createCase,
  getCase,
  getCaseEvents,
  countActiveWarns,
} from '../src/managers/caseManager.js';
import * as unwarnCmd from '../src/commands/moderation/unwarn.js';
import { makeInteraction, embedOf, embedText } from './helpers/fakeInteraction.js';
import { BRAND } from '../src/utils/embedBuilder.js';

const dir = mkdtempSync(join(tmpdir(), 'unwarn-'));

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

test('/unwarn metadata and warn decay default', () => {
  assert.equal(unwarnCmd.data.name, 'unwarn');
  assert.equal(unwarnCmd.category, 'Moderation');
  assert.equal(unwarnCmd.moderatorOnly, true);
  assert.equal(unwarnCmd.devOnly, false);
  assert.equal(config.cases.warnDecayDays, 0);
});

test('/unwarn deactivates the newest active warning and records the event', async () => {
  const first = createCase({
    guildId: config.guildId,
    userId: 'u1',
    moderatorId: 'm1',
    type: 'warn',
    reason: 'ilk',
  });
  const second = createCase({
    guildId: config.guildId,
    userId: 'u1',
    moderatorId: 'm1',
    type: 'warn',
    reason: 'ikinci',
  });

  const interaction = makeInteraction({
    options: {
      users: { user: { id: 'u1', tag: 'U1#0001' } },
      strings: { reason: 'yanlış uyarı' },
    },
  });
  await unwarnCmd.execute(interaction, {});

  assert.equal(interaction.calls.defers.length, 1);
  assert.equal(interaction.calls.defers[0].ephemeral, true);
  assert.equal(interaction.calls.edits.length, 1);
  const embed = embedOf(interaction.calls.edits[0]);
  assert.equal(embed.title, 'Uyarı Kaldırıldı');
  assert.equal(embed.color, 0x57f287);
  assert.ok(embed.footer.text.endsWith(BRAND));
  assert.match(embedText(interaction.calls.edits[0]), /Kalan aktif uyarı:\s*\*\*1\*\*/);

  assert.equal(getCase(second.id).active, 0);
  assert.equal(getCase(first.id).active, 1);
  const events = getCaseEvents(second.id);
  assert.equal(events[0].event_type, 'removed');
  assert.equal(events[0].actor_id, 'user1');
  assert.equal(events[0].detail, 'yanlış uyarı');
});

test('/unwarn reports when the user has no active warning', async () => {
  const interaction = makeInteraction({
    options: {
      users: { user: { id: 'u2', tag: 'U2#0001' } },
      strings: { reason: 'x' },
    },
  });
  await unwarnCmd.execute(interaction, {});

  const embed = embedOf(interaction.calls.edits[0]);
  assert.equal(embed.title, 'Aktif Uyarı Yok');
  assert.equal(embed.color, 0xed4245);
});

test('/unwarn refuses targets above the moderator hierarchy', async () => {
  const warn = createCase({
    guildId: config.guildId,
    userId: 'u3',
    moderatorId: 'm1',
    type: 'warn',
    reason: 'x',
  });

  const moderator = {
    id: 'user1',
    permissions: { has: () => true },
    roles: { highest: { position: 10 }, cache: new Map() },
  };
  const targetMember = {
    id: 'u3',
    roles: { highest: { position: 20 }, cache: new Map() },
  };

  const interaction = makeInteraction({
    member: moderator,
    options: {
      users: { user: { id: 'u3', tag: 'U3#0001' } },
      members: { user: targetMember },
      strings: { reason: 'x' },
    },
  });
  await unwarnCmd.execute(interaction, {});

  const embed = embedOf(interaction.calls.edits[0]);
  assert.equal(embed.title, 'İşlem Reddedildi');
  assert.equal(getCase(warn.id).active, 1);
});

test('countActiveWarns excludes warnings older than the decay window', () => {
  const oldWarn = createCase({
    guildId: 'g',
    userId: 'u4',
    moderatorId: 'm1',
    type: 'warn',
    reason: 'eski',
  });
  createCase({
    guildId: 'g',
    userId: 'u4',
    moderatorId: 'm1',
    type: 'warn',
    reason: 'yeni',
  });
  run('UPDATE cases SET created_at = ? WHERE id = ?', [
    Math.floor(Date.now() / 1000) - 8 * 86400,
    oldWarn.id,
  ]);

  assert.equal(countActiveWarns('g', 'u4'), 2);
  assert.equal(countActiveWarns('g', 'u4', 7), 1);
  assert.equal(countActiveWarns('g', 'u4', 0), 2);
});
