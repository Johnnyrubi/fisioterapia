// A agenda como a pessoa usa: com o mouse, na demonstração.
import test from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { criarServidor } from '../../scripts/servir.js';

const srv = criarServidor(fileURLToPath(new URL('../../dist-demo', import.meta.url)));
let nav, base;
test.before(async () => {
  await new Promise(ok => srv.listen(0, '127.0.0.1', ok));
  base = `http://127.0.0.1:${srv.address().port}/`;
  nav = await chromium.launch({ executablePath: process.env.CHROMIUM || undefined });
});
test.after(async () => { await nav?.close(); srv.close(); });
const caso = (nome, fn, opcoes) => test(nome, { timeout: 40_000 }, async () => {
  const ctx = await nav.newContext({ viewport: { width: 1360, height: 860 }, ...opcoes }), pg = await ctx.newPage(), problemas = [];
  pg.setDefaultTimeout(5000);
  pg.on('pageerror', e => problemas.push(e.message));
  pg.on('console', m => { if (m.type() === 'error') problemas.push(m.text()); });
  await pg.clock.install({ time: new Date('2026-12-28T10:00:00') }); // segunda-feira
  await pg.goto(base + 'entrar.html');
  await pg.click('#form-entrar .primario');
  await pg.click('#menu a[href="#agenda"]');
  await pg.waitForSelector('.ag-sessao');
  await fn(pg);
  assert.deepEqual(problemas, []);
  await ctx.close();
});
const meio = async l => { await l.scrollIntoViewIfNeeded(); const b = await l.boundingBox(); return [b.x + b.width / 2, b.y + b.height / 2]; };
/** Ponto da agenda em um dia e horário. */
const ponto = (pg, dia, hora) => pg.evaluate(([d, h]) => { const r = document.querySelector(`.ag-dia[data-dia="${d}"]`).getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 24 * h]; }, [dia, hora]);
async function arrastar(pg, de, ate) { await pg.mouse.move(...de); await pg.mouse.down(); await pg.mouse.move(de[0] + 8, de[1] + 8); await pg.mouse.move(...ate, { steps: 6 }); await pg.mouse.up(); }
/** Abre a aba em que o item está e devolve o item. */
const item = async (pg, t, aba = 'alunos') => { await pg.click(`#ag-aba-${aba}`); return pg.locator(`#ag-lista-${aba} .ag-item`, { hasText: t }).first(); };
const na = (pg, dia, t) => pg.locator(`[data-dia="${dia}"] .ag-sessao`, { hasText: t });
/** Diminui a agenda, para a manhã e a tarde caberem na janela. */
const diminuir = async pg => { await pg.click('[data-ag=menor]'); await pg.click('[data-ag=menor]'); };
const SEXTA = '2027-01-01', QUINTA = '2026-12-31';

