/**
 * @file tests/unmute-guard.test.js
 * @description /unmute must not clear a quarantine role or act without a
 * recorded active mute case.
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import { getUnmuteBlockReason } from '../src/utils/unmuteGuard.js';

test('quarantine blocks unmute even when a mute case exists', () => {
  assert.equal(getUnmuteBlockReason({ isQuarantined: true, hasActiveMute: true }), 'quarantined');
});

test('missing active mute case blocks the role removal', () => {
  assert.equal(
    getUnmuteBlockReason({ isQuarantined: false, hasActiveMute: false }),
    'no-active-mute',
  );
});

test('an active mute case allows unmute', () => {
  assert.equal(getUnmuteBlockReason({ isQuarantined: false, hasActiveMute: true }), null);
});
