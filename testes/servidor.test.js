import test from 'node:test';
import assert from 'node:assert/strict';
import { request } from 'node:http';
import { fileURLToPath } from 'node:url';
import { readFileSync, readdirSync } from 'node:fs';
import { criarServidor } from '../scripts/servir.js';

const publica = new URL('../public/', import.meta.url);
const srv = criarServidor(fileURLToPath(publica));
test.before(() => new Promise(ok => srv.listen(0, '127.0.0.1', ok)));
test.after(() => srv.close());
const pedir = (path, method = 'GET') => new Promise((ok, erro) =>
  request({ port: srv.address().port, host: '127.0.0.1', path, method }, r => { r.resume(); ok(r); }).on('error', erro).end());

test('cabeçalhos de segurança em todas as respostas de arquivo', async () => {
  for (const p of ['/', '/app.js', '/fontes/livvic-400.woff2']) {
    const { headers: h, statusCode } = await pedir(p);
    assert.equal(statusCode, 200);
    assert.match(h['content-security-policy'], /default-src 'none'/);
    assert.doesNotMatch(h['content-security-policy'], /unsafe|\*/);
    assert.equal(h['x-content-type-options'], 'nosniff');
    assert.equal(h['x-frame-options'], 'DENY');
  }
});
test('não entrega arquivos de fora da pasta', async () => {
  for (const p of ['/../package.json', '/%2e%2e/scripts/servir.js', '/..%2fscripts%2fservir.js', '/_headers', '/%00', '/%'])
    assert.equal((await pedir(p)).statusCode, 404, p);
  assert.equal((await pedir('/', 'POST')).statusCode, 405);
});
test('código sem eval, script embutido, estilo embutido nem recurso de fora', () => {
  for (const f of readdirSync(publica).filter(f => /\.(js|html|css)$/.test(f))) {
    const s = readFileSync(new URL(f, publica), 'utf8');
    assert.doesNotMatch(s, /\beval\(|new Function|document\.write|\son\w+="|style="/, f);
    // O único endereço de fora é o do Supabase, e só em conexao.js.
    const permitido = f === 'conexao.js' ? /https:\/\/[a-z]{20}\.supabase\.co/g : /^\b$/;
    assert.doesNotMatch(s.replaceAll('http://www.w3.org/2000/svg', '').replace(permitido, ''), /https?:\/\/|sb_secret|service_role/, f);
    if (f.endsWith('.html')) assert.doesNotMatch(s, /<script(?![^>]*\ssrc=)|<style/);
  }
});
