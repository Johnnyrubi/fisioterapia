import test from 'node:test';
import assert from 'node:assert/strict';
import { validar, lerDinheiro, formatar, precos } from '../public/cadastros.js';

const plano = { modalidade: 'Plano', nome: 'Plano 2x', frequencia: '2 vezes na semana', renovacao: 'Automática', situacao: 'Ativo' };

test('dinheiro vira centavos, sem erro de arredondamento', () => {
  for (const [v, c] of [['300', '30000'], ['R$ 1.234,56', '123456'], ['300.50', '30050'], ['0,1', '10'], ['1.234', '123400'], ['19,99', '1999'], ['0', '0']]) assert.equal(lerDinheiro(v), c, v);
  for (const v of ['-10', 'abc', '1,234,56', '10,999', '1e5', '9999999', '']) assert.equal(lerDinheiro(v), '', v);
});
test('o que a tela mostra é lido de volta com o mesmo valor', () => {
  for (const c of ['0', '5', '1999', '123456', '99999900']) assert.equal(validar('servicos', { modalidade: 'Sessão', nome: 'X', situacao: 'Ativo', valor: formatar('dinheiro', c) }).valores.valor, c);
});
test('consulta e sessão exigem valor e ignoram campos de plano', () => {
  for (const modalidade of ['Consulta', 'Sessão']) {
    assert.ok(validar('servicos', { modalidade, nome: 'X', situacao: 'Ativo' }).erros.valor);
    const { valores, erros } = validar('servicos', { ...plano, modalidade, valor: '100', valor_mensal: 'lixo' });
    assert.deepEqual(erros, {});
    assert.deepEqual([valores.valor, valores.valor_mensal, valores.frequencia, valores.renovacao], ['10000', '', '', '']);
  }
});
test('plano exige frequência, renovação e ao menos uma forma de pagamento', () => {
  assert.deepEqual(Object.keys(validar('servicos', plano).erros), ['valor_mensal']);
  for (const f of ['valor_mensal', 'valor_trimestral', 'valor_anual']) assert.deepEqual(validar('servicos', { ...plano, [f]: '500' }).erros, {}, f);
  const { erros } = validar('servicos', { ...plano, frequencia: '9 vezes', renovacao: '', valor_anual: '500' });
  assert.ok(erros.frequencia && erros.renovacao);
});
test('modalidade inventada é recusada', () => assert.ok(validar('servicos', { ...plano, modalidade: 'Outra' }).erros.modalidade));
test('trimestre e ano mostram quanto dá por mês', () => {
  const p = precos({ modalidade: 'Plano', valor_mensal: '64000', valor_trimestral: '180000', valor_anual: '' });
  assert.deepEqual(p.map(x => [x.periodo, x.porMes.replace(/\s/g, ' ')]), [['por mês', ''], ['por trimestre', 'R$ 600,00']]);
});
