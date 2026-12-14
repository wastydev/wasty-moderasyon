/**
 * @file tests/quarantine.test.js
 * @description Quarantine prefers its own role so /unmute cannot clear it.
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import { resolveQuarantineRoleId } from '../src/utils/quarantine.js';

test('prefers the dedicated quarantine role', () => {
  assert.equal(
    resolveQuarantineRoleId({ quarantine: '111111111111111111', muted: '222222222222222222' }),
    '111111111111111111',
  );
});

test('falls back to the muted role for backward compatibility', () => {
  assert.equal(
    resolveQuarantineRoleId({ quarantine: null, muted: '222222222222222222' }),
    '222222222222222222',
  );
});

test('returns null when neither role is configured', () => {
  assert.equal(resolveQuarantineRoleId({}), null);
  assert.equal(resolveQuarantineRoleId({ quarantine: '', muted: '' }), null);
});
