/**
 * @file src/database/db.js
 * @description SQLite connection layer. Opens a single better-sqlite3
 * connection in WAL mode and exposes thin query helpers. The database file
 * lives in data/ (gitignored) and is created automatically.
 */

import Database from 'better-sqlite3';
import { mkdirSync } from 'fs';
import { dirname, join } from 'path';
import { fileURLToPath } from 'url';
import { info, error } from '../utils/logger.js';

// Resolve project root relative to this file so the data path is CWD-independent
const projectRoot = join(dirname(fileURLToPath(import.meta.url)), '..', '..');

/** Default location of the SQLite database file */
const DB_PATH = join(projectRoot, 'data', 'bot.db');

/**
 * The shared database instance. Initialized by initDatabase().
 * @type {import('better-sqlite3').Database|null}
 */
let db = null;

/**
 * Opens the database connection and applies pragmas suitable for a bot
 * process (WAL journal for concurrent reads, foreign keys enforced).
 * @param {string} [path] - Optional override for the database file path
 * @returns {import('better-sqlite3').Database} The opened database instance
 */
export function initDatabase(path = DB_PATH) {
  if (db) {
    return db;
  }

  try {
    mkdirSync(dirname(path), { recursive: true });

    db = new Database(path);
    db.pragma('journal_mode = WAL');
    db.pragma('foreign_keys = ON');
    db.pragma('busy_timeout = 5000');

    info(`SQLite connected: ${path}`, 'DATABASE');
  } catch (err) {
    error(`Failed to open database: ${err.message}`, 'DATABASE');
    throw err;
  }

  return db;
}

/**
 * Returns the active database instance. Throws if the database has not
 * been initialized yet, which keeps callers honest about startup order.
 * @returns {import('better-sqlite3').Database} The database instance
 */
export function getDatabase() {
  if (!db) {
    throw new Error('Database not initialized. Call initDatabase() first.');
  }
  return db;
}

/**
 * Runs a statement that modifies data (INSERT/UPDATE/DELETE).
 * @param {string} sql - The SQL statement with ? placeholders
 * @param {Array} [params] - Bound parameters
 * @returns {import('better-sqlite3').RunResult} Result with .changes and .lastInsertRowid
 */
export function run(sql, params = []) {
  return getDatabase()
    .prepare(sql)
    .run(...params);
}

/**
 * Fetches a single row.
 * @param {string} sql - The SQL statement with ? placeholders
 * @param {Array} [params] - Bound parameters
 * @returns {Object|undefined} The first matching row, or undefined
 */
export function get(sql, params = []) {
  return getDatabase()
    .prepare(sql)
    .get(...params);
}

/**
 * Fetches all matching rows.
 * @param {string} sql - The SQL statement with ? placeholders
 * @param {Array} [params] - Bound parameters
 * @returns {Array<Object>} All matching rows
 */
export function all(sql, params = []) {
  return getDatabase()
    .prepare(sql)
    .all(...params);
}

/**
 * Closes the database connection cleanly. Used on graceful shutdown.
 * @returns {void}
 */
export function closeDatabase() {
  if (db) {
    db.close();
    db = null;
    info('SQLite connection closed', 'DATABASE');
  }
}
