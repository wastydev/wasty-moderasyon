/**
 * @file tests/helpers/fakeInteraction.js
 * @description Shared interaction test double for Moderasyon command tests.
 */

let seq = 0;

/**
 * Creates a fake interaction recording every reply channel.
 * @param {object} [input]
 * @returns {object}
 */
export function makeInteraction({
  type = 'command',
  commandName = '',
  customId = '',
  userId = 'user1',
  username = 'User',
  tag = 'User#0001',
  guildId = '123456789012345678',
  options = {},
  member = null,
  client = null,
} = {}) {
  const calls = { replies: [], updates: [], defers: [], edits: [], follows: [], choices: [] };
  const flags = { replied: false, deferred: false };

  const defaultMember = {
    id: userId,
    permissions: { has: () => true },
    roles: { highest: { position: 50 }, cache: new Map() },
  };

  return {
    id: `int-${++seq}`,
    commandName,
    customId,
    guildId,
    user: { id: userId, username, tag },
    member: member ?? defaultMember,
    client: client ?? { channels: { cache: new Map() }, user: { id: 'bot1', tag: 'Bot#0001' } },
    guild: {
      id: guildId,
      ownerId: 'owner1',
      members: {
        me: {
          id: 'bot1',
          permissions: { has: () => true },
          roles: { highest: { position: 100 }, cache: new Map() },
        },
        cache: new Map(),
      },
      bans: { fetch: async () => new Map() },
    },
    inGuild: () => true,
    get replied() {
      return flags.replied;
    },
    set replied(value) {
      flags.replied = value;
    },
    get deferred() {
      return flags.deferred;
    },
    set deferred(value) {
      flags.deferred = value;
    },
    options: {
      getSubcommand: () => options.subcommand ?? '',
      getString: (name) => options.strings?.[name] ?? null,
      getInteger: (name) => options.integers?.[name] ?? null,
      getUser: (name) => options.users?.[name] ?? null,
      getMember: (name) => options.members?.[name] ?? null,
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
    async respond(choices) {
      calls.choices.push(choices);
    },
    isChatInputCommand: () => type === 'command',
    isAutocomplete: () => type === 'autocomplete',
    isButton: () => type === 'button',
    isStringSelectMenu: () => type === 'selectMenu',
    isModalSubmit: () => type === 'modal',
    calls,
  };
}

/**
 * @param {object} payload
 * @param {number} [index=0]
 * @returns {object|undefined}
 */
export function embedOf(payload, index = 0) {
  const embed = payload?.embeds?.[index];
  return embed && typeof embed.toJSON === 'function' ? embed.toJSON() : embed;
}

/**
 * @param {object} payload
 * @param {number} [index=0]
 * @returns {string}
 */
export function embedText(payload, index = 0) {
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
