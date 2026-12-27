import test from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { criarServidor } from '../../scripts/servir.js';

test('página inicial: links certos, sem promessa falsa, sem erro e sem vazar para o lado', { timeout: 60_000 }, async () => {
  const srv = criarServidor(fileURLToPath(new URL('../../dist', import.meta.url)));
  await new Promise(ok => srv.listen(0, '127.0.0.1', ok));
  const nav = await chromium.launch({ executablePath: process.env.CHROMIUM || undefined });
  try {
    const pg = await nav.newPage(), erros = [], base = `http://127.0.0.1:${srv.address().port}/`;
    pg.on('pageerror', e => erros.push(e.message));
    pg.on('console', x => { if (x.type() === 'error') erros.push(x.text()); });
    for (const width of [320, 390, 768, 1280]) {
      await pg.setViewportSize({ width, height: 800 });
      await pg.goto(base);
      await pg.evaluate(() => document.fonts.ready);
      assert.ok(await pg.evaluate(() => document.documentElement.scrollWidth <= innerWidth), String(width));
    }
    assert.notEqual(await pg.evaluate(() => getComputedStyle(document.querySelector('.petala')).fill), 'rgb(0, 0, 0)', 'a coluna precisa ter cor');
    const links = await pg.$$eval('a', as => as.map(a => a.getAttribute('href')));
    for (const l of new Set(links)) {
      if (l.startsWith('#')) assert.ok(await pg.$(l), l);
      else assert.ok((await pg.request.get(base + l)).ok(), l);
    }
    assert.match(await pg.innerText('.breve h3'), /Agendamento\s+Em breve/);
    assert.equal(await pg.locator('h1').count(), 1);
    assert.ok((await pg.request.get(base + 'entrar')).ok());
    assert.deepEqual(erros, []);
  } finally { await nav.close(); srv.close(); }
});
