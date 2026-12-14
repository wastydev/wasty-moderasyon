/**
 * @file src/handlers/eventHandler.js
 * @description Dynamic recursive loader for Discord client events.
 * Supports both 'once' and 'on' event registration.
 */

import { readdirSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath, pathToFileURL } from 'url';
import { info, error } from '../utils/logger.js';

// Resolve src/ relative to this file so paths work regardless of process CWD
const srcDir = join(dirname(fileURLToPath(import.meta.url)), '..');

/**
 * Recursively loads all event files from the given directory and registers them
 * on the Discord client. Waits for every dynamic import to settle before resolving.
 * @param {import('discord.js').Client} client - The Discord client instance
 * @param {string} [dir] - The directory path to scan for events (defaults to src/events)
 * @returns {Promise<void>}
 */
export async function loadEvents(client, dir = join(srcDir, 'events')) {
  const entries = readdirSync(dir, { withFileTypes: true });
  const loaders = [];

  for (const entry of entries) {
    const fullPath = join(dir, entry.name);

    if (entry.isDirectory()) {
      loaders.push(loadEvents(client, fullPath));
    } else if (entry.isFile() && entry.name.endsWith('.js')) {
      loaders.push(
        import(pathToFileURL(fullPath).href)
          .then((module) => {
            const { name, once, execute } = module;

            if (name && execute) {
              if (once) {
                client.once(name, (...args) => execute(...args, client));
                info(`Loaded once event: ${name}`, 'EVENT_HANDLER');
              } else {
                client.on(name, (...args) => execute(...args, client));
                info(`Loaded event: ${name}`, 'EVENT_HANDLER');
              }
            } else {
              error(`Event file ${fullPath} does not export 'name' or 'execute'`, 'EVENT_HANDLER');
            }
          })
          .catch((err) => {
            error(`Failed to load event ${fullPath}: ${err.message}`, 'EVENT_HANDLER');
          }),
      );
    }
  }

  await Promise.all(loaders);
}
