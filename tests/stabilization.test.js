/**
 * @file tests/stabilization.test.js
 * @description Interaction router, pager and embed safety edge cases.
 */

import './setup.js';
import test from 'node:test';
import assert from 'node:assert/strict';

import { config } from '../src/config/config.js';
import { commands } from '../src/handlers/commandHandler.js';
import { buttons } from '../src/handlers/componentHandler.js';
import * as interactionCreate from '../src/events/interaction/interactionCreate.js';
import { deferEphemeral, respond } from '../src/utils/respond.js';
import { BRAND } from '../src/utils/embedBuilder.js';
import * as pager from '../src/components/pager.js';
import { punishmentEmbed } from '../src/utils/moderation.js';

let seq = 0;

function makeInteraction({
  type = 'command',
  commandName = '',
  customId = '',
  userId = 'user1',
  guildId = config.guildId,
  options = {},
} = {}) {
  const calls = { replies: [], updates: [], defers: [], edits: [], follows: [] };
  const flags = { replied: false, deferred: false };
  const interaction = {
    id: `int-${++seq}`,
    commandName,
    customId,
    guildId,
    user: { id: userId, username: 'User', tag: 'User#0001' },
    member: { id: userId, permissions: { has: () => true }, roles: { cache: new Map() } },
    guild: {
      id: guildId,
      members: { me: { permissions: { has: () => true } } },
      bans: { fetch: async () => new Map() },
    },
    inGuild: () => true,
    get replied() {
      return flags.replied;
    },
    set replied(v) {
      flags.replied = v;
    },
    get deferred() {
      return flags.deferred;
    },
    set deferred(v) {
      flags.deferred = v;
    },
    options: {
      getString: (name) => options.strings?.[name] ?? null,
      getInteger: (name) => options.integers?.[name] ?? null,
    },
    async reply(payload) {
      flags.replied = true;
      calls.replies.push(payload);
      return { id: 'r' };
    },
    async deferReply(payload) {
      flags.deferred = true;
      calls.defers.push(payload);
    },
    async editReply(payload) {
      calls.edits.push(payload);
      return { id: 'e' };
    },
    async followUp(payload) {
      calls.follows.push(payload);
      return { id: 'f' };
    },
    async update(payload) {
      flags.replied = true;
      calls.updates.push(payload);
      return { id: 'u' };
    },
    isChatInputCommand: () => type === 'command',
    isAutocomplete: () => type === 'autocomplete',
    isButton: () => type === 'button',
    isStringSelectMenu: () => false,
    isModalSubmit: () => false,
    calls,
  };
  return interaction;
}

function embedOf(payload, index = 0) {
  const embed = payload?.embeds?.[index];
  return embed && typeof embed.toJSON === 'function' ? embed.toJSON() : embed;
}

function embedText(payload, index = 0) {
  const embed = embedOf(payload, index);
  if (!embed) return '';
  return [
    embed.title,
    embed.description,
    embed.footer?.text,
    ...(embed.fields || []).flatMap((f) => [f.name, f.value]),
  ]
    .filter(Boolean)
    .join('\n');
}

test('respond: taze etkileşimde reply, deferred’da editReply, yanıtlanmışta followUp kullanır', async () => {
  const fresh = makeInteraction();
  await respond(fresh, { content: 'x' });
  assert.equal(fresh.calls.replies.length, 1);
  assert.equal(fresh.calls.replies[0].ephemeral, true);

  const deferred = makeInteraction();
  assert.equal(await deferEphemeral(deferred), true);
  assert.equal(await deferEphemeral(deferred), false);
  await respond(deferred, { content: 'y' });
  assert.equal(deferred.calls.defers.length, 1);
  assert.equal(deferred.calls.edits.length, 1);
  assert.equal('ephemeral' in deferred.calls.edits[0], false);

  const replied = makeInteraction();
  replied.replied = true;
  await respond(replied, { content: 'z' });
  assert.equal(replied.calls.follows.length, 1);
  assert.equal(replied.calls.follows[0].ephemeral, true);
});

test('router: bilinmeyen slash komutu ephemeral uyarı embed’i ile yanıtlanır', async () => {
  commands.clear();
  const interaction = makeInteraction({ commandName: 'eski-komut' });
  await interactionCreate.execute(interaction, {});

  assert.equal(interaction.calls.replies.length, 1);
  assert.equal(interaction.calls.replies[0].ephemeral, true);
  const embed = embedOf(interaction.calls.replies[0]);
  assert.equal(embed.title, 'Bilinmeyen Komut');
  assert.ok(embed.footer.text.endsWith(BRAND));
});

