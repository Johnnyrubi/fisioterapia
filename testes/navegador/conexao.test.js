// O site de produção (dist) contra um Supabase de mentira: contas simuladas, mas regras, tabelas e telas reais.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { execFileSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { chromium } from 'playwright';
import { criarServidor } from '../../scripts/servir.js';
import { atender } from '../../servidor/rotas.js';
import { montar, pessoa } from '../apoio.js';

let m, falso, site, nav, base, pasta, validade = 3600, cheio = false;
const renovacoes = new Map(), vistos = [];
const CORS = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*, authorization, apikey, content-type', 'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE' };

function abrir(dono) {
  const access_token = randomUUID(), refresh_token = randomUUID();
  m.sessoes.set(access_token, dono); renovacoes.set(refresh_token, dono);
  return { access_token, refresh_token, expires_in: validade };
}
async function responder(req, res) {
  const enviar = (s, c) => { res.writeHead(s, { ...CORS, 'Content-Type': 'application/json' }); res.end(JSON.stringify(c)); };
  if (req.method === 'OPTIONS') { res.writeHead(204, CORS); return res.end(); }
  const u = new URL(req.url, 'http://x'), token = (req.headers.authorization ?? '').replace('Bearer ', '');
  if (u.pathname.startsWith('/assinada/')) { res.writeHead(200, { ...CORS, 'Content-Type': 'image/jpeg' }); return res.end(m.arquivos.get(u.pathname.slice(10))); }
  const pedido = new Response(req.method === 'GET' ? null : req, { headers: { 'content-type': req.headers['content-type'] ?? '' }, duplex: 'half' });
  vistos.push(`${req.method} ${u.pathname}`);
  if (u.pathname === '/auth/v1/token') {
    const c = await pedido.json();
    const dono = u.searchParams.get('grant_type') === 'password' ? (m.porEmail.get(c.email)?.senha === c.password && m.porEmail.get(c.email).id) : renovacoes.get(c.refresh_token);
    if (!dono) return enviar(400, { error_code: 'invalid_credentials' });
    if (![...m.porEmail.values()].find(x => x.id === dono)?.confirmada) return enviar(400, { error_code: 'email_not_confirmed' });
    renovacoes.delete(c.refresh_token);
    return enviar(200, abrir(dono));
  }
  if (u.pathname === '/auth/v1/verify') {
    const c = await pedido.json();
    return c.type === 'email' && m.confirmar(c.email, c.token) ? enviar(200, abrir(m.porEmail.get(c.email).id)) : enviar(403, { error_code: 'otp_expired' });
  }
  if (u.pathname === '/auth/v1/resend') {
    const c = await pedido.json();
    if (cheio) return enviar(429, { error_code: 'over_email_send_rate_limit' });
    if (c.type === 'signup' && m.porEmail.get(c.email)?.confirmada === false) await m.contas.enviarCodigo(c.email);
    return enviar(200, {});
  }
  if (u.pathname === '/auth/v1/logout') { m.sessoes.delete(token); return enviar(200, {}); }
  let corpo = {};
  if ((req.headers['content-type'] ?? '').startsWith('multipart')) {
    const f = await pedido.formData(), minis = f.getAll('mini'), b = async x => new Uint8Array(await x.arrayBuffer());
    corpo = { ...JSON.parse(f.get('dados')), fotos: await Promise.all(f.getAll('foto').map(async (x, i) => ({ foto: await b(x), mini: await b(minis[i]) }))) };
  } else if (req.method !== 'GET') corpo = await pedido.json().catch(() => ({}));
  try { enviar(200, await atender({ metodo: req.method, rota: u.pathname.replace('/functions/v1/api', ''), corpo, token }, m)); }
  catch (e) { enviar(e.status ?? 500, { message: e.message, erros: e.erros }); }
}
test.before(async () => {
  m = await montar();
  falso = createServer(responder); await new Promise(ok => falso.listen(0, '127.0.0.1', ok));
  const url = `http://127.0.0.1:${falso.address().port}`, assinar = m.fotos.assinar;
  m.fotos.assinar = async cs => (await assinar(cs)).map(x => url + x);
  pasta = mkdtempSync(join(tmpdir(), 'leve-'));
  execFileSync(process.execPath, ['scripts/construir.js'], { env: { ...process.env, URL_TESTE: url, PASTA: pasta } });
  site = criarServidor(pasta); await new Promise(ok => site.listen(0, '127.0.0.1', ok));
  base = `http://127.0.0.1:${site.address().port}/`;
  nav = await chromium.launch({ executablePath: process.env.CHROMIUM || undefined });
});
test.after(async () => { await nav?.close(); site?.close(); falso?.close(); falso?.closeAllConnections(); rmSync(pasta, { recursive: true, force: true }); });

