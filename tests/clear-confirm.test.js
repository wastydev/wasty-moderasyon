/**
 * @file tests/clear-confirm.test.js
 * @description /clear is destructive and irreversible: it must only delete
 * when the moderator explicitly confirms.
 */

import './setup.js';
import test from 'node:test';
import assert from 'node:assert/strict';

import { isClearConfirmed } from '../src/commands/moderation/clear.js';

test('bulk delete is refused without explicit confirmation', () => {
  assert.equal(isClearConfirmed(false), false);
  assert.equal(isClearConfirmed(undefined), false);
  assert.equal(isClearConfirmed(null), false);
});

test('bulk delete proceeds only when confirm is true', () => {
  assert.equal(isClearConfirmed(true), true);
});
