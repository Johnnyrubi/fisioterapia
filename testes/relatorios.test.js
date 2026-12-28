import test from 'node:test';
import assert from 'node:assert/strict';
import { doPeriodo, intervalo, mesesDoGrafico, planilha, PRONTOS, serie, somarPeriodo, validarRelatorio, velas } from '../public/relatorios.js';
import { doMes, resumir } from '../public/financas.js';

const DIA = '2027-02-10';
const cob = [
  { valor: '100', vencimento: '2027-01-05', pago_em: '2027-02-02' },
  { valor: '200', vencimento: '2027-01-20', pago_em: '' },
  { valor: '400', vencimento: '2027-02-10', pago_em: '' },
  { valor: '700', vencimento: '2027-01-03', pago_em: '2027-01-03' },
];
test('períodos contam a partir do mês escolhido', () => {
  const de = (periodo, x) => intervalo({ periodo, ...x }, '2027-02');
  assert.deepEqual([de('mes'), de('m3'), de('ano')], [['2027-02-01', '2027-02-28'], ['2026-12-01', '2027-02-28'], ['2027-01-01', '2027-12-31']]);
  assert.deepEqual(de('livre', { de: '2027-03-05', ate: '2027-01-02' }), ['2027-01-02', '2027-03-05'], 'datas trocadas são aceitas');
  assert.deepEqual(de('livre', { de: '', ate: '' }), de('mes'));
});
test('um mês dá os mesmos números de antes', () => {
  for (const mes of ['2027-01', '2027-02', '2027-03']) {
    const p = intervalo({ periodo: 'mes' }, mes);
    assert.deepEqual(doPeriodo(cob, ...p, DIA), doMes(cob, mes, DIA));
    assert.deepEqual(somarPeriodo(cob, ...p, DIA), resumir(cob, mes, DIA));
  }
});
test('gráfico: cada cobrança conta uma vez só', () => {
  const s = serie(cob, ['2027-01', '2027-02'], DIA);
  assert.deepEqual(s, [{ mes: '2027-01', recebido: 700, aVencer: 0, atrasado: 200, total: 900 }, { mes: '2027-02', recebido: 100, aVencer: 400, atrasado: 0, total: 500 }]);
  assert.equal(s[0].total + s[1].total, 1400);
});
test('velas: corpo compara com o mês anterior, pavio vai até o total', () => {
  const v = velas(cob, ['2027-01', '2027-02', '2027-03'], DIA);
  assert.deepEqual(v.map(x => [x.abre, x.fecha, x.topo, x.futuro]), [[0, 700, 900, false], [700, 100, 700, false], [100, 0, 100, true]]);
});
test('o gráfico tem 12 meses e sempre mostra o mês escolhido', () => {
  for (const mes of ['2027-02', '2026-04', '2024-01', '2029-12']) { const m = mesesDoGrafico(mes, DIA); assert.equal(m.length, 12); assert.ok(m.includes(mes), mes); }
});
test('relatório: exige nome e descarta o que não conhece', () => {
  assert.ok(validarRelatorio({ nome: ' ' }).erros.nome);
  assert.ok(validarRelatorio(null).erros.nome);
  const { valores: { config: c } } = validarRelatorio({ nome: 'x', config: { periodo: 'xx', situacao: '<b>', grupo: '__proto__', sentido: 9, extra: 1, filtros: { meio: 'Pix', outra: 'y', forma: { a: 1 } } } });
  assert.deepEqual(c, { periodo: 'mes', de: '', ate: '', busca: '', situacao: '', grupo: '', ordem: '', sentido: 1, grafico: 'barras', filtros: { meio: 'Pix' } });
  for (const p of PRONTOS) for (const k in p.config) assert.equal(validarRelatorio(p).valores.config[k], p.config[k], p.nome);
});
test('planilha: escapa aspas e não deixa texto virar fórmula', () => {
  assert.equal(planilha(['Nome'], [['=1+1'], ['a"b;c']]), '\ufeff"Nome"\r\n"\'=1+1"\r\n"a""b;c"\r\n');
});
