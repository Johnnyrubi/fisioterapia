// Mede carregamento (rede lenta simulada) e busca com 5.000 pacientes.
// Uso: npm run medir [pasta ...]   padrão: dist-demo (rode npm run build:demo antes)
import { chromium } from 'playwright';
import { criarServidor } from './servir.js';

const pastas = process.argv.slice(2);
if (!pastas.length) pastas.push('dist-demo');
const mediana = v => v.toSorted((a, b) => a - b)[Math.floor(v.length / 2)];
const navegador = await chromium.launch({ executablePath: process.env.CHROMIUM || undefined });

for (const pasta of pastas) {
  const srv = criarServidor(pasta);
  await new Promise(ok => srv.listen(0, '127.0.0.1', ok));
  const url = `http://127.0.0.1:${srv.address().port}/`;
  const carga = [], pintura = [], fontes = [];
  let bytes = 0;
  for (let i = 0; i < 7; i++) {
    const ctx = await navegador.newContext(), pg = await ctx.newPage(), cdp = await ctx.newCDPSession(pg);
    await cdp.send('Network.enable');
    await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: 150, downloadThroughput: 200_000, uploadThroughput: 90_000 });
    bytes = 0;
    cdp.on('Network.loadingFinished', e => { bytes += e.encodedDataLength; });
    await pg.addInitScript(() => {
      const ver = () => { const f = document.querySelector('#form-entrar'); if (f && !f.hidden) window.pronto = performance.now(); else requestAnimationFrame(ver); };
      ver();
    });
    await pg.goto(url + 'entrar.html', { waitUntil: 'networkidle' });
    await pg.evaluate(() => document.fonts.ready);
    carga.push(await pg.evaluate(() => window.pronto));
    pintura.push(await pg.evaluate(() => performance.getEntriesByName('first-contentful-paint')[0].startTime));
    fontes.push(await pg.evaluate(() => Math.max(...performance.getEntriesByType('resource').filter(r => r.name.endsWith('woff2')).map(r => r.responseEnd))));
    await ctx.close();
  }
  const pg = await navegador.newPage();
  await pg.route(/\/entrar\.html$/, async r => {
    const resp = await r.fetch(), headers = resp.headers();
    delete headers['content-security-policy']; // o código foi alterado para o teste, então o hash muda
    // Vale para o código original e para o compactado, onde a função p tem outro nome.
    const corpo = (await resp.text()).replace(/pacientes: ?\[\s*([\w$]+)\(11,/, (_, p) => `pacientes: [...Array.from({ length: 5000 }, (_, i) =>
      ${p}(1000 + i, 'Paciente ' + 'Ávila Souza Lima Prado Couto'.split(' ')[i % 5] + ' ' + i, '1980-01-01', '119' + String(10000000 + i), 'Dor lombar ' + i, String(i % 3 + 1), 'Em tratamento')), ${p}(11,`);
    await r.fulfill({ status: 200, headers, body: corpo });
  });
  await pg.goto(url + 'entrar.html');
  await pg.click('#form-entrar .primario');
  await pg.waitForSelector('#busca');
  if (!/5006|de 5/.test(await pg.innerText('.contagem'))) throw new Error('Os 5.000 pacientes de teste não entraram');
  const busca = await pg.evaluate(async () => {
    const el = document.querySelector('#busca'), t = [], quadros = [];
    // Soma o tempo gasto pelas tarefas que a própria página agenda com requestAnimationFrame.
    const original = window.requestAnimationFrame.bind(window);
    let gasto = 0;
    window.requestAnimationFrame = f => original(x => { const a = performance.now(); f(x); document.body.offsetHeight; gasto += performance.now() - a; });
    const quadro = () => original(() => original(() => {
      const a = performance.now(); document.body.offsetHeight; gasto += performance.now() - a;
      quadros.pop()?.(gasto); gasto = 0; quadro();
    }));
    quadro();
    for (let v = 0; v < 5; v++) for (const s of ['c', 'co', 'cou', 'cout', 'couto', 'couto 1']) {
      el.value = s;
      const a = performance.now();
      el.dispatchEvent(new Event('input', { bubbles: true }));
      // Conta também o que a página deixou para o próximo quadro, e o desenho da lista.
      document.body.offsetHeight;
      const parte1 = performance.now() - a;
      const parte2 = await new Promise(ok => quadros.unshift(ok));
      t.push(parte1 + parte2);
    }
    return t;
  });
  console.log(pasta, JSON.stringify({
    primeira_pintura_ms: Math.round(mediana(pintura)), login_pronto_ms: Math.round(mediana(carga)),
    fontes_prontas_ms: Math.round(mediana(fontes)), transferido_kb: Math.round(bytes / 1024), busca_5000_ms: +mediana(busca).toFixed(1),
  }));
  await pg.close();
  srv.close();
}
await navegador.close();
