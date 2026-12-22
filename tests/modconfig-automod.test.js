/**
 * @file tests/modconfig-automod.test.js
 * @description /modconfig subkomutlarının (badwords / whitelist) davranış,
 * doğrulama ve izin korumasını test eder.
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
import * as modconfigCmd from '../src/commands/moderation/modconfig.js';
import { makeInteraction, embedOf, embedText } from './helpers/fakeInteraction.js';
import { BRAND } from '../src/utils/embedBuilder.js';
import {
  getStoredBadWords,
  getStoredWhitelistChannelIds,
} from '../src/database/guildAutomodSettings.js';

const dir = mkdtempSync(join(tmpdir(), 'modconfig-'));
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

const OWNER_ID = '111111111111111111';

function makeInteractionFor(subcommand, options = {}, overrides = {}) {
  return makeInteraction({
    commandName: 'modconfig',
    userId: OWNER_ID,
    guildId: GUILD,
    options: { subcommand, ...options },
    client: { channels: { cache: new Map() }, user: { id: 'bot1', tag: 'Bot#0001' } },
    ...overrides,
  });
}

test('/modconfig metadata keeps devOnly gating', () => {
  assert.equal(modconfigCmd.data.name, 'modconfig');
  assert.equal(modconfigCmd.devOnly, true);
  assert.equal(modconfigCmd.moderatorOnly, false);
  assert.equal(modconfigCmd.category, 'Moderation');
});

test('/modconfig badwords-add adds a word and reports success', async () => {
  const interaction = makeInteractionFor('badwords-add', {
    strings: { word: 'KüFÜR' },
  });
  await modconfigCmd.execute(interaction, {});

  assert.equal(interaction.calls.edits.length, 1);
  const embed = embedOf(interaction.calls.edits[0]);
  assert.ok(embed.title.includes('Kelime Eklendi'));
  assert.ok(embed.footer.text.endsWith(BRAND));
  assert.ok(getStoredBadWords(GUILD).includes('küfür'));
});

test('/modconfig badwords-add rejects empty/invalid words', async () => {
  const interaction = makeInteractionFor('badwords-add', { strings: { word: '   ' } });
  await modconfigCmd.execute(interaction, {});

  const embed = embedOf(interaction.calls.edits[0]);
  assert.ok(embed.title.includes('Geçersiz Kelime'));
  assert.equal(getStoredBadWords(GUILD), null);
});

test('/modconfig badwords-list shows persisted words', async () => {
  // Seed by adding via the service path
  const interaction = makeInteractionFor('badwords-add', { strings: { word: 'argo' } });
  await modconfigCmd.execute(interaction, {});

  const listing = makeInteractionFor('badwords-list');
  await modconfigCmd.execute(listing, {});
  const text = embedText(listing.calls.edits[0]);
  assert.ok(text.includes('Yasaklı Kelimeler'));
  assert.ok(text.includes('argo'));
});

test('/modconfig badwords-remove removes existing and missing words safely', async () => {
  const add = makeInteractionFor('badwords-add', { strings: { word: 'argo' } });
  await modconfigCmd.execute(add, {});

  const remove = makeInteractionFor('badwords-remove', { strings: { word: 'ARGO' } });
  await modconfigCmd.execute(remove, {});
  const removedEmbed = embedOf(remove.calls.edits[0]);
  assert.ok(removedEmbed.title.includes('Kelime Kaldırıldı'));
  assert.ok(getStoredBadWords(GUILD).includes('argo') === false);

  const missing = makeInteractionFor('badwords-remove', { strings: { word: 'yok' } });
  await modconfigCmd.execute(missing, {});
  const embed = embedOf(missing.calls.edits[0]);
  assert.ok(embed.title.includes('Kelime Listedeydi Değil'));
});

test('/modconfig whitelist-add accepts only valid snowflakes', async () => {
  const valid = makeInteractionFor('whitelist-add', {
    strings: { channel: '111122223333444455' },
  });
  await modconfigCmd.execute(valid, {});
  assert.ok(getStoredWhitelistChannelIds(GUILD).includes('111122223333444455'));

  const invalid = makeInteractionFor('whitelist-add', { strings: { channel: 'bad' } });
  await modconfigCmd.execute(invalid, {});
  const embed = embedOf(invalid.calls.edits[0]);
  assert.ok(embed.title.includes('Eklenemedi'));
  assert.ok(getStoredWhitelistChannelIds(GUILD).includes('111122223333444455'));
});

test('/modconfig whitelist-remove removes existing and missing channels', async () => {
  const add = makeInteractionFor('whitelist-add', {
    strings: { channel: '111122223333444455' },
  });
  await modconfigCmd.execute(add, {});

  const remove = makeInteractionFor('whitelist-remove', {
    strings: { channel: '111122223333444455' },
  });
  await modconfigCmd.execute(remove, {});
  const removedEmbed = embedOf(remove.calls.edits[0]);
  assert.ok(removedEmbed.title.includes('Muafiyet Kaldırıldı'));
  assert.deepEqual(getStoredWhitelistChannelIds(GUILD), []);

  const missing = makeInteractionFor('whitelist-remove', {
    strings: { channel: '111122223333444455' },
  });
  await modconfigCmd.execute(missing, {});
  const embed = embedOf(missing.calls.edits[0]);
  assert.ok(embed.title.includes('Kanal Zaten Muaf Değil'));
});

test('/modconfig whitelist-list shows persisted channels', async () => {
  const add = makeInteractionFor('whitelist-add', {
    strings: { channel: '111122223333444455' },
  });
  await modconfigCmd.execute(add, {});

  const listing = makeInteractionFor('whitelist-list');
  await modconfigCmd.execute(listing, {});
  const text = embedText(listing.calls.edits[0]);
  assert.ok(text.includes('Muaf Kanallar'));
  assert.ok(text.includes('111122223333444455'));
});

test('/modconfig unknown subcommand falls back gracefully', async () => {
  const interaction = makeInteractionFor('bilinmeyen');
  await modconfigCmd.execute(interaction, {});

  const embed = embedOf(interaction.calls.edits[0]);
  assert.ok(embed.title.includes('Moderasyon Yapılandırması'));
});

test('/modconfig write subcommands are owner-gated (devOnly)', () => {
  // Router enforces devOnly before execute is reached; metadata is the gate.
  assert.equal(modconfigCmd.devOnly, true);
  assert.equal(config.ownerId, OWNER_ID);
});
