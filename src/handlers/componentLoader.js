/**
 * @file src/handlers/componentLoader.js
 * @description Dynamic loader for interactive components. Each file in
 * src/components exports { customId, type, execute } and is registered in the
 * matching componentHandler registry.
 */

import { readdirSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath, pathToFileURL } from 'url';
import { registerButton, registerSelectMenu, registerModal } from './componentHandler.js';
import { info, error } from '../utils/logger.js';

const srcDir = join(dirname(fileURLToPath(import.meta.url)), '..');

const REGISTRARS = {
  button: registerButton,
  select: registerSelectMenu,
  modal: registerModal,
};

/**
 * Recursively loads component modules from the given directory.
 * @param {string} [dir] - Directory to scan (defaults to src/components)
 * @returns {Promise<void>}
 */
export async function loadComponents(dir = join(srcDir, 'components')) {
  const entries = readdirSync(dir, { withFileTypes: true });
  const loaders = [];

  for (const entry of entries) {
    const fullPath = join(dir, entry.name);

    if (entry.isDirectory()) {
      loaders.push(loadComponents(fullPath));
      continue;
    }

    if (!entry.isFile() || !entry.name.endsWith('.js')) continue;

    loaders.push(
      import(pathToFileURL(fullPath).href)
        .then((module) => {
          const customId = module.customId;
          const type = module.type;
          const register = REGISTRARS[type];

          if (!customId || !register || typeof module.execute !== 'function') {
            error(
              `Component file ${fullPath} must export customId, a valid type and execute`,
              'COMPONENT_HANDLER',
            );
            return;
          }

          register(customId, module);
          info(`Loaded component: ${type} ${customId}`, 'COMPONENT_HANDLER');
        })
        .catch((err) => {
          error(`Failed to load component ${fullPath}: ${err.message}`, 'COMPONENT_HANDLER');
        }),
    );
  }

  await Promise.all(loaders);
}
