/**
 * @file tests/automod.test.js
 * @description Unit tests for pure automod rule matchers.
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import {
  containsBadWord,
  containsInvite,
  containsLink,
  exceedsMentionLimit,
  isSpamming,
  isExempt,
  normalizeTurkish,
} from '../src/managers/automod.js';

test('bad word matching is turkish-case insensitive', () => {
  assert.equal(containsBadWord('SENİ ÇOK SEVDİM', ['sev']), true);
  assert.equal(containsBadWord('merhaba', ['küfür']), false);
  assert.equal(normalizeTurkish('İSTANBUL'), 'istanbul');
});

test('invite and link detection', () => {
  assert.equal(containsInvite('join discord.gg/abc'), true);
  assert.equal(containsInvite('discord.com/invite/abc'), true);
  assert.equal(containsInvite('discordapp.com/invite/abc'), true);
  assert.equal(containsInvite('merhaba'), false);
  assert.equal(containsLink('bak https://evil.example'), true);
  assert.equal(containsLink('merhaba'), false);
});

test('mentions, spam and exemptions', () => {
  assert.equal(exceedsMentionLimit(6, 5), true);
  assert.equal(exceedsMentionLimit(5, 5), false);
  assert.equal(isSpamming([1, 2, 3, 4, 5], 5000, { count: 5, windowMs: 5000 }), true);
  assert.equal(isSpamming([1, 2, 3], 5000, { count: 5, windowMs: 5000 }), false);
  assert.equal(isExempt({ isBot: true }, { whitelist: [], enabled: true }), true);
  assert.equal(isExempt({ channelId: 'W' }, { whitelist: ['W'], enabled: true }), true);
  assert.equal(isExempt({}, { whitelist: [], enabled: false }), true);
  assert.equal(isExempt({ channelId: 'C' }, { whitelist: [], enabled: true }), false);
});
