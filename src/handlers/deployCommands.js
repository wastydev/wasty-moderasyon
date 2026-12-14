/**
 * @file src/handlers/deployCommands.js
 * @description REST deployment script for slash commands.
 * Supports both guild-specific (development) and global (production) deployment.
 * Run with: npm run deploy
 */

import { REST, Routes } from 'discord.js';
import { config } from '../config/config.js';
import { loadCommands, getCommandData } from './commandHandler.js';
import { info, error } from '../utils/logger.js';

/**
 * Deploys slash commands to Discord.
 * Loads all command modules from src/commands first, then pushes them via REST.
 * If DEV_GUILD_ID is set and NODE_ENV is development, commands are deployed to
 * that guild only (instant). Passing the `--global` flag forces global
 * deployment regardless of environment (may take up to 1 hour to propagate).
 * Run with: npm run deploy (guild) or npm run deploy -- --global
 * @returns {Promise<void>}
 */
async function deploy() {
  // Command modules must be loaded before they can be deployed
  await loadCommands();
  const commands = getCommandData();

  if (commands.length === 0) {
    info('No commands to deploy.', 'DEPLOY');
    return;
  }

  const forceGlobal = process.argv.includes('--global');
  const rest = new REST({ version: '10' }).setToken(config.token);

  try {
    if (config.devGuildId && config.isDev && !forceGlobal) {
      info(`Deploying ${commands.length} command(s) to guild ${config.devGuildId} (development mode)`, 'DEPLOY');
      await rest.put(
        Routes.applicationGuildCommands(config.clientId, config.devGuildId),
        { body: commands }
      );
      info(`Successfully deployed ${commands.length} command(s) to guild ${config.devGuildId}`, 'DEPLOY');
    } else {
      info(`Deploying ${commands.length} command(s) globally${forceGlobal ? ' (--global flag)' : ''}`, 'DEPLOY');
      await rest.put(
        Routes.applicationCommands(config.clientId),
        { body: commands }
      );
      info(`Successfully deployed ${commands.length} command(s) globally`, 'DEPLOY');
    }
  } catch (err) {
    error(`Failed to deploy commands: ${err.message}`, 'DEPLOY');
    console.error(err);
    process.exit(1);
  }
}

deploy().catch((err) => {
  error(`Unexpected deploy error: ${err.message}`, 'DEPLOY');
  console.error(err);
  process.exit(1);
});