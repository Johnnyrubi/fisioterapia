// Desenha os gráficos de finanças em SVG. Recebe números prontos (relatorios.js) e devolve texto.
// As cores vêm do CSS: --g-recebido, --g-vencer e --g-atraso, conferidas para daltonismo nos dois temas.
const M = { esq: 66, dir: 8, topo: 30, base: 42 };
const curto = c => { const r = c / 100; return r >= 10000 ? `R$ ${(r / 1000).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} mil` : `R$ ${Math.round(r).toLocaleString('pt-BR')}`; };
export const nomeDoMes = (mes, o = { month: 'short' }) => new Date(`${mes}-15T12:00:00`).toLocaleDateString('pt-BR', o).replace('.', '');

/** Marcas redondas do eixo, de zero até passar do maior valor. */
export function marcas(maior) {
  if (!(maior > 0)) return [0, 10000];
  const bruto = maior / 4, base = 10 ** Math.floor(Math.log10(bruto)), passo = [1, 2, 2.5, 5, 10].map(n => n * base).find(n => n >= bruto);
  const r = [];
  for (let v = 0; r.length === 0 || r.at(-1) < maior; v += passo) r.push(v);
  return r;
}

/** "tipo" é barras ou velas. "escolhidos" são os meses do período. "frase" descreve um mês para leitores de tela. */
export function desenhar(tipo, meses, { largura, altura, escolhidos, frase }) {
  const alto = altura - M.topo - M.base, vao = (largura - M.esq - M.dir) / meses.length, grosso = Math.min(40, vao * 0.62);
  const eixo = marcas(Math.max(...meses.map(m => tipo === 'velas' ? (m.futuro ? 0 : m.topo) : m.total))), maximo = eixo.at(-1);
  const y = v => M.topo + alto * (1 - v / maximo), n = v => v.toFixed(1);
  const grade = eixo.map(v => `<line class="g-grade" x1="${M.esq}" x2="${largura - M.dir}" y1="${n(y(v))}" y2="${n(y(v))}"/><text class="g-eixo" x="${M.esq - 8}" y="${n(y(v) + 4)}" text-anchor="end">${curto(v)}</text>`).join('');
  const caixa = (classe, x, de, ate, ponta) => { // de baixo para cima, com a ponta arredondada
    const a = y(ate), b = y(de), h = b - a, r = ponta ? Math.min(4, h, grosso / 2) : 0;
    return h < .5 ? '' : `<path class="${classe}" d="M${n(x)} ${n(b)}V${n(a + r)}q0 ${n(-r)} ${n(r)} ${n(-r)}h${n(grosso - 2 * r)}q${n(r)} 0 ${n(r)} ${n(r)}V${n(b)}z"/>`;
  };
  const maiorMes = meses.reduce((a, b) => (tipo === 'velas' ? b.fecha > a.fecha : b.total > a.total) ? b : a);
  const colunas = meses.map((m, i) => {
    const x = M.esq + vao * i, meio = x + vao / 2, bx = meio - grosso / 2;
    let marca = '', alturaRotulo = m.total;
    if (tipo === 'barras') {
      const partes = [['recebido', m.recebido], ['vencer', m.aVencer], ['atraso', m.atrasado]].filter(([, v]) => v), folga = 2 / alto * maximo; // 2px entre as partes
      let de = 0;
      marca = partes.map(([k, v], j) => { const p = caixa(`g-${k}`, bx, de + (j ? folga : 0), de + v, j === partes.length - 1); de += v; return p; }).join('');
    } else if (!m.futuro) {
      const alta = m.fecha >= m.abre, de = Math.min(m.abre, m.fecha), ate = Math.max(m.abre, m.fecha);
      alturaRotulo = m.topo;
      if (m.topo > ate) marca += `<line class="g-pavio" x1="${n(meio)}" x2="${n(meio)}" y1="${n(y(m.topo))}" y2="${n(y(ate))}"/>`;
      if (ate > 0) marca += `<rect class="${alta ? 'g-alta' : 'g-queda'}" x="${n(bx)}" width="${n(grosso)}" y="${n(y(ate))}" height="${n(Math.max(2, y(de) - y(ate)))}" rx="2"/>`;
    }
    const valor = tipo === 'velas' ? m.fecha : m.total, sel = escolhidos.has(m.mes);
    return `<g class="g-mes ${sel ? 'escolhido' : ''}" data-ir-mes="${m.mes}" tabindex="0" role="button" aria-label="${frase(m)}">
      <rect class="g-fundo" x="${n(x + 1)}" y="${M.topo - 24}" width="${n(vao - 2)}" height="${alto + 24}" rx="8"/>${marca}
      ${m === maiorMes && valor && vao > 46 ? `<text class="g-valor" x="${n(meio)}" y="${n(y(alturaRotulo) - 8)}" text-anchor="middle">${curto(valor)}</text>` : ''}
      <text class="g-nome" x="${n(meio)}" y="${altura - 22}" text-anchor="middle">${vao < 32 ? nomeDoMes(m.mes)[0].toUpperCase() : nomeDoMes(m.mes)}</text>${m.mes.endsWith('-01') ? `<text class="g-eixo" x="${n(meio)}" y="${altura - 5}" text-anchor="middle">${m.mes.slice(0, 4)}</text>` : ''}</g>`;
  }).join('');
  return `<svg viewBox="0 0 ${largura} ${altura}" width="${largura}" height="${altura}" role="group" aria-label="Gráfico de ${tipo}, mês a mês">${grade}${colunas}</svg>`;
}
