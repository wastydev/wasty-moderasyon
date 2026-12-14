/**
 * @file tests/durations.test.js
 * @description Unit tests for duration parsing/formatting.
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import { parseDuration, formatDuration } from '../src/utils/durations.js';

test('parseDuration handles combined units', () => {
  assert.equal(parseDuration('1h30m'), 90 * 60 * 1000);
  assert.equal(parseDuration('7d'), 7 * 24 * 60 * 60 * 1000);
  assert.equal(parseDuration('1w'), 7 * 24 * 60 * 60 * 1000);
  assert.equal(parseDuration('15m'), 15 * 60 * 1000);
  assert.equal(parseDuration('0m'), null);
  assert.equal(parseDuration('abc'), null);
});

test('formatDuration renders Turkish units', () => {
  assert.equal(formatDuration(90 * 60 * 1000), '1 saat 30 dakika');
  assert.equal(formatDuration(7 * 24 * 60 * 60 * 1000), '1 hafta');
  assert.equal(formatDuration(0), '0 saniye');
});
