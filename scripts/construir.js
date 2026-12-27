// npm run build       gera dist/: página inicial, sistema ligado ao Supabase e demonstração
// npm run build:demo  gera dist-demo/: página inicial e sistema só com dados fictícios, sem servidor
// Cada página sai em um arquivo só, com CSS e JavaScript compactados dentro. Ela aparece sem esperar outros
// arquivos, e a CSP libera apenas esses blocos, pelo hash.
import { createHash } from 'node:crypto';
import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { resolve, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { build, transform } from 'esbuild';
import { SUPABASE } from '../public/conexao.js';

const soDemo = process.argv.includes('--demo');
const url = process.env.URL_TESTE || SUPABASE.url; // URL_TESTE: servidor de mentira dos testes
const pasta = pathToFileURL(resolve(process.env.PASTA || fileURLToPath(new URL(soDemo ? '../dist-demo' : '../dist', import.meta.url))) + sep);
const de = f => new URL(`../public/${f}`, import.meta.url), para = f => new URL(f, pasta);
const ler = f => readFileSync(de(f), 'utf8');
const hash = s => `'sha256-${createHash('sha256').update(s).digest('base64')}'`;
const alvo = ['es2022', 'chrome111', 'safari16.4', 'firefox121'];

rmSync(para(''), { recursive: true, force: true });
mkdirSync(para(''), { recursive: true });
cpSync(de('fontes'), para('fontes'), { recursive: true });
cpSync(de('logo.svg'), para('logo.svg'));

const servidor = { name: 'servidor', setup(b) {
  b.onResolve({ filter: /^\.\/api\.js$/ }, () => ({ path: fileURLToPath(de('api-servidor.js')) }));
  b.onLoad({ filter: /conexao\.js$/ }, () => ({ contents: `export const SUPABASE = ${JSON.stringify({ ...SUPABASE, url })};` }));
} };

async function pagina(origem, destino, { ligada = false, fora = false } = {}) {
  let html = ler(origem);
  const folhas = [...html.matchAll(/<link rel="stylesheet" href="([\w-]+\.css)">\n?/g)];
  const css = (await transform(folhas.map(m => ler(m[1])).join('\n'), { loader: 'css', minify: true, target: alvo, charset: 'utf8' })).code.trim();
  const tema = (await transform(ler('tema.js'), { minify: true, target: alvo })).code.trim();
  const [tag, entrada] = /<script type="module" src="([\w-]+\.js)"><\/script>/.exec(html);
  const { outputFiles } = await build({ entryPoints: [fileURLToPath(de(entrada))], write: false, bundle: true, minify: true, format: 'esm', target: alvo, charset: 'utf8', plugins: ligada ? [servidor] : [] });
  const app = outputFiles[0].text.trim();
  if (/<\/script/i.test(app)) throw new Error('O código não pode conter </script');
  const trocar = (a, b) => { if (html.split(a).length !== 2) throw new Error(`${origem}: esperava encontrar uma vez: ${a}`); html = html.replace(a, () => b); };
  folhas.slice(1).forEach(m => trocar(m[0], ''));
  trocar(folhas[0][0], `<style>${css}</style>\n`);
  trocar('<script src="tema.js"></script>', `<script>${tema}</script>`);
  trocar(tag, `<script type="module">${app}</script>`);
  const csp = `default-src 'none'; script-src ${hash(tema)} ${hash(app)}; style-src ${hash(css)}; font-src 'self'; img-src 'self' blob:${ligada ? ` ${url}` : ''}; connect-src ${ligada ? url : "'none'"}; form-action 'self'; base-uri 'none'`;
  trocar('<meta charset="utf-8">', `<meta charset="utf-8">\n<meta http-equiv="Content-Security-Policy" content="${csp}">${fora ? '\n<meta name="robots" content="noindex">' : ''}`);
  // Sem servidor, a demonstração é o próprio sistema.
  if (soDemo) html = html.replaceAll('href="demo.html"', 'href="entrar.html"');
  writeFileSync(para(destino), html);
}
await pagina('index.html', 'index.html');
await pagina('entrar.html', 'entrar.html', { ligada: !soDemo, fora: true });
if (!soDemo) await pagina('entrar.html', 'demo.html', { fora: true });

// A CSP de cada página vai dentro dela. Aqui ficam os cabeçalhos que valem para todas.
writeFileSync(para('_headers'), ler('_headers').replace(/Content-Security-Policy: .*/, "Content-Security-Policy: frame-ancestors 'none'"));
console.log(`${fileURLToPath(pasta)} pronta`);
