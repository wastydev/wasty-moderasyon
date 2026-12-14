/**
 * @file src/commands/utility/help.js
 * @description /help slash command implementation.
 * Dynamically lists every registered slash command from the live commands
 * Collection, grouped by category, so newly added commands appear
 * automatically without touching this file.
 */

import { SlashCommandBuilder } from 'discord.js';
import { success, warn } from '../../utils/embedBuilder.js';
import { commands } from '../../handlers/commandHandler.js';

/**
 * Command metadata structure. All future commands should follow this pattern.
 * @type {Object}
 */
export const data = new SlashCommandBuilder()
  .setName('help')
  .setDescription('List all available commands or get details about a specific one.')
  .addStringOption((option) =>
    option
      .setName('command')
      .setDescription('Name of a command to see detailed information about')
      .setRequired(false)
      .setAutocomplete(true)
  );

/** Command cooldown in seconds */
export const cooldown = 3;

/** Command category for organization and help menus */
export const category = 'Utility';

/** Whether this command is restricted to developers only */
export const devOnly = false;

/** Required user Discord permissions (array of permission flags) */
export const userPermissions = [];

/** Required bot Discord permissions (array of permission flags) */
export const botPermissions = [];

/**
 * Autocomplete handler for the "command" option.
 * Suggests every registered command name that starts with the typed value.
 * @param {import('discord.js').AutocompleteInteraction} interaction - The interaction object
 * @param {import('discord.js').Client} client - The Discord client instance
 * @returns {Promise<void>}
 */
export async function autocomplete(interaction, client) {
  const focused = interaction.options.getFocused(true);

  if (focused.name !== 'command') {
    return;
  }

  const query = focused.value.toLowerCase();
  const choices = [...commands.keys()]
    .filter((name) => name.startsWith(query))
    .slice(0, 25)
    .map((name) => ({ name: `/${name}`, value: name }));

  await interaction.respond(choices);
}

/**
 * Executes the help command.
 * @param {import('discord.js').ChatInputCommandInteraction} interaction - The interaction object
 * @param {import('discord.js').Client} client - The Discord client instance
 * @returns {Promise<void>}
 */
export async function execute(interaction, client) {
  const requested = interaction.options.getString('command');

  if (requested) {
    await sendCommandDetail(interaction, requested);
    return;
  }

  await sendCommandOverview(interaction);
}

/**
 * Sends an embed listing every registered command grouped by category.
 * Reads from the live commands Collection, so it is always up to date.
 * @param {import('discord.js').ChatInputCommandInteraction} interaction - The interaction object
 * @returns {Promise<void>}
 */
async function sendCommandOverview(interaction) {
  await interaction.deferReply();

  // Group commands by their exported category, in registration order
  const grouped = new Map();
  for (const command of commands.values()) {
    const categoryName = command.category || 'Other';
    if (!grouped.has(categoryName)) {
      grouped.set(categoryName, []);
    }
    grouped.get(categoryName).push(command);
  }

  const fields = [];
  for (const [categoryName, categoryCommands] of grouped.entries()) {
    const lines = categoryCommands.map(
      (cmd) => `**/${cmd.data.name}** — ${cmd.data.description}`
    );
    fields.push({
      name: `📂 ${categoryName} (${categoryCommands.length})`,
      value: lines.join('\n'),
    });
  }

  const embed = success(
    '📚 Command List',
    `I currently have **${commands.size}** command(s). Use \`/help command:<name>\` for details.`,
    {
      fields,
      footer: `Requested by ${interaction.user.tag}`,
    }
  );

  await interaction.editReply({ embeds: [embed] });
}

/**
 * Sends an embed with detailed metadata about a single command.
 * @param {import('discord.js').ChatInputCommandInteraction} interaction - The interaction object
 * @param {string} requested - The command name to look up
 * @returns {Promise<void>}
 */
async function sendCommandDetail(interaction, requested) {
  await interaction.deferReply({ ephemeral: true });

  const command = commands.get(requested.toLowerCase());

  if (!command) {
    const embed = warn(
      'Command Not Found',
      `I don't have a command called \`/${requested}\`. Use \`/help\` to see the full list.`
    );
    await interaction.editReply({ embeds: [embed] });
    return;
  }

  const { data, cooldown, category, devOnly, userPermissions, botPermissions } = command;

  const fields = [
    { name: '📂 Category', value: String(category || 'Other'), inline: true },
    { name: '⏳ Cooldown', value: `${cooldown ?? 3}s`, inline: true },
  ];

  const userPerms = userPermissions?.length > 0 ? userPermissions.join(', ') : 'None';
  const botPerms = botPermissions?.length > 0 ? botPermissions.join(', ') : 'None';
  fields.push({ name: '👤 Required Permissions', value: userPerms, inline: false });
  fields.push({ name: '🤖 Bot Permissions Needed', value: botPerms, inline: false });

  if (devOnly) {
    fields.push({ name: '🔒 Access', value: 'Developer only (bot owner)', inline: false });
  }

  const embed = success(
    `/${data.name}`,
    data.description,
    {
      fields,
      footer: `Requested by ${interaction.user.tag}`,
    }
  );

  await interaction.editReply({ embeds: [embed] });
}
