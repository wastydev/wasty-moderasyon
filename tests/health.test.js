/**
 * @file tests/health.test.js
 * @description /health diagnostics: runtime, database, cases, scheduler,
 * log channels and automod summary.
 */

import './setup.js';
import test, { before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { initDatabase, closeDatabase, run } from '../src/database/db.js';
import { migrate, MIGRATION_NAMES } from '../src/database/migrate.js';
import { config } from '../src/config/config.js';
import { createCase } from '../src/managers/caseManager.js';
import {
  isSchedulerRunning,
  startScheduler,
  stopScheduler,
} from '../src/managers/punishmentScheduler.js';
import * as healthCmd from '../src/commands/utility/health.js';
import { makeInteraction, embedOf, embedText } from './helpers/fakeInteraction.js';
import { BRAND } from '../src/utils/embedBuilder.js';

const dir = mkdtempSync(join(tmpdir(), 'health-'));

before(() => {
  initDatabase(join(dir, 'test.db'));
  migrate();
});

beforeEach(() => {
  run('DELETE FROM case_events');
  run('DELETE FROM cases');
});

after(() => {
  stopScheduler();
  closeDatabase();
  rmSync(dir, { recursive: true, force: true });
});

test('/health metadata and scheduler default state', () => {
  assert.equal(healthCmd.data.name, 'health');
  assert.equal(healthCmd.category, 'Utility');
  assert.equal(healthCmd.devOnly, true);
  assert.equal(healthCmd.moderatorOnly, false);
  assert.equal(isSchedulerRunning(), false);
});

test('/health reports runtime, database, case, log and automod fields', async () => {
  createCase({
    guildId: config.guildId,
    userId: 'u1',
    moderatorId: 'm1',
    type: 'warn',
    reason: 'x',
  });
  createCase({
    guildId: config.guildId,
    userId: 'u2',
    moderatorId: 'm1',
    type: 'timeout',
    reason: 'y',
    durationMs: -5000,
  });

  const interaction = makeInteraction();
  await healthCmd.execute(interaction, { ws: { ping: 25 } });

  assert.equal(interaction.calls.defers.length, 1);
  assert.equal(interaction.calls.defers[0].ephemeral, true);
  assert.equal(interaction.calls.edits.length, 1);
  const embed = embedOf(interaction.calls.edits[0]);
  assert.match(embed.title, /Sağlık Raporu/);
  assert.ok(embed.footer.text.endsWith(BRAND));

  const names = embed.fields.map((f) => f.name);
  for (const label of ['Süreç', 'Veritabanı', 'Cezalar', 'Log Kanalları', 'Otomatik Moderasyon']) {
    assert.ok(
      names.some((n) => n.includes(label)),
      `missing field: ${label}`,
    );
  }

  const text = embedText(interaction.calls.edits[0]);
  assert.ok(text.includes(`${MIGRATION_NAMES.length}/${MIGRATION_NAMES.length}`));
  assert.match(text, /25ms/);
  assert.match(text, /Aktif: 2/);
  assert.match(text, /Süresi dolmuş: 1/);
  assert.match(text, /Zamanlayıcı: kapalı/);
  assert.match(text, /Eksik \(6\): modLog/);
  assert.match(text, /Yasaklı kelime: 0/);
});

test('/health handles an empty case table', async () => {
  const interaction = makeInteraction();
  await healthCmd.execute(interaction, {});

  const text = embedText(interaction.calls.edits[0]);
  assert.match(text, /Aktif: 0/);
  assert.match(text, /Süresi dolmuş: 0/);
});

test('/health shows a running scheduler', async () => {
  startScheduler({ guilds: { cache: new Map() } });
  try {
    assert.equal(isSchedulerRunning(), true);
    const interaction = makeInteraction();
    await healthCmd.execute(interaction, {});
    assert.match(embedText(interaction.calls.edits[0]), /Zamanlayıcı: çalışıyor/);
  } finally {
    stopScheduler();
  }
});
