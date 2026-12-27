// Servidor local de arquivos estáticos, sem dependências, com os cabeçalhos de public/_headers.
// Uso: npm run build:demo && npm start  (ou PORTA=8080 npm start)
import { createServer } from 'node:http';
import { readFile, realpath } from 'node:fs/promises';
import { existsSync, readFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { extname, join, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const TIPOS = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml', '.woff2': 'font/woff2',
};

/** Lê o formato _headers: um caminho e, recuados abaixo dele, os cabeçalhos. */
export function lerCabecalhos(texto) {
  const regras = [];
  for (const linha of texto.split('\n')) {
    if (!linha.trim() || linha.startsWith('#')) continue;
    if (/^\S/.test(linha)) regras.push({ caminho: linha.trim(), itens: [] });
    else { const i = linha.indexOf(':'); regras.at(-1).itens.push([linha.slice(0, i).trim(), linha.slice(i + 1).trim()]); }
  }
  return url => Object.fromEntries(regras
    .filter(r => r.caminho.endsWith('*') ? url.startsWith(r.caminho.slice(0, -1)) : url === r.caminho)
    .flatMap(r => r.itens));
}

export function criarServidor(pasta) {
  const arquivo = join(pasta, '_headers');
  const cabecalhos = lerCabecalhos(existsSync(arquivo) ? readFileSync(arquivo, 'utf8') : '');
  return createServer(async (req, res) => {
    const responder = (status, corpo, extra = {}) => { res.writeHead(status, extra); res.end(req.method === 'HEAD' ? undefined : corpo); };
    if (!['GET', 'HEAD'].includes(req.method)) return responder(405, 'Método não permitido', { Allow: 'GET, HEAD' });
    try {
      let url = decodeURIComponent(req.url.split('?')[0]);
      if (url === '/') url = '/index.html';
      else if (/^\/[a-z-]+$/.test(url)) url += '.html'; // endereço curto, como no Vercel
      const tipo = TIPOS[extname(url)], raiz = await realpath(pasta);
      const alvo = await realpath(join(raiz, url));
      // Só sai o que está dentro da pasta e tem um tipo conhecido.
      if (!tipo || !alvo.startsWith(raiz + sep)) throw new Error('fora da pasta');
      const corpo = await readFile(alvo), extra = { ...cabecalhos(url), 'Content-Type': tipo };
      if (extname(url) !== '.woff2' && /\bgzip\b/.test(req.headers['accept-encoding'] ?? ''))
        return responder(200, gzipSync(corpo), { ...extra, 'Content-Encoding': 'gzip', Vary: 'Accept-Encoding' });
      responder(200, corpo, extra);
    } catch { responder(404, 'Não encontrado', { 'Content-Type': 'text/plain; charset=utf-8', ...cabecalhos('/404') }); }
  });
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const porta = Number(process.env.PORTA) || 3000;
  criarServidor(fileURLToPath(new URL('../dist-demo', import.meta.url)))
    .listen(porta, '127.0.0.1', () => console.log(`Abra http://localhost:${porta}`));
}
