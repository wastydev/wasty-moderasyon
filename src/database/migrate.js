/**
 * @file src/database/migrate.js
 * @description Minimal migration runner. Keeps schema changes versioned and
 * idempotent: each migration runs once, tracked in the `migrations` table.
 * Add new migrations to the end of the MIGRATIONS list — never edit an
 * already-applied entry.
 */

import { run, get, getDatabase } from './db.js';
import { info, error } from '../utils/logger.js';

/**
 * Ordered list of migrations. Each entry receives the raw database instance
 * so it can use transactions as needed.
 * @type {Array<{name: string, up: (db: import('better-sqlite3').Database) => void}>}
 */
const MIGRATIONS = [
  {
    name: '001-create-guild-settings',
    /**
     * Key-value settings store per guild. The foundation every future
     * feature (log channels, autorole, prefixes, locale...) reads from.
     */
    up: (db) => {
      db.exec(`
        CREATE TABLE IF NOT EXISTS guild_settings (
          guild_id TEXT NOT NULL,
          key      TEXT NOT NULL,
          value    TEXT,
          updated_at INTEGER NOT NULL DEFAULT (unixepoch()),
          PRIMARY KEY (guild_id, key)
        );
      `);
    },
  },
  {
    name: '002-create-users',
    up: (db) => {
      db.exec(`
        CREATE TABLE IF NOT EXISTS users (
          user_id    TEXT PRIMARY KEY,
          xp         INTEGER NOT NULL DEFAULT 0,
          level      INTEGER NOT NULL DEFAULT 0,
          balance    INTEGER NOT NULL DEFAULT 0,
          created_at INTEGER NOT NULL DEFAULT (unixepoch()),
          updated_at INTEGER NOT NULL DEFAULT (unixepoch())
        );
      `);
    },
  },
  {
    name: '003-create-cases',
    /**
     * Unified punishment history. One row per moderation case, numbered by
     * auto-increment id. Timed punishments carry expires_at for the scheduler.
     */
    up: (db) => {
      db.exec(`
        CREATE TABLE IF NOT EXISTS cases (
          id           INTEGER PRIMARY KEY AUTOINCREMENT,
          guild_id     TEXT NOT NULL,
          user_id      TEXT NOT NULL,
          moderator_id TEXT NOT NULL,
          type         TEXT NOT NULL CHECK (type IN
                         ('ban','tempban','softban','kick','timeout','mute','warn','automod')),
          reason       TEXT,
          duration_ms  INTEGER,
          expires_at   INTEGER,
          active       INTEGER NOT NULL DEFAULT 1,
          created_at   INTEGER NOT NULL DEFAULT (unixepoch()),
          updated_at   INTEGER NOT NULL DEFAULT (unixepoch())
        );
        CREATE INDEX IF NOT EXISTS idx_cases_user   ON cases (guild_id, user_id, created_at);
        CREATE INDEX IF NOT EXISTS idx_cases_expiry ON cases (active, expires_at);
      `);
    },
  },
  {
    name: '004-drop-unused-users',
    /**
     * The bot is moderation-only; the level/economy scaffolding table is gone.
     */
    up: (db) => {
      db.exec('DROP TABLE IF EXISTS users;');
    },
  },
  {
    name: '005-create-case-events',
    /**
     * Append-only timeline for each case: created, reason edits, closed and
     * manual removals. Keeps the case row itself unchanged for old queries.
     */
    up: (db) => {
      db.exec(`
        CREATE TABLE IF NOT EXISTS case_events (
          id         INTEGER PRIMARY KEY AUTOINCREMENT,
          case_id    INTEGER NOT NULL REFERENCES cases(id) ON DELETE CASCADE,
          event_type TEXT NOT NULL CHECK (event_type IN
                       ('created','reason_updated','closed','removed')),
          actor_id   TEXT NOT NULL,
          detail     TEXT,
          created_at INTEGER NOT NULL DEFAULT (unixepoch())
        );
        CREATE INDEX IF NOT EXISTS idx_case_events_case ON case_events (case_id, created_at);
      `);
    },
  },
  {
    name: '006-guild-settings-lookup',
    /**
     * Guards the guild_settings key-value store (created by 001) and adds
     * the (guild_id, key) lookup index used by the per-guild automod
     * overrides (bad words, whitelist channels).
     */
    up: (db) => {
      db.exec(`
        CREATE TABLE IF NOT EXISTS guild_settings (
          guild_id TEXT NOT NULL,
          key      TEXT NOT NULL,
          value    TEXT,
          updated_at INTEGER NOT NULL DEFAULT (unixepoch()),
          PRIMARY KEY (guild_id, key)
        );
        CREATE INDEX IF NOT EXISTS idx_guild_settings_lookup
          ON guild_settings (guild_id, key);
      `);
    },
  },
];

/**
 * Ordered names of every known migration, used by /health to report
 * applied vs total schema versions.
 * @type {string[]}
 */
export const MIGRATION_NAMES = MIGRATIONS.map((migration) => migration.name);

/**
 * Creates the migrations bookkeeping table and applies every migration that
 * has not run yet, inside a transaction each.
 * @returns {void}
 */
export function migrate() {
  const db = getDatabase();

  db.exec(`
    CREATE TABLE IF NOT EXISTS migrations (
      id         INTEGER PRIMARY KEY AUTOINCREMENT,
      name       TEXT NOT NULL UNIQUE,
      applied_at INTEGER NOT NULL DEFAULT (unixepoch())
    );
  `);

  const appliedCount = get('SELECT COUNT(*) AS count FROM migrations').count;
  if (appliedCount === MIGRATIONS.length) {
    info(`Schema is up to date (${MIGRATIONS.length} migration(s))`, 'MIGRATE');
    return;
  }

  const applied = new Set(
    db
      .prepare('SELECT name FROM migrations')
      .all()
      .map((row) => row.name),
  );

  for (const migration of MIGRATIONS) {
    if (applied.has(migration.name)) {
      continue;
    }

    try {
      db.transaction(() => {
        migration.up(db);
        run('INSERT INTO migrations (name) VALUES (?)', [migration.name]);
      })();

      info(`Applied migration: ${migration.name}`, 'MIGRATE');
    } catch (err) {
      error(`Migration failed: ${migration.name} — ${err.message}`, 'MIGRATE');
      throw err;
    }
  }

  info(`Migrations complete (${MIGRATIONS.length} total)`, 'MIGRATE');
}
