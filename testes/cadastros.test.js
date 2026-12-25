import test from 'node:test';
import assert from 'node:assert/strict';
import { validar, validarUsuario, cpfValido, emailValido, telefoneValido, mascaraTelefone, forcaSenha, formatar } from '../public/cadastros.js';

const paciente = { nome: 'Ana Lima', nascimento: '1990-02-28', telefone: '(11) 98765-4321', situacao: 'Alta' };

test('CPF: aceita válidos e recusa dígito errado, repetidos e curtos', () => {
  for (const v of ['529.982.247-25', '11144477735']) assert.ok(cpfValido(v), v);
  for (const v of ['529.982.247-24', '111.111.111-11', '123', '']) assert.ok(!cpfValido(v), v);
});
test('telefone: DDD precisa existir e celular começa com 9', () => {
  for (const v of ['(11) 98765-4321', '2133334444']) assert.ok(telefoneValido(v), v);
  for (const v of ['20987654321', '11887654321', '1193333', '1163334444']) assert.ok(!telefoneValido(v), v);
});
test('máscara e formatação de telefone e CPF', () => {
  assert.equal(mascaraTelefone('11987654321'), '(11) 98765-4321');
  assert.equal(mascaraTelefone('1133334444'), '(11) 3333-4444');
  assert.equal(formatar('cpf', '52998224725'), '529.982.247-25');
});
test('e-mail: recusa injeção de cabeçalho e responde rápido a texto enorme', () => {
  assert.ok(emailValido('ana@clinica.com.br'));
  for (const v of ['a@b', 'a@b.com,c@d.com', 'a@b.com\nBcc: x@y.com', '<a@b.com>']) assert.ok(!emailValido(v), v);
  const inicio = performance.now();
  assert.ok(!emailValido('a@' + 'a-.'.repeat(100_000)));
  assert.ok(performance.now() - inicio < 50);
});
test('senha: recusa fáceis e as que têm nome ou e-mail', () => {
  assert.equal(forcaSenha('abc').nivel, 'fácil');
  assert.equal(forcaSenha('qwerty12345').nivel, 'fácil');
  assert.equal(forcaSenha('mariana2024', ['Mariana']).nivel, 'fácil');
  assert.equal(forcaSenha('Vento&Mar-1987').nivel, 'difícil');
});
test('paciente válido é normalizado', () => {
  const { valores, erros } = validar('pacientes', { ...paciente, nome: '  Ana   Lima ', email: 'ANA@X.COM' });
  assert.deepEqual(erros, {});
  assert.equal(valores.nome, 'Ana Lima');
  assert.equal(valores.telefone, '11987654321');
  assert.equal(valores.email, 'ana@x.com');
});
test('campos desconhecidos não passam', () => {
  const { valores } = validar('pacientes', { ...paciente, admin: true, id: 9 });
  assert.ok(!('admin' in valores) && !('id' in valores));
});
test('datas impossíveis, futuras e antigas demais são recusadas', () => {
  for (const nascimento of ['2023-02-30', '2999-01-01', '1899-12-31', '01/02/1990'])
    assert.ok(validar('pacientes', { ...paciente, nascimento }).erros.nascimento, nascimento);
});
test('caracteres de controle e de inversão de texto são retirados', () => {
  const { valores } = validar('pacientes', { ...paciente, nome: 'Ana\u202e\u0000 Lima', observacoes: 'linha 1\nlinha 2' });
  assert.equal(valores.nome, 'Ana Lima');
  assert.equal(valores.observacoes, 'linha 1\nlinha 2');
});
test('CREFITO vira maiúsculo, para o mesmo registro não entrar duas vezes', () => {
  assert.equal(validar('profissionais', { nome: 'X', crefito: '000001-f', situacao: 'Atendendo' }).valores.crefito, '000001-F');
});
test('usuário: senhas diferentes e entrada ausente dão erro, sem quebrar', () => {
  assert.ok(validarUsuario({ senha: 'Vento&Mar-1987', confirmar: 'outra' }).erros.confirmar);
  assert.ok(validarUsuario().erros.nome);
});
