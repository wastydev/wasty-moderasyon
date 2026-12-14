/**
 * @file tests/pager.test.js
 * @description Ensures pagination payloads use the clamped page.
 */

import './setup.js';
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { initDatabase, closeDatabase } from '../src/database/db.js';
import { migrate } from '../src/database/migrate.js';
import { createCase } from '../src/managers/caseManager.js';
import { buildModlogsPayload } from '../src/components/pager.js';

const dir = mkdtempSync(join(tmpdir(), 'pagerdb-'));

before(() => {
  initDatabase(join(dir, 'test.db'));
  migrate();
});

after(() => {
  closeDatabase();
  rmSync(dir, { recursive: true, force: true });
});

test('modlogs payload clamps an out-of-range page', () => {
  const guildId = process.env.GUILD_ID;
  for (let i = 0; i < 7; i++) {
    createCase({ guildId, userId: 'pg', moderatorId: 'm', type: 'warn', reason: 'r' });
  }

  const payload = buildModlogsPayload('pg', 99);
  const embed = payload.embeds[0];

  assert.match(embed.data.footer.text, /Sayfa 2\/2/);

  const [prev, next] = payload.components[0].components;
  assert.equal(prev.data.disabled, false);
  assert.equal(next.data.disabled, true);
});
