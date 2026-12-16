/**
 * @file src/config/config.js
 * @description Centralized environment configuration. All server/role/channel
 * IDs, thresholds and feature flags come from .env. Fails fast on the three
 * required values; everything else degrades gracefully and is reported at
 * startup by the log manager.
 */

import dotenv from 'dotenv';
import { toId, toIdList, toStringList, toInt, toBool } from '../utils/env.js';

// Load environment variables from .env file
dotenv.config();

/**
 * Required environment variables. Without these the bot cannot function.
 * @type {string[]}
 */
const REQUIRED_ENV_VARS = ['DISCORD_TOKEN', 'CLIENT_ID', 'GUILD_ID'];

/**
 * Validates required environment variables and the token placeholder.
 * Exits the process when configuration is incomplete.
 * @returns {void}
 */
function validateEnv() {
  const missing = REQUIRED_ENV_VARS.filter((key) => {
    const value = process.env[key];
    if (!value || !value.trim()) return true;
    // IDs must look like snowflakes, not leftover template text
    if (key !== 'DISCORD_TOKEN' && !toId(value)) return true;
    return false;
  });

  if (missing.length > 0) {
    console.error(
      `[CONFIG] Missing or invalid required environment variables: ${missing.join(', ')}`,
    );
    console.error('[CONFIG] Please copy .env.example to .env and fill in the required values.');
    process.exit(1);
  }

  if (process.env.DISCORD_TOKEN.includes('your_bot_token_here')) {
    console.error('[CONFIG] DISCORD_TOKEN still contains the .env.example placeholder.');
    console.error('[CONFIG] Replace it with a real bot token from the Discord Developer Portal.');
    process.exit(1);
  }
}

validateEnv();

// Trim tokens so stray spaces in .env files cannot break them
for (const key of ['DISCORD_TOKEN', 'CLIENT_ID', 'GUILD_ID']) {
  process.env[key] = process.env[key].trim();
}

/**
 * Bot configuration, grouped by feature.
 * @type {Object}
 */
export const config = {
  /** Discord bot token */
  token: process.env.DISCORD_TOKEN,
  /** Discord application (client) ID */
  clientId: process.env.CLIENT_ID,
  /** Bot owner ID, used for developer-only commands (optional) */
  ownerId: toId(process.env.OWNER_ID),
  /** Main guild ID — the only server this bot serves */
  guildId: process.env.GUILD_ID,
  /** Optional deployment override; falls back to guildId */
  devGuildId: toId(process.env.DEV_GUILD_ID),
  /** Node environment: 'development' or 'production' */
  nodeEnv: process.env.NODE_ENV || 'development',
  /** Whether the bot is running in development mode */
  isDev: process.env.NODE_ENV !== 'production',

  /** Grouped core values (flat fields above remain for convenience) */
  core: {
    token: process.env.DISCORD_TOKEN,
    clientId: process.env.CLIENT_ID,
    ownerId: toId(process.env.OWNER_ID),
    guildId: process.env.GUILD_ID,
    devGuildId: toId(process.env.DEV_GUILD_ID),
    nodeEnv: process.env.NODE_ENV || 'development',
    isDev: process.env.NODE_ENV !== 'production',
  },

  roles: {
    /** Staff role that unlocks moderation commands */
    moderator: toId(process.env.MODERATOR_ROLE_ID),
    /** Admin role */
    admin: toId(process.env.ADMIN_ROLE_ID),
    /** Muted role used by role-based mute */
    muted: toId(process.env.MUTED_ROLE_ID),
    /** Dedicated quarantine role; falls back to muted when unset */
    quarantine: toId(process.env.QUARANTINE_ROLE_ID),
  },

  channels: {
    /** Punishments, manual bans/kicks, expiry events */
    modLog: toId(process.env.MOD_LOG_CHANNEL_ID),
    /** Message delete/edit logs */
    messageLog: toId(process.env.MESSAGE_LOG_CHANNEL_ID),
    /** Join/leave logs and raid alarms */
    joinLeaveLog: toId(process.env.JOIN_LEAVE_LOG_CHANNEL_ID),
    /** Voice state logs */
    voiceLog: toId(process.env.VOICE_LOG_CHANNEL_ID),
    /** Role/channel create/delete logs */
    serverLog: toId(process.env.SERVER_LOG_CHANNEL_ID),
    /** Automod violations; falls back to modLog */
    automodLog: toId(process.env.AUTOMOD_LOG_CHANNEL_ID),
  },

  automod: {
    enabled: toBool(process.env.AUTOMOD_ENABLED, true),
    whitelistChannelIds: toIdList(process.env.AUTOMOD_WHITELIST_CHANNEL_IDS),
    badWords: toStringList(process.env.AUTOMOD_BAD_WORDS),
    blockInvites: toBool(process.env.AUTOMOD_BLOCK_INVITES, true),
    blockLinks: toBool(process.env.AUTOMOD_BLOCK_LINKS, false),
    maxMentions: toInt(process.env.AUTOMOD_MAX_MENTIONS, 5, { min: 0 }),
    spamCount: toInt(process.env.AUTOMOD_SPAM_COUNT, 5, { min: 0 }),
    spamWindowSeconds: toInt(process.env.AUTOMOD_SPAM_WINDOW_SECONDS, 5, { min: 1 }),
    spamTimeoutMinutes: toInt(process.env.AUTOMOD_SPAM_TIMEOUT_MINUTES, 10, { min: 0 }),
    accountAgeDays: toInt(process.env.AUTOMOD_ACCOUNT_AGE_DAYS, 7, { min: 0 }),
    quarantine: toBool(process.env.AUTOMOD_QUARANTINE, true),
    raidJoinThreshold: toInt(process.env.RAID_JOIN_THRESHOLD, 10, { min: 0 }),
    raidJoinWindowSeconds: toInt(process.env.RAID_JOIN_WINDOW_SECONDS, 60, { min: 1 }),
  },

  cases: {
    /** Zero padding for case numbers (#0007) */
    numberPad: toInt(process.env.CASE_NUMBER_PAD, 4, { min: 1, max: 8 }),
    /** How often the expiry scheduler checks for finished punishments */
    expiryCheckIntervalSeconds: toInt(process.env.EXPIRY_CHECK_INTERVAL_SECONDS, 60, { min: 5 }),
    /** Warn count that triggers an automatic timeout (0 disables) */
    escalationTimeoutAt: toInt(process.env.ESCALATION_TIMEOUT_AT, 3, { min: 0 }),
    /** Warn count that triggers an automatic kick (0 disables) */
    escalationKickAt: toInt(process.env.ESCALATION_KICK_AT, 5, { min: 0 }),
    /** Warn count that triggers an automatic ban (0 disables) */
    escalationBanAt: toInt(process.env.ESCALATION_BAN_AT, 7, { min: 0 }),
    /** Warnings older than this many days stop counting toward escalation (0 disables) */
    warnDecayDays: toInt(process.env.WARN_DECAY_DAYS, 0, { min: 0 }),
  },
};
