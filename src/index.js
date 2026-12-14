/**
 * @file src/index.js
 * @description Main entry point. Client initialization, moderation wiring,
 * graceful shutdown, and global error handlers.
 */

import { Client, GatewayIntentBits, Partials, Collection } from 'discord.js';
import { config } from './config/config.js';
import { loadCommands, commands } from './handlers/commandHandler.js';
import { loadEvents } from './handlers/eventHandler.js';
import { loadComponents } from './handlers/componentLoader.js';
import { initDatabase, closeDatabase } from './database/db.js';
import { migrate } from './database/migrate.js';
import { createAutomod } from './managers/automod.js';
import { stopScheduler } from './managers/punishmentScheduler.js';
import { info, warn, error } from './utils/logger.js';

/**
 * Creates and configures the Discord client with the intents and partials
 * required by moderation logging and automod.
 * @returns {import('discord.js').Client} The configured Discord client instance
 */
function createClient() {
  return new Client({
    intents: [
      GatewayIntentBits.Guilds,
      GatewayIntentBits.GuildMessages,
      GatewayIntentBits.MessageContent,
      GatewayIntentBits.GuildMembers,
      GatewayIntentBits.GuildModeration,
      GatewayIntentBits.GuildVoiceStates,
    ],
    partials: [
      Partials.Message,
      Partials.Channel,
      Partials.User,
      Partials.GuildMember,
    ],
  });
}

/**
 * Initializes the bot: loads commands, components, events and logs in.
 * @param {import('discord.js').Client} client - The Discord client instance
 * @returns {Promise<void>}
 */
async function initialize(client) {
  try {
    // Open SQLite and apply pending migrations before anything else
    initDatabase();
    migrate();

    // Load slash commands (async: waits for all dynamic imports to settle)
    await loadCommands();
    info(`Loaded ${commands.size} command(s)`, 'INIT');

    // Load interactive components (pager buttons)
    await loadComponents();
    info('Components loaded', 'INIT');

    // Automod singleton shared by message events
    client.automod = createAutomod(client, config);

    // Load events (async: waits for all dynamic imports to settle)
    await loadEvents(client);
    info('Events loaded', 'INIT');

    // Login to Discord
    await client.login(config.token);
    info('Bot is logging in...', 'INIT');
  } catch (err) {
    error(`Initialization failed: ${err.message}`, 'INIT');
    console.error(err);
    process.exit(1);
  }
}

/**
 * Handles graceful shutdown on SIGINT/SIGTERM.
 * @param {import('discord.js').Client} client - The Discord client instance
 * @param {string} signal - The signal received
 */
function handleShutdown(client, signal) {
  info(`Received ${signal}. Shutting down gracefully...`, 'SHUTDOWN');
  stopScheduler();
  client.destroy();
  closeDatabase();
  info('Client destroyed and database closed. Exiting...', 'SHUTDOWN');
  process.exit(0);
}

// Create client instance
const client = createClient();

// Attach commands collection to client for access in event handlers
client.commands = commands;

// Initialize the bot
initialize(client).catch((err) => {
  error(`Unhandled initialization error: ${err.message}`, 'INIT');
  process.exit(1);
});

// Global error handlers
process.on('unhandledRejection', (reason, promise) => {
  error(`Unhandled Promise Rejection: ${reason}`, 'PROCESS');
  console.error(reason);
});

process.on('uncaughtException', (err) => {
  error(`Uncaught Exception: ${err.message}`, 'PROCESS');
  console.error(err);
  stopScheduler();
  closeDatabase();
  process.exit(1);
});

client.on('error', (err) => {
  error(`Discord Client Error: ${err.message}`, 'CLIENT');
  console.error(err);
});

client.on('warn', (message) => {
  warn(`Discord Client Warning: ${message}`, 'CLIENT');
});

// Graceful shutdown handlers
process.on('SIGINT', () => handleShutdown(client, 'SIGINT'));
process.on('SIGTERM', () => handleShutdown(client, 'SIGTERM'));
