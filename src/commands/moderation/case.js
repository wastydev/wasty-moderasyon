/**
 * @file src/commands/moderation/case.js
 * @description /case — shows a single case record.
 */

import { SlashCommandBuilder } from 'discord.js';
import { config } from '../../config/config.js';
import { getCase, getCaseEvents, formatCaseId } from '../../managers/caseManager.js';
import {
  info as infoEmbed,
  error as errorEmbed,
  field,
  truncate,
} from '../../utils/embedBuilder.js';
import { discordTimestamp, formatDuration } from '../../utils/durations.js';

/** Human-readable labels for case timeline events. */
const EVENT_LABELS = {
  created: 'Oluşturuldu',
  reason_updated: 'Sebep güncellendi',
  closed: 'Kapandı',
  removed: 'Kaldırıldı',
};

export const data = new SlashCommandBuilder()
  .setName('case')
  .setDescription('Bir ceza kaydının detaylarını gösterir.')
  .addIntegerOption((option) =>
    option.setName('case_id').setDescription('Case numarası').setRequired(true),
  );

export const cooldown = 2;
export const category = 'Moderation';
export const devOnly = false;
export const moderatorOnly = true;
export const userPermissions = [];
export const botPermissions = [];

export async function execute(interaction) {
  await interaction.deferReply({ ephemeral: true });

  const caseId = interaction.options.getInteger('case_id');
  const row = getCase(caseId);

  if (!row) {
    await interaction.editReply({
      embeds: [
        errorEmbed(
          'Bulunamadı',
          `Case ${formatCaseId(caseId, config.cases.numberPad)} bulunamadı.`,
        ),
      ],
    });
    return;
  }

  const fields = [
    { name: 'Kullanıcı', value: `<@${row.user_id}>`, inline: true },
    { name: 'Yetkili', value: `<@${row.moderator_id}>`, inline: true },
    { name: 'Tür', value: row.type, inline: true },
    { name: 'Durum', value: row.active ? 'Aktif' : 'Pasif', inline: true },
    { name: 'Sebep', value: (row.reason || 'Sebep belirtilmedi').slice(0, 1000), inline: false },
    {
      name: 'Tarih',
      value: `${discordTimestamp(row.created_at, 'F')} (${discordTimestamp(row.created_at, 'R')})`,
      inline: false,
    },
  ];

  if (row.duration_ms) {
    fields.push({ name: 'Süre', value: formatDuration(row.duration_ms), inline: true });
  }

  if (row.expires_at) {
    fields.push({ name: 'Bitiş', value: discordTimestamp(row.expires_at, 'R'), inline: true });
  }

  const events = getCaseEvents(row.id, 5);
  const timeline = events
    .map((event) => {
      const label = EVENT_LABELS[event.event_type] ?? event.event_type;
      const detail = event.detail ? ` • ${truncate(event.detail, 80)}` : '';
      return `${discordTimestamp(event.created_at, 'R')} • **${label}** • <@${event.actor_id}>${detail}`;
    })
    .join('\n');
  fields.push(field('📜 Zaman Çizelgesi', timeline || '—'));

  await interaction.editReply({
    embeds: [
      infoEmbed(`Case ${formatCaseId(row.id, config.cases.numberPad)}`, '', {
        fields,
        footer: `Case ${formatCaseId(row.id, config.cases.numberPad)}`,
      }),
    ],
  });
}
