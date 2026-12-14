/**
 * @file tests/backup.test.js
 * @description SQLite backup must produce a readable snapshot while the
 * source database is in WAL mode.
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import Database from 'better-sqlite3';
import { mkdtempSync, rmSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createBackup } from '../src/utils/backup.js';

const dir = mkdtempSync(join(tmpdir(), 'backup-'));

test('createBackup writes a readable snapshot', () => {
  const source = join(dir, 'source.db');
  const destination = join(dir, 'nested', 'snapshot.db');

  const db = new Database(source);
  db.pragma('journal_mode = WAL');
  db.exec('CREATE TABLE items (id INTEGER PRIMARY KEY, name TEXT NOT NULL)');
  db.prepare('INSERT INTO items (id, name) VALUES (?, ?)').run(1, 'alpha');
  db.close();

  createBackup(source, destination);
  assert.equal(existsSync(destination), true);

  const copy = new Database(destination, { readonly: true });
  const row = copy.prepare('SELECT id, name FROM items WHERE id = 1').get();
  copy.close();
  assert.deepEqual(row, { id: 1, name: 'alpha' });
});

test.after(() => {
  rmSync(dir, { recursive: true, force: true });
});
