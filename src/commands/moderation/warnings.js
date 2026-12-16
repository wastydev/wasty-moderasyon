/**
 * @file src/commands/moderation/warnings.js
 * @description /warnings — list, remove and clear active warnings.
 */

import { SlashCommandBuilder } from 'discord.js';
import { config } from '../../config/config.js';
import {
  getActiveWarns,
  getCase,
  deactivateWarn,
  deactivateAllWarns,
  addCaseEvent,
  formatCaseId,
} from '../../managers/caseManager.js';
import { sendLog } from '../../managers/logManager.js';
import { success, error as errorEmbed, info as infoEmbed } from '../../utils/embedBuilder.js';
import { discordTimestamp } from '../../utils/durations.js';

export const data = new SlashCommandBuilder()
  .setName('warnings')
  .setDescription('Aktif uyarıları listeler veya kaldırır.')
  .addSubcommand((sub) =>
    sub
      .setName('list')
      .setDescription('Kullanıcının aktif uyarılarını listeler.')
      .addUserOption((option) =>
        option.setName('user').setDescription('Kullanıcı').setRequired(true),
      ),
  )
  .addSubcommand((sub) =>
    sub
      .setName('remove')
      .setDescription('Tek bir uyarıyı kaldırır.')
      .addIntegerOption((option) =>
        option.setName('case_id').setDescription('Uyarı case numarası').setRequired(true),
      ),
  )
  .addSubcommand((sub) =>
    sub
      .setName('clear')
      .setDescription('Kullanıcının tüm aktif uyarılarını temizler.')
      .addUserOption((option) =>
        option.setName('user').setDescription('Kullanıcı').setRequired(true),
      ),
  );

export const cooldown = 2;
export const category = 'Moderation';
export const devOnly = false;
export const moderatorOnly = true;
export const userPermissions = [];
export const botPermissions = [];

export async function execute(interaction) {
  await interaction.deferReply({ ephemeral: true });

  const sub = interaction.options.getSubcommand();

  if (sub === 'list') {
    const user = interaction.options.getUser('user');
    const warns = getActiveWarns(config.guildId, user.id);
    const shown = warns.slice(0, 15);

    const lines = shown.map(
      (row) =>
        `**${formatCaseId(row.id, config.cases.numberPad)}** • ${(row.reason || 'Sebep belirtilmedi').slice(0, 100)} • <@${row.moderatorId}> • ${discordTimestamp(row.created_at, 'R')}`,
    );

    await interaction.editReply({
      embeds: [
        infoEmbed(
          `Aktif Uyarılar — ${user.tag}`,
          lines.length > 0 ? lines.join('\n') : 'Aktif uyarı yok.',
          { footer: `Gösterilen ${shown.length}/${warns.length} uyarı` },
        ),
      ],
    });
    return;
  }

  if (sub === 'remove') {
    const caseId = interaction.options.getInteger('case_id');
    const row = getCase(caseId);

    if (!row || row.type !== 'warn' || !row.active) {
      await interaction.editReply({
        embeds: [
          errorEmbed(
            'Geçersiz Uyarı',
            'Yalnızca aktif bir uyarı kaydı kaldırılabilir. Diğer cezaları `/unban`, `/untimeout` veya `/unmute` ile kaldırın.',
          ),
        ],
      });
      return;
    }

    deactivateWarn(caseId);
    addCaseEvent(caseId, 'removed', interaction.user.id, 'Uyarı kaldırıldı');
    await interaction.editReply({
      embeds: [
        success(
          'Uyarı Kaldırıldı',
          `Case **${formatCaseId(caseId, config.cases.numberPad)}** pasifleştirildi.`,
        ),
      ],
    });
    return;
  }

  if (sub === 'clear') {
    const user = interaction.options.getUser('user');
    const active = getActiveWarns(config.guildId, user.id);
    deactivateAllWarns(config.guildId, user.id);
    for (const row of active) {
      addCaseEvent(row.id, 'removed', interaction.user.id, 'Toplu temizleme');
    }

    await sendLog(
      interaction.client,
      config.channels,
      'punishment',
      infoEmbed(
        'Uyarılar Temizlendi',
        `**Kullanıcı:** <@${user.id}>\n**Yetkili:** <@${interaction.user.id}>`,
      ),
    );

    await interaction.editReply({
      embeds: [
        success(
          'Uyarılar Temizlendi',
          `<@${user.id}> kullanıcısının tüm aktif uyarıları kaldırıldı.`,
        ),
      ],
    });
    return;
  }

  await interaction.editReply({
    embeds: [errorEmbed('Bilinmeyen İşlem', 'Geçersiz alt komut.')],
  });
}
