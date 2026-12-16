/**
 * @file src/utils/respond.js
 * @description Single safe response path for interactions:
 * fresh → reply, deferred → editReply, already replied → followUp.
 */

/**
 * Defers an interaction ephemerally if it has not been answered yet.
 * @param {import('discord.js').Interaction} interaction
 * @returns {Promise<boolean>} true when a defer was sent
 */
export async function deferEphemeral(interaction) {
  if (!interaction || interaction.deferred || interaction.replied) return false;
  await interaction.deferReply({ ephemeral: true });
  return true;
}

/**
 * Sends or updates an interaction reply safely regardless of its current state.
 * @param {import('discord.js').Interaction} interaction
 * @param {object} payload - Discord reply payload
 * @returns {Promise<unknown>}
 */
export async function respond(interaction, payload = {}) {
  const ephemeral = payload.ephemeral !== undefined ? payload.ephemeral : true;
  const body = { ...payload, ephemeral };

  if (interaction.deferred && !interaction.replied) {
    const editBody = { ...body };
    delete editBody.ephemeral;
    return interaction.editReply(editBody);
  }
  if (interaction.replied) return interaction.followUp(body);
  return interaction.reply(body);
}
