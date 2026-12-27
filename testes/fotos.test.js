import test from 'node:test';
import assert from 'node:assert/strict';
import { reconhecer, encaixar } from '../public/fotos.js';

const b = s => Uint8Array.from(s, c => c.charCodeAt(0));
test('reconhece a foto pelo conteúdo, não pelo nome', () => {
  assert.equal(reconhecer(b('\xff\xd8\xff\xe0')), 'image/jpeg');
  assert.equal(reconhecer(b('\x89PNG\r\n\x1a\n')), 'image/png');
  assert.equal(reconhecer(b('RIFF0000WEBP')), 'image/webp');
  for (const s of ['', '<svg onload=x>', '<html>', 'GIF89a', 'RIFF0000WAVE', '%PDF-1.7']) assert.equal(reconhecer(b(s)), '', s);
});
test('reduz mantendo a proporção e nunca aumenta', () => {
  assert.deepEqual(encaixar(4000, 3000, 1600), [1600, 1200]);
  assert.deepEqual(encaixar(100, 50, 1600), [100, 50]);
  assert.deepEqual(encaixar(9000, 1, 160), [160, 1]);
});