caso('arrasta aluno e serviço, solta aluno dentro da sessão, move e estica', async pg => {
  await diminuir(pg);
  await arrastar(pg, await meio(await item(pg, 'Beatriz Amaral')), await ponto(pg, SEXTA, 12));
  const bia = na(pg, SEXTA, 'Beatriz Amaral');
  assert.match(await bia.innerText(), /12:00 – 13:00/);
  await arrastar(pg, await meio(await item(pg, 'Sessão individual', 'servicos')), await ponto(pg, QUINTA, 11));
  const s = na(pg, QUINTA, 'Sessão individual');
  assert.match(await s.innerText(), /11:00 – 12:00/);
  await arrastar(pg, await meio(await item(pg, 'Dalva Ribeiro')), await meio(s));
  await na(pg, QUINTA, 'Dalva Ribeiro').waitFor();
  await arrastar(pg, await meio(await item(pg, 'Marina Couto')), await meio(s));
  await na(pg, QUINTA, 'Marina Couto, Dalva Ribeiro').waitFor();
  assert.equal(await pg.locator(`[data-dia="${QUINTA}"] .ag-sessao`).count(), 2);

  await arrastar(pg, await ponto(pg, QUINTA, 11.5), await ponto(pg, SEXTA, 14.75)); // pega no meio: o começo vai para 14:15
  assert.match(await na(pg, SEXTA, 'Sessão individual').innerText(), /14:15 – 15:15/);
  let [x, y] = await ponto(pg, SEXTA, 15.25);
  await arrastar(pg, [x, y - 4], await ponto(pg, SEXTA, 16.5));
  assert.match(await na(pg, SEXTA, 'Sessão individual').innerText(), /14:15 – 16:30/);
  [x, y] = await ponto(pg, SEXTA, 14.25);
  await arrastar(pg, [x, y + 3], await ponto(pg, SEXTA, 15));
  assert.match(await na(pg, SEXTA, 'Sessão individual').innerText(), /15:00 – 16:30/);
});
caso('botão direito clona e exclui; dois cliques editam; Esc desiste de arrastar', async pg => {
  await diminuir(pg);
  const aula = na(pg, '2026-12-30', 'Aula de coluna');
  await aula.click({ button: 'right' });
  await pg.click('[data-menu=clonar]');
  await pg.waitForFunction(() => document.querySelectorAll('[data-dia="2026-12-30"] .ag-sessao').length === 3);
  assert.match((await aula.allInnerTexts()).join('|'), /10:00 – 11:00[^]*11:00 – 12:00/);
  await aula.last().click({ button: 'right' });
  await pg.click('[data-menu=excluir]');
  await pg.click('#confirma .primario');
  await pg.waitForFunction(() => document.querySelectorAll('[data-dia="2026-12-30"] .ag-sessao').length === 2);

  await aula.dblclick();
  await pg.waitForSelector('#ficha[open]');
  assert.equal(await pg.inputValue('#f-inicio'), '10:00');
  assert.equal(await pg.locator('#ficha [data-ref]:checked').count(), 2);
  await pg.fill('#ficha [data-filtrar]', 'livia');
  await pg.check('#ficha label:has-text("Lívia Moretti") input');
  await pg.fill('#f-fim', '09:00');
  await pg.click('#ficha .primario');
  await pg.waitForSelector('#f-fim-erro');
  await pg.fill('#f-fim', '11:30');
  await pg.fill('#f-nome', '<b>Turma</b>');
  await pg.click('#ficha .primario');
  const turma = na(pg, '2026-12-30', '<b>Turma</b>');
  assert.match(await turma.innerText(), /10:00 – 11:30[^]*Lívia Moretti/);

  await pg.mouse.move(...await meio(turma)); await pg.mouse.down(); await pg.mouse.move(...await ponto(pg, SEXTA, 15), { steps: 4 });
  await pg.waitForSelector('.ag-previa');
  await pg.keyboard.press('Escape'); await pg.mouse.up();
  assert.equal(await turma.count(), 1);
  assert.equal(await pg.locator('.ag-previa, .ag-fantasma').count(), 0);
});
caso('dia, mês e ano; tamanho da agenda e das listas; soltar no mês', async pg => {
  const alto = () => pg.locator('.ag-dia').first().evaluate(e => e.offsetHeight), antes = await alto();
  await pg.click('[data-ag=maior]');
  assert.ok(await alto() > antes);
  await pg.click('[data-ag=menor]'); await pg.click('[data-ag=menor]');
  assert.ok(await alto() < antes);
  const larga = () => pg.locator('.ag-listas').evaluate(e => e.offsetWidth), l = await larga(), d = await meio(pg.locator('.ag-divisor'));
  await arrastar(pg, d, [d[0] + 100, d[1]]);
  assert.ok(Math.abs(await larga() - l - 100) < 3);

  await pg.selectOption('.ag-vista', 'mes');
  await pg.waitForFunction(() => document.querySelectorAll('.ag-celula .ag-sessao').length > 5);
  await arrastar(pg, await meio(await item(pg, 'Lívia Moretti')), await meio(pg.locator('.ag-celula[data-dia="2026-12-16"]')));
  assert.match(await na(pg, '2026-12-16', 'Lívia').innerText(), /08:00/);
  await arrastar(pg, await meio(na(pg, '2026-12-16', 'Lívia')), await meio(pg.locator('.ag-celula[data-dia="2026-12-17"]')));
  await na(pg, '2026-12-17', 'Lívia').waitFor();
  await pg.selectOption('.ag-vista', 'ano');
  await pg.waitForSelector('.ag-ano [data-dia="2026-12-17"].tem');
  assert.equal(await pg.locator('.ag-ano section').count(), 12);
  await pg.click('.ag-ano [data-dia="2026-12-17"]');
  await na(pg, '2026-12-17', 'Lívia').waitFor();
  assert.equal(await pg.locator('.ag-dia').count(), 1);
  await pg.click('[data-ag=depois]');
  assert.match(await pg.innerText('.ag-titulo'), /18 de dezembro/);
});
caso('sessões e alunos ficam em abas, uma de cada vez', async pg => {
  const ver = async () => [await pg.isVisible('#ag-lista-servicos'), await pg.isVisible('#ag-lista-alunos')];
  assert.deepEqual(await ver(), [true, false]);
  await pg.click('#ag-aba-alunos');
  assert.deepEqual(await ver(), [false, true]);
  await pg.fill('.ag-busca', 'livia');
  assert.equal(await pg.locator('.ag-alunos .ag-item').count(), 1);
  await pg.focus('#ag-aba-alunos'); await pg.keyboard.press('ArrowLeft');
  assert.deepEqual(await ver(), [true, false]);
});
caso('teclado: Enter abre e Delete pergunta', async pg => {
  const aula = na(pg, '2026-12-30', 'Aula de coluna');
  await aula.focus(); await pg.keyboard.press('Enter');
  await pg.waitForSelector('#ficha[open]'); await pg.click('#ficha [data-fechar]');
  await aula.focus(); await pg.keyboard.press('Delete');
  await pg.waitForSelector('#confirma[open]');
});
caso('avisa quando o aluno já tem sessão no horário', async pg => {
  await arrastar(pg, await meio(await item(pg, 'Dalva Ribeiro')), await ponto(pg, '2026-12-28', 7.5));
  await pg.waitForSelector('#aviso:has-text("Dalva Ribeiro já tem outra sessão")');
});
for (const width of [390, 1100]) caso(`nada vaza para o lado em ${width}px, e o toque abre a ficha`, async pg => {
  for (const v of ['dia', 'semana', 'mes', 'ano']) {
    await pg.selectOption('.ag-vista', v);
    assert.ok(await pg.evaluate(() => document.documentElement.scrollWidth <= innerWidth), v);
  }
  await pg.selectOption('.ag-vista', 'dia');
  await pg.locator('.ag-sessao').first().tap();
  await pg.waitForSelector('#ficha[open]');
}, { viewport: { width, height: 800 }, hasTouch: true });
