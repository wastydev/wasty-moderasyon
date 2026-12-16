/**
 * @file src/handlers/commandHandler.js
 * @description Dynamic recursive loader for slash commands.
 * Loads all command files from src/commands and registers them in a Collection.
 */

import { Collection } from 'discord.js';
import { readdirSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath, pathToFileURL } from 'url';
import { info, warn, error } from '../utils/logger.js';
import { resolveDefaultMemberPermissions } from '../utils/permissions.js';

// Resolve src/ relative to this file so paths work regardless of process CWD
const srcDir = join(dirname(fileURLToPath(import.meta.url)), '..');

/**
 * Collection of registered slash commands keyed by command name.
 * @type {Collection<string, Object>}
 */
export const commands = new Collection();

/**
 * Recursively loads all command files from the given directory.
 * Waits for every dynamic import to settle before resolving.
 * @param {string} [dir] - The directory path to scan for commands (defaults to src/commands)
 * @returns {Promise<void>}
 */
export async function loadCommands(dir = join(srcDir, 'commands')) {
  const entries = readdirSync(dir, { withFileTypes: true });
  const loaders = [];

  for (const entry of entries) {
    const fullPath = join(dir, entry.name);

    if (entry.isDirectory()) {
      loaders.push(loadCommands(fullPath));
    } else if (entry.isFile() && entry.name.endsWith('.js')) {
      loaders.push(
        import(pathToFileURL(fullPath).href)
          .then((module) => {
            const command = module.data;

            if (!command || !command.name) {
              error(
                `Command file ${fullPath} does not export a valid 'data' property`,
                'COMMAND_HANDLER',
              );
              return;
            }

            if (typeof module.execute !== 'function') {
              error(
                `Command file ${fullPath} does not export an 'execute' function`,
                'COMMAND_HANDLER',
              );
              return;
            }

            if (commands.has(command.name)) {
              warn(
                `Duplicate command name '${command.name}' from ${fullPath} overrides an existing registration`,
                'COMMAND_HANDLER',
              );
            }

            // Defense in depth: hide commands in the Discord UI from members
            // who would be rejected by the runtime permission gate anyway.
            const defaultPermissions = resolveDefaultMemberPermissions({
              moderatorOnly: module.moderatorOnly,
              userPermissions: module.userPermissions,
            });
            if (
              defaultPermissions !== null &&
              typeof command.setDefaultMemberPermissions === 'function'
            ) {
              command.setDefaultMemberPermissions(defaultPermissions);
            }

            commands.set(command.name, {
              ...module,
              data: command,
            });
            info(`Loaded command: ${command.name}`, 'COMMAND_HANDLER');
          })
          .catch((err) => {
            error(`Failed to load command ${fullPath}: ${err.message}`, 'COMMAND_HANDLER');
          }),
      );
    }
  }

  await Promise.all(loaders);
}

/**
 * Returns all commands as an array of SlashCommandBuilder data objects
 * for REST API deployment.
 * @returns {Array<import('discord.js').SlashCommandBuilder>}
 */
export function getCommandData() {
  const commandData = [];
  for (const command of commands.values()) {
    commandData.push(command.data);
  }
  return commandData;
}
