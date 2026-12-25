import test from 'node:test';
import assert from 'node:assert/strict';
import { CADASTROS } from '../public/cadastros.js';
import { indexar, filtrar, contar } from '../public/lista.js';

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
