/**
 * @file tests/embedBuilder.test.js
 * @description Brand, palette and safe-limit tests for the shared embed factory.
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import {
  BRAND,
  EmbedColor,
  createEmbed,
  success,
  error,
  warn,
  info,
  field,
  truncate,
} from '../src/utils/embedBuilder.js';

test('embed factory applies defaults, timestamp and brand footer', () => {
  const json = createEmbed({ title: 'Başlık', description: 'Açıklama' }).toJSON();

  assert.equal(json.title, 'Başlık');
  assert.equal(json.description, 'Açıklama');
  assert.equal(json.color, EmbedColor.INFO);
  assert.ok(json.timestamp);
  assert.equal(json.footer.text, BRAND);
  assert.equal(BRAND, 'Moderasyon');
});

test('variant helpers append the brand to custom footers and keep palette colors', () => {
  const ok = success('Tamam', 'Gövde', { footer: 'Case 0001' }).toJSON();
  assert.equal(ok.color, EmbedColor.SUCCESS);
  assert.equal(ok.footer.text, `Case 0001 • ${BRAND}`);

  assert.equal(error('Hata', 'x').toJSON().color, EmbedColor.ERROR);
  assert.equal(warn('Uyarı', 'x').toJSON().color, EmbedColor.WARN);
  assert.equal(info('Bilgi', 'x').toJSON().color, EmbedColor.INFO);
});

test('long title/description/fields/footer are truncated to Discord limits', () => {
  const json = createEmbed({
    title: 'T'.repeat(400),
    description: 'D'.repeat(5000),
    footer: 'F'.repeat(3000),
    fields: [{ name: 'Boş', value: '', inline: false }, field('Uzun', 'x'.repeat(1500), true)],
  }).toJSON();

  assert.equal(json.title.length, 256);
  assert.equal(json.description.length, 4096);
  assert.ok(json.footer.text.length <= 2048);
  assert.ok(json.footer.text.endsWith(`• ${BRAND}`));
  assert.equal(json.fields[0].value, '—');
  assert.equal(json.fields[1].value.length, 1024);
  assert.equal(json.fields[1].inline, true);
});

test('helper functions enforce limits', () => {
  assert.equal(truncate('abc', 3), 'abc');
  assert.equal(truncate('abcd', 3), 'ab…');
  assert.deepEqual(field('Ad', '   '), { name: 'Ad', value: '—', inline: false });
});
