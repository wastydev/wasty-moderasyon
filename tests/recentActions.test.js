/**
 * @file tests/recentActions.test.js
 * @description Unit tests for the short-lived bot action registry.
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import { markRecent, consumeRecent } from '../src/utils/recentActions.js';

test('recent actions are consumed once', () => {
  markRecent('ban:1', 5000);
  assert.equal(consumeRecent('ban:1'), true);
  assert.equal(consumeRecent('ban:1'), false);
});

test('expired and unknown entries are not consumed', () => {
  markRecent('unban:2', 0);
  assert.equal(consumeRecent('unban:2'), false);
  assert.equal(consumeRecent('missing:3'), false);
});
