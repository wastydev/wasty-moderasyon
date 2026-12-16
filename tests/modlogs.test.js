/**
 * @file tests/modlogs.test.js
 * @description /modlogs filters by type, moderator and status, and the pager
 * keeps those filters in its customIds.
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
import { createCase, deactivateWarn, getCases } from '../src/managers/caseManager.js';
import { buildModlogsPayload } from '../src/components/pager.js';
import * as pager from '../src/components/pager.js';
import * as modlogsCmd from '../src/commands/moderation/modlogs.js';
import { makeInteraction, embedOf } from './helpers/fakeInteraction.js';
import { BRAND } from '../src/utils/embedBuilder.js';

const dir = mkdtempSync(join(tmpdir(), 'modlogs-'));
const guildId = config.guildId;
let warn2;

before(() => {
  initDatabase(join(dir, 'test.db'));
  migrate();
});

beforeEach(() => {
  run('DELETE FROM case_events');
  run('DELETE FROM cases');
  createCase({ guildId, userId: 'u1', moderatorId: 'm1', type: 'warn', reason: 'w1' });
  createCase({ guildId, userId: 'u1', moderatorId: 'm2', type: 'ban', reason: 'b1' });
  warn2 = createCase({ guildId, userId: 'u1', moderatorId: 'm2', type: 'warn', reason: 'w2' });
  deactivateWarn(warn2.id);
});

after(() => {
  closeDatabase();
  rmSync(dir, { recursive: true, force: true });
});

test('getCases filters by type, moderator and status', () => {
  assert.equal(getCases({ guildId, userId: 'u1', type: 'warn' }).total, 2);
  assert.equal(getCases({ guildId, userId: 'u1', moderatorId: 'm2' }).total, 2);
  assert.equal(getCases({ guildId, userId: 'u1', status: 'active' }).total, 2);
  assert.equal(getCases({ guildId, userId: 'u1', status: 'closed' }).total, 1);

  const combo = getCases({
    guildId,
    userId: 'u1',
    type: 'warn',
    moderatorId: 'm2',
    status: 'closed',
  });
  assert.equal(combo.total, 1);
  assert.equal(combo.rows[0].id, warn2.id);
});

test('buildModlogsPayload keeps filters in pager customIds', () => {
  const payload = buildModlogsPayload('u1', 1, { type: 'warn', moderatorId: 'm2' });
  const embed = payload.embeds[0].toJSON();

  assert.match(embed.footer.text, /Toplam 1 kayıt/);
  assert.match(embed.footer.text, /• Moderasyon$/);
  assert.match(embed.description, /w2/);

  const [prev, next] = payload.components[0].components;
  assert.equal(prev.data.custom_id, 'pager:modlogs:u1:0:warn:m2:-');
  assert.equal(next.data.custom_id, 'pager:modlogs:u1:2:warn:m2:-');

  const plain = buildModlogsPayload('u1', 1);
  assert.equal(plain.components[0].components[0].data.custom_id, 'pager:modlogs:u1:0:-:-:-');
});

test('pager execute applies filters encoded in the customId', async () => {
  const interaction = makeInteraction({
    type: 'button',
    customId: 'pager:modlogs:u1:1:warn:m2:-',
  });
  await pager.execute(interaction, {});

  assert.equal(interaction.calls.updates.length, 1);
  const embed = embedOf(interaction.calls.updates[0]);
  assert.match(embed.footer.text, /Toplam 1 kayıt/);
  assert.match(embed.description, /w2/);
  assert.doesNotMatch(embed.description, /w1/);
});

test('/modlogs command passes filter options to the pager payload', async () => {
  const interaction = makeInteraction({
    options: {
      users: { user: { id: 'u1', tag: 'U1#0001' } },
      strings: { type: 'warn' },
      integers: { page: 1 },
    },
  });
  await modlogsCmd.execute(interaction, {});

  assert.equal(interaction.calls.defers.length, 1);
  const edit = interaction.calls.edits[0];
  const embed = embedOf(edit);
  assert.match(embed.footer.text, /Toplam 2 kayıt/);
  assert.ok(embed.footer.text.endsWith(BRAND));
  assert.equal(edit.components[0].components[0].data.custom_id, 'pager:modlogs:u1:0:warn:-:-');
});
