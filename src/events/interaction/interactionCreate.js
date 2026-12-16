/**
 * @file src/events/interaction/interactionCreate.js
 * @description Unified interaction router for Slash Commands, Autocomplete,
 * Buttons, Select Menus, and Modals with permission checks, cooldowns,
 * and try/catch error boundaries.
 */

import { Collection } from 'discord.js';
import { info, warn, error } from '../../utils/logger.js';
import { error as errorEmbed, warn as warnEmbed } from '../../utils/embedBuilder.js';
import { respond } from '../../utils/respond.js';
import { config } from '../../config/config.js';
import { commands } from '../../handlers/commandHandler.js';
import { buttons, selectMenus, modals, resolveHandler } from '../../handlers/componentHandler.js';
import { isAllowedStaff } from '../../utils/permissions.js';

const cooldowns = new Collection();
const DEFAULT_COOLDOWN = 3;

function checkCooldown(commandName, userId, cooldownSeconds) {
  if (!cooldowns.has(commandName)) {
    cooldowns.set(commandName, new Collection());
  }

  const now = Date.now();
  const timestamps = cooldowns.get(commandName);
  const cooldownAmount = cooldownSeconds * 1000;

  if (timestamps.has(userId)) {
    const expirationTime = timestamps.get(userId);
    if (now < expirationTime) {
      return (expirationTime - now) / 1000;
    }
  }

  // Store the expiration time so the cleanup interval can safely
  // remove entries without cutting long cooldowns short
  timestamps.set(userId, now + cooldownAmount);
  return null;
}

// Periodically remove expired cooldown entries to prevent memory leaks.
// unref() keeps dry-runs/tests from hanging on this interval.
const cleanupInterval = setInterval(() => {
  const now = Date.now();
  for (const [commandName, timestamps] of cooldowns.entries()) {
    for (const [userId, expiration] of timestamps.entries()) {
      if (expiration <= now) {
        timestamps.delete(userId);
      }
    }
    if (timestamps.size === 0) {
      cooldowns.delete(commandName);
    }
  }
}, 60000);
if (typeof cleanupInterval.unref === 'function') cleanupInterval.unref();

export const name = 'interactionCreate';
export const once = false;

async function sendComponentError(interaction, err, logLabel, customId) {
  error(`${logLabel} handler error (${customId}): ${err.message}`, 'INTERACTION');
  console.error(err);
  await respond(interaction, {
    embeds: [errorEmbed('Bileşen Hatası', 'Bu bileşen işlenirken bir hata oluştu.')],
  }).catch(() => {});
}

async function respondUnknownComponent(interaction, label) {
  await respond(interaction, {
    embeds: [
      warnEmbed(
        'Bilinmeyen Bileşen',
        `${label} artık kullanılamıyor. Lütfen komutu yeniden çalıştırın.`,
      ),
    ],
  }).catch(() => {});
}

/**
 * Executes when an interaction is created.
 * Routes the interaction to the appropriate handler based on type.
 * @param {import('discord.js').Interaction} interaction - The interaction object
 * @param {import('discord.js').Client} client - The Discord client instance
 * @returns {Promise<void>}
 */
export async function execute(interaction, client) {
  try {
    // Single-server guard: ignore interactions from other guilds and DMs
    if (!interaction.inGuild() || interaction.guildId !== config.guildId) {
      return;
    }

    if (interaction.isChatInputCommand()) {
      await handleSlashCommand(interaction, client);
    } else if (interaction.isAutocomplete()) {
      await handleAutocomplete(interaction, client);
    } else if (interaction.isButton()) {
      await handleButton(interaction, client);
    } else if (interaction.isStringSelectMenu()) {
      await handleSelectMenu(interaction, client);
    } else if (interaction.isModalSubmit()) {
      await handleModal(interaction, client);
    } else {
      warn(`Unknown interaction type: ${interaction.type}`, 'INTERACTION');
    }
  } catch (err) {
    error(`Interaction handler error: ${err.message}`, 'INTERACTION');
    console.error(err);

    const errorReply = errorEmbed('Hata', 'Etkileşim işlenirken beklenmeyen bir hata oluştu.');
    await respond(interaction, { embeds: [errorReply] }).catch(() => {});
  }
}

/**
 * Handles slash command interactions with permission and cooldown checks.
 * @param {import('discord.js').ChatInputCommandInteraction} interaction - The interaction
 * @param {import('discord.js').Client} client - The Discord client
 * @returns {Promise<void>}
 */
