// A CSP precisa barrar de fato o que não veio do site.
import test from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { criarServidor } from '../../scripts/servir.js';

test('CSP barra script injetado, envio de dados para fora e uso dentro de outro site', { timeout: 30_000 }, async () => {
  const srv = criarServidor(fileURLToPath(new URL('../../dist-demo', import.meta.url)));
  await new Promise(ok => srv.listen(0, '127.0.0.1', ok));
  const nav = await chromium.launch({ executablePath: process.env.CHROMIUM || undefined });
  try {
    const pg = await nav.newPage(), base = `http://127.0.0.1:${srv.address().port}/`;
    await pg.goto(base + 'entrar.html');
    const r = await pg.evaluate(async () => {
      const s = document.createElement('script'); s.textContent = 'window.invadido = 1'; document.body.append(s);
      document.body.insertAdjacentHTML('beforeend', '<img src="x" onerror="window.invadido = 2">');
      const saiu = await fetch('https://exemplo.invalid/').then(() => 'saiu', () => 'barrado');
      await new Promise(ok => setTimeout(ok, 200));
      return { invadido: window.invadido, saiu };
    });
    assert.deepEqual(r, { invadido: undefined, saiu: 'barrado' });
    const cab = (await pg.goto(base + 'entrar.html')).headers();
    assert.match(cab['content-security-policy'], /frame-ancestors 'none'/);
    assert.doesNotMatch(cab['content-security-policy'], /unsafe/);
  } finally { await nav.close(); srv.close(); }
});
