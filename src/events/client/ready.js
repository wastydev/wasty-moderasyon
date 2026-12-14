/**
 * @file src/events/client/ready.js
 * @description ClientReady event handler. Sets presence, validates the
 * moderation configuration and starts the punishment scheduler.
 */

import { ActivityType } from 'discord.js';
import { config } from '../../config/config.js';
import { validateLogConfig } from '../../managers/logManager.js';
import { startScheduler } from '../../managers/punishmentScheduler.js';
import { resolveQuarantineRoleId } from '../../utils/quarantine.js';
import { info, warn } from '../../utils/logger.js';

export const name = 'ready';
export const once = true;

/**
 * @param {import('discord.js').Client} client - The Discord client instance
 * @returns {Promise<void>}
 */
export async function execute(client) {
  info(`Logged in as ${client.user.tag}`, 'READY');
  info(`Serving ${client.guilds.cache.size} guild(s)`, 'READY');

  if (client.guilds.cache.size > 1) {
    warn('Bot birden fazla sunucuda; tek sunucu modu etkin.', 'READY');
  }

  if (!client.guilds.cache.has(config.guildId)) {
    warn(
      `Ana sunucu (GUILD_ID=${config.guildId}) önbellekte yok; komutlar çalışmayabilir.`,
      'READY',
    );
  }

  await validateLogConfig(client, config.channels, config.roles, config.guildId);

  const quarantineRoleId = resolveQuarantineRoleId(config.roles);
  if (config.automod.enabled && config.automod.quarantine && !quarantineRoleId) {
    warn(
      'AUTOMOD_QUARANTINE açık ama QUARANTINE_ROLE_ID/MUTED_ROLE_ID boş; karantina devre dışı.',
      'CONFIG',
    );
  } else if (config.automod.quarantine && !config.roles.quarantine && config.roles.muted) {
    warn(
      'QUARANTINE_ROLE_ID boş; karantina MUTED_ROLE_ID ile çalışıyor. Ayrı karantina rolü önerilir.',
      'CONFIG',
    );
  }

  startScheduler(client);

  try {
    await client.user.setPresence({
      activities: [
        {
          name: 'Moderasyon • /help',
          type: ActivityType.Watching,
        },
      ],
      status: 'online',
    });
    info('Presence set successfully', 'READY');
  } catch (err) {
    warn(`Presence ayarlanamadı: ${err.message}`, 'READY');
  }
}
