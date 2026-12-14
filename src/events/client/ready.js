/**
 * @file src/events/client/ready.js
 * @description ClientReady event handler.
 * Logs bot tag, guild count, and sets initial presence when the client is ready.
 */

import { ActivityType } from 'discord.js';
import { info } from '../../utils/logger.js';

/**
 * Event name for the handler system. Use 'once' for single-shot events.
 * @type {string}
 */
export const name = 'ready';

/** Whether this event should be registered as 'once' instead of 'on' */
export const once = true;

/**
 * Executes when the client emits the ready event.
 * @param {import('discord.js').Client} client - The Discord client instance
 * @returns {void}
 */
export async function execute(client) {
  const tag = client.user.tag;
  const guildCount = client.guilds.cache.size;

  info(`Logged in as ${tag}`, 'READY');
  info(`Serving ${guildCount} guild(s)`, 'READY');

  // Set initial presence
  try {
    await client.user.setPresence({
      activities: [
        {
          name: '/ping',
          type: ActivityType.Listening,
        },
      ],
      status: 'online',
    });
    info('Presence set successfully', 'READY');
  } catch (error) {
    console.error('Failed to set presence:', error);
  }
}