async function handleSlashCommand(interaction, client) {
  const command = commands.get(interaction.commandName);

  if (!command) {
    warn(`Unknown command: ${interaction.commandName}`, 'COMMAND');
    await respond(interaction, {
      embeds: [
        warnEmbed(
          'Bilinmeyen Komut',
          'Bu komut artık kullanılamıyor. Lütfen komutları yeniden dağıtın.',
        ),
      ],
    }).catch(() => {});
    return;
  }

  const { data, cooldown, devOnly, userPermissions, botPermissions, execute } = command;

  if (devOnly && interaction.user.id !== config.ownerId) {
    await interaction.reply({
      embeds: [errorEmbed('Yetkisiz', 'Bu komut yalnızca bot geliştiricilerine açıktır.')],
      ephemeral: true,
    });
    return;
  }

  if (
    command.moderatorOnly &&
    !isAllowedStaff(interaction.member, {
      moderatorRoleId: config.roles.moderator,
      adminRoleId: config.roles.admin,
      ownerId: config.ownerId,
    })
  ) {
    await interaction.reply({
      embeds: [errorEmbed('Yetkisiz', 'Bu komutu yalnızca yetkililer kullanabilir.')],
      ephemeral: true,
    });
    return;
  }

  // Permission checks require a guild context; skip them safely in DMs
  if (interaction.inGuild()) {
    if (userPermissions && userPermissions.length > 0) {
      const missingPermissions = [];
      for (const perm of userPermissions) {
        if (!interaction.member.permissions.has(perm)) {
          missingPermissions.push(perm);
        }
      }
      if (missingPermissions.length > 0) {
        await interaction.reply({
          embeds: [
            errorEmbed(
              'Eksik İzin',
              `Şu izinlere ihtiyacınız var: ${missingPermissions.join(', ')}`,
            ),
          ],
          ephemeral: true,
        });
        return;
      }
    }

    if (botPermissions && botPermissions.length > 0) {
      const missingPermissions = [];
      for (const perm of botPermissions) {
        if (!interaction.guild.members.me.permissions.has(perm)) {
          missingPermissions.push(perm);
        }
      }
      if (missingPermissions.length > 0) {
        await interaction.reply({
          embeds: [
            errorEmbed(
              'Bot İzni Eksik',
              `Botun şu izinlere ihtiyacı var: ${missingPermissions.join(', ')}`,
            ),
          ],
          ephemeral: true,
        });
        return;
      }
    }
  }

  const cooldownSeconds = cooldown || (command.moderatorOnly ? 2 : DEFAULT_COOLDOWN);
  const timeLeft = checkCooldown(data.name, interaction.user.id, cooldownSeconds);

  if (timeLeft) {
    await interaction.reply({
      embeds: [
        errorEmbed(
          'Bekleme Süresi',
          `Bu komutu tekrar kullanmadan önce ${timeLeft.toFixed(1)} saniye bekleyin.`,
        ),
      ],
      ephemeral: true,
    });
    return;
  }

  info(`Command executed: ${data.name} by ${interaction.user.tag}`, 'COMMAND');

  try {
    await execute(interaction, client);
  } catch (err) {
    error(`Command execution error (${data.name}): ${err.message}`, 'COMMAND');
    console.error(err);

    const errorReply = errorEmbed('Komut Hatası', 'Bu komut çalıştırılırken bir hata oluştu.');
    await respond(interaction, { embeds: [errorReply] }).catch(() => {});
  }
}

/**
 * Handles autocomplete interactions.
 * @param {import('discord.js').AutocompleteInteraction} interaction - The interaction
 * @param {import('discord.js').Client} client - The Discord client
 * @returns {Promise<void>}
 */
async function handleAutocomplete(interaction, client) {
  const command = commands.get(interaction.commandName);

  if (!command || !command.autocomplete) {
    return;
  }

  if (
    command.moderatorOnly &&
    !isAllowedStaff(interaction.member, {
      moderatorRoleId: config.roles.moderator,
      adminRoleId: config.roles.admin,
      ownerId: config.ownerId,
    })
  ) {
    await interaction.respond([]).catch(() => {});
    return;
  }

  try {
    await command.autocomplete(interaction, client);
  } catch (err) {
    error(`Autocomplete error: ${err.message}`, 'AUTOCOMPLETE');
    await interaction.respond([]).catch(() => {});
  }
}

/**
 * Handles button interactions with exact-match and customId prefix routing.
 * @param {import('discord.js').ButtonInteraction} interaction - The interaction
 * @param {import('discord.js').Client} client - The Discord client
 * @returns {Promise<void>}
 */
async function handleButton(interaction, client) {
  const customId = interaction.customId;
  const handler = resolveHandler(buttons, customId);

  if (!handler) {
    warn(`No handler for button: ${customId}`, 'BUTTON');
    await respondUnknownComponent(interaction, 'Bu buton');
    return;
  }

  try {
    info(`Button clicked: ${customId} by ${interaction.user.tag}`, 'BUTTON');
    await handler.execute(interaction, client);
  } catch (err) {
    await sendComponentError(interaction, err, 'BUTTON', customId);
  }
}

/**
 * Handles select menu interactions with exact-match and customId prefix routing.
 * @param {import('discord.js').StringSelectMenuInteraction} interaction - The interaction
 * @param {import('discord.js').Client} client - The Discord client
 * @returns {Promise<void>}
 */
async function handleSelectMenu(interaction, client) {
  const customId = interaction.customId;
  const handler = resolveHandler(selectMenus, customId);

  if (!handler) {
    warn(`No handler for select menu: ${customId}`, 'SELECT_MENU');
    await respondUnknownComponent(interaction, 'Bu menü');
    return;
  }

  try {
    info(`Select menu used: ${customId} by ${interaction.user.tag}`, 'SELECT_MENU');
    await handler.execute(interaction, client);
  } catch (err) {
    await sendComponentError(interaction, err, 'SELECT_MENU', customId);
  }
}

/**
 * Handles modal submit interactions with exact-match and customId prefix routing.
 * @param {import('discord.js').ModalSubmitInteraction} interaction - The interaction
 * @param {import('discord.js').Client} client - The Discord client
 * @returns {Promise<void>}
 */
async function handleModal(interaction, client) {
  const customId = interaction.customId;
  const handler = resolveHandler(modals, customId);

  if (!handler) {
    warn(`No handler for modal: ${customId}`, 'MODAL');
    await respondUnknownComponent(interaction, 'Bu form');
    return;
  }

  try {
    info(`Modal submitted: ${customId} by ${interaction.user.tag}`, 'MODAL');
    await handler.execute(interaction, client);
  } catch (err) {
    await sendComponentError(interaction, err, 'MODAL', customId);
  }
}
