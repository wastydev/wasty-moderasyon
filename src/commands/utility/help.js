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

export const data = new SlashCommandBuilder()
  .setName('help')
  .setDescription('Tüm komutları listeler veya belirli bir komutun detayını gösterir.')
  .addStringOption((option) =>
    option
      .setName('command')
      .setDescription('Detayını görmek istediğiniz komut')
      .setRequired(false)
      .setAutocomplete(true)
  );

export const cooldown = 3;
export const category = 'Utility';
export const devOnly = false;
export const userPermissions = [];
export const botPermissions = [];

/**
 * Autocomplete handler for the "command" option.
 * @param {import('discord.js').AutocompleteInteraction} interaction
 * @returns {Promise<void>}
 */
export async function autocomplete(interaction) {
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
 * @param {import('discord.js').ChatInputCommandInteraction} interaction
 * @returns {Promise<void>}
 */
export async function execute(interaction) {
  const requested = interaction.options.getString('command');

  if (requested) {
    await sendCommandDetail(interaction, requested);
    return;
  }

  await sendCommandOverview(interaction);
}

/**
 * Sends an embed listing every registered command grouped by category.
 * @param {import('discord.js').ChatInputCommandInteraction} interaction
 * @returns {Promise<void>}
 */
async function sendCommandOverview(interaction) {
  await interaction.deferReply();

  const grouped = new Map();
  for (const command of commands.values()) {
    const categoryName = command.category || 'Diğer';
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
    '📚 Komut Listesi',
    `Şu anda **${commands.size}** komutum var. Detay için \`/help command:<ad>\` kullanın.`,
    {
      fields,
      footer: `İsteyen: ${interaction.user.tag}`,
    }
  );

  await interaction.editReply({ embeds: [embed] });
}

/**
 * Sends an embed with detailed metadata about a single command.
 * @param {import('discord.js').ChatInputCommandInteraction} interaction
 * @param {string} requested - Command name
 * @returns {Promise<void>}
 */
async function sendCommandDetail(interaction, requested) {
  await interaction.deferReply({ ephemeral: true });

  const command = commands.get(requested.toLowerCase());

  if (!command) {
    const embed = warn(
      'Komut Bulunamadı',
      `\`/${requested}\` adında bir komutum yok. Tüm liste için \`/help\` kullanın.`
    );
    await interaction.editReply({ embeds: [embed] });
    return;
  }

  const { data, cooldown, category, devOnly, userPermissions, botPermissions } = command;

  const fields = [
    { name: '📂 Kategori', value: String(category || 'Diğer'), inline: true },
    { name: '⏳ Bekleme', value: `${cooldown ?? 3}s`, inline: true },
  ];

  const userPerms = userPermissions?.length > 0 ? userPermissions.join(', ') : 'Yok';
  const botPerms = botPermissions?.length > 0 ? botPermissions.join(', ') : 'Yok';
  fields.push({ name: '👤 Gerekli İzinler', value: userPerms, inline: false });
  fields.push({ name: '🤖 Bot İzinleri', value: botPerms, inline: false });

  if (devOnly) {
    fields.push({ name: '🔒 Erişim', value: 'Geliştirici (bot sahibi)', inline: false });
  }

  const embed = success(`/${data.name}`, data.description, {
    fields,
    footer: `İsteyen: ${interaction.user.tag}`,
  });

  await interaction.editReply({ embeds: [embed] });
}
