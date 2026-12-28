import test from 'node:test';
import assert from 'node:assert/strict';
import { CADASTROS } from '../public/cadastros.js';
import { agrupar, contar, filtrar, filtrarColunas, indexar, ordenar, valoresDe } from '../public/lista.js';

const campos = CADASTROS.pacientes.campos;
const linhas = [
  { id: 1, nome: 'Zélia Prado', telefone: '11900000001', cpf: '52998224725', profissional_id: '1', situacao: 'Alta' },
  { id: 2, nome: 'Ângela Souza', telefone: '11900000002', cpf: '', profissional_id: '', situacao: 'Em tratamento' },
];
const indice = indexar(linhas, campos, { profissionais: [{ id: 1, nome: 'Helena Duarte' }] });
const nomes = l => l.map(x => x.linha.nome);

test('ordena com acentos', () => assert.deepEqual(nomes(indice), ['Ângela Souza', 'Zélia Prado']));
test('busca sem acento, por fisioterapeuta, CPF e telefone com ou sem pontuação', () => {
  assert.deepEqual(nomes(filtrar(indice, 'angela')), ['Ângela Souza']);
  for (const b of ['helena', '529.982', '529982', '(11) 90000-0001', 'prado zelia']) assert.deepEqual(nomes(filtrar(indice, b)), ['Zélia Prado'], b);
});
test('uma palavra não casa juntando o fim de um campo com o começo de outro', () => assert.equal(filtrar(indice, 'prado529').length, 0));
test('filtra e conta por situação', () => {
  assert.deepEqual(nomes(filtrar(indice, '', 'Alta')), ['Zélia Prado']);
  assert.deepEqual(contar(indice, ['Alta', 'Em tratamento', 'Aguardando avaliação']), { 'Alta': 1, 'Em tratamento': 1, 'Aguardando avaliação': 0 });
});

const valores = indexar([['a', '900', 'Paga'], ['b', '', 'A vencer'], ['c', '10000', 'Paga'], ['d', '1000', '']].map(([nome, valor, situacao], id) => ({ id, nome, valor, situacao })),
  [{ id: 'nome', tipo: 'texto' }, { id: 'valor', tipo: 'dinheiro' }, { id: 'situacao', tipo: 'opcao' }]);
test('ordena por valor como número, nos dois sentidos, com o vazio no fim', () => {
  const c = { id: 'valor', tipo: 'dinheiro' };
  assert.deepEqual([nomes(ordenar(valores, c, 1)).join(''), nomes(ordenar(valores, c, -1)).join('')], ['adcb', 'cdab']);
  assert.equal(nomes(ordenar(valores, { id: 'nome', tipo: 'texto' }, -1)).join(''), 'dcba');
});
test('agrupa na ordem das opções, com o vazio no fim, e filtra por coluna', () => {
  const g = agrupar(valores, { id: 'situacao', rotulo: 'Situação', opcoes: ['Paga', 'A vencer'] });
  assert.deepEqual(g.map(x => [x.nome, x.itens.length]), [['Paga', 2], ['A vencer', 1], ['Sem situação', 1]]);
  assert.deepEqual(nomes(filtrarColunas(valores, { situacao: 'Paga', nome: '' })), ['a', 'c']);
  assert.deepEqual(valoresDe(valores, 'situacao'), ['A vencer', 'Paga']);
});
