/**
 * @file tests/scheduler.test.js
 * @description Unit tests for the punishment expiry mapping.
 */

import './setup.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { resolveExpiryAction } from '../src/managers/punishmentScheduler.js';

test('case type maps to expiry action', () => {
  assert.equal(resolveExpiryAction('ban'), 'unban');
  assert.equal(resolveExpiryAction('tempban'), 'unban');
  assert.equal(resolveExpiryAction('softban'), 'unban');
  assert.equal(resolveExpiryAction('timeout'), 'timeout');
  assert.equal(resolveExpiryAction('mute'), 'mute');
  assert.equal(resolveExpiryAction('warn'), null);
  assert.equal(resolveExpiryAction('automod'), null);
});
