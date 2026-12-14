/**
 * @file src/utils/backup.js
 * @description Consistent SQLite snapshots. Copying a live WAL database
 * file directly can miss the write-ahead log; VACUUM INTO produces a safe,
 * self-contained snapshot instead.
 */

import Database from 'better-sqlite3';
import { existsSync, mkdirSync, unlinkSync } from 'node:fs';
import { dirname } from 'node:path';

/**
 * Writes a consistent snapshot of sourcePath to destinationPath.
 * @param {string} sourcePath
 * @param {string} destinationPath
 * @returns {void}
 */
export function createBackup(sourcePath, destinationPath) {
  mkdirSync(dirname(destinationPath), { recursive: true });

  if (existsSync(destinationPath)) {
    unlinkSync(destinationPath);
  }

  const db = new Database(sourcePath, { readonly: true });
  try {
    // VACUUM INTO does not accept bound parameters; escape the path literal.
    const escaped = destinationPath.replace(/'/g, "''");
    db.exec(`VACUUM INTO '${escaped}'`);
  } finally {
    db.close();
  }
}
