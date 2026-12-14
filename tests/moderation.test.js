/**
 * @file tests/moderation.test.js
 * @description Unit tests for escalation tiers and duration capping.
 */

import './setup.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { pickEscalationAction, capDuration } from '../src/utils/moderation.js';

const thresholds = { timeoutAt: 3, kickAt: 5, banAt: 7 };

test('escalation tiers fire once', () => {
  assert.equal(pickEscalationAction(2, 0, thresholds), null);
  assert.equal(pickEscalationAction(3, 0, thresholds), 'timeout');
  assert.equal(pickEscalationAction(3, 1, thresholds), null);
  assert.equal(pickEscalationAction(5, 1, thresholds), 'kick');
  assert.equal(pickEscalationAction(5, 2, thresholds), null);
  assert.equal(pickEscalationAction(7, 2, thresholds), 'ban');
  assert.equal(pickEscalationAction(7, 3, thresholds), null);
  assert.equal(pickEscalationAction(99, 0, { timeoutAt: 0, kickAt: 0, banAt: 0 }), null);
});

test('capDuration clamps', () => {
  assert.equal(capDuration(5000, 1000), 1000);
  assert.equal(capDuration(500, 1000), 500);
});
