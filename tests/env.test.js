/**
 * @file tests/env.test.js
 * @description Unit tests for environment parsing helpers.
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import { toId, toIdList, toStringList, toInt, toBool } from '../src/utils/env.js';

test('toId rejects placeholders and junk', () => {
  assert.equal(toId('  123456789012345678 '), '123456789012345678');
  assert.equal(toId(''), null);
  assert.equal(toId(undefined), null);
  assert.equal(toId('your_channel_id_here'), null);
  assert.equal(toId('abc'), null);
});

test('lists split and dedupe', () => {
  const a = '111111111111111111';
  const b = '222222222222222222';
  assert.deepEqual(toIdList(`${a}, ${b},${b} ,x`), [a, b]);
  assert.deepEqual(toStringList(' Foo, bar ,foo'), ['foo', 'bar']);
});

test('numbers and booleans clamp and default', () => {
  assert.equal(toInt('7', 3, { min: 1, max: 5 }), 5);
  assert.equal(toInt('x', 3), 3);
  assert.equal(toBool('true', false), true);
  assert.equal(toBool(undefined, true), true);
});
