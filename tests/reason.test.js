/**
 * @file tests/reason.test.js
 * @description Unit test for the /reason audit log payload.
 */

import './setup.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { buildReasonLog } from '../src/commands/moderation/reason.js';

test('reason log includes old reason, new reason and case number', () => {
  const embed = buildReasonLog(
    { id: 7, user_id: '111111111111111111', reason: 'eski sebep' },
    'yeni sebep',
    '222222222222222222',
  );
  const json = JSON.stringify(embed.data);

  assert.ok(json.includes('eski sebep'));
  assert.ok(json.includes('yeni sebep'));
  assert.ok(json.includes('0007'));
});
