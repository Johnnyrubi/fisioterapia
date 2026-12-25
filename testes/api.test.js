// Regras da API de demonstração. O servidor real precisa cumprir as mesmas.
import test from 'node:test';
import assert from 'node:assert/strict';

let n = 0;
const nova = async () => (await import(`../public/api.js?${++n}`)).api;
const demo = { email: 'demo@exemplo.com', senha: 'demonstracao' };
const pessoa = { nome: 'Bia Reis', email: 'bia@clinica.com', telefone: '11987654321', senha: 'Vento&Mar-1987', confirmar: 'Vento&Mar-1987' };
const status = s => e => e.status === s;
const novoPaciente = { nome: 'Teste', nascimento: '1990-01-01', telefone: '11987650000', situacao: 'Alta' };

test('sem entrar, ou depois de sair, nada é entregue', async () => {
  const api = await nova();
  for (const r of ['/pacientes', '/profissionais', '/usuarios']) await assert.rejects(api('GET', r), status(401));
  await api('POST', '/entrar', demo); await api('POST', '/sair');
  await assert.rejects(api('GET', '/pacientes'), status(401));
});
test('conta criada por conta própria só entra depois de liberada, e não vira administração', async () => {
  const api = await nova();
  await api('POST', '/cadastro', { ...pessoa, admin: true, aprovado: true });
  assert.deepEqual(await api('POST', '/cadastro/confirmar', { codigo: '123456' }), { pendente: true });
  await assert.rejects(api('GET', '/pacientes'), status(401));
  await assert.rejects(api('POST', '/entrar', pessoa), status(403));
  await api('POST', '/entrar', demo);
  const u = (await api('GET', '/usuarios')).find(x => x.email === pessoa.email);
  assert.equal(u.admin, false);
  await api('POST', `/usuarios/${u.id}/liberar`);
  await api('POST', '/sair'); await api('POST', '/entrar', pessoa);
  assert.ok((await api('GET', '/pacientes')).length);
  await assert.rejects(api('GET', '/usuarios'), status(403));
  await assert.rejects(api('POST', `/usuarios/${u.id}/liberar`), status(403));
  await assert.rejects(api('DELETE', '/usuarios/1'), status(403));
});
test('cinco senhas erradas travam o login, mesmo com a senha certa depois', async t => {
  t.mock.timers.enable({ apis: ['Date'], now: 1_000 });
  const api = await nova();
  for (let i = 0; i < 5; i++) await assert.rejects(api('POST', '/entrar', { ...demo, senha: 'x' }), status(401));
  await assert.rejects(api('POST', '/entrar', demo), status(429));
  t.mock.timers.tick(60_001);
  assert.equal((await api('POST', '/entrar', demo)).id, 1);
});
test('código de confirmação também tem limite, e sem pedido não quebra', async () => {
  const api = await nova();
  await assert.rejects(api('POST', '/cadastro/confirmar', { codigo: '123456' }), status(409));
  await api('POST', '/cadastro', pessoa);
  for (let i = 0; i < 5; i++) await assert.rejects(api('POST', '/cadastro/confirmar', { codigo: '0' }), status(422));
  await assert.rejects(api('POST', '/cadastro/confirmar', { codigo: '123456' }), status(429));
});
test('senha nunca sai na resposta', async () => {
  const api = await nova();
  await api('POST', '/entrar', demo);
  await api('POST', '/usuarios', pessoa);
  assert.ok(!/senha|Vento|demonstracao/.test(JSON.stringify(await api('GET', '/usuarios'))));
});
test('endereços estranhos e cadastros que não existem dão 404', async () => {
  const api = await nova();
  await api('POST', '/entrar', demo);
  for (const r of ['/constructor', '/__proto__', '/toString']) await assert.rejects(api('GET', r), status(404), r);
  await assert.rejects(api('PUT', '/pacientes/999', novoPaciente), status(404));
});
test('administração não exclui a si mesma nem é editada por fora', async () => {
  const api = await nova();
  await api('POST', '/entrar', demo);
  await assert.rejects(api('DELETE', '/usuarios/1'), status(409));
  await assert.rejects(api('PUT', '/usuarios/1', pessoa), status(405));
  await assert.rejects(api('DELETE', '/conta', { senha: demo.senha }), status(409));
});
test('paciente: cria, edita, recusa CPF repetido e fisioterapeuta inexistente, exclui', async () => {
  const api = await nova();
  await api('POST', '/entrar', demo);
  const p = await api('POST', '/pacientes', { ...novoPaciente, cpf: '529.982.247-25' });
  await assert.rejects(api('POST', '/pacientes', { ...novoPaciente, cpf: '52998224725' }), e => !!e.erros.cpf);
  await assert.rejects(api('POST', '/pacientes', { ...novoPaciente, profissional_id: '999' }), e => !!e.erros.profissional_id);
  assert.equal((await api('PUT', `/pacientes/${p.id}`, { ...novoPaciente, nome: 'Outro' })).nome, 'Outro');
  await api('DELETE', `/pacientes/${p.id}`);
  assert.ok(!(await api('GET', '/pacientes')).some(x => x.id === p.id));
});
test('excluir fisioterapeuta solta os pacientes dele', async () => {
  const api = await nova();
  await api('POST', '/entrar', demo);
  await api('DELETE', '/profissionais/1');
  assert.ok(!(await api('GET', '/pacientes')).some(x => x.profissional_id === '1'));
});
