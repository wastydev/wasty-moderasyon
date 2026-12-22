/**
 * @file tests/automod-settings.test.js
 * @description DB-backed automod ayarlarını (bad words / whitelist kanallar)
 * guild_settings KV store'unda test eder. Migration + servis + fallback.
 */

import './setup.js';
import test, { before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { initDatabase, closeDatabase, run, get } from '../src/database/db.js';
import { migrate, MIGRATION_NAMES } from '../src/database/migrate.js';
import { config } from '../src/config/config.js';
import {
  BAD_WORDS_KEY,
  WHITELIST_CHANNEL_IDS_KEY,
  MAX_BAD_WORDS,
  MAX_BAD_WORD_LENGTH,
  MAX_WHITELIST_CHANNELS,
  normalizeBadWord,
  normalizeChannelId,
  getStoredBadWords,
  getStoredWhitelistChannelIds,
  setStoredBadWords,
  setStoredWhitelistChannelIds,
} from '../src/database/guildAutomodSettings.js';
import {
  getEffectiveBadWords,
  getEffectiveWhitelistChannelIds,
  resolveAutomodSettings,
  addBadWord,
  removeBadWord,
  addWhitelistChannel,
  removeWhitelistChannel,
} from '../src/managers/automodSettings.js';

const dir = mkdtempSync(join(tmpdir(), 'automodsettings-'));
const GUILD = '123456789012345678';

before(() => {
  initDatabase(join(dir, 'test.db'));
  migrate();
});

beforeEach(() => {
  run('DELETE FROM guild_settings');
});

after(() => {
  closeDatabase();
  rmSync(dir, { recursive: true, force: true });
});

test('migration 006-guild-settings-lookup applies and registers', () => {
  const applied = get('SELECT COUNT(*) AS count FROM migrations WHERE name = ?', [
    '006-guild-settings-lookup',
  ]);
  assert.equal(applied.count, 1);
  assert.equal(MIGRATION_NAMES.at(-1), '006-guild-settings-lookup');
  // Table + index should exist after migrate()
  const idx = get(
    "SELECT COUNT(*) AS count FROM sqlite_master WHERE type='index' AND name='idx_guild_settings_lookup'",
  );
  assert.equal(idx.count, 1);
});

test('normalizeBadWord trims and applies Turkish casing', () => {
  assert.equal(normalizeBadWord('  KüFÜR  '), 'küfür');
  assert.equal(normalizeBadWord(''), null);
  assert.equal(normalizeBadWord(null), null);
  assert.equal(normalizeBadWord('x'.repeat(MAX_BAD_WORD_LENGTH + 1)), null);
  assert.equal(normalizeBadWord('x'.repeat(MAX_BAD_WORD_LENGTH)), 'x'.repeat(MAX_BAD_WORD_LENGTH));
});

test('normalizeChannelId validates snowflake', () => {
  assert.equal(normalizeChannelId('123456789012345678'), '123456789012345678');
  assert.equal(normalizeChannelId('not-a-snowflake'), null);
  assert.equal(normalizeChannelId(''), null);
  assert.equal(normalizeChannelId(null), null);
});

test('getStoredBadWords returns null when no override stored (env fallback)', () => {
  assert.equal(getStoredBadWords(GUILD), null);
  assert.equal(getStoredWhitelistChannelIds(GUILD), null);
});

test('setStoredBadWords normalizes, dedupes and persists', () => {
  const words = setStoredBadWords(GUILD, ['  KüFÜR ', 'küfür', 'ARGO', '']);
  assert.deepEqual(words, ['küfür', 'argo']);
  assert.deepEqual(getStoredBadWords(GUILD), ['küfür', 'argo']);
});

test('setStoredWhitelistChannelIds drops invalid IDs and dedupes', () => {
  const ids = setStoredWhitelistChannelIds(GUILD, [
    '123456789012345678',
    'bad',
    '123456789012345678',
  ]);
  assert.deepEqual(ids, ['123456789012345678']);
  assert.deepEqual(getStoredWhitelistChannelIds(GUILD), ['123456789012345678']);
});

test('env fallback kicks in when no DB override exists', () => {
  const effective = getEffectiveBadWords(GUILD);
  assert.deepEqual(effective, config.automod.badWords);
  const whitelist = getEffectiveWhitelistChannelIds(GUILD);
  assert.deepEqual(whitelist, config.automod.whitelistChannelIds);
});

test('resolveAutomodSettings returns both lists', () => {
  const resolved = resolveAutomodSettings(GUILD);
  assert.ok(Array.isArray(resolved.badWords));
  assert.ok(Array.isArray(resolved.whitelistChannelIds));
  assert.deepEqual(resolved.badWords, getEffectiveBadWords(GUILD));
});

test('addBadWord validates, dedupes and persists', () => {
  const first = addBadWord(GUILD, 'YeniKelime');
  assert.equal(first.ok, true);
  assert.equal(first.added, true);
  assert.ok(first.words.includes('yenikelime'));

  const duplicate = addBadWord(GUILD, 'yenikelime');
  assert.equal(duplicate.ok, true);
  assert.equal(duplicate.added, false);

  const invalid = addBadWord(GUILD, '   ');
  assert.equal(invalid.ok, false);
  assert.ok(invalid.error);
});

test('addBadWord rejects at MAX_BAD_WORDS limit', () => {
  const words = [];
  for (let i = 0; i < MAX_BAD_WORDS; i++) {
    words.push(`kelime${i}`);
  }
  setStoredBadWords(GUILD, words);

  const rejected = addBadWord(GUILD, 'newword');
  assert.equal(rejected.ok, false);
  assert.ok(rejected.error.includes(String(MAX_BAD_WORDS)));
});

test('removeBadWord validates and removes only present words', () => {
  setStoredBadWords(GUILD, ['küfür', 'argo']);
  const removed = removeBadWord(GUILD, 'KÜFÜR');
  assert.equal(removed.ok, true);
  assert.equal(removed.removed, true);
  assert.deepEqual(removed.words, ['argo']);

  const missing = removeBadWord(GUILD, 'yok');
  assert.equal(missing.ok, true);
  assert.equal(missing.removed, false);

  const invalid = removeBadWord(GUILD, null);
  assert.equal(invalid.ok, false);
});

test('addWhitelistChannel and removeWhitelistChannel validate snowflake', () => {
  const added = addWhitelistChannel(GUILD, '111122223333444455');
  assert.equal(added.ok, true);
  assert.equal(added.added, true);
  assert.ok(added.whitelist.includes('111122223333444455'));

  const dup = addWhitelistChannel(GUILD, '111122223333444455');
  assert.equal(dup.ok, true);
  assert.equal(dup.added, false);

  const invalid = addWhitelistChannel(GUILD, 'bad');
  assert.equal(invalid.ok, false);
  assert.ok(invalid.error);

  const removed = removeWhitelistChannel(GUILD, '111122223333444455');
  assert.equal(removed.ok, true);
  assert.equal(removed.removed, true);
  assert.deepEqual(removed.whitelist, []);

  const notFound = removeWhitelistChannel(GUILD, '111122223333444455');
  assert.equal(notFound.ok, true);
  assert.equal(notFound.removed, false);
});

test('addWhitelistChannel rejects at MAX_WHITELIST_CHANNELS limit', () => {
  const ids = [];
  for (let i = 0; i < MAX_WHITELIST_CHANNELS; i++) {
    ids.push(String(100000000000000000n + BigInt(i)));
  }
  setStoredWhitelistChannelIds(GUILD, ids);

  const rejected = addWhitelistChannel(GUILD, '999999999999999999');
  assert.equal(rejected.ok, false);
  assert.ok(rejected.error.includes(String(MAX_WHITELIST_CHANNELS)));
});

test('DB override persists across separate reads', () => {
  setStoredBadWords(GUILD, ['kelimeA']);
  assert.deepEqual(getStoredBadWords(GUILD), ['kelimea']);
  setStoredWhitelistChannelIds(GUILD, ['123456789012345678']);
  assert.deepEqual(getStoredWhitelistChannelIds(GUILD), ['123456789012345678']);

  // Cleanup
  run('DELETE FROM guild_settings WHERE guild_id = ? AND key = ?', [GUILD, BAD_WORDS_KEY]);
  run('DELETE FROM guild_settings WHERE guild_id = ? AND key = ?', [
    GUILD,
    WHITELIST_CHANNEL_IDS_KEY,
  ]);
  assert.equal(getStoredBadWords(GUILD), null);
  assert.equal(getStoredWhitelistChannelIds(GUILD), null);
});
