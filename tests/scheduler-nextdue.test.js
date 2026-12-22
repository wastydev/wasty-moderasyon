/**
 * @file tests/scheduler-nextdue.test.js
 * @description Precise scheduler (next-due timer) davranışlarını test eder:
 * next-due timer kurulumu, süre bitişinde işleme, backstop, shutdown
 * temizliği ve double-close koruması. Sahte saat kullanılır; gerçek
 * setTimeout/Date.now beklemesi yoktur.
 */

import './setup.js';
import test, { before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { initDatabase, closeDatabase, run, get } from '../src/database/db.js';
import { migrate } from '../src/database/migrate.js';
import { createCase, getCase, findNextExpiryAt } from '../src/managers/caseManager.js';
import {
  resolveExpiryAction,
  resolveCase,
  processDueCases,
  startScheduler,
  stopScheduler,
  isSchedulerRunning,
  setTimerApi,
} from '../src/managers/punishmentScheduler.js';

const dir = mkdtempSync(join(tmpdir(), 'scheduler-nextdue-'));
const GUILD = '123456789012345678';

before(() => {
  initDatabase(join(dir, 'test.db'));
  migrate();
});

beforeEach(() => {
  run('DELETE FROM case_events');
  run('DELETE FROM cases');
});

after(() => {
  closeDatabase();
  rmSync(dir, { recursive: true, force: true });
});

/**
 * Sahte saat + timer kaydı. `advance` saati ilerletir; `runDue` vadesi
 * gelen timer'ları tetikler. Taban zaman gerçek saate hizalanır, böylece
 * createCase ile üretilen expires_at değerleri ile uyumlu çalışır.
 */
function createFakeClock() {
  let current = Date.now();
  const timers = new Map(); // handle -> { fn, at }
  let nextId = 1;

  const api = {
    now: () => current,
    set: (fn, ms) => {
      const handle = { id: nextId++ };
      timers.set(handle, { fn, at: current + ms });
      return handle;
    },
    clear: (handle) => {
      timers.delete(handle);
    },
    advance: (ms) => {
      current += ms;
    },
    pending: () => timers.size,
    runDue: async () => {
      const due = [...timers.entries()].filter(([, t]) => t.at <= current).map(([h]) => h);
      for (const handle of due) {
        const timer = timers.get(handle);
        timers.delete(handle);
        await timer.fn();
      }
    },
  };
  return api;
}

const logSilencer = async (fn) => {
  const original = console.log;
  console.log = () => {};
  try {
    return await fn();
  } finally {
    console.log = original;
  }
};

test('case type maps to expiry action (unchanged behaviour)', () => {
  assert.equal(resolveExpiryAction('tempban'), 'unban');
  assert.equal(resolveExpiryAction('timeout'), 'timeout');
  assert.equal(resolveExpiryAction('mute'), 'mute');
  assert.equal(resolveExpiryAction('warn'), null);
  assert.equal(resolveExpiryAction('automod'), null);
});

test('findNextExpiryAt returns the earliest future expiry', () => {
  const due = createCase({
    guildId: GUILD,
    userId: 'u1',
    moderatorId: 'm1',
    type: 'tempban',
    durationMs: 5000,
  });
  const later = createCase({
    guildId: GUILD,
    userId: 'u2',
    moderatorId: 'm1',
    type: 'tempban',
    durationMs: 60000,
  });

  const nowSec = Math.floor(Date.now() / 1000);
  const next = findNextExpiryAt(nowSec);
  assert.equal(next, due.expires_at);
  assert.ok(next < later.expires_at);
});

test('processDueCases deactivates expired cases and skips future ones', async () => {
  const expired = createCase({
    guildId: GUILD,
    userId: 'u1',
    moderatorId: 'm1',
    type: 'warn', // action null → auto-close
    durationMs: 5000,
  });
  const future = createCase({
    guildId: GUILD,
    userId: 'u2',
    moderatorId: 'm1',
    type: 'warn',
    durationMs: 60000,
  });

  await logSilencer(() => processDueCases({}, getCase(future.id).expires_at - 1));

  assert.equal(getCase(expired.id).active, 0);
  assert.equal(getCase(future.id).active, 1);
});

test('resolveCase double-close guard skips already deactivated cases', async () => {
  const row = createCase({
    guildId: GUILD,
    userId: 'u1',
    moderatorId: 'm1',
    type: 'warn',
    durationMs: 5000,
  });

  await logSilencer(() => resolveCase({}, row));
  assert.equal(getCase(row.id).active, 0);

  const closedAfterFirst = get(
    "SELECT COUNT(*) AS count FROM case_events WHERE case_id = ? AND event_type = 'closed'",
    [row.id],
  ).count;

  // Second call must be a no-op (no error, no extra closed event)
  await logSilencer(() => resolveCase({}, row));
  assert.equal(getCase(row.id).active, 0);
  const closedAfterSecond = get(
    "SELECT COUNT(*) AS count FROM case_events WHERE case_id = ? AND event_type = 'closed'",
    [row.id],
  ).count;

  assert.equal(closedAfterSecond, closedAfterFirst);
});

test('next-due timer is scheduled at exact expiry and processes due cases', async () => {
  const clock = createFakeClock();
  setTimerApi({ now: clock.now, setTimeout: clock.set, clearTimeout: clock.clear });

  const dueCase = createCase({
    guildId: GUILD,
    userId: 'u1',
    moderatorId: 'm1',
    type: 'warn',
    durationMs: 5000,
  });

  const client = { guilds: { cache: new Map() }, user: { id: 'bot', tag: 'bot#0001' } };
  startScheduler(client, { now: clock.now, setTimeout: clock.set, clearTimeout: clock.clear });

  try {
    assert.equal(isSchedulerRunning(), true);
    assert.ok(clock.pending() > 0, 'precise timer should be armed');

    // expires_at saniye hassasiyetindedir; timer'ın gerçek gecikmesini hesapla.
    const delayMs = dueCase.expires_at * 1000 - clock.now();
    assert.ok(delayMs > 0 && delayMs <= 5000);

    // Advance to 1 ms before exact expiry; nothing should fire yet
    clock.advance(delayMs - 1);
    await clock.runDue();
    assert.equal(getCase(dueCase.id).active, 1);

    // Advance past the expiry; precise timer fires and resolves the case
    clock.advance(2);
    await clock.runDue();
    assert.equal(getCase(dueCase.id).active, 0);
  } finally {
    stopScheduler();
  }
});

test('stopScheduler clears timers and isSchedulerRunning flips to false', async () => {
  const clock = createFakeClock();
  setTimerApi({ now: clock.now, setTimeout: clock.set, clearTimeout: clock.clear });

  createCase({
    guildId: GUILD,
    userId: 'u1',
    moderatorId: 'm1',
    type: 'warn',
    durationMs: 5000,
  });

  const client = { guilds: { cache: new Map() }, user: { id: 'bot', tag: 'bot#0001' } };
  startScheduler(client, { now: clock.now, setTimeout: clock.set, clearTimeout: clock.clear });
  assert.equal(isSchedulerRunning(), true);
  assert.ok(clock.pending() > 0);

  stopScheduler();
  assert.equal(isSchedulerRunning(), false);
  assert.equal(clock.pending(), 0);
});

test('backstop sweep resolves cases even without precise timer firing', async () => {
  const clock = createFakeClock();
  setTimerApi({ now: clock.now, setTimeout: clock.set, clearTimeout: clock.clear });

  const dueCase = createCase({
    guildId: GUILD,
    userId: 'u1',
    moderatorId: 'm1',
    type: 'warn',
    durationMs: 5000,
  });

  // Backstop sweep uses real wall-clock time via processDueCases' override
  await logSilencer(() => processDueCases({}, Math.floor(Date.now() / 1000) + 10));
  assert.equal(getCase(dueCase.id).active, 0);
});
