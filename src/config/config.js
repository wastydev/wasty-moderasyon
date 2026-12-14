/**
 * @file src/config/config.js
 * @description Centralized environment variable validation with strict startup checks.
 * Fails fast if required tokens or IDs are missing.
 */

import dotenv from 'dotenv';

// Load environment variables from .env file
dotenv.config();

/**
 * Required environment variables that must be present for the bot to start.
 * @type {string[]}
 */
const REQUIRED_ENV_VARS = ['DISCORD_TOKEN', 'CLIENT_ID'];

/**
 * Validates that all required environment variables are present.
 * Throws an error if any are missing, causing the process to exit.
 */
function validateEnv() {
  const missing = REQUIRED_ENV_VARS.filter((key) => !process.env[key]);

  if (missing.length > 0) {
    console.error(
      `[CONFIG] Missing required environment variables: ${missing.join(', ')}`
    );
    console.error(
      `[CONFIG] Please copy .env.example to .env and fill in the required values.`
    );
    process.exit(1);
  }

  if (process.env.DISCORD_TOKEN.includes('your_bot_token_here')) {
    console.error(`[CONFIG] DISCORD_TOKEN still contains the .env.example placeholder.`);
    console.error(`[CONFIG] Replace it with a real bot token from the Discord Developer Portal.`);
    process.exit(1);
  }
}

/**
 * Validates environment variables on module load.
 * This ensures the bot fails fast if configuration is incomplete.
 */
validateEnv();

// Trim whitespace so stray spaces in .env files cannot break tokens or IDs
for (const key of ['DISCORD_TOKEN', 'CLIENT_ID', 'DEV_GUILD_ID', 'OWNER_ID']) {
  if (typeof process.env[key] === 'string') {
    process.env[key] = process.env[key].trim();
  }
}

/**
 * Configuration object with validated environment variables and defaults.
 * @type {Object}
 */
export const config = {
  /** Discord bot token */
  token: process.env.DISCORD_TOKEN,
  /** Discord application (client) ID */
  clientId: process.env.CLIENT_ID,
  /** Bot owner ID, used for dev-only commands (optional) */
  ownerId: process.env.OWNER_ID || null,
  /** Development guild ID for guild-specific command deployment (optional) */
  devGuildId: process.env.DEV_GUILD_ID || null,
  /** Node environment: 'development' or 'production' */
  nodeEnv: process.env.NODE_ENV || 'development',
  /** Whether the bot is running in development mode */
  isDev: process.env.NODE_ENV !== 'production',
};