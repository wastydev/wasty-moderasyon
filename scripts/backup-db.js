/**
 * @file scripts/backup-db.js
 * @description Creates a daily-style SQLite snapshot under backups/ and
 * keeps the newest seven files. Run with: npm run backup
 */

import { existsSync, readdirSync, statSync, unlinkSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createBackup } from '../src/utils/backup.js';
import { info, error } from '../src/utils/logger.js';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const source = process.env.DB_PATH || join(root, 'data', 'bot.db');
const backupDir = process.env.BACKUP_DIR || join(root, 'backups');
const keep = Math.max(1, Number.parseInt(process.env.BACKUP_KEEP || '7', 10) || 7);

/**
 * Deletes all but the newest `keep` snapshots.
 * @returns {string[]} Removed file names
 */
function pruneBackups() {
  if (!existsSync(backupDir)) return [];

  const snapshots = readdirSync(backupDir)
    .filter((name) => name.startsWith('bot-') && name.endsWith('.db'))
    .map((name) => {
      const path = join(backupDir, name);
      return { name, path, mtime: statSync(path).mtimeMs };
    })
    .sort((a, b) => b.mtime - a.mtime);

  const removed = [];
  for (const snapshot of snapshots.slice(keep)) {
    unlinkSync(snapshot.path);
    removed.push(snapshot.name);
  }
  return removed;
}

try {
  if (!existsSync(source)) {
    throw new Error(`Veritabanı bulunamadı: ${source}`);
  }

  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  const destination = join(backupDir, `bot-${stamp}.db`);
  createBackup(source, destination);

  const removed = pruneBackups();
  info(`Yedek oluşturuldu: ${destination}`, 'BACKUP');
  if (removed.length > 0) {
    info(`Eski yedekler silindi: ${removed.join(', ')}`, 'BACKUP');
  }
  info(`Saklama politikası: en yeni ${keep} dosya`, 'BACKUP');
} catch (err) {
  error(`Yedekleme başarısız: ${err.message}`, 'BACKUP');
  process.exitCode = 1;
}
