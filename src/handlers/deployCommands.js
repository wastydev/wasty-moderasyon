/**
 * @file src/handlers/deployCommands.js
 * @description REST deployment script. Moderation commands are always
 * deployed as guild commands to DEV_GUILD_ID || GUILD_ID (single-server bot).
 * Run with: npm run deploy
 */

import { REST, Routes } from 'discord.js';
import { config } from '../config/config.js';
import { loadCommands, getCommandData } from './commandHandler.js';
import { info, error } from '../utils/logger.js';

/**
 * Deploys slash commands to the main guild.
 * @returns {Promise<void>}
 */
async function deploy() {
  await loadCommands();
  const commands = getCommandData();

  if (commands.length === 0) {
    info('No commands to deploy.', 'DEPLOY');
    return;
  }

  const targetGuild = config.devGuildId || config.guildId;
  if (!targetGuild) {
    error('Deploy hedefi yok: GUILD_ID tanımlı değil.', 'DEPLOY');
    process.exit(1);
  }

  const rest = new REST({ version: '10' }).setToken(config.token);

  try {
    info(`Deploying ${commands.length} command(s) to guild ${targetGuild}`, 'DEPLOY');
    await rest.put(Routes.applicationGuildCommands(config.clientId, targetGuild), {
      body: commands,
    });
    info(`Successfully deployed ${commands.length} command(s) to guild ${targetGuild}`, 'DEPLOY');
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
