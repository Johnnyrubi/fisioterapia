// npm run build       gera dist/, ligada ao Supabase
// npm run build:demo  gera dist-demo/, com dados fictícios e sem servidor
// É a versão que vai para o ar: CSS e JavaScript compactados dentro do HTML.
// Assim a tela de login fica pronta sem esperar outros arquivos. A CSP libera só esses blocos, pelo hash.
import { createHash } from 'node:crypto';
import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { resolve, sep } from 'node:path';
import { build, transform } from 'esbuild';
import { SUPABASE } from '../public/conexao.js';

const demo = process.argv.includes('--demo');
const url = process.env.URL_TESTE || SUPABASE.url; // URL_TESTE: servidor de mentira dos testes
const pasta = pathToFileURL(resolve(process.env.PASTA || fileURLToPath(new URL(demo ? '../dist-demo' : '../dist', import.meta.url))) + sep);

const de = f => new URL(`../public/${f}`, import.meta.url), para = f => new URL(f, pasta);
const ler = f => readFileSync(de(f), 'utf8');
const hash = s => `'sha256-${createHash('sha256').update(s).digest('base64')}'`;
const trocar = (texto, a, b) => {
  if (texto.split(a).length !== 2) throw new Error(`Esperava encontrar uma vez: ${a}`);
  return texto.replace(a, () => b);
};

rmSync(para(''), { recursive: true, force: true });
mkdirSync(para(''), { recursive: true });
cpSync(de('fontes'), para('fontes'), { recursive: true });
cpSync(de('logo.svg'), para('logo.svg'));

const alvo = ['es2022', 'chrome111', 'safari16.4', 'firefox121'];
const { outputFiles } = await build({ entryPoints: [fileURLToPath(de('app.js'))], write: false, bundle: true, minify: true, format: 'esm', target: alvo, charset: 'utf8',
  plugins: demo ? [] : [{ name: 'servidor', setup(b) {
    b.onResolve({ filter: /^\.\/api\.js$/ }, () => ({ path: fileURLToPath(de('api-servidor.js')) }));
    b.onLoad({ filter: /conexao\.js$/ }, () => ({ contents: `export const SUPABASE = ${JSON.stringify({ ...SUPABASE, url })};` }));
  } }] });
const app = outputFiles[0].text.trim();
if (/<\/script/i.test(app)) throw new Error('O código não pode conter </script');
const css = (await transform(ler('estilo.css'), { loader: 'css', minify: true, target: alvo, charset: 'utf8' })).code.trim();
const tema = (await transform(ler('tema.js'), { minify: true, target: alvo })).code.trim();

let html = ler('index.html');
html = trocar(html, '<link rel="stylesheet" href="estilo.css">', `<style>${css}</style>`);
html = trocar(html, '<script src="tema.js"></script>', `<script>${tema}</script>`);
html = trocar(html, '<script type="module" src="app.js"></script>', `<script type="module">${app}</script>`);

let cab = ler('_headers');
cab = trocar(cab, "script-src 'self'", `script-src ${hash(tema)} ${hash(app)}`);
cab = trocar(cab, "style-src 'self'", `style-src ${hash(css)}`);
if (!demo) {
  cab = trocar(cab, "connect-src 'self'", `connect-src ${url}`);
  cab = trocar(cab, "img-src 'self' blob:", `img-src 'self' blob: ${url}`);
  // No Vercel os hashes não cabem em vercel.json, que é fixo. A mesma regra vai dentro da página.
  const csp = /Content-Security-Policy: (.*)/.exec(cab)[1].replace("; frame-ancestors 'none'", '');
  html = trocar(html, '<meta charset="utf-8">', `<meta charset="utf-8">\n<meta http-equiv="Content-Security-Policy" content="${csp}">`);
}
writeFileSync(para('index.html'), html);
writeFileSync(para('_headers'), cab);
console.log(`${fileURLToPath(pasta)} pronta`);
