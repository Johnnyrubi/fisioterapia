// Percorre as telas em um Chromium de verdade, com os cabeçalhos de segurança ligados.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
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

/** Abre uma página limpa; o teste falha se houver erro no console (a CSP também acusa ali). */
const caso = (nome, fn, opcoes) => test(nome, { timeout: 30_000 }, async () => {
  const ctx = await nav.newContext(opcoes), pg = await ctx.newPage(), problemas = [];
  pg.setDefaultTimeout(5000);
  pg.on('pageerror', e => problemas.push(e.message));
  pg.on('console', m => { if (m.type() === 'error') problemas.push(m.text()); });
  await pg.clock.install();
  await pg.goto(base + 'entrar.html');
  await fn(pg);
  assert.deepEqual(problemas, []);
  await ctx.close();
});
const entrar = async pg => { await pg.click('#form-entrar .primario'); await pg.waitForSelector('#lista table'); };
const filtros = pg => pg.click('.aba-filtros');
const nomes = pg => pg.locator('#lista tbody tr td:first-child').allInnerTexts();

caso('entra, busca, filtra e abre "Todos" de novo', async pg => {
  await entrar(pg);
  assert.equal((await nomes(pg)).length, 6);
  await pg.fill('#busca', 'livia');
  await pg.waitForFunction(() => document.querySelectorAll('#lista tbody tr').length === 1);
  await pg.fill('#busca', '');
  assert.ok(await pg.isHidden('#ferramentas'));
  await filtros(pg);
  await pg.click('[data-filtro="Alta"]');
  assert.match((await nomes(pg)).join('|'), /^Sérgio Tavares[^|]*$/);
  await pg.click('[data-filtro=""]');
  assert.equal((await nomes(pg)).length, 6);
});
caso('tabela: ordena pela coluna, agrupa, filtra e volta como estava', async pg => {
  await entrar(pg);
  const primeiros = async () => (await pg.locator('#lista .nome').allInnerTexts()).join('|');
  await pg.click('[data-ordem=nome]');
  await pg.click('[data-ordem=nome]');
  assert.match(await primeiros(), /^Sérgio[^]*Beatriz Amaral$/);
  assert.equal(await pg.getAttribute('th:has([data-ordem=nome])', 'aria-sort'), 'descending');
  await filtros(pg);
  await pg.selectOption('#ordenar', 'valor');
  assert.deepEqual(await pg.locator('#sentido option').allInnerTexts(), ['Menor valor primeiro', 'Maior valor primeiro']);
  await pg.selectOption('#sentido', '-1');
  assert.match(await primeiros(), /^João Pedro Salles\|/);
  await pg.selectOption('#agrupar', 'situacao');
  assert.deepEqual((await pg.locator('.grupo th').allInnerTexts()).map(t => t.replace(/\s*\d+$/, '')), ['Em tratamento', 'Aguardando avaliação', 'Alta']);
  await pg.selectOption('[data-coluna=profissional_id]', 'Helena Duarte');
  assert.equal(await pg.locator('#lista tbody tr:not(.grupo)').count(), 2);
  await pg.locator('#lista .nome').first().click();
  await pg.waitForSelector('#pagina');
  await pg.click('.voltar');
  await pg.waitForSelector('#lista .grupo');
  assert.equal(await pg.locator('#lista tbody tr:not(.grupo)').count(), 2);
  await pg.click('[data-acao=limpar-filtros]');
  assert.equal(await pg.locator('#lista tbody tr').count(), 6);
});
caso('todas as tabelas têm a aba de filtros, com agrupar e ordenar', async pg => {
  await entrar(pg);
  for (const [secao, grupo] of [['pacientes', 'pagamento'], ['profissionais', 'situacao'], ['servicos', 'modalidade'], ['contratos', 'servico'], ['documentos', 'categoria'], ['financas', 'situacao'], ['usuarios', 'permissao']]) {
    await pg.click(`#menu a[href="#${secao}"]`);
    await pg.waitForFunction(s => location.hash === '#' + s && document.querySelector('#menu [aria-current]').hash === '#' + s && document.querySelector('#lista table'), secao);
    await filtros(pg);
    const antes = await pg.locator('#lista tbody tr').count();
    await pg.selectOption('#agrupar', grupo);
    assert.ok(await pg.locator('.grupo').count() >= 1, secao);
    assert.equal(await pg.locator('#lista tbody tr:not(.grupo)').count(), antes, secao);
    await pg.locator('#lista [data-ordem]').first().click();
    assert.equal(await pg.locator('#lista [aria-sort]').count(), 1, secao);
  }
});
caso('finanças: barras e velas, clique no mês, relatório pronto, salvo e excluído, e planilha', async pg => {
  await entrar(pg);
  await pg.click('#menu a[href="#financas"]');
  await pg.waitForSelector('#grafico svg');
  assert.equal(await pg.locator('[data-ir-mes]').count(), 12);
  assert.ok(await pg.locator('.g-recebido').count() >= 9);
  await pg.click('[data-grafico=velas]');
  assert.ok(await pg.locator('.g-alta').count() >= 1 && await pg.locator('.g-queda').count() >= 1 && await pg.locator('.g-pavio').count() >= 1);
  await pg.locator('[data-ir-mes]').nth(5).hover();
  await pg.waitForSelector('#dica-grafico:has-text("Se tudo fosse pago")');
  const mes = await pg.locator('[data-ir-mes]').nth(8).getAttribute('data-ir-mes');
  await pg.locator('[data-ir-mes]').nth(8).focus();
  await pg.keyboard.press('Enter');
  assert.equal(await pg.getAttribute('.g-mes.escolhido', 'data-ir-mes'), mes);

  await pg.click('[data-pronto="1"]');
  assert.equal(await pg.inputValue('#periodo'), 'm12');
  assert.ok(await pg.locator('.g-mes.escolhido').count() >= 9);
  assert.match(await pg.innerText('.grupo'), /R\$/);
  const total = await pg.innerText('#totais');
  await filtros(pg);
  await pg.selectOption('[data-coluna=meio]', 'Pix');
  assert.notEqual(await pg.innerText('#totais'), total, 'os totais seguem os filtros');
  const linhas = await pg.locator('#lista tbody tr:not(.grupo)').count();
  await pg.click('[data-acao=guardar-relatorio]');
  await pg.fill('#f-nome', '<i>Pix</i> do ano');
  await pg.click('#ficha .primario');
  await pg.waitForSelector('[data-relatorio][aria-pressed=true]');
  await pg.click('[data-acao=limpar-filtros]');
  assert.equal(await pg.inputValue('#periodo'), 'mes');
  await pg.click('[data-relatorio]');
  assert.equal(await pg.locator('#lista tbody tr:not(.grupo)').count(), linhas);
  const [arquivo] = await Promise.all([pg.waitForEvent('download'), pg.click('[data-acao=planilha]')]);
  const texto = readFileSync(await arquivo.path(), 'utf8');
  assert.match(texto, /^\ufeff"Paciente";"Serviço"/);
  assert.equal(texto.trim().split('\r\n').length, linhas + 1);
  await pg.click('[data-tirar-relatorio]');
  await pg.click('#confirma .primario');
  await pg.waitForFunction(() => !document.querySelector('[data-relatorio]'));

  await pg.selectOption('#periodo', 'livre');
  await pg.fill('#fin-de', '2020-01-01'); await pg.fill('#fin-ate', '2020-02-01');
  await pg.waitForSelector('#lista:has-text("Nenhuma cobrança")');
});
caso('página do paciente: edita, avisa antes de sair sem salvar e cria matrícula ao lado', async pg => {
  await entrar(pg);
  await pg.click('#lista .nome:has-text("Marina Couto")');
  await pg.waitForSelector('#pagina');
  assert.equal(await pg.innerText('#conteudo h1'), 'Marina Couto');
  assert.match(await pg.innerText('#ao-lado'), /Plano 2 vezes/);
  await pg.fill('#f-nome', '');
  await pg.click('#pagina .primario');
  await pg.waitForSelector('#f-nome-erro');
  await pg.fill('#f-nome', 'Marina Couto Lima');
  await pg.click('#menu a[href="#servicos"]');
  await pg.click('#confirma [data-fechar]');
  assert.equal(await pg.inputValue('#f-nome'), 'Marina Couto Lima');
  await pg.click('#ao-lado [data-acao=contratar]');
  await pg.selectOption('#f-servico_id', { label: 'Sessão individual' });
  await pg.click('#ficha .primario');
  await pg.waitForSelector('#ao-lado :text("Sessão individual")');
  assert.equal(await pg.inputValue('#f-nome'), 'Marina Couto Lima', 'o que foi digitado continua lá');
  await pg.click('#pagina .primario');
  await pg.waitForSelector('h1:has-text("Marina Couto Lima")');
  await pg.click('#menu a[href="#servicos"]');
  await pg.waitForSelector('h1:has-text("Serviços")');
  await pg.goBack();
  await pg.fill('#f-nome', 'Outro');
  await pg.click('.voltar');
  await pg.click('#confirma .primario');
  await pg.waitForSelector('#lista .nome:has-text("Marina Couto Lima")');
});
caso('texto com HTML aparece como texto, nunca como código', async pg => {
  await entrar(pg);
  const mau = '<img src=x onerror="window.invadido=1">';
  await pg.click('[data-acao=novo]');
  await pg.fill('#f-nome', mau);
  await pg.fill('#f-nascimento', '1990-01-01');
  await pg.fill('#f-telefone', '11987654321');
  await pg.fill('#f-queixa', mau);
  await pg.click('#ficha .primario');
  await pg.waitForFunction(() => document.querySelectorAll('#lista tbody tr').length === 7);
  assert.ok((await nomes(pg)).some(n => n.includes(mau)));
  await pg.click(`[aria-label^="Excluir <img"]`);
  assert.ok((await pg.innerText('#confirma')).includes(mau));
  assert.equal(await pg.locator('#lista img, #confirma img').count(), 0);
  assert.equal(await pg.evaluate(() => window.invadido), undefined);
});
caso('conta nova espera a liberação da administração', async pg => {
  await pg.click('#form-entrar [data-tela=cadastro]');
  for (const [k, v] of Object.entries({ nome: 'Bia Reis', email: 'bia@clinica.com', telefone: '11987654321', senha: 'Vento&Mar-1987', confirmar: 'Vento&Mar-1987' })) await pg.fill(`#c-${k}`, v);
  await pg.click('#form-cadastro .primario');
  await pg.fill('#k-codigo', '123456');
  await pg.click('#form-codigo .primario');
  await pg.waitForSelector('.alerta.boa');
  assert.ok(await pg.locator('#sistema').isHidden());
  await entrar(pg);
  await pg.click('#menu a[href="#usuarios"]');
  await pg.click('[data-acao=liberar]');
  await pg.click('#confirma .primario');
  await pg.waitForFunction(() => !document.querySelector('[data-acao=liberar]'));
});
caso('serviço: a ficha muda com a modalidade e o plano exige uma forma de pagamento', async pg => {
  await entrar(pg);
  await pg.click('#menu a[href="#servicos"]');
  await filtros(pg);
  await pg.click('[data-filtro="Plano"]');
  assert.equal(await pg.locator('#lista tbody tr').count(), 2);
  await pg.click('[data-acao=novo]');
  assert.ok(await pg.locator('#f-valor').isVisible());
  assert.ok(await pg.locator('#f-valor_mensal').isHidden());
  await pg.fill('#f-valor', '999');
  await pg.selectOption('#f-modalidade', 'Plano');
  assert.ok(await pg.locator('#f-valor').isHidden());
  await pg.fill('#f-nome', 'Plano postura');
  await pg.click('#ficha .primario');
  assert.match(await pg.innerText('#f-valor_mensal-erro'), /pelo menos uma/);
  await pg.fill('#f-valor_trimestral', '1.500,00');
  await pg.click('#ficha .primario');
  const linha = pg.locator('#lista tr', { hasText: 'Plano postura' });
  const texto = (await linha.innerText()).replace(/\s+/g, ' ');
  assert.match(texto, /R\$ 1\.500,00 por trimestre equivale a R\$ 500,00 por mês/);
  assert.doesNotMatch(texto, /999/);
  await linha.locator('.nome').click();
  await pg.click('#pagina .primario'); // salvar sem mudar nada mantém o valor
  await pg.waitForSelector('#aviso:has-text("Alterações salvas")');
  await pg.click('.voltar');
  assert.match((await linha.innerText()).replace(/\s+/g, ' '), /R\$ 1\.500,00 por trimestre/);
});
caso('Johnny: cadastro, plano, cobrança, pagamento e situação de volta no paciente', async pg => {
  await entrar(pg);
  await pg.click('[data-acao=novo]');
  await pg.fill('#f-nome', 'Johnny Teste');
  await pg.fill('#f-nascimento', '1990-01-01');
  await pg.fill('#f-telefone', '11987654321');
  await pg.click('#ficha .primario');
  const linha = pg.locator('#lista tr', { hasText: 'Johnny Teste' });
  await linha.locator('[data-acao=contratar]').click();
  await pg.selectOption('#f-servico_id', { label: 'Plano 2 vezes' });
  assert.deepEqual(await pg.locator('#f-forma option').allInnerTexts(), ['Mensal', 'Trimestral', 'Anual']);
  assert.match(await pg.inputValue('#f-valor'), /640,00/);
  await pg.selectOption('#f-forma', 'Trimestral');
  assert.match(await pg.inputValue('#f-valor'), /1\.800,00/);
  await pg.check('[data-dia=seg]');
  await pg.click('#ficha .primario');
  assert.match(await pg.innerText('#f-dias-erro'), /Escolha 2 dias/);
  await pg.check('[data-dia=qua]');
  await pg.click('#ficha .primario');
  await pg.waitForSelector('#ficha', { state: 'hidden' });
  assert.match(await linha.innerText(), /Plano 2 vezes: a pagar/);
  await pg.click('#menu a[href="#financas"]');
  await linha.locator('[data-acao=receber]').click();
  await pg.click('#ficha .primario');
  await pg.waitForSelector('#ficha', { state: 'hidden' });
  assert.match(await linha.innerText(), /Paga[\s\S]*Pix/);
  await pg.click('#menu a[href="#pacientes"]');
  await linha.locator('.elo').click();
  await pg.waitForFunction(() => document.querySelector('#conteudo h1').textContent === 'Matrículas');
  assert.equal(await pg.locator('#lista tbody tr').count(), 1);
  assert.match(await linha.innerText(), /Em dia/);
});
caso('fotos: guarda sem a localização, abre, e recusa arquivo disfarçado e paciente sem termo', async pg => {
  await entrar(pg);
  // Foto de verdade, com um bloco EXIF contendo um segredo no começo.
  const jpg = await pg.evaluate(async () => {
    const t = Object.assign(document.createElement('canvas'), { width: 2400, height: 1200 });
    t.getContext('2d').fillRect(0, 0, 1200, 1200);
    return [...new Uint8Array(await (await new Promise(ok => t.toBlob(ok, 'image/jpeg'))).arrayBuffer())];
  });
  const exif = Buffer.from('Exif\0\0GPS-SECRETO'), tam = exif.length + 2;
  const buffer = Buffer.concat([Buffer.from(jpg.slice(0, 2)), Buffer.from([0xff, 0xe1, tam >> 8, tam & 255]), exif, Buffer.from(jpg.slice(2))]);
  await pg.evaluate(() => { window.blobs = []; const o = URL.createObjectURL; URL.createObjectURL = b => { window.blobs.push(b); return o.call(URL, b); }; });
  await pg.locator('#lista tr', { hasText: 'Marina Couto' }).locator('[data-acao=documentos]').click();
  await pg.waitForFunction(() => document.querySelector('#conteudo h1').textContent === 'Documentos');
  assert.equal(await pg.locator('#lista tbody tr').count(), 2);
  await pg.click('[data-acao=novo]');
  await pg.waitForSelector('#ficha[open]');
  assert.equal(await pg.inputValue('#f-paciente_id'), '11');
  assert.ok(await pg.locator('#f-texto').isHidden());
  await pg.fill('#f-nome', 'Postura de frente');
  await pg.setInputFiles('#f-fotos', { name: 'foto.jpg', mimeType: 'image/jpeg', buffer: Buffer.from('<svg xmlns="x" onload="alert(1)"/>') });
  await pg.click('#ficha .primario');
  assert.match(await pg.innerText('#f-fotos-erro'), /não é uma foto/);
  await pg.setInputFiles('#f-fotos', [1, 2].map(n => ({ name: `${n}.jpg`, mimeType: 'image/jpeg', buffer })));
  await pg.selectOption('#f-paciente_id', { label: 'Lívia Moretti' });
  await pg.click('#ficha .primario');
  assert.match(await pg.innerText('#f-paciente_id-erro'), /termo/);
  await pg.selectOption('#f-paciente_id', { label: 'Marina Couto' });
  await pg.click('#ficha .primario');
  await pg.waitForSelector('#ficha', { state: 'hidden' });
  await pg.locator('#lista tr', { hasText: 'Postura de frente' }).locator('[data-acao=ver]').click();
  await pg.waitForFunction(() => { const i = [...document.querySelectorAll('#ver img')]; return i.length === 2 && i.every(x => x.naturalWidth === 1600 && x.naturalHeight === 800); });
  const textos = await pg.evaluate(() => Promise.all(window.blobs.map(b => b.text())));
  assert.ok(textos.length >= 3 && textos.every(t => !t.includes('SECRETO')));
  assert.ok(buffer.includes('SECRETO'));
  await pg.click('#ver [data-fechar]');
  await pg.waitForFunction(() => document.querySelector('#ver').innerHTML === ''); // não deixa a foto na página
});
caso('documento de texto: guarda, abre com as quebras de linha e edita', async pg => {
  await entrar(pg);
  await pg.click('#menu a[href="#documentos"]');
  await pg.click('[data-acao=novo]');
  await pg.selectOption('#f-paciente_id', { label: 'Dalva Ribeiro' });
  await pg.selectOption('#f-tipo', 'Texto');
  assert.ok(await pg.locator('#f-fotos').isHidden());
  await pg.fill('#f-nome', 'Anotação');
  await pg.fill('#f-texto', 'linha 1\n<b>linha 2</b>');
  await pg.click('#ficha .primario');
  await pg.waitForSelector('#ficha', { state: 'hidden' });
  const linha = pg.locator('#lista tr', { hasText: 'Anotação' });
  await linha.locator('[data-acao=ver]').click();
  assert.equal(await pg.innerText('#ver .corrido'), 'linha 1\n<b>linha 2</b>');
  await pg.click('#ver [data-fechar]');
  await linha.locator('[data-acao=editar]').click();
  await pg.fill('#f-texto', 'corrigido');
  await pg.click('#ficha .primario');
  await pg.waitForSelector('#ficha', { state: 'hidden' });
  await linha.locator('[data-acao=ver]').click();
  assert.match(await pg.innerText('#ver'), /corrigido[\s\S]*Alterado em/);
});
caso('cabeçalho cabe em uma linha no computador', async pg => {
  await entrar(pg);
  await pg.evaluate(() => document.fonts.ready);
  for (const width of [1101, 1251, 1280, 1440, 1920]) {
    await pg.setViewportSize({ width, height: 800 });
    assert.ok(await pg.evaluate(() => document.querySelector('header').offsetHeight < 100 && document.documentElement.scrollWidth <= innerWidth), String(width));
  }
});
caso('ficha alterada pergunta antes de fechar; ficha intacta fecha direto', async pg => {
  await entrar(pg);
  await pg.click('[data-acao=novo]');
  await pg.keyboard.press('Escape');
  assert.ok(await pg.locator('#ficha').isHidden());
  await pg.click('[data-acao=novo]');
  await pg.fill('#f-nome', 'Rascunho');
  await pg.keyboard.press('Escape');
  await pg.click('#confirma [data-fechar]');
  assert.equal(await pg.inputValue('#f-nome'), 'Rascunho');
  await pg.click('#ficha [data-fechar]');
  await pg.click('#confirma .primario');
  assert.ok(await pg.locator('#ficha').isHidden());
});
caso('sem uso, avisa e depois sai, sem deixar dados na página', async pg => {
  await entrar(pg);
  await pg.clock.runFor(14 * 60_000 + 5000);
  await pg.waitForSelector('#inativo[open]');
  await pg.click('#continuar');
  await pg.clock.runFor(60_000);
  assert.ok(await pg.locator('#sistema').isVisible());
  await pg.clock.runFor(15 * 60_000);
  await pg.waitForSelector('#form-entrar', { state: 'visible' });
  assert.equal(await pg.locator('#conteudo').innerHTML(), '');
});
caso('endereço estranho na barra não quebra a tela', async pg => {
  await entrar(pg);
  await pg.evaluate(() => { location.hash = 'constructor'; });
  await pg.waitForTimeout(100);
  assert.equal(await pg.innerText('#conteudo h1'), 'Pacientes');
});
// Com a fonte do site e também com uma substituta mais larga, vista enquanto a do site não carrega.
for (const largura of [320, 390, 768, 1280]) for (const larga of [false, true])
  caso(`nada vaza para o lado em ${largura}px${larga ? ', com fonte mais larga' : ''}`, async pg => {
    if (larga) await pg.evaluate(() => {
      const folha = new CSSStyleSheet(); // não esbarra na CSP
      folha.replaceSync('body { font-family: "DejaVu Sans", Verdana, sans-serif !important; letter-spacing: .03em; }');
      document.adoptedStyleSheets = [folha];
    });
    else await pg.evaluate(() => document.fonts.ready);
    const sobra = () => pg.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    assert.ok(await sobra() <= 0);
    await entrar(pg);
    for (const h of ['pacientes', 'profissionais', 'servicos', 'contratos', 'documentos', 'financas', 'usuarios']) {
      await pg.click(`#menu a[href="#${h}"]`);
      if (await pg.locator('.aba-filtros').isVisible() && await pg.locator('#ferramentas').isHidden()) await pg.click('.aba-filtros');
      assert.ok(await sobra() <= 0, h);
    }
  }, { viewport: { width: largura, height: 800 } });