const preencher = async (pg, f, d) => { for (const [k, v] of Object.entries(d)) await pg.fill(`#${f}-${k}`, v); };
const entrar = async (pg, p) => { await preencher(pg, 'e', { email: p.email, senha: p.senha }); await pg.click('#form-entrar .primario'); };

const digitarCodigo = async (pg, codigo) => { await pg.waitForSelector('#form-codigo', { state: 'visible' }); await pg.fill('#k-codigo', codigo); await pg.click('#form-codigo .primario'); };
const codigoDe = p => m.porEmail.get(p.email).codigo;

test('do primeiro acesso à foto do paciente, com os dados guardados de verdade', { timeout: 60_000 }, async () => {
  const ctx = await nav.newContext(), pg = await ctx.newPage(), erros = [];
  pg.setDefaultTimeout(6000);
  pg.on('pageerror', e => erros.push(e.message));
  pg.on('console', x => { if (x.type() === 'error' && /Content Security|Refused/i.test(x.text())) erros.push(x.text()); });
  await pg.goto(base + 'entrar.html#cadastro');
  await pg.waitForSelector('#form-cadastro', { state: 'visible' });
  await pg.check('[name=tipo][value=equipe]');
  await preencher(pg, 'c', { ...pessoa(0), codigo: 'errado' });
  await pg.click('#form-cadastro .primario');
  assert.match(await pg.innerText('#c-codigo-erro'), /incorreto/);
  await pg.fill('#c-codigo', (await m.sql('select codigo_admin from clinicas'))[0].codigo_admin);
  await pg.click('#form-cadastro .primario');
  await digitarCodigo(pg, codigoDe(pessoa(0)));
  await pg.waitForSelector('#sistema', { state: 'visible' });

  await pg.click('[data-acao=novo]');
  await pg.fill('#f-nome', 'Ana Lima'); await pg.fill('#f-nascimento', '1990-01-01'); await pg.fill('#f-telefone', '11987654321'); await pg.check('#f-termo');
  await pg.click('#ficha .primario');
  await pg.waitForSelector('#lista td:has-text("Ana Lima")');
  await pg.reload(); // continua dentro, e o paciente continua lá
  await pg.waitForSelector('#lista td:has-text("Ana Lima")');

  await pg.click('#lista [data-acao=documentos]');
  await pg.waitForFunction(() => document.querySelector('#conteudo h1').textContent === 'Documentos');
  await pg.click('[data-acao=novo]');
  await pg.waitForSelector('#ficha[open]');
  await pg.fill('#f-nome', 'Postura');
  const png = Buffer.from(await pg.evaluate(async () => { const t = Object.assign(document.createElement('canvas'), { width: 800, height: 400 }); t.getContext('2d').fillRect(0, 0, 400, 400); return [...new Uint8Array(await (await new Promise(ok => t.toBlob(ok))).arrayBuffer())]; }));
  await pg.setInputFiles('#f-fotos', { name: 'a.png', mimeType: 'image/png', buffer: png });
  await pg.click('#ficha .primario');
  await pg.waitForFunction(() => document.querySelector('.doc img')?.naturalWidth === 160);
  await pg.click('[data-acao=ver]');
  await pg.waitForFunction(() => document.querySelector('#ver img')?.naturalWidth === 800);
  await pg.click('#ver [data-fechar]');

  await pg.click('#menu a[href="#usuarios"]');
  assert.match(await pg.innerText('.convite'), new RegExp((await m.sql('select codigo_equipe from clinicas'))[0].codigo_equipe));
  await pg.click('#sair');
  await pg.waitForSelector('#form-entrar', { state: 'visible' });
  assert.equal(await pg.evaluate(() => sessionStorage.length), 0);
  await entrar(pg, { ...pessoa(0), senha: 'errada' });
  await pg.waitForSelector('#form-entrar .alerta:has-text("incorretos")');
  assert.deepEqual(erros, []);
  await ctx.close();
});
test('conta da equipe espera liberação; token vencido se renova uma vez só; sessão velha não reabre', { timeout: 60_000 }, async () => {
  const ctx = await nav.newContext(), pg = await ctx.newPage();
  pg.setDefaultTimeout(6000);
  await pg.goto(base + 'entrar.html');
  await pg.waitForSelector('#form-entrar', { state: 'visible' });
  await pg.click('#form-entrar [data-tela=cadastro]');
  await pg.check('[name=tipo][value=equipe]');
  await preencher(pg, 'c', { ...pessoa(1), codigo: (await m.sql('select codigo_equipe from clinicas'))[0].codigo_equipe });
  await pg.click('#form-cadastro .primario');
  await pg.waitForSelector('#form-codigo', { state: 'visible' });
  assert.equal(await pg.innerText('#para'), pessoa(1).email);
  // Fechou a página antes de confirmar: ao entrar, volta para o código.
  await pg.reload();
  await entrar(pg, pessoa(1));
  await pg.waitForSelector('#form-codigo .alerta:has-text("Falta confirmar")');
  const velho = codigoDe(pessoa(1));
  cheio = true;
  await pg.click('#reenviar');
  await pg.waitForSelector('#form-codigo .alerta:has-text("Espere um minuto")');
  cheio = false;
  await pg.click('#reenviar');
  await pg.waitForSelector('text=Enviamos outro código');
  await digitarCodigo(pg, velho);
  await pg.waitForSelector('#k-codigo-erro:has-text("incorreto ou vencido")');
  await digitarCodigo(pg, codigoDe(pessoa(1)));
  await pg.waitForSelector('.alerta.boa:has-text("ainda não foi liberada")');
  assert.equal(await pg.evaluate(() => sessionStorage.length), 0);
  await entrar(pg, pessoa(1));
  await pg.waitForSelector('.alerta:has-text("não foi liberada")');
  assert.equal(await pg.evaluate(() => sessionStorage.length), 0);

  await m.sql('update usuarios set aprovado = true');
  validade = 30; // já nasce para renovar no próximo pedido
  await entrar(pg, pessoa(1));
  await pg.waitForSelector('#lista td:has-text("Ana Lima")');
  validade = 3600; vistos.length = 0;
  await pg.click('#menu a[href="#documentos"]'); // dois pedidos ao mesmo tempo
  await pg.waitForSelector('.doc');
  assert.ok(vistos.filter(x => x === 'POST /auth/v1/token').length <= 1);
  await pg.evaluate(() => { const s = JSON.parse(sessionStorage.sessao); s.uso -= 16 * 60_000; sessionStorage.sessao = JSON.stringify(s); });
  await pg.reload();
  await pg.waitForSelector('#form-entrar', { state: 'visible' });
  await ctx.close();
});
test('da página inicial ao cadastro de uma clínica nova, à análise e à entrada', { timeout: 60_000 }, async () => {
  const ctx = await nav.newContext(), pg = await ctx.newPage(), erros = [];
  pg.setDefaultTimeout(6000);
  pg.on('pageerror', e => erros.push(e.message));
  pg.on('console', x => { if (x.type() === 'error' && /Content Security|Refused/i.test(x.text())) erros.push(x.text()); });
  await pg.goto(base);
  await pg.click('.topo-site .botao');
  await pg.waitForSelector('#form-entrar', { state: 'visible' });
  await pg.click('#form-entrar [data-tela=cadastro]');
  await pg.waitForSelector('#c-clinica', { state: 'visible' });
  await pg.click('#form-cadastro [data-tela=entrar]');
  await pg.waitForSelector('#form-entrar', { state: 'visible' });
  await pg.click('.painel .marca');
  await pg.click('.heroi a[href="entrar.html#cadastro"]');
  await preencher(pg, 'c', { ...pessoa(4), clinica: 'Mover Bem' });
  await pg.click('#form-cadastro .primario');
  await digitarCodigo(pg, codigoDe(pessoa(4)));
  await pg.waitForSelector('.alerta.boa:has-text("em análise")');
  await entrar(pg, pessoa(4));
  await pg.waitForSelector('.alerta:has-text("em análise")');
  await m.sql("update clinicas set liberada = true where nome = 'Mover Bem'");
  await entrar(pg, pessoa(4));
  await pg.waitForSelector('#sistema', { state: 'visible' });
  assert.equal(await pg.innerText('#sistema [data-ramo]'), 'Mover Bem');
  await pg.waitForSelector('#lista .vazio');
  await pg.goto(base + 'demo.html');
  await pg.click('#form-entrar .primario');
  await pg.waitForSelector('#lista td:has-text("Marina Couto")');
  assert.deepEqual(erros, []);
  await ctx.close();
});
