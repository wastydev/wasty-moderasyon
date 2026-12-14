/**
 * @file src/commands/utility/ping.js
 * @description /ping slash command implementation.
 * Displays WebSocket heartbeat latency, roundtrip interaction latency,
 * and process uptime in a clean embed.
 */

import { SlashCommandBuilder } from 'discord.js';
import { success } from '../../utils/embedBuilder.js';

/**
 * Command metadata structure. All future commands should follow this pattern.
 * @type {Object}
 */
export const data = new SlashCommandBuilder()
  .setName('ping')
  .setDescription('Check the bot\'s latency and websocket heartbeat.');

/** Command cooldown in seconds */
export const cooldown = 3;

/** Command category for organization and help menus */
export const category = 'Utility';

/** Whether this command is restricted to developers only */
export const devOnly = false;

/** Required user Discord permissions (array of permission strings) */
export const userPermissions = [];

/** Required bot Discord permissions (array of permission strings) */
export const botPermissions = [];

/**
 * Executes the ping command.
 * @param {import('discord.js').ChatInputCommandInteraction} interaction - The interaction object
 * @param {import('discord.js').Client} client - The Discord client instance
 * @returns {Promise<void>}
 */
export async function execute(interaction, client) {
  // Defer reply to ensure we have time to measure roundtrip latency
  await interaction.deferReply();

  // Calculate WebSocket heartbeat latency (-1 until the first heartbeat)
  const wsPing = client.ws.ping;

  // Roundtrip latency: time between the interaction reaching Discord
  // and right now (defer + editReply already happened)
  const roundtrip = Date.now() - interaction.createdTimestamp;

  // Calculate process uptime in a readable format
  const uptimeSeconds = process.uptime();
  const uptimeFormatted = formatUptime(uptimeSeconds);

  const embed = success(
    '🏓 Pong!',
    `Here are the current latency metrics:`,
    {
      fields: [
        {
          name: '💓 WebSocket Heartbeat',
          value: wsPing >= 0 ? `${wsPing}ms` : 'Measuring...',
          inline: true,
        },
        {
          name: '⚡ Roundtrip Latency',
          value: `${roundtrip}ms`,
          inline: true,
        },
        {
          name: '⏱️ Process Uptime',
          value: uptimeFormatted,
          inline: true,
        },
      ],
      footer: `Requested by ${interaction.user.tag}`,
    }
  );

  await interaction.editReply({ embeds: [embed] });
}

/**
 * Formats uptime seconds into a human-readable string.
 * @param {number} seconds - Total seconds of uptime
 * @returns {string} Formatted uptime string (e.g., "1h 23m 45s")
 */
function formatUptime(seconds) {
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  const secs = Math.floor(seconds % 60);

  const parts = [];
  if (hours > 0) parts.push(`${hours}h`);
  if (minutes > 0) parts.push(`${minutes}m`);
  if (secs > 0 || parts.length === 0) parts.push(`${secs}s`);

  return parts.join(' ');
}