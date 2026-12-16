/**
 * @file src/components/pager.js
 * @description Pagination buttons and shared page builders for /modlogs and
 * /banlist. customId scheme: pager:<kind>:<arg>:<page> and pager:close.
 */

import { ActionRowBuilder, ButtonBuilder, ButtonStyle } from 'discord.js';
import { config } from '../config/config.js';
import { getCases, formatCaseId } from '../managers/caseManager.js';
import { isAllowedStaff } from '../utils/permissions.js';
import { discordTimestamp } from '../utils/durations.js';
import { info as infoEmbed, error as errorEmbed, truncate } from '../utils/embedBuilder.js';

/** @type {string} */
export const customId = 'pager';

/** @type {'button'} */
export const type = 'button';

const MODLOGS_PAGE_SIZE = 5;
const BANLIST_PAGE_SIZE = 10;

/**
 * Handles pager button clicks.
 * @param {import('discord.js').ButtonInteraction} interaction
 * @returns {Promise<void>}
 */
export async function execute(interaction) {
  const staff = isAllowedStaff(interaction.member, {
    moderatorRoleId: config.roles.moderator,
    adminRoleId: config.roles.admin,
    ownerId: config.ownerId,
  });

  if (!staff) {
    await interaction.reply({
      embeds: [errorEmbed('Yetkisiz', 'Bu listeyi yalnızca yetkililer kullanabilir.')],
      ephemeral: true,
    });
    return;
  }

  const [, kind, arg, rawPage, rawType, rawModerator, rawStatus] = interaction.customId.split(':');

  if (kind === 'close') {
    await interaction.update({
      embeds: [infoEmbed('Kapatıldı', 'Liste kapatıldı.')],
      components: [],
    });
    return;
  }

  const page = Math.max(1, Number.parseInt(rawPage, 10) || 1);
  const token = (value) => (value && value !== '-' ? value : undefined);

  if (kind === 'modlogs') {
    await interaction.update(
      buildModlogsPayload(arg, page, {
        type: token(rawType),
        moderatorId: token(rawModerator),
        status: token(rawStatus),
      }),
    );
  } else if (kind === 'banlist') {
    const bans = await interaction.guild.bans.fetch().catch(() => null);
    if (!bans) {
      await interaction.reply({
        embeds: [errorEmbed('Ban Listesi', 'Ban listesi alınamadı.')],
        ephemeral: true,
      });
      return;
    }
    await interaction.update(buildBanlistPayload([...bans.values()], page));
  } else {
    await interaction.reply({
      embeds: [
        errorEmbed(
          'Bilinmeyen Pager İşlemi',
          'Bu liste bağlantısı geçersiz veya artık kullanılamıyor.',
        ),
      ],
      ephemeral: true,
    });
  }
}

/**
 * Normalizes optional modlog filters; empty values become null.
 * @param {{type?: string, moderatorId?: string, status?: string}} [filters]
 * @returns {{type: string|null, moderatorId: string|null, status: string|null}}
 */
function normalizeFilters(filters = {}) {
  return {
    type: filters.type || null,
    moderatorId: filters.moderatorId || null,
    status: filters.status || null,
  };
}

/**
 * Builds the case history payload for a user.
 * @param {string} userId
 * @param {number} [page=1]
 * @param {{type?: string, moderatorId?: string, status?: 'active'|'closed'}} [filters]
 * @returns {{embeds: import('discord.js').EmbedBuilder[], components: ActionRowBuilder[]}}
 */
export function buildModlogsPayload(userId, page = 1, filters = {}) {
  const active = normalizeFilters(filters);
  const {
    rows,
    total,
    pages,
    page: safePage,
  } = getCases({
    guildId: config.guildId,
    userId,
    page,
    limit: MODLOGS_PAGE_SIZE,
    ...active,
  });

  const lines = rows.map((row) => {
    const reason = row.reason ? truncate(row.reason, 60) : 'Sebep belirtilmedi';
    return `**${formatCaseId(row.id, config.cases.numberPad)}** • ${row.type} • <@${row.moderatorId}> • ${reason} • ${discordTimestamp(row.created_at, 'R')}`;
  });

  const filterParts = [];
  if (active.type) filterParts.push(`tür=${active.type}`);
  if (active.moderatorId) filterParts.push(`yetkili=<@${active.moderatorId}>`);
  if (active.status)
    filterParts.push(active.status === 'active' ? 'durum=aktif' : 'durum=kapanmış');
  const filterNote = filterParts.length > 0 ? ` • Filtre: ${filterParts.join(', ')}` : '';

  const embed = infoEmbed(
    `Ceza Geçmişi — <@${userId}>`,
    lines.length > 0 ? lines.join('\n') : 'Kayıt bulunamadı.',
    { footer: `Sayfa ${safePage}/${pages} • Toplam ${total} kayıt${filterNote}` },
  );

  const suffix = `:${active.type ?? '-'}:${active.moderatorId ?? '-'}:${active.status ?? '-'}`;
  return {
    embeds: [embed],
    components: [pagerRow('modlogs', userId, safePage, pages, suffix)],
  };
}

/**
 * Builds the ban list payload.
 * @param {Array<{user: import('discord.js').User, reason: string|null}>} entries
 * @param {number} page
 * @returns {{embeds: import('discord.js').EmbedBuilder[], components: ActionRowBuilder[]}}
 */
export function buildBanlistPayload(entries, page = 1) {
  const pages = Math.max(1, Math.ceil(entries.length / BANLIST_PAGE_SIZE));
  const safePage = Math.min(Math.max(1, page), pages);
  const slice = entries.slice((safePage - 1) * BANLIST_PAGE_SIZE, safePage * BANLIST_PAGE_SIZE);

  const lines = slice.map(
    (ban) => `**${ban.user.tag}** (${ban.user.id}) — ${ban.reason || 'Sebep belirtilmedi'}`,
  );

  const embed = infoEmbed(
    'Ban Listesi',
    lines.length > 0 ? lines.join('\n') : 'Ban kaydı bulunamadı.',
    { footer: `Sayfa ${safePage}/${pages} • Toplam ${entries.length} ban` },
  );

  return { embeds: [embed], components: [pagerRow('banlist', config.guildId, safePage, pages)] };
}

/**
 * Builds the pagination button row.
 * @param {string} kind - Pager kind
 * @param {string} arg - Target id
 * @param {number} page - Current page
 * @param {number} pages - Total pages
 * @param {string} [suffix=''] - Extra customId segments (e.g. modlog filters)
 * @returns {ActionRowBuilder<ButtonBuilder>}
 */
function pagerRow(kind, arg, page, pages, suffix = '') {
  return new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId(`pager:${kind}:${arg}:${page - 1}${suffix}`)
      .setLabel('◀')
      .setStyle(ButtonStyle.Secondary)
      .setDisabled(page <= 1),
    new ButtonBuilder()
      .setCustomId(`pager:${kind}:${arg}:${page + 1}${suffix}`)
      .setLabel('▶')
      .setStyle(ButtonStyle.Secondary)
      .setDisabled(page >= pages),
    new ButtonBuilder().setCustomId('pager:close').setLabel('✖').setStyle(ButtonStyle.Danger),
  );
}
