import test from 'node:test';
import assert from 'node:assert/strict';
import { hoje, somarDias, somarMeses, fimDe, situacaoContrato, pagamentoDe, renovarSozinho, doMes, resumir } from '../public/financas.js';

const plano = x => ({ forma: 'Mensal', base: '2027-01-31', periodos: 1, renovacao: 'Automática', cancelado_em: '', ...x });

test('meses curtos, ano bissexto e virada de ano', () => {
  assert.equal(somarMeses('2027-01-31', 1), '2027-02-28');
  assert.equal(somarMeses('2028-01-31', 1), '2028-02-29');
  assert.equal(somarMeses('2027-01-15', -2), '2026-11-15');
  assert.equal(somarDias('2026-12-31', 1), '2027-01-01');
  assert.equal(hoje(new Date(2026, 11, 27, 23, 59)), '2026-12-27');
});
test('vencimento do dia 31 não escorrega depois de fevereiro', () => assert.equal(fimDe(plano({ periodos: 2 })), '2027-03-31'));
test('renovação automática cria cada vencimento uma vez só', () => {
  const c = plano({ base: '2027-01-05' });
  assert.deepEqual(renovarSozinho(c, '2027-03-10'), ['2027-02-05', '2027-03-05']);
  assert.deepEqual(renovarSozinho(c, '2027-03-10'), []);
  assert.deepEqual(renovarSozinho(c, '2027-03-27'), ['2027-04-05']);
});
test('manual, avulso e cancelado não renovam sozinhos', () => {
  for (const x of [{ renovacao: 'Manual' }, { forma: 'Avulso' }, { cancelado_em: '2027-01-01' }]) assert.deepEqual(renovarSozinho(plano(x), '2029-01-01'), []);
});
test('plano manual avisa, vence, e cancelado prevalece', () => {
  const c = plano({ base: '2027-01-05', renovacao: 'Manual' });
  assert.equal(situacaoContrato(c, '2027-01-10'), 'Ativa');
  assert.equal(situacaoContrato(c, '2027-01-30'), 'Vence em breve');
  assert.equal(situacaoContrato(c, '2027-02-05'), 'Vencida');
  assert.equal(situacaoContrato({ ...c, cancelado_em: '2027-01-06' }, '2027-03-01'), 'Cancelada');
});
const cob = [
  { valor: '100', vencimento: '2027-01-05', pago_em: '2027-02-02' },
  { valor: '200', vencimento: '2027-01-20', pago_em: '' },
  { valor: '400', vencimento: '2027-02-10', pago_em: '' },
  { valor: '800', vencimento: '2027-02-25', pago_em: '' },
];
test('vencer hoje ainda não é atraso', () => {
  assert.equal(pagamentoDe([cob[2]], '2027-02-10'), 'A pagar');
  assert.equal(pagamentoDe([cob[2]], '2027-02-11'), 'Atrasado');
  assert.equal(pagamentoDe([cob[0]], '2027-02-11'), 'Em dia');
});
test('totais contam o pagamento no mês em que entrou', () => {
  assert.deepEqual(resumir(cob, '2027-02', '2027-02-10'), { recebido: 100, aReceber: 1200, atrasado: 200 });
  assert.equal(resumir(cob, '2027-01', '2027-02-10').recebido, 0);
});
test('mês atual mostra atrasadas antigas; os outros meses, não', () => {
  assert.equal(doMes(cob, '2027-02', '2027-02-10').length, 4);
  assert.equal(doMes(cob, '2027-03', '2027-02-10').length, 0);
});