test('router: deferred komut hatası editReply ile hata embed’i döner', async () => {
  commands.clear();
  commands.set('patlayan', {
    data: { name: 'patlayan' },
    cooldown: 0,
    execute: async (interaction) => {
      await interaction.deferReply({ ephemeral: true });
      throw new Error('gizli detay');
    },
  });
  const interaction = makeInteraction({ commandName: 'patlayan' });
  await interactionCreate.execute(interaction, {});

  assert.equal(interaction.calls.defers.length, 1);
  assert.equal(interaction.calls.edits.length, 1);
  assert.equal(interaction.calls.follows.length, 0);
  const embed = embedOf(interaction.calls.edits[0]);
  assert.equal(embed.title, 'Komut Hatası');
  assert.doesNotMatch(embedText(interaction.calls.edits[0]), /gizli detay/);
});

test('router: yanıtlanmış komut hatası followUp ile hata embed’i döner', async () => {
  commands.clear();
  commands.set('yanitlayan', {
    data: { name: 'yanitlayan' },
    cooldown: 0,
    execute: async (interaction) => {
      await interaction.reply({ content: 'ilk yanıt' });
      throw new Error('sonradan hata');
    },
  });
  const interaction = makeInteraction({ commandName: 'yanitlayan' });
  await interactionCreate.execute(interaction, {});

  assert.equal(interaction.calls.replies.length, 1);
  assert.equal(interaction.calls.follows.length, 1);
  assert.equal(embedOf(interaction.calls.follows[0]).title, 'Komut Hatası');
});

test('router: bilinmeyen buton ve hata veren buton handler’ı embed ile yanıtlanır', async () => {
  buttons.clear();
  const unknown = makeInteraction({ type: 'button', customId: 'yok:1' });
  await interactionCreate.execute(unknown, {});
  assert.equal(unknown.calls.replies.length, 1);
  assert.equal(embedOf(unknown.calls.replies[0]).title, 'Bilinmeyen Bileşen');
  assert.equal(embedOf(unknown.calls.replies[0]).footer.text, BRAND);

  buttons.set('bozuk:1', {
    execute: async () => {
      throw new Error('handler gizli');
    },
  });
  const broken = makeInteraction({ type: 'button', customId: 'bozuk:1' });
  await interactionCreate.execute(broken, {});
  assert.equal(broken.calls.replies.length, 1);
  assert.equal(embedOf(broken.calls.replies[0]).title, 'Bileşen Hatası');
  assert.doesNotMatch(embedText(broken.calls.replies[0]), /handler gizli/);
});

test('pager: bilinmeyen tür uyarı embed’i döner, sayfa yükleri marka footer’ı taşır', async () => {
  const interaction = makeInteraction({ type: 'button', customId: 'pager:weird:x:1' });
  await pager.execute(interaction, {});
  assert.equal(interaction.calls.replies.length, 1);
  const embed = embedOf(interaction.calls.replies[0]);
  assert.equal(embed.title, 'Bilinmeyen Pager İşlemi');
  assert.ok(embed.footer.text.endsWith(BRAND));

  const payload = pager.buildBanlistPayload([{ user: { tag: 'a#1', id: '1' }, reason: 'r' }], 1);
  const pagerEmbed = payload.embeds[0].toJSON();
  assert.match(pagerEmbed.footer.text, /Sayfa 1\/1 • Toplam 1 ban • Moderasyon/);
});

test('moderation: ceza embed’i uzun sebebi 1024 karaktere kısaltır ve marka footer’ı ekler', () => {
  const embed = punishmentEmbed({
    type: 'ban',
    userId: 'u1',
    moderatorId: 'm1',
    reason: 'x'.repeat(2000),
    durationMs: null,
    caseId: 7,
    botTag: 'Bot#0001',
  }).toJSON();

  const reason = embed.fields.find((f) => f.name === 'Sebep');
  assert.equal(reason.value.length, 1024);
  assert.ok(reason.value.endsWith('…'));
  assert.match(embed.footer.text, /^Case #\d+ • Bot#0001 • Moderasyon$/);
});
