/**
 * @file src/commands/utility/health.js
 * @description /health — developer diagnostics: runtime, SQLite status,
 * case counts, scheduler state, log channels and automod summary.
 */

import { SlashCommandBuilder } from 'discord.js';
import { config } from '../../config/config.js';
import { get, getDatabase } from '../../database/db.js';
import { MIGRATION_NAMES } from '../../database/migrate.js';
import { getDueCases } from '../../managers/caseManager.js';
import { isSchedulerRunning } from '../../managers/punishmentScheduler.js';
import { info as infoEmbed, field } from '../../utils/embedBuilder.js';

export const data = new SlashCommandBuilder()
  .setName('health')
  .setDescription('Bot sağlık durumunu ve yapılandırma özetini gösterir (geliştirici).');

export const cooldown = 10;
export const category = 'Utility';
export const devOnly = true;
export const moderatorOnly = false;
export const userPermissions = [];
export const botPermissions = [];

/**
 * Formats uptime seconds into a short human-readable string.
 * @param {number} seconds
 * @returns {string}
 */
function formatUptime(seconds) {
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  const secs = Math.floor(seconds % 60);

  const parts = [];
  if (hours > 0) parts.push(`${hours}s`);
  if (minutes > 0) parts.push(`${minutes}dk`);
  if (secs > 0 || parts.length === 0) parts.push(`${secs}sn`);
  return parts.join(' ');
}

export async function execute(interaction, client) {
  await interaction.deferReply({ ephemeral: true });

  const wsPing = client?.ws?.ping ?? interaction.client?.ws?.ping ?? -1;
  const pingText = wsPing >= 0 ? `${wsPing}ms` : 'ölçülüyor';

  const db = getDatabase();
  const pageCount = db.pragma('page_count', { simple: true });
  const pageSize = db.pragma('page_size', { simple: true });
  const sizeKb = Math.max(1, Math.round((pageCount * pageSize) / 1024));
  const journalMode = db.pragma('journal_mode', { simple: true });
  const appliedMigrations = get('SELECT COUNT(*) AS count FROM migrations').count;

  const activeCases = get('SELECT COUNT(*) AS count FROM cases WHERE active = 1').count;
  const dueCases = getDueCases(Math.floor(Date.now() / 1000)).length;

  const missingChannels = Object.entries(config.channels)
    .filter(([, id]) => !id)
    .map(([key]) => key);

  let quarantineSource = 'tanımsız';
  if (config.roles.quarantine) quarantineSource = 'ayrı rol';
  else if (config.roles.muted) quarantineSource = 'MUTED_ROLE_ID fallback';

  const fields = [
    field('⏱️ Süreç', `Çalışma: ${formatUptime(process.uptime())} • WS: ${pingText}`),
    field(
      '💾 Veritabanı',
      `Boyut: ${sizeKb} KB • WAL: ${journalMode} • Migration: ${appliedMigrations}/${MIGRATION_NAMES.length}`,
    ),
    field(
      '⏳ Cezalar',
      `Aktif: ${activeCases} • Süresi dolmuş: ${dueCases} • Zamanlayıcı: ${isSchedulerRunning() ? 'çalışıyor' : 'kapalı'}`,
    ),
    field(
      '📡 Log Kanalları',
      missingChannels.length > 0
        ? `Eksik (${missingChannels.length}): ${missingChannels.join(', ')}`
        : 'Tümü ayarlı',
    ),
    field(
      '🤖 Otomatik Moderasyon',
      `Durum: ${config.automod.enabled ? 'Açık' : 'Kapalı'} • Yasaklı kelime: ${config.automod.badWords.length} • Karantina: ${quarantineSource}`,
    ),
  ];

  const embed = infoEmbed('🩺 Bot Sağlık Raporu', null, {
    fields,
    footer: 'Sağlık Raporu',
  });

  await interaction.editReply({ embeds: [embed] });
}